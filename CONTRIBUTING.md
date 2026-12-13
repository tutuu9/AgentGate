# Contributing

AgentGate ships [public betas](https://github.com/tutuu9/AgentGate/releases). Start with [AGENTS.md](AGENTS.md), the shared contributor and coding-agent instructions. Keep code, documentation, issues, pull requests, and commits in English.

## Local development

Use Node.js 24 and npm:

```sh
npm ci
npm run check
```

The check command runs formatting validation, ESLint, TypeScript, behavior tests, and the build. `npm run format` formats the repository; run it deliberately and review unrelated changes before committing. Tests must use fake model providers and disposable local fixtures. Do not add credentials or live model calls to the test suite.

Each build removes this checkout's `dist` before compiling and copying web assets. Cleanup resolves the project from the script location, refuses a redirected or non-directory `dist`, and leaves source, state, worktrees, and other directories intact. A disposable regression fixture seeds stale output, runs the normal build, and verifies the resulting tarball manifest.

Package CI checks `npm pack --json` output with `scripts/verify-package.mjs`. The expected manifest comes from current TypeScript source paths, the supported compiler output layout, bundled web assets, and an explicit public-document list. Update that list deliberately when adding public documents; unexpected or missing entries fail the check. Windows and Ubuntu then install into a fresh prefix containing spaces and execute npm's actual command launcher for metadata and web smoke checks, including authenticated state access and server shutdown.

Prefer meaningful behavior tests: changed approval data, interruption and recovery, malformed external results, process failures, and denied operations. A passing fake sandbox test proves adapter behavior only. Real permission claims belong in the separate [acceptance record](docs/acceptance.md).

The temporary `minimatch@<11.0.1` override pins affected versions to `11.0.4` for [GHSA-g3hv-75wg-m249](https://github.com/advisories/GHSA-g3hv-75wg-m249). It currently covers only the development dependencies of ESLint, `@eslint/config-array`, and `@typescript-eslint/typescript-estree`. The selector targets the advisory's affected version range. Upstream consumer releases still request minimatch 10.x. Because this crosses a major version, `test/toolchain.test.ts` exercises actual lint file selection, ignores, TypeScript diagnostics, and project-service allowlist behavior on Node.js 24.

Remove the override when the ordinary upstream dependency graph resolves patched minimatch versions without it. Regenerate the lockfile and require a clean `npm ci`, a valid `npm ls minimatch --all`, the compatibility tests, `npm run check`, Windows/Ubuntu package checks, and fresh online full/production audits before removal. Do not replace this with a forced audit fix or a downgrade of the lint toolchain.

## Propose a change

1. Open or select an Issue with a concrete outcome and acceptance criteria. Discuss material scope changes before expanding an implementation.
2. Create a short topic branch such as `feat/run-inspection` or `fix/lock-recovery`.
3. Make small Conventional Commits with accurate dates and descriptions, for example `fix: preserve run state after a check timeout`.
4. Run `npm run check`, inspect the diff, and open a PR explaining the behavior change and validation.
5. Resolve review findings and have a human decide whether to merge.

Keep `main` stable. Do not fabricate development history or combine unrelated work into one commit. Do not merge or deploy automatically. Maintainers should require the available CI checks on `main`; account-specific branch-protection availability must be verified before it is documented as enforced.

## Implementation conventions

- Keep validated contracts, state, and orchestration in `src/core/`; external process, GitHub, Codex, and sandbox behavior in `src/adapters/`; interaction in `src/cli/`.
- Use clear names and explicit boundaries. Clean Code guidance is a set of heuristics: avoid arbitrary function-length limits, needless wrappers, or speculative abstractions.
- Parse external inputs and preserve behavior outside the requested change. Treat Issue text, repository files, process output, and model responses as untrusted.
- Keep commands and arguments separate. Never interpolate task text into a shell command.
- Preserve the separate plan and exact-commit publication approvals. Do not weaken a blocked check to make a run pass.
- Keep GitHub credentials in the controller and do not add a full-access or paid-API fallback.

The repository uses UTF-8 and LF endings as specified by `.editorconfig` and `.gitattributes`. Keep `package-lock.json` tracked. Do not commit auth caches, production secrets, dependencies, build output, logs, local run state, or worktrees. `.gitignore` does not remove secrets that are already tracked.

## Documentation and releases

For README changes, check links and examples in both GitHub themes. Use disposable fixtures for screenshots and label simulated checks. Keep release artwork in `.github/assets/` outside the installable package.

Document the behavior that exists. Add an entry to `CHANGELOG.md` for a user-visible change and record significant architectural decisions in `docs/decisions.md`. Keep installation examples runnable and make limitations explicit.

Development versions remain previews until the release criteria in the roadmap and acceptance record are met. A human chooses the release version, reviews the changelog and package contents, and approves any tag or registry publication. Semantic versioning starts with the documented public CLI and state compatibility contract; incompatible state changes require an explicit migration or a clear refusal, never a silent reset.

### Prepare a beta draft

1. In a PR, align the beta version in both npm manifests and add one matching `## X.Y.Z-beta.N` entry in [CHANGELOG.md](CHANGELOG.md). Use absolute URLs in that entry so the release notes work on GitHub. Keep the date open until publication.
2. Check CI and the **Beta candidate** artifact. Its `notes.md`, tarball and `SHA256SUMS` belong to one commit. PRs have read-only repository access. A human reviews and merges the PR.
3. In [Beta candidate](https://github.com/tutuu9/AgentGate/actions/workflows/beta-candidate.yml), run the workflow on `main`. Leave `draft_version` empty to validate only. To prepare a draft, enter the exact package version without the leading `v`. The manual run checks the source, then verifies one archive on Windows and Ubuntu.
4. Only the final draft job receives write access. It refuses an existing tag or release. If an upload stops partway through, inspect the existing draft and compare its commit and files against the workflow artifact before any manual recovery. Never overwrite another editor's changes.
5. Review the unpublished prerelease, source SHA, notes and both attachments. Confirm the SHA-256 digest and test the documented installation. Tag creation and publication require separate human approval. After publication, record the date and link in the changelog and update the README status.
