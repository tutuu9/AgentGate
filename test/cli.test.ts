import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { access, mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { RunSchema } from '../src/core/contracts.ts';
import { FileRunStore } from '../src/core/store.ts';
import { verifyCliMetadata } from './manual/verify-cli-package.ts';

test('CLI help describes workflow and metadata commands', () => {
  const result = spawnSync(process.execPath, ['src/cli/main.ts', '--help'], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /agentgate run/);
  assert.match(result.stdout, /--model <id>/);
  assert.match(result.stdout, /--plan-model <id>/);
  assert.match(result.stdout, /--reasoning-effort <effort>/);
  assert.match(result.stdout, /repeat them when resuming/);
  assert.match(result.stdout, /agentgate web/);
  assert.match(result.stdout, /--version/);
});

test('source CLI reports package metadata without credentials or state initialization', async () => {
  await verifyCliMetadata(fileURLToPath(new URL('../src/cli/main.ts', import.meta.url)));
});

test('CLI launches when its entrypoint is reached through a directory link', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'agentgate-linked-cli-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const linked = join(root, 'linked project');
  await symlink(fileURLToPath(new URL('../', import.meta.url)), linked, 'junction');
  await verifyCliMetadata(join(linked, 'src/cli/main.ts'));
});

test('web rejects invalid ports and misplaced options before initializing state', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'agentgate-web-cli-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const home = join(directory, 'state-must-not-exist');
  for (const args of [
    ['web', '--port', '-1'],
    ['web', '--port', '65536'],
    ['web', '--port', '1.5'],
    ['web', '--port', ''],
    ['status', '--port', '0'],
    ['web', '--host', '0.0.0.0'],
    ['web', '--model', 'gpt-6.1-sol'],
    ['web', 'unexpected'],
  ]) {
    const result = spawnSync(process.execPath, ['src/cli/main.ts', ...args, '--home', home], {
      encoding: 'utf8',
    });
    assert.equal(result.status, 1, result.stdout);
    await assert.rejects(access(home), { code: 'ENOENT' });
  }
});

test('CLI requires explicit Claude provider acceptance before initializing state', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'agentgate-provider-cli-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const home = join(directory, 'state-must-not-exist');
  const issue = 'https://github.com/a/b/issues/1';
  for (const [args, message] of [
    [['run', issue, '--repo', 'x', '--provider', 'claude'], /--accept-claude-permission-boundary/],
    [['resume', randomUUID(), '--provider', 'claude'], /no OS-level isolation/],
    [['run', issue, '--repo', 'x', '--accept-claude-permission-boundary'], /only to --provider/],
    [['run', issue, '--repo', 'x', '--provider', 'gemini'], /codex or claude/],
    [['status', '--provider', 'claude'], /only supported for run, resume and doctor/],
    [['web', '--provider', 'claude'], /only supported for run, resume and doctor/],
  ] as const) {
    const result = spawnSync(process.execPath, ['src/cli/main.ts', ...args, '--home', home], {
      encoding: 'utf8',
    });
    assert.equal(result.status, 1, result.stdout);
    assert.match(result.stderr, message);
    await assert.rejects(access(home), { code: 'ENOENT' });
  }
  const help = spawnSync(process.execPath, ['src/cli/main.ts', '--help'], { encoding: 'utf8' });
  assert.match(help.stdout, /--provider <codex\|claude>\s+Agent provider \(default: codex\)/);
});

test('CLI does not offer noninteractive approval bypasses', () => {
  const result = spawnSync(
    process.execPath,
    ['src/cli/main.ts', 'run', 'https://github.com/a/b/issues/1', '--repo', 'example'],
    { encoding: 'utf8' },
  );
  assert.equal(result.status, 1);
  assert.match(result.stderr, /interactive terminal/);
  const bypass = spawnSync(process.execPath, ['src/cli/main.ts', 'run', '--yes'], {
    encoding: 'utf8',
  });
  assert.notEqual(bypass.status, 0);
  assert.match(bypass.stderr, /Unknown option/);
});

