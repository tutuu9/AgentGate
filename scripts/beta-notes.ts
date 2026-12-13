import { readFile } from 'node:fs/promises';

export function betaNotes(version: string, commit: string, repository: string, changelog: string) {
  if (!/^\d+\.\d+\.\d+-beta\.\d+$/.test(version)) throw new Error('Expected a beta version');
  if (!/^[a-f0-9]{40}$/.test(commit)) throw new Error('Expected a full source commit');
  if (!/^[\w.-]+\/[\w.-]+$/.test(repository)) throw new Error('Expected a GitHub repository');

  const entries = changelog.replaceAll('\r\n', '\n').split(/^## /m).slice(1);
  const matches = entries.filter((entry) => entry.split('\n')[0]?.split(' — ')[0] === version);
  const changes = matches[0]?.split('\n').slice(1).join('\n').trim();
  if (matches.length !== 1 || !changes) throw new Error('Expected one nonempty changelog entry');

  const repo = `https://github.com/${repository}`;
  const source = `${repo}/blob/${commit}`;
  return `## What's new

${changes}

## Install

Download \`agentgate-${version}.tgz\` and \`SHA256SUMS\` from this release.
Verify the archive before installation with Node.js 24 and npm. Run \`agentgate --version\` and expect \`${version}\`.

[Windows and Ubuntu instructions](${source}/README.md#install-the-beta-tarball) · [Source commit](${repo}/commit/${commit}) · [Changelog](${source}/CHANGELOG.md)

## Before you run

Check the [platform requirements](${source}/README.md#requirements) and run \`agentgate doctor\`.
Package installation tests do not establish sandbox isolation. Claude Code file tools require explicit acceptance on each invocation and run without OS-level isolation.

[Acceptance evidence](${source}/docs/acceptance.md) · [Report a vulnerability privately](${repo}/security/advisories/new)
`;
}

if (import.meta.main) {
  const { version } = JSON.parse(await readFile('package.json', 'utf8'));
  const { SOURCE_COMMIT, GITHUB_REPOSITORY } = process.env;
  const changelog = await readFile('CHANGELOG.md', 'utf8');
  process.stdout.write(betaNotes(version, SOURCE_COMMIT ?? '', GITHUB_REPOSITORY ?? '', changelog));
}
