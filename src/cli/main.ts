#!/usr/bin/env node
import { readFile, realpath } from 'node:fs/promises';
import { homedir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { z } from 'zod';
import { CheckSchema, RepoSchema } from '../core/contracts.ts';
import { FileRunStore, withRunLock } from '../core/store.ts';
import { checkEnvironmentReadiness, recoveryHint } from '../adapters/doctor.ts';
import { cleanTerminal, redact } from '../core/safety.ts';
import { Workflow } from '../core/workflow.ts';
import { claudeChecks, checkEnvironment } from '../adapters/providers.ts';
import { AgentSelectionSchema, createAgentRunner, ProviderSchema } from '../adapters/providers.ts';
import { CodexSandbox } from '../adapters/sandbox.ts';
import { GitHubCli } from '../adapters/github.ts';
import { TerminalInteraction } from './terminal.ts';
import { startWebServer } from '../web/server.ts';

function help(version: string): string {
  return `AgentGate ${version} — human-approved Issue-to-PR workflows

Usage:
  agentgate doctor [--provider codex|claude]
  agentgate repo add <local-path> [--name <name>] [--checks <checks.json>]
  agentgate run <issue-url> --repo <name>
  agentgate status [run-id] [--json]
  agentgate history <run-id> [--json]
  agentgate inspect <run-id> [--json]
  agentgate resume <run-id>
  agentgate cleanup <run-id>
  agentgate web [--port <port>]

Options:
  --home <path>   State directory (default: AGENTGATE_HOME or ~/.agentgate)
  --help         Show this help
  --version      Show the installed package version

Run/resume options:
  --provider <codex|claude>     Agent provider (default: codex)
  --accept-claude-permission-boundary
                               Required with --provider claude: Claude Code file tools are
                               limited by its permission rules, not an OS sandbox
  --model <id>                 Explicit model identifier for the selected provider
  --plan-model <id>            Override the model used for Codex planning and revisions
  --reasoning-effort <effort>   low, medium, high, xhigh, or max
Resume uses the saved provider. Select another with --provider and confirm the switch.
Model options and Claude consent apply once. Please repeat them when resuming.
Doctor also accepts --provider and --accept-claude-permission-boundary.

Web options:
  --port <port>   Local IPv4 loopback port (default: 0, choose a free port)
The web interface uses browser approvals and does not require a terminal.
Repository registration, check configuration, and cleanup remain CLI commands.

Requires Node.js 24, Git, GitHub CLI, and verified isolation for checks.
The Claude provider also requires Claude Code signed in to its separate AgentGate profile.
Run/repo add/resume/cleanup require an interactive terminal; there is no --yes bypass.
No merge, deployment, paid API fallback, or automatic dependency installation.
`;
}

function show(value: string): void {
  process.stdout.write(`${cleanTerminal(redact(value))}\n`);
}

export async function main(argv: string[]): Promise<number> {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    strict: true,
    options: {
      help: { type: 'boolean', short: 'h' },
      version: { type: 'boolean' },
      json: { type: 'boolean' },
      home: { type: 'string' },
      repo: { type: 'string' },
      name: { type: 'string' },
      checks: { type: 'string' },
      model: { type: 'string' },
      'plan-model': { type: 'string' },
      'reasoning-effort': { type: 'string' },
      provider: { type: 'string' },
      'accept-claude-permission-boundary': { type: 'boolean' },
      port: { type: 'string' },
    },
  });
  if (values.version || values.help || !positionals.length) {
    const { version } = z
      .object({ version: z.string().min(1) })
      .parse(JSON.parse(await readFile(new URL('../../package.json', import.meta.url), 'utf8')));
    show(values.version ? version : help(version));
    return 0;
  }
  if (process.versions.node.split('.')[0] !== '24')
    throw new Error('AgentGate requires Node.js 24.');
  const command = positionals[0];
  if (
    !['doctor', 'repo', 'run', 'status', 'history', 'inspect', 'resume', 'cleanup', 'web'].includes(
      command!,
    )
  )
    throw new Error(`Unknown command: ${command}. Use --help.`);
  if (values.port !== undefined && command !== 'web')
    throw new Error('--port is only supported for web.');
  const port = values.port === undefined ? 0 : parsePort(values.port);
  if (
    command === 'web' &&
    (positionals.length !== 1 || values.repo || values.name || values.checks || values.json)
  )
    throw new Error('Use: agentgate web [--port <port>] [--home <path>]');
  if (
    (values.model !== undefined ||
      values['plan-model'] !== undefined ||
      values['reasoning-effort'] !== undefined) &&
    command !== 'run' &&
    command !== 'resume'
  )
    throw new Error(
      '--model, --plan-model, and --reasoning-effort are only supported for run and resume.',
    );
  const acceptBoundary = values['accept-claude-permission-boundary'] === true;
  if (
    (values.provider !== undefined || acceptBoundary) &&
    !['run', 'resume', 'doctor'].includes(command!)
  )
    throw new Error(
      '--provider and --accept-claude-permission-boundary are only supported for run, resume and doctor.',
    );
  const home = resolve(values.home ?? process.env.AGENTGATE_HOME ?? join(homedir(), '.agentgate'));
  const store = new FileRunStore(home);
  if (command === 'resume' && process.stdin.isTTY && process.stdout.isTTY) await store.init();
  const previous =
    command === 'resume' && positionals[1] && process.stdin.isTTY && process.stdout.isTTY
      ? await store.getRun(positionals[1])
      : undefined;
  if (previous && !previous.provider && !values.provider)
    throw new Error('Legacy run. Select --provider codex or claude explicitly.');
  const provider = ProviderSchema.safeParse(values.provider ?? previous?.provider ?? 'codex');
  if (!provider.success) throw new Error('--provider must be codex or claude.');
  if (acceptBoundary && provider.data !== 'claude')
    throw new Error('--accept-claude-permission-boundary applies only to --provider claude.');
  if (provider.data === 'claude' && !acceptBoundary && command !== 'doctor')
    throw new Error(
      'The Claude provider has no OS-level isolation for its file tools; Claude Code permission rules limit them instead. Pass --accept-claude-permission-boundary to accept this explicitly.',
    );
  const selection =
    command === 'doctor'
      ? {}
      : AgentSelectionSchema.parse({
          model: values.model,
          planModel: values['plan-model'],
          reasoningEffort: values['reasoning-effort'],
          provider: provider.data,
          ...(acceptBoundary ? { acceptClaudePermissionBoundary: true } : {}),
        });
  const interactive = ['repo', 'run', 'resume', 'cleanup'].includes(command!);
  if (interactive && (!process.stdin.isTTY || !process.stdout.isTTY))
    throw new Error('This command requires an interactive terminal for explicit approvals.');
  const sandbox = new CodexSandbox({ home, codexPath: process.env.AGENTGATE_CODEX_PATH });
  const git = new GitHubCli({ home, ghPath: process.env.AGENTGATE_GH_PATH });
  const providerPaths = {
    home,
    codexPath: process.env.AGENTGATE_CODEX_PATH,
    claudePath: process.env.AGENTGATE_CLAUDE_PATH,
  };
  const abort = new AbortController();
  const interrupt = () => abort.abort(new Error('Cancelled by the user.'));
  process.on('SIGINT', interrupt);
  process.on('SIGTERM', interrupt);
  let ui: TerminalInteraction | undefined;
  try {
    await store.init();
    if (command === 'web') {
      abort.signal.throwIfAborted();
      const server = await startWebServer({
        store,
        sandbox,
        git,
        port,
        claudeSandbox: (accept) => claudeChecks(providerPaths, accept),
        createAgent: (choice) => createAgentRunner(providerPaths, choice),
      });
      try {
        show(
          `Open this private local link in your browser:\n${server.url}\nKeep this terminal running. Ctrl+C stops the server and cancels active work.`,
        );
        await new Promise<void>((resolve) => {
          if (abort.signal.aborted) resolve();
          else abort.signal.addEventListener('abort', () => resolve(), { once: true });
        });
      } finally {
        await server.close();
      }
      return 0;
    }
    if (command === 'doctor') {
      return await withRunLock(store, async () => {
        const checks = await checkEnvironmentReadiness(
          provider.data === 'claude' ? claudeChecks(providerPaths, acceptBoundary) : sandbox,
          abort.signal,
        );
        if (values.json) show(JSON.stringify(checks, null, 2));
        else
          for (const check of checks) {
            show(`${check.ok ? 'PASS' : 'BLOCKED'} ${check.name}: ${check.detail}`);
            if (!check.ok) show(`  Next step: ${recoveryHint(check.name)}`);
          }
        return checks.every((check) => check.ok) ? 0 : 2;
      });
    }
    if (command === 'status') {
      const result = positionals[1] ? await store.getRun(positionals[1]) : await store.listRuns();
      if (values.json || positionals[1]) show(JSON.stringify(result, null, 2));
      else
        for (const run of Array.isArray(result) ? result : [result])
          show(
            `${run.id}  ${run.status}  ${run.repo.fullName}#${run.issue.number}  ${run.updatedAt}`,
          );
      return 0;
    }
    if (command === 'history') {
      if (
        positionals.length !== 2 ||
        values.repo !== undefined ||
        values.name !== undefined ||
        values.checks !== undefined
      )
        throw new Error('Use: agentgate history <run-id> [--json] [--home <path>]');
      const history = await store.getHistory(required(positionals[1], 'run-id'));
      if (values.json) show(JSON.stringify(history, null, 2));
      else {
        if (history.truncated)
          show('Showing recent transitions only. Earlier records were omitted.');
        if (history.incomplete)
          show('Incomplete history. Invalid or unfinished records were skipped.');
        if (!history.events.length) show('No recorded transitions available.');
        for (const event of history.events)
          show([event.at, event.status, event.provider].filter(Boolean).join('  '));
      }
      return 0;
    }
    if (command === 'inspect') {
      const run = await store.getRun(required(positionals[1], 'run-id'));
      let diff: string;
      try {
        diff = await withRunLock(store, async () => {
          await git.snapshot(run.worktree, abort.signal);
          return git.diff(run.worktree, run.baseCommit, abort.signal);
        });
      } catch (error) {
        diff = `Diff unavailable: ${errorMessage(error)}`;
      }
      show(
        values.json
          ? JSON.stringify({ run, diff }, null, 2)
          : `${JSON.stringify(run, null, 2)}\n${diff}`,
      );
      return 0;
    }
    const interaction = new TerminalInteraction(abort.signal, interrupt);
    ui = interaction;
    if (command === 'repo') {
      if (positionals[1] !== 'add') throw new Error('Use: agentgate repo add <path>');
      return await withRunLock(store, async () => {
        const path = await realpath(resolve(required(positionals[2], 'local-path')));
        const identity = await git.identify(path, abort.signal);
        const checks = values.checks
          ? z
              .array(CheckSchema)
              .min(1)
              .parse(JSON.parse(await readFile(resolve(values.checks), 'utf8')))
          : await suggestedChecks(path);
        const profile = RepoSchema.parse({
          name: values.name ?? basename(path),
          path,
          ...identity,
          checks,
        });
        interaction.show(
          `Register or replace this repository profile?\n${JSON.stringify(profile, null, 2)}\nThese exact commands will run code from the worktree inside the offline sandbox.`,
        );
        if (!(await interaction.confirm('Save this profile?'))) return 0;
        await store.saveRepo(profile);
        show(`Registered ${profile.name}.`);
        return 0;
      });
    }
    if (command === 'cleanup') {
      return await withRunLock(store, async () => {
        const run = await store.getRun(required(positionals[1], 'run-id'));
        if (run.status !== 'completed' || !run.prUrl)
          throw new Error(
            'Only completed published runs can be cleaned up. Unpublished work is preserved.',
          );
        interaction.show(
          `Worktree: ${run.worktree}\nPR remains: ${run.prUrl}\nThe Git branch is preserved. Local reports and logs will be removed.`,
        );
        if (!(await interaction.confirm(`Clean up run ${run.id}?`))) return 0;
        await git.cleanup(run, abort.signal);
        await store.deleteRun(run.id);
        return 0;
      });
    }
    const handoff =
      previous && previous.provider !== provider.data
        ? {
            from: previous.provider ?? ('unknown' as const),
            to: provider.data,
            updatedAt: previous.updatedAt,
          }
        : undefined;
    if (
      handoff &&
      !(await interaction.confirm(
        'Switch from ' +
          handoff.from +
          ' to ' +
          handoff.to +
          '? The target gets issue text, plan, worktree access, diff and repair context. Checks, review and publication approval will repeat.',
      ))
    )
      return 0;
    const workflow = new Workflow({
      store,
      provider: provider.data,
      handoff,
      checkEnvironment: checkEnvironment(provider.data),
      sandbox: provider.data === 'claude' ? claudeChecks(providerPaths, acceptBoundary) : sandbox,
      git,
      ui,
      agent: createAgentRunner(providerPaths, selection),
    });
    const run =
      command === 'run'
        ? await workflow.start(
            required(values.repo, '--repo'),
            required(positionals[1], 'issue-url'),
            abort.signal,
          )
        : await workflow.resume(required(positionals[1], 'run-id'), abort.signal);
    show(`Saved run ${run.id}: ${run.status}${run.message ? `\n${run.message}` : ''}`);
    return ['blocked', 'failed', 'cancelled', 'interrupted'].includes(run.status) ? 2 : 0;
  } finally {
    ui?.close();
    process.off('SIGINT', interrupt);
    process.off('SIGTERM', interrupt);
  }
}

