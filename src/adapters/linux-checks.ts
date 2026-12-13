import { chmod, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import type { DoctorCheck, SandboxRunner } from '../core/contracts.ts';
import { hasUncertainTermination } from '../core/errors.ts';
import { checkLinuxNetworkFilter, LINUX_SOCKETPAIR_FILTER } from './linux-network-filter.ts';
import { checkLinuxSupervision, executeLinuxSandbox } from './linux-supervisor.ts';
import {
  assertPrivateLinuxState,
  canonicalDirectory,
  probeIsolation,
  reachable,
  resolveNpmRuntime,
} from './sandbox.ts';
import { resolveCommand } from './process.ts';

// Use the same syscall policy as ADR 008. A sealed descriptor passes directly
// to bubblewrap. The workload and its arguments never enter the Python source.
const launcher = `import os,fcntl,struct,sys
raw=b''.join(struct.pack('<HBBI',*op) for op in ${JSON.stringify(LINUX_SOCKETPAIR_FILTER)})
fd=os.memfd_create('agentgate-network',os.MFD_ALLOW_SEALING)
if os.write(fd,raw)!=len(raw): raise SystemExit(125)
os.lseek(fd,0,os.SEEK_SET)
fcntl.fcntl(fd,fcntl.F_ADD_SEALS,fcntl.F_SEAL_WRITE|fcntl.F_SEAL_GROW|fcntl.F_SEAL_SHRINK|fcntl.F_SEAL_SEAL)
os.set_inheritable(fd,True)
os.execv('/usr/bin/bwrap',['bwrap','--seccomp',str(fd),*sys.argv[1:]])`;

async function linuxSession(home: string, workspace: string, writable: boolean) {
  const root = await canonicalDirectory(resolve(workspace));
  await assertPrivateLinuxState(home, root);
  const npm = await resolveCommand(
    'npm',
    [],
    { PATH: dirname(process.execPath) + ':/usr/bin' },
    root,
  );
  const runtime = await resolveNpmRuntime(npm.command, home, root);
  const cwd = await mkdtemp(join(home, 'runtime', 'launch-'));
  const temp = join(cwd, 'tmp');
  await mkdir(temp, { mode: 0o700 });
  const env = {
    PATH: dirname(process.execPath) + ':/usr/bin:/bin',
    HOME: temp,
    TMPDIR: temp,
    TMP: temp,
    TEMP: temp,
    LANG: 'C',
    CI: 'true',
  };
  const args = [
    '-I',
    '-S',
    '-c',
    launcher,
    '--unshare-all',
    '--unshare-user',
    '--disable-userns',
    '--die-with-parent',
    '--new-session',
    '--ro-bind',
    '/usr',
    '/usr',
    '--symlink',
    'usr/bin',
    '/bin',
    '--symlink',
    'usr/lib',
    '/lib',
    '--symlink',
    'usr/lib64',
    '/lib64',
    '--proc',
    '/proc',
    '--dev',
    '/dev',
    '--tmpfs',
    '/tmp',
    ...[process.execPath, runtime.directory]
      .filter((p) => !p.startsWith('/usr/'))
      .flatMap((p) => ['--ro-bind', p, p]),
    '--bind',
    temp,
    temp,
    writable ? '--bind' : '--ro-bind',
    root,
    root,
    '--chdir',
    root,
    '--setenv',
    'npm_config_offline',
    'true',
    '--setenv',
    'npm_config_update_notifier',
    'false',
    '--',
  ];
  return {
    env,
    npm: runtime.executable,
    launch: (argv: string[], signal?: AbortSignal) =>
      executeLinuxSandbox({
        command: '/usr/bin/python3',
        cwd,
        env,
        args: [...args, ...argv],
        signal,
        timeoutMs: 20000,
        maxOutputBytes: 128 * 1024,
        linuxPipeTransport: true,
      }),
    cleanup: () => rm(cwd, { recursive: true, force: true }),
  };
}

async function probeNpm(home: string, signal?: AbortSignal) {
  const root = await mkdtemp(join(home, 'runtime', 'npm-'));
  let session: Awaited<ReturnType<typeof linuxSession>> | undefined;
  let uncertain = false;
  try {
    await writeFile(
      join(root, 'package.json'),
      JSON.stringify({ scripts: { test: 'node test.cjs' } }),
    );
    await writeFile(join(root, 'test.cjs'), "console.log('offline');process.exitCode=37");
    session = await linuxSession(home, root, true);
    const result = await session.launch(
      [process.execPath, session.npm, '--silent', 'test'],
      signal,
    );
    return result.exitCode === 37 && result.stdout.trim() === 'offline';
  } catch (error) {
    uncertain = hasUncertainTermination(error);
    throw error;
  } finally {
    if (!uncertain) {
      await session?.cleanup();
      await rm(root, { recursive: true, force: true });
    }
  }
}

// Run only disposable probes until native acceptance is recorded in #48.
export function linuxClaudeChecks(home: string): SandboxRunner {
  return {
    async doctor(signal) {
      const checks: DoctorCheck[] = [
        await checkLinuxSupervision(signal),
        await checkLinuxNetworkFilter(signal),
      ];
      try {
        if (checks.every((c) => c.ok)) {
          const runtime = await canonicalDirectory(join(home, 'runtime'), true);
          await chmod(runtime, 0o700);
          checks.push(
            ...(await probeIsolation(
              home,
              reachable,
              (workspace, writable) => linuxSession(home, workspace, writable),
              (session, script, worker) => session.launch([process.execPath, '-e', script], worker),
              signal,
            )),
          );
          if (checks.every((c) => c.ok))
            checks.push({
              name: 'linux-offline-npm',
              ok: await probeNpm(home, signal),
              detail: 'Independent offline npm fixture.',
            });
        }
      } catch (error) {
        if (hasUncertainTermination(error)) throw error;
        signal?.throwIfAborted();
        checks.push({
          name: 'sandbox-probe',
          ok: false,
          detail: 'Independent Linux probes could not be completed.',
        });
      }
      checks.push({
        name: 'linux-claude-acceptance',
        ok: false,
        detail: 'Independent Claude execution on Linux is pending native acceptance (#48).',
      });
      return checks;
    },
    async check() {
      throw new Error('Independent Linux execution is pending native acceptance (#48).');
    },
  };
}
