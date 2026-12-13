import assert from 'node:assert/strict';
import test from 'node:test';
import { betaNotes } from '../scripts/beta-notes.ts';

const version = '0.2.0-beta.3';
const commit = 'a'.repeat(40);
const entry = `## ${version}\n\n### Fixed\n\n- Recover a paused run.\n`;

test('draft notes isolate the exact beta and link to immutable install instructions', () => {
  const log = `## Unreleased\nFuture\n## ${version}0\nLater\n${entry}\n## 0.1.0\nOlder`;
  const notes = betaNotes(version, commit, 'owner/example', log.replaceAll('\n', '\r\n'));
  assert.match(notes, /### Fixed\n\n- Recover a paused run\./);
  assert.doesNotMatch(notes, /Future|Later|Older/);
  assert.ok(
    notes.includes(`github.com/owner/example/blob/${commit}/README.md#install-the-beta-tarball`),
  );
  assert.ok(notes.includes(`agentgate-${version}.tgz`));
  assert.ok(notes.includes('SHA256SUMS'));
});

test('draft notes refuse missing, empty or ambiguous entries and unpinned sources', () => {
  for (const log of ['', `## ${version}\n\n`, entry + entry]) {
    assert.throws(() => betaNotes(version, commit, 'owner/example', log), /changelog/);
  }
  assert.throws(() => betaNotes('0.2.0', commit, 'owner/example', entry), /beta version/);
  assert.throws(() => betaNotes(version, 'main', 'owner/example', entry), /commit/);
  assert.throws(() => betaNotes(version, commit, 'owner/example/path', entry), /repository/);
});
