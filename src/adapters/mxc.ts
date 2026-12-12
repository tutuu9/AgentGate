import { mkdtemp, rm, writeFile, readFile } from 'node:fs/promises';
import { dirname, join, resolve, relative, sep, isAbsolute } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import {
  CheckSchema,
  type CheckSpec,
  type DoctorCheck,
  type SandboxRunner,
} from '../core/contracts.ts';
import { hasUncertainTermination } from '../core/errors.ts';
import { ProcessError, resolveCommand, type ExecuteResult } from './process.ts';
import { canonicalDirectory, probeIsolation, reachable } from './sandbox.ts';

type SDK = typeof import('@microsoft/mxc-sdk/v1');

// Win32 argv quoting for a direct CreateProcess call. No shell is involved.
export function windowsArg(value: string) {
  if (value.includes('\0')) throw new Error('Invalid process argument.');
  return '"' + value.replace(/(\\*)"/g, '$1$1\\"').replace(/\\+$/, '$&$&') + '"';
}

async function session(home: string, workspace: string, writable: boolean) {
  const root = await canonicalDirectory(resolve(workspace));
  const state = await canonicalDirectory(home);
  await canonicalDirectory(join(home, 'runtime'));
  const system = process.env.SystemRoot!;
  const node = await canonicalDirectory(dirname(process.execPath));
  const includes = (parent: string, path: string) => {
    const part = relative(parent, path);
    return !part || (!isAbsolute(part) && part !== '..' && !part.startsWith('..' + sep));
  };
  if (
    includes(root, state) ||
    includes(node, state) ||
    includes(state, node) ||
    includes(node, root) ||
    includes(root, node) ||
    dirname(node) === node
  )
    throw new Error('Node installation overlaps private state or the worktree.');
  const temp = await mkdtemp(join(home, 'runtime', 'check-'));
  const env = {
    HOME: temp,
    USERPROFILE: temp,
    LOCALAPPDATA: temp,
    APPDATA: temp,
    TEMP: temp,
    TMP: temp,
    TMPDIR: temp,
    SystemRoot: system,
    windir: system,
    SystemDrive: process.env.SystemDrive,
    PATH: node + ';' + join(system, 'System32'),
    ComSpec: join(system, 'System32', 'cmd.exe'),
    PATHEXT: '.COM;.EXE;.BAT;.CMD',
    NODE_OPTIONS: '--preserve-symlinks --preserve-symlinks-main',
    npm_config_offline: 'true',
    npm_config_cache: join(temp, 'npm-cache'),
    npm_config_update_notifier: 'false',
    npm_config_audit: 'false',
  };
  return {
    root,
    env,
    filesystem: {
      readonlyPaths: writable ? [node] : [node, root],
      readwritePaths: writable ? [temp, root] : [temp],
    },
    cleanup: () => rm(temp, { recursive: true, force: true, maxRetries: 3 }),
  };
}

async function launch(
  sdk: SDK,
  s: Awaited<ReturnType<typeof session>>,
  argv: string[],
  timeoutMs: number,
  signal?: AbortSignal,
): Promise<ExecuteResult> {
  signal?.throwIfAborted();
  const start = performance.now();
  const child = await sdk.spawn({
    containment: {
      type: 'processcontainer',
      config: {
        ui: {
          isolation: 'container',
          desktopSystemControl: false,
          systemSettings: 'none',
          ime: false,
        },
      },
    },
    ui: { disable: false, clipboard: 'none', allowInputInjection: false },
    command: argv.map(windowsArg).join(' '),
    timeoutMs,
    workingDirectory: s.root,
    network: { egress: { default: 'deny' }, ingress: { default: 'deny', hostLoopback: 'deny' } },
    environment: s.env,
    inheritDefaultEnvironment: false,
    filesystem: s.filesystem,
  });
  const stdout: Buffer[] = [],
    stderr: Buffer[] = [];
  let size = 0,
    failure: Error | undefined;
  const stop = () => {
    try {
      child.kill();
    } catch {
      failure = new ProcessError('termination', 'MXC termination failed.');
    }
  };
  try {
    for (const [stream, output] of [
      [child.standardOutput, stdout],
      [child.standardError, stderr],
    ] as const) {
      stream
        ?.on('data', (data: Buffer) => {
          if (failure) return;
          size += data.length;
          if (size > 1024 * 1024) {
            failure = new ProcessError('output-limit', 'MXC output exceeded 1 MiB.');
            stop();
          } else output.push(data);
        })
        .on('error', () => {
          failure = new Error('MXC output failed.');
          stop();
        });
    }
    signal?.addEventListener('abort', stop, { once: true });
    if (signal?.aborted) stop();
    const result = await child.wait().catch(() => {
      throw new ProcessError('termination', 'MXC shutdown was not verified.');
    });
    if (failure) throw failure;
    signal?.throwIfAborted();
    if (result.timedOut) throw new ProcessError('timeout', 'MXC command timed out.');
    if (child.warnings.length) throw new Error('MXC returned an unexpected policy warning.');
    return {
      exitCode: result.exitCode,
      stdout: Buffer.concat(stdout).toString(),
      stderr: Buffer.concat(stderr).toString(),
      durationMs: performance.now() - start,
    };
  } finally {
    signal?.removeEventListener('abort', stop);
    child.dispose();
  }
}

async function withSession<T>(
  home: string,
  workspace: string,
  action: (s: Awaited<ReturnType<typeof session>>) => Promise<T>,
) {
  const active = await session(home, workspace, true);
  let uncertain = false;
  try {
    return await action(active);
  } catch (error) {
    uncertain = hasUncertainTermination(error);
    throw error;
  } finally {
    if (!uncertain) await active.cleanup();
  }
}

async function toolsProbe(home: string, sdk: SDK, signal?: AbortSignal) {
  const workspace = await mkdtemp(join(home, 'runtime', 'tools-'));
  let uncertain = false;
  try {
    await writeFile(
      join(workspace, 'package.json'),
      JSON.stringify({ scripts: { test: 'node probe.cjs' } }),
    );
    await writeFile(
      join(workspace, 'probe.cjs'),
      "console.log('offline-node'); console.error('stderr-ok');process.exitCode=37",
    );
    await writeFile(
      join(workspace, 'parent.cjs'),
      "require('node:child_process').spawn(process.execPath,['child.cjs'],{stdio:'ignore'});setInterval(()=>{},1000)",
    );
    await writeFile(
      join(workspace, 'child.cjs'),
      "const fs=require('node:fs');fs.writeFileSync('ready',String(process.pid));setInterval(()=>fs.appendFileSync('ready','!'),100)",
    );
    return await withSession(home, workspace, async (s) => {
      const npm = await resolveCommand('npm', ['--silent', 'test'], s.env, workspace);
      const result = await launch(sdk, s, [npm.command, ...npm.args], 15000, signal);
      if (
        result.exitCode !== 37 ||
        result.stdout.trim() !== 'offline-node' ||
        result.stderr.trim() !== 'stderr-ok'
      )
        throw new Error('Offline npm streams or status failed.');
      const timed = await launch(
        sdk,
        s,
        [process.execPath, '-e', 'setInterval(()=>{},1000)'],
        500,
        signal,
      ).catch((error: unknown) => error);
      if (hasUncertainTermination(timed)) throw timed;
      signal?.throwIfAborted();
      if (!(timed instanceof ProcessError && timed.kind === 'timeout'))
        throw new Error('MXC timeout was not enforced.');
      const controller = new AbortController();
      const worker = AbortSignal.any([controller.signal, ...(signal ? [signal] : [])]);
      const pending = launch(sdk, s, [process.execPath, 'parent.cjs'], 5000, worker).catch(
        (e: unknown) => e,
      );
      const file = join(workspace, 'ready');
      let ready = '';
      try {
        for (let i = 0; i < 80 && !ready && !worker.aborted; i++) {
          await delay(50);
          ready = await readFile(file, 'utf8').catch(() => '');
        }
      } finally {
        controller.abort();
      }
      const outcome = await pending;
      if (hasUncertainTermination(outcome)) throw outcome;
      signal?.throwIfAborted();
      if (!ready || outcome !== controller.signal.reason)
        throw new Error('MXC cancellation probe failed.');
      const before = await readFile(file, 'utf8');
      await delay(350);
      if ((await readFile(file, 'utf8')) !== before)
        throw new ProcessError('termination', 'MXC child process survived cancellation.');
    });
  } catch (error) {
    uncertain = hasUncertainTermination(error);
    throw error;
  } finally {
    if (!uncertain) await rm(workspace, { recursive: true, force: true, maxRetries: 3 });
  }
}

export class MxcSandbox implements SandboxRunner {
  readonly home: string;
  constructor(home: string) {
    this.home = resolve(home);
  }
  async doctor(signal?: AbortSignal): Promise<DoctorCheck[]> {
    signal?.throwIfAborted();
    const checks: DoctorCheck[] = [];
    let name = 'mxc-platform';
    try {
      if (
        process.platform !== 'win32' ||
        !/^24\./.test(process.versions.node) ||
        Number(process.versions.node.split('.')[1]) < 21
      )
        return [
          {
            name,
            ok: false,
            detail:
              'Independent checks require Windows with Node.js 24.21 or later in the 24.x line.',
          },
        ];
      const sdk = await import('@microsoft/mxc-sdk/v1');
      const support = sdk.getPlatformSupport();
      if (
        !support.availableMethods.includes('processcontainer') ||
        support.isolationTier !== 'base-container'
      )
        throw new Error('Missing ProcessContainer.');
      checks.push({ name, ok: true, detail: 'MXC ProcessContainer available.' });
      await canonicalDirectory(join(this.home, 'runtime'), true);
      name = 'mxc-isolation';
      checks.push(
        ...(await probeIsolation(
          this.home,
          reachable,
          (workspace, writable) => session(this.home, workspace, writable),
          (s, script, worker) => launch(sdk, s, [process.execPath, '-e', script], 20000, worker),
          signal,
        )),
      );
      for (const required of [
        'sandbox-read',
        'sandbox-write',
        'sandbox-read-network',
        'sandbox-write-network',
      ]) {
        if (!checks.some((check) => check.name === required))
          checks.push({
            name: 'sandbox-evidence',
            ok: false,
            detail: 'Missing ' + required + ' evidence.',
          });
      }
      if (checks.some((check) => !check.ok)) return checks;
      name = 'mxc-tools';
      await toolsProbe(this.home, sdk, signal);
      checks.push({
        name,
        ok: true,
        detail: 'Offline npm, Node streams, status and child shutdown verified.',
      });
    } catch (error) {
      if (hasUncertainTermination(error)) throw error;
      signal?.throwIfAborted();
      checks.push({
        name,
        ok: false,
        detail: error instanceof Error ? error.message : 'MXC unavailable.',
      });
    }
    return checks;
  }
  async check(input: CheckSpec, worktree: string, signal?: AbortSignal) {
    const spec = CheckSchema.parse(input);
    const checks = await this.doctor(signal);
    if (!checks.some((c) => c.name === 'mxc-tools') || checks.some((c) => !c.ok))
      throw new Error('Required MXC probes did not pass.');
    const sdk = await import('@microsoft/mxc-sdk/v1');
    return withSession(this.home, worktree, async (s) => {
      const command = await resolveCommand(spec.command, spec.args, s.env, s.root);
      const result = await launch(
        sdk,
        s,
        [command.command, ...command.args],
        spec.timeoutMs,
        signal,
      );
      return {
        name: spec.name,
        exitCode: result.exitCode,
        durationMs: result.durationMs,
        output: [result.stdout, result.stderr].join('\n'),
      };
    });
  }
}