test('run and resume accept explicit model options without bypassing interactive approval', () => {
  for (const command of ['run', 'resume']) {
    const result = spawnSync(
      process.execPath,
      [
        'src/cli/main.ts',
        command,
        '--model',
        'gpt-6.1-sol',
        '--plan-model',
        'gpt-planner',
        '--reasoning-effort',
        'high',
      ],
      { encoding: 'utf8' },
    );
    assert.equal(result.status, 1);
    assert.match(result.stderr, /interactive terminal/);
  }
});

test('CLI rejects invalid or misplaced model options before initializing state', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'agentgate-model-cli-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const home = join(directory, 'state-must-not-exist');
  const cases = [
    { args: ['run', '--model', 'bad model'], error: /lowercase model identifier/ },
    { args: ['resume', '--plan-model', 'bad model'], error: /lowercase model identifier/ },
    { args: ['doctor', '--plan-model', 'gpt-planner'], error: /only supported for run and resume/ },
    {
      args: [
        'run',
        '--provider',
        'claude',
        '--accept-claude-permission-boundary',
        '--plan-model',
        'gpt-planner',
      ],
      error: /planning model is only supported by the Codex provider/,
    },
    { args: ['resume', '--reasoning-effort', 'unknown'], error: /reasoningEffort/ },
    { args: ['doctor', '--model', 'gpt-6.1-sol'], error: /only supported for run and resume/ },
  ];
  for (const { args, error } of cases) {
    const result = spawnSync(process.execPath, ['src/cli/main.ts', ...args, '--home', home], {
      encoding: 'utf8',
    });
    assert.equal(result.status, 1);
    assert.match(result.stderr, error);
    await assert.rejects(access(home), { code: 'ENOENT' });
  }
});

test('inspect includes unstaged and new files, but never changes a live run index', async (t) => {
  const home = await mkdtemp(join(tmpdir(), 'agentgate-cli-'));
  t.after(() => rm(home, { recursive: true, force: true }));
  const store = new FileRunStore(home);
  await store.init();
  const id = randomUUID();
  const worktree = join(home, 'worktrees', id);
  await mkdir(worktree);
  const git = (...args: string[]) => {
    const result = spawnSync('git', args, { cwd: worktree, encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);
    return result.stdout.trim();
  };
  git('init', '-b', 'main');
  git('config', 'user.name', 'AgentGate Test');
  git('config', 'user.email', 'test@example.invalid');
  git('config', 'commit.gpgSign', 'false');
  await writeFile(join(worktree, 'existing.ts'), 'export const value = 1;\n');
  git('add', '.');
  git('-c', 'core.hooksPath=', 'commit', '-m', 'test: initialize inspection fixture');
  const baseCommit = git('rev-parse', 'HEAD');
  await store.saveRun(
    RunSchema.parse({
      schemaVersion: 1,
      id,
      worktree,
      baseCommit,
      branch: 'main',
      status: 'blocked',
      repo: {
        name: 'fixture',
        path: worktree,
        fullName: 'example/fixture',
        baseBranch: 'main',
        checks: [{ name: 'test', command: 'node', args: ['--test'] }],
      },
      issue: {
        number: 1,
        url: 'https://github.com/example/fixture/issues/1',
        title: 'Fixture',
        body: '',
      },
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }),
  );
  await writeFile(join(worktree, 'existing.ts'), 'export const value = 2;\n');
  await writeFile(join(worktree, 'new.ts'), 'export const fresh = true;\n');
  const inspect = () =>
    spawnSync(process.execPath, ['src/cli/main.ts', 'inspect', id, '--json', '--home', home], {
      encoding: 'utf8',
    });
  const release = await store.acquireLock();
  try {
    const locked = inspect();
    assert.equal(locked.status, 0, locked.stderr);
    assert.match(JSON.parse(locked.stdout).diff, /Diff unavailable.*run lock/);
    assert.equal(git('diff', '--cached', '--name-only'), '');
  } finally {
    await release();
  }
  const result = inspect();
  assert.equal(result.status, 0, result.stderr);
  const diff = JSON.parse(result.stdout).diff;
  assert.match(diff, /\+export const value = 2;/);
  assert.match(diff, /\+export const fresh = true;/);
});
