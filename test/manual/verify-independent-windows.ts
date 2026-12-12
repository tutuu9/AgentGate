import assert from 'node:assert/strict';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { MxcSandbox } from '../../src/adapters/mxc.ts';
import { hasUncertainTermination } from '../../src/core/errors.ts';

if (process.platform !== 'win32') throw new Error('Requires native Windows.');
const root = await mkdtemp(join(tmpdir(), 'agentgate-independent-'));
const home = join(root, 'state');
const tree = join(home, 'worktrees', 'fixture with spaces');
let uncertain = false;
try {
  await mkdir(tree, { recursive: true });
  process.env.PATH = dirname(process.execPath) + ';' + join(process.env.SystemRoot!, 'System32');
  process.env.AGENTGATE_CODEX_PATH = join(root, 'missing-codex.exe');
  process.env.GH_TOKEN = 'fake-sentinel';
  const sandbox = new MxcSandbox(home);
  const values = ['a b', 'a"b', 'end\\', '&&', '%PATH%', ''];
  await writeFile(
    join(tree, 'test.cjs'),
    `const assert=require('node:assert/strict');
    assert.deepEqual(process.argv.slice(2),${JSON.stringify(values)});
    assert.equal(process.env.GH_TOKEN,undefined);
    assert.equal(process.env.CODEX_HOME,undefined);
    console.log("fixture passed");`,
  );
  const result = await sandbox.check(
    { name: 'arguments', command: 'node', args: ['test.cjs', ...values], timeoutMs: 10000 },
    tree,
  );
  assert.equal(result.exitCode, 0, result.output);
  assert.equal(result.output.trim(), 'fixture passed');
  console.log('PASS Windows ProcessContainer probes, argv, workspace and credential isolation.');
} catch (error) {
  uncertain = hasUncertainTermination(error);
  throw error;
} finally {
  if (!uncertain) await rm(root, { recursive: true, force: true, maxRetries: 3 });
}