async function suggestedChecks(path: string) {
  const manifest = z
    .object({ scripts: z.record(z.string(), z.string()).default({}) })
    .parse(JSON.parse(await readFile(join(path, 'package.json'), 'utf8')));
  const names = ['lint', 'typecheck', 'test', 'build'].filter((name) => name in manifest.scripts);
  if (!names.length)
    throw new Error(
      'No standard checks found. Provide --checks with a JSON array of {name, command, args, timeoutMs}.',
    );
  return names.map((name) => CheckSchema.parse({ name, command: 'npm', args: ['run', name] }));
}

function required(value: string | undefined, name: string): string {
  if (!value) throw new Error(`Missing ${name}. Use --help.`);
  return value;
}
function parsePort(value: string): number {
  if (!/^\d{1,5}$/.test(value) || Number(value) > 65535)
    throw new Error('--port must be an integer between 0 and 65535.');
  return Number(value);
}
function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Unknown error';
}

const entrypoint = process.argv[1]
  ? await realpath(process.argv[1]).catch(() => undefined)
  : undefined;
if (entrypoint && import.meta.url === pathToFileURL(entrypoint).href) {
  main(process.argv.slice(2))
    .then((code) => {
      process.exitCode = code;
    })
    .catch((error: unknown) => {
      process.stderr.write(`${cleanTerminal(redact(errorMessage(error)))}\n`);
      process.exitCode = 1;
    });
}
