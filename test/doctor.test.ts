import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';
import type { DoctorCheck } from '../src/core/contracts.ts';
import { CODEX_VERSION } from '../src/adapters/sandbox.ts';

async function doctor(t: TestContext, checks: DoctorCheck[], json = true) {
  const root = await mkdtemp(join(tmpdir(), 'agentgate-doctor-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  // Node stands in for gh and executes this local script for "auth status".
  await writeFile(join(root, 'auth'), 'process.exit(0);');
  const script = `
    import { main } from './src/cli/main.ts';
    import { CodexSandbox } from './src/adapters/sandbox.ts';
    CodexSandbox.prototype.doctor = async () => JSON.parse(process.env.FIXTURE_CHECKS);
    process.chdir(process.env.FIXTURE_ROOT);
    process.exitCode = await main(['doctor', '--home', 'state', ...process.argv.slice(1)]);
  `;
  const result = spawnSync(
    process.execPath,
    ['--input-type=module', '-e', script, '--', ...(json ? ['--json'] : [])],
    {
      encoding: 'utf8',
      env: {
        ...process.env,
        AGENTGATE_GH_PATH: process.execPath,
        FIXTURE_ROOT: root,
        FIXTURE_CHECKS: JSON.stringify(checks),
      },
    },
  );
  assert.ifError(result.error);
  assert.equal(result.stderr, '');
  return result;
}

test('doctor blocks missing sandbox evidence even when all host checks pass', async (t) => {
  const result = await doctor(t, []);
  const report: DoctorCheck[] = JSON.parse(result.stdout);
  assert.deepEqual(
    report.filter((check) => check.ok).map((check) => check.name),
    ['node', 'git', 'github'],
  );
  assert.equal(result.status, 2);
  assert.deepEqual(
    report.filter((check) => !check.ok),
    [
      {
        name: 'sandbox-evidence',
        ok: false,
        detail: 'No sandbox isolation evidence was returned.',
      },
    ],
  );
});

test('doctor preserves the JSON check shape and propagates sandbox failures', async (t) => {
  for (const ok of [true, false]) {
    const check = { name: 'codex-version', ok, detail: 'Fixture only.' };
    const result = await doctor(t, [check]);
    assert.equal(result.status, ok ? 0 : 2);
    assert.deepEqual(JSON.parse(result.stdout).at(-1), check);
  }
});

test('terminal doctor suggests recovery only for blocked checks', async (t) => {
  const result = await doctor(
    t,
    [
      { name: 'codex-version', ok: false, detail: 'Version mismatch.' },
      { name: 'codex-auth', ok: false, detail: 'Signed out.' },
      { name: 'sandbox-read-network', ok: false, detail: 'Probe failed.' },
      { name: 'sandbox-write', ok: true, detail: 'Fixture only.' },
    ],
    false,
  );
  assert.equal(result.status, 2);
  assert.equal(result.stdout.match(/Next step:/g)?.length, 3);
  assert.ok(result.stdout.includes(`Codex CLI ${CODEX_VERSION}`));
  assert.match(result.stdout, /CODEX_HOME.*codex login.*ChatGPT/);
  assert.match(result.stdout, /1\.1\.1\.1:443/);
});
