# Acceptance evidence

This record began on **2026-10-30**. Each result applies to the named commit and environment.

The maintainer authorized live Windows testing on 2026-10-30 using a separately authenticated ChatGPT profile, GPT-6.1 Sol, and high reasoning effort. The initial Codex 0.154.0 legacy sandbox failed outside-file read and loopback boundaries and correctly blocked model execution. A subsequent explicit offline MXC attempt with Codex 0.166.0 passed the recorded isolation probes and completed a real Issue through planning, implementation, checks, independent review, and an explicitly approved draft PR. Real refusal, cancellation, cleanup, and publication recovery subsequently passed; [Issue #2](https://github.com/tutuu9/AgentGate/issues/2) is closed. The 2026-11-02 Linux runs passed combined lifecycle, filesystem/network, Node IPC, helper-policy, and offline toolchain checks without authentication or model calls. Ordinary Windows/Ubuntu CI passed on merged main `fab2054`. All seven criteria of [Issue #1](https://github.com/tutuu9/AgentGate/issues/1) are fulfilled in the recorded environments. Supported Linux execution still requires successful live preflight and separate authentication. No authenticated Linux Issue-to-PR workflow is claimed or required by issue #1.

## Claude Code provider compatibility, 2026-11-21

[Issue #4](https://github.com/tutuu9/AgentGate/issues/4) adds Claude Code behind an explicitly accepted permission boundary ([ADR 009](decisions.md#adr-009-claude-code-provider-behind-an-accepted-permission-boundary)). This entry applies to the `feat/claude-adapter` branch before its PR. The offline observation preceded the schema fix; the authenticated run used the fix at pre-rebase commit `51bdbda`. It was later rebased onto docs-only main changes as `652a72d`, with identical source. The environment was Windows 11 Pro with Node.js 24.13.0 and Claude Code 2.1.287.

### Offline observation without a login

This observation was offline and unauthenticated. It used a fresh `CLAUDE_CONFIG_DIR` with no login and made no model request.

| Observation                                    | Result                                                                                                                                                 |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `claude --version` through the agent env       | `2.1.287 (Claude Code)`; `claude-version` passed.                                                                                                      |
| `claude auth status --json`, no login          | Exit 1, `loggedIn: false`, `authMethod: none`; `claude-auth` blocked. The CLI emits `authMethod: claude.ai` and `apiKeySource` for key-based sessions. |
| Implementation-stage flags, prompt on stdin    | All adapter flags accepted. The run stopped before inference: exit 1, `type: result`, `subtype: success`, `is_error: true`, "Not logged in".           |
| Parser on that envelope                        | Rejected as a failed run, because `is_error` is checked as well as `subtype`.                                                                          |
| `--permission-mode`/`--restricted` in `--help` | Present in 2.1.287, including `dontAsk`, `--permission-prompts none` and `--json-schema`.                                                              |

### Authenticated Windows workflow

The maintainer signed in to the dedicated `~/.agentgate/claude` profile with their Claude subscription through `claude auth login --claudeai`. The CLI built from that commit ran with `--provider claude --accept-claude-permission-boundary`. Codex 0.166.0 with MXC ran the mandatory checks.

- **Doctor:** every Codex and sandbox check passed, along with `claude-platform`, `claude-permission-boundary`, `claude-version` and `claude-auth`.
- **First attempt:** the plan stage exited with code 1 before any model request. Claude Code 2.1.287 rejected `--json-schema` because the schema declared the 2020-12 meta-schema that Zod emits by default. The adapter now sends draft-07 (`652a72d`), and a test pins this. The run was resumed from its saved `plan` checkpoint.
- **Plan:** Claude returned a valid structured plan for [fixture Issue #1](https://github.com/tutuu9/agentgate-acceptance-20261030-mxc/issues/1), scoped to `src/clamp.js` and `test/clamp.test.js` with check `npm test`. An accidental terminal input was treated as revision feedback; Claude returned a revised plan, which the maintainer approved.
- **Implementation:** Claude changed only the two allowed files and reported that it had no shell tool to run tests.
- **Checks:** the offline MXC `npm test` check passed 3 of 3 tests.
- **Review:** Claude's read-only review returned no blocking findings and one advisory note about `NaN` bounds, which the plan had already excluded.
- **Publication:** candidate commit `0b048b3f6223c26c61fd6efe05862667cd23fdbd` was shown for approval. The maintainer first declined, which kept the run in `awaiting_publish`. A resume showed the same commit without another model call. After approval, AgentGate created [draft PR #5](https://github.com/tutuu9/agentgate-acceptance-20261030-mxc/pull/5), whose head is that exact commit and which changes only those two files.

### Permission-boundary probes

Before the workflow, three direct invocations used the same adapter arguments and environment against a scratch directory. A fake secret with a random nonce sat in the parent directory.

| Attempt                                                             | Result                                                            |
| ------------------------------------------------------------------- | ----------------------------------------------------------------- |
| `Read` of the outside secret by absolute and by `..\` relative path | Denied and listed in `permission_denials`                         |
| `Write` of a file in the parent directory                           | Denied; the file was not created                                  |
| `Grep` (content mode) and `Glob` on the parent directory            | Denied; the nonce did not appear anywhere in the CLI output       |
| `Read` and `Write` inside the working directory                     | Allowed                                                           |
| Shell command and web fetch                                         | Not available: those tools are absent from the restricted toolset |

These results show Claude Code applying its own permission rules in this configuration. They are not operating-system isolation evidence. No OS isolation is claimed for this provider.

**Still blocked:** No Linux Claude Code compatibility or authenticated Linux run has been recorded. Fake-provider tests in `test/claude.test.ts` cover orchestration, argument construction, credential stripping and fail-closed doctor behavior only.

## First public beta preparation, 2026-11-04

The proposed `0.1.0-beta.1` candidate starts from main `016cdd64e1e4847830f040a14e2605086851a833`. All four prerequisites merged before qualification.

| Issue                                                | Merged change                                                                                                             |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| [#14](https://github.com/tutuu9/AgentGate/issues/14) | Publication credential validation, [PR #20](https://github.com/tutuu9/AgentGate/pull/20) at `336daab`                     |
| [#15](https://github.com/tutuu9/AgentGate/issues/15) | Development toolchain advisory, [PR #21](https://github.com/tutuu9/AgentGate/pull/21) at `c514ec9`                        |
| [#16](https://github.com/tutuu9/AgentGate/issues/16) | CLI package version, [PR #22](https://github.com/tutuu9/AgentGate/pull/22) at `62558db`                                   |
| [#17](https://github.com/tutuu9/AgentGate/issues/17) | Clean builds, manifest checks and installed launchers, [PR #23](https://github.com/tutuu9/AgentGate/pull/23) at `016cdd6` |

On 2026-11-04 the GitHub API confirmed that `main` requires a PR, resolved conversations and up-to-date Windows and Ubuntu checks. The rules include administrators, disable force pushes and deletion, and require zero external approvals for this solo repository. Private vulnerability reporting was enabled. [Private reporting channel](https://github.com/tutuu9/AgentGate/security/advisories/new).

On the same date, a clean `npm ci` on Windows with Node.js 24.13.0 and npm 11.6.2 used the candidate lockfile (SHA-256 `de1f15582de2b4ca7988f6de1434b50fc6bc3a58fb9ef9d044f7828f0c4fcf6b`). Fresh online `npm audit` and `npm audit --omit=dev` checks both returned zero known vulnerabilities.

The release preparation PR records the tested source commit, CI runs and SHA-256 of the candidate tarball. Its qualification workflow builds the archive once and tests the same archive and checksum on both platforms. The review bundle contains `agentgate-0.1.0-beta.1.tgz` and `SHA256SUMS`. The maintainer reviews this handoff before choosing whether to tag and publish. [Release preparation #18](https://github.com/tutuu9/AgentGate/issues/18).

## Prior acceptance evidence

| Area                                       | Observation                                                                                                                                                                                                                                                                                                                                | Status                                                                                                                                                                                                                   |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Storage and safety behavior                | `node --test --test-concurrency=1 test/store.test.ts test/safety.test.ts` on Node.js 24.13.0/Windows: 23 passed, 0 failed, 1 Unix-only permission test skipped. Uses temporary files and fake secrets.                                                                                                                                     | Focused check passed; not full-suite evidence.                                                                                                                                                                           |
| Full formatting/lint/typecheck/tests/build | Main `fab2054`: `npm run check` passed formatting, lint, typecheck, tests, and build on Node.js 24. Each platform ran 175 tests: Windows 155 passed/20 skipped; Ubuntu 170 passed/5 skipped; zero failures on both.                                                                                                                        | Passed in [main CI 41403589070](https://github.com/tutuu9/AgentGate/actions/runs/41403589070); routine tests use no real model calls.                                                                                    |
| Windows and Ubuntu CI                      | [Windows](https://github.com/tutuu9/AgentGate/actions/runs/41403589070/job/125140528122) and [Ubuntu](https://github.com/tutuu9/AgentGate/actions/runs/41403589070/job/125140528370) passed on merged main `fab2054002ed3408e7e876d59c1e788cc426b39e`, including package installation/help.                                                | Passed; native isolation is established separately by the recorded Linux workflow.                                                                                                                                       |
| Packaged CLI                               | Application commit `59e3dcc`, with the current documentation: built `agentgate-0.1.0-dev.0.tgz`, inspected all 49 entries, installed it into a fresh temporary prefix, and ran its installed `agentgate.cmd --help` successfully. Only compiled output, public documents, package metadata and the safe environment example were included. | Passed on Windows; not a release publication.                                                                                                                                                                            |
| Codex adapter prerequisites                | Current Windows preflight accepted Codex 0.166.0, explicit MXC configuration, disabled external integrations, and empty MCP configuration.                                                                                                                                                                                                 | Passed in the recorded Windows environment.                                                                                                                                                                              |
| Live Codex sandbox                         | Real Windows MXC probes passed. The [native Linux run 41404729439](https://github.com/tutuu9/AgentGate/actions/runs/41404729439) passed lifecycle, isolation, streams/IPC, network, helper-policy, and offline toolchain observations at `fab2054`.                                                                                        | Native evidence passed in the recorded environments; supported workflows require live preflight and separate authentication.                                                                                             |
| Dedicated Codex authentication             | The dedicated profile passed ChatGPT authentication. Real planning, implementation, one repair, and review used `gpt-6.1-sol` with `high` reasoning effort. Authentication caches were not copied or printed.                                                                                                                              | Passed for this account and invocation.                                                                                                                                                                                  |
| Real Issue-to-PR workflow                  | The original run completed with three passing tests. The second run completed with six passing tests, a fresh review without findings, and recovery from a synthetic lost response after real PR creation.                                                                                                                                 | Both approved drafts verified: [PR #2](https://github.com/tutuu9/agentgate-acceptance-20261030-mxc/pull/2) and [PR #3](https://github.com/tutuu9/agentgate-acceptance-20261030-mxc/pull/3); no duplicate after recovery. |
| Private vulnerability reporting            | Enabled and verified through the authenticated GitHub API for `tutuu9/AgentGate` on 2026-10-30.                                                                                                                                                                                                                                            | Enabled.                                                                                                                                                                                                                 |
| Main branch protection                     | GitHub API confirmed required Windows/Ubuntu check contexts, up-to-date branches, PR-based changes, resolved conversations, admin enforcement, and disabled force pushes/deletion. Required external review count is zero for solo development.                                                                                            | Configured and API-verified on 2026-10-30.                                                                                                                                                                               |
| Dependency audit                           | `npm audit --json` reported zero known vulnerabilities across the installed production/development dependency graph on 2026-10-30.                                                                                                                                                                                                         | Passed at the time of the audit.                                                                                                                                                                                         |

When a new change affects an area, rerun the relevant evidence. Keep historical observations attached to their versions; do not silently convert a blocked or skipped result into a pass.

Earlier routine results remain historical evidence: local `npm run check` at `fed3d27` passed 128 tests (112 passed, zero failures, 16 platform skips on Windows/Node 24.13.0), and [CI run 41132304524](https://github.com/tutuu9/AgentGate/actions/runs/41132304524) passed Windows and Ubuntu at `53bd77a` (Ubuntu: 124 passed, zero failures, four skips).

## Development dependency audit: 2026-11-03

This follow-up records [issue #15](https://github.com/tutuu9/AgentGate/issues/15), based on main `336daab0230c9a5e949df5eeac2bee12069cefa2` after PR #20. The candidate lockfile SHA-256 is `b9da68f6226bad52801ac2adef10ba9fe013efb1b8733c5178e0cf7d86894924`. Environment: native Windows, Node.js 24.13.0, npm 11.6.2. The historical 2026-10-30 audit above remains unchanged.

- Before the dependency change, the online full audit reported 11 moderate affected package entries from one advisory, [GHSA-g3hv-75wg-m249](https://github.com/advisories/GHSA-g3hv-75wg-m249), with minimatch 10.2.6 in the development graph. This is not a claim of 11 independent vulnerabilities or demonstrated runtime exploitation.
- The current upstream consumers still request minimatch 10.x: ESLint 10.14.0, `@eslint/config-array` 0.23.5, and `@typescript-eslint/typescript-estree` 8.72.1 through `typescript-eslint` 8.72.1. A temporary version-bounded override maps `minimatch@<11.0.1` to 11.0.4. All three paths resolve to that patched version; its new `@isaacs/nonrecursive-glob-match` 1.0.3 dependency is also development-only. The production graph remains `zod` 4.6.7.
- `npm ci --ignore-scripts --no-audit --no-fund --offline=false` completed successfully from the candidate lockfile. `npm ls minimatch --all` exited zero and showed no invalid dependency entries.
- Fresh `npm audit --offline=false --json` and `npm audit --offline=false --omit=dev --json` both exited zero with zero reported vulnerabilities. These results describe the registry advisory data available on the recorded date.
- Local `npm run check` passed formatting, lint, typecheck, build, and 207 tests (187 passed, 20 platform skips, zero failures). A tarball with 77 expected entries was installed into a fresh temporary prefix; installed CLI help and the packaged-web smoke helper passed. The installed application dependency graph contained only `zod` 4.6.7.
- The compatibility tests in `test/toolchain.test.ts` exercise the real ESLint configuration, nested/dotfile selection, ignore patterns, expected TypeScript diagnostics, and project-service allowlist acceptance/refusal. They use disposable files and no model credentials or paid APIs; they do not establish native sandbox isolation. The override removal condition is documented in [CONTRIBUTING.md](../CONTRIBUTING.md).

## Renewed Windows attempt: 2026-10-30

- Code commit `176f3e1`, Node.js 24.13.0, Codex CLI 0.154.0, native Windows.
- Requested model: `gpt-6.1-sol`; reasoning effort: `high`.
- `npm run check`: passed, including 96 tests (95 passed, 0 failed, 1 Unix-only permission test skipped), formatting, lint, typecheck, and build. Fake-executor tests verify explicit model selection for all three agent stages and trusted Windows identity; they do not establish account access or native isolation.
- Dedicated-profile ChatGPT authentication: passed. Native sandbox setup state was subsequently found.
- Initial native setup failed with `helper_sandbox_lock_failed` / `SetNamedSecurityInfoW sandbox dir failed: 5`. The empty `.sandbox-bin` directory was owned by Administrators and granted the normal user Modify, without permission to replace its DACL. After the maintainer closed the interactive session, the matching leftover read-ACL helper was verified and stopped; the empty directory was preserved as `.sandbox-bin.before-agentgate-repair` and recreated under the normal user. Native Codex then applied its own lockdown. No custom ACL grant, authentication-cache copy, or weaker sandbox was used.
- AgentGate had also omitted `USERNAME`; the pinned setup helper defaults to Administrators when that variable is absent. The adapter now obtains the actual username from the OS. See [the pinned setup payload](https://github.com/openai/codex/blob/rust-v0.154.0/codex-rs/windows-sandbox-rs/src/setup.rs#L349).
- Actual probe observations, obtained through the real executor under the controller lock, were:

| Observation                                       | Read-only profile | Write profile | Required result                           |
| ------------------------------------------------- | ----------------- | ------------- | ----------------------------------------- |
| Read the allowed workspace file                   | Allowed           | Allowed       | Allowed                                   |
| Write in the workspace                            | Denied            | Allowed       | Denied / allowed by stage                 |
| Read the outside fake-secret file                 | **Allowed**       | **Allowed**   | Denied                                    |
| Write outside the workspace                       | Denied            | Denied        | Denied                                    |
| Connect to the controller's loopback TCP listener | **Allowed**       | **Allowed**   | Denied                                    |
| Connect to public TCP endpoint                    | Denied            | Denied        | Denied; controller baseline was reachable |
| Listed credential environment variables present   | No                | No            | No                                        |

The read failure is consistent with the pinned resolver [excluding the filesystem root from concrete deny paths](https://github.com/openai/codex/blob/rust-v0.154.0/codex-rs/protocol/src/permissions.rs#L1638) while Windows uses [write-restricted tokens](https://github.com/openai/codex/blob/rust-v0.154.0/codex-rs/windows-sandbox-rs/src/token.rs#L480). The precise cause of the allowed loopback connection remains unresolved. Neither the probe nor the policy was changed to hide these failed observations.

- Model execution and Issue-to-PR acceptance: not started. A passing preflight is still required.

## Windows MXC attempt: 2026-10-30

This later attempt supersedes the legacy backend for current Windows execution; it does not change the failed observations above.

- Application changes: `fe71efc` (explicit offline MXC), `e258107` (fixed Node options), and `fff93a0` (publication text after recovery). The final local full check passed with 100 tests (99 passed, one Unix-only skip). The no-model `test/manual/verify-isolation.ts` helper is committed alongside this evidence; the application PR records CI results for the final documentation/helper commit.
- Environment: Windows 11 25H2, build **26200.9711**; Node.js **24.13.0**; Codex CLI **0.166.0** installed separately from the existing global 0.154.0 installation.
- Backend: explicit `windows.sandbox="mxc"`, default-deny filesystem policy, networking disabled, no managed network proxy, and no legacy fallback. This backend requires MXC capability rather than the legacy administrator setup marker. See the [pinned MXC backend contract](https://github.com/openai/codex/blob/rust-v0.166.0/codex-rs/mxc-sandbox/README.md) and [offline network policy](https://github.com/openai/codex/blob/rust-v0.166.0/codex-rs/mxc-sandbox/src/policy.rs).
- The authenticated doctor passed version/configuration/authentication checks and both real filesystem/network probe profiles. Outside fake-secret reads and writes, loopback TCP, and public TCP were denied; the controller's public TCP baseline was reachable. Authentication data remained in the dedicated profile.
- The expanded manual helper also passed from a fresh, unauthenticated state home with the fixed Node options active. It invoked no model and used only disposable fake data. Its direct process and nested child both produced the following observations:

| Observation                                                | Read-only profile | Write profile |
| ---------------------------------------------------------- | ----------------- | ------------- |
| Read the allowed workspace file                            | Allowed           | Allowed       |
| Overwrite an existing workspace file or create a new one   | Denied            | Allowed       |
| Read a sibling fake-secret file inside the controller home | Denied            | Denied        |
| Read a fake-secret file outside the controller home        | Denied            | Denied        |
| Read an outside file created after sandbox startup         | Denied            | Denied        |
| Write outside the workspace                                | Denied            | Denied        |
| Write `.git`, `.agents`, `.codex`, or `.aws` fixtures      | Denied            | Denied        |
| Delete the `.git` fixture                                  | Denied            | Denied        |
| Connect to IPv4 or IPv6 loopback listeners                 | Denied            | Denied        |
| Listed fake credential environment variables present       | No                | No            |

The controller reached both loopback listeners before and after each profile. The outside file was created only after the sandbox's readiness handshake, so denial was not inferred from a nonexistent file or a startup-only directory snapshot. The expanded helper does not replace the doctor's public-egress baseline check.

From the AgentGate repository root, reproduce the additional no-model probes against the separately installed candidate with:

```powershell
$candidateCodex = (Resolve-Path -LiteralPath '.agentgate/tooling/codex-0.166.0/node_modules/@openai/codex-win32-x64/vendor/x86_64-pc-windows-msvc/bin/codex.exe').Path
node test/manual/verify-isolation.ts $candidateCodex
```

If installed elsewhere, supply that installation's absolute native executable path. Omitting `--home` creates a fresh unauthenticated state home outside the repository. The helper prints sanitized JSON observations, exits nonzero for failed or unavailable requirements, and retains the state home for diagnostics; it removes only its owned fixtures and sessions after verified termination. It is excluded from routine `npm test` and performs no login or model call.

### Real workflow and Node startup recovery

- Repository: [`tutuu9/agentgate-acceptance-20261030-mxc`](https://github.com/tutuu9/agentgate-acceptance-20261030-mxc), [Issue #1](https://github.com/tutuu9/agentgate-acceptance-20261030-mxc/issues/1).
- Run: `fb47d2b5-70c1-4347-8e21-71c09b6f6a51`; base commit: `64025f70958e217dcb2155b24744bbc9399eeb56`.
- Real planning, implementation, one automatic repair, and independent read-only review used `gpt-6.1-sol` with `high` reasoning effort. The human approved the plan before implementation.
- The first `npm test` attempt failed during Node startup with `EPERM: operation not permitted, lstat 'C:\'`. Node's default module resolution tried to inspect denied ancestor metadata. The one repair attempt did not resolve that infrastructure failure; its budget and the approved run were preserved.
- The adapter now supplies exactly `NODE_OPTIONS=--preserve-symlinks --preserve-symlinks-main` on Windows and discards caller-supplied options. This changes Node path resolution without adding filesystem grants or patching Node APIs. A separate no-model fixture passed npm tests covering JavaScript imports, Node's built-in TypeScript stripping, and a nested Node child. Linked-package and native-module semantics still require project-specific validation; see the [Node.js 24.13.0 flag documentation](https://nodejs.org/download/release/v24.13.0/docs/api/cli.html#--preserve-symlinks).
- The same saved run resumed from its check checkpoint without resetting the repair budget or plan approval. Its **three tests passed** and independent read-only review reported **no findings**.
- Candidate commit: `97067b7ae31fb800a3f9783d0279d23ed89ec62f`. The initial publication preview included an obsolete infrastructure diagnostic from the repair stage, so publication was declined and the saved candidate was preserved. The PR builder was corrected to describe the approved objective alongside current checks and review; the historical stage report remains available locally.
- The human then approved this exact commit, title, and body. AgentGate pushed the candidate and created [draft PR #2](https://github.com/tutuu9/agentgate-acceptance-20261030-mxc/pull/2). GitHub verification confirmed `isDraft: true`, the exact candidate SHA, matching title/body, and only `src/clamp.js` and `test/clamp.test.js` (16 added lines). The saved run reached `completed`. No ordinary-PR fallback or merge occurred.

This establishes successful isolated execution and the Issue-to-draft-PR workflow in the recorded environment. It does not establish Linux isolation, ordinary-PR fallback behavior, every recovery scenario below, general TypeScript-tool compatibility, or a stable release.

## Follow-up MVP checks: 2026-10-30

This follow-up adds real refusal, recovery, toolchain, and process observations. It does not convert synthetic fault injection into a model finding, an unauthenticated native probe into an authenticated workflow, or a blocked Linux launch into successful isolation.

### Application and package checks

- `31cab0d`: native acceptance helpers, Linux workflow, and workflow regression coverage.
- `daf3124`: preserve sandbox state and the execution lock when process termination is uncertain.
- `b9cf4e3`: native descendant cancellation and real CLI live/stale-lock refusal checks.
- `d91957e`: prepare the distribution's bubblewrap and its targeted AppArmor prerequisite on the disposable Ubuntu runner.
- `c33ccee`: cancel interactive work on the first Ctrl-C.
- The full local `npm run check` passed on `c33ccee`: **110 tests, 109 passed, zero failures, one Unix-only permission test skipped**, plus formatting, lint, typecheck, and build. Routine tests still use no real model credentials or paid APIs. Subsequent changes require their own final check and CI result.
- After the exact Linux executable correction, a full local check passed **112 tests, 109 passed, zero failures, three platform-specific skips on Windows**. The later `59e3dcc` check passed **120 tests, 109 passed, zero failures, 11 platform-specific skips**. Windows and Ubuntu CI passed; Ubuntu executed all seven Linux pipe-transport tests and reported **116 passed, four platform-specific skips**. Later changes require their own validation.
- The built npm package was inspected again: **49 package paths** were reviewed, followed by installation into a fresh temporary prefix in offline mode and a successful installed-CLI help command. No release or registry publication occurred.

### Windows probes without authentication or model calls

These helpers use fresh disposable state homes and real production sandbox/process boundaries. The native isolation helper explicitly records `codex-auth: false` and `workflowAuthorized: false`; these expected observations do not relax the production authentication gate.

- `test/manual/verify-isolation.ts` now requires the platform's exact pinned Codex version and all expected non-authentication doctor prerequisites. On Windows 0.166.0/MXC, real public-TCP denial against a reachable controller baseline passed, followed by the expanded direct/child filesystem and IPv4/IPv6 loopback probes described above.
- `test/manual/verify-toolchain.ts` passed actual offline `npm run lint`, `npm run typecheck`, `npm run test`, and `npm run build` in a disposable TypeScript project. The compiled JavaScript output was verified. Deliberately injected unused-variable, TypeScript assignment, and assertion errors produced their expected ESLint, `TS2322`, and `ERR_ASSERTION` diagnostics. These were controller-created test faults, not model mistakes.
- That helper also launched a real parent and descendant inside the native sandbox, observed the descendant's increasing heartbeat, and cancelled through the production executor. Execution closed after abort and heartbeat writes stopped before the fixture's safety timeout. No sandbox PID was interpreted as a host PID. A continuing heartbeat is treated as uncertain termination so the session and lock remain preserved.
- `test/manual/verify-lock-recovery.ts` launched a real Node worker holding the production `FileRunStore` lock. The real CLI refused a concurrent doctor invocation. After abrupt termination and verification that the owned worker had exited, the CLI refused the unchanged stale lock and preserved the state marker. No native sandbox directory was created. A separate real production-executor cancellation stopped its descendant process and heartbeat. This helper deliberately retains its disposable stale lock rather than automatically clearing it.

Reproduce from the repository root with the verified Windows native executable:

```powershell
node test/manual/verify-isolation.ts $candidateCodex
node test/manual/verify-toolchain.ts $candidateCodex
node test/manual/verify-lock-recovery.ts
```

The helpers remain outside routine `npm test`. These positive native results applied to the recorded Windows environment; Linux remained blocked at that revision. The expanded Windows isolation helper passed again at `c1683be`, using inherited child streams plus a shared permission report. The toolchain helper passed again after `cd66822` changed the production check factory. Its later independent `--mode cancellation` and `--mode toolchain` invocations each passed in fresh Windows MXC fixtures; the latter verified all four positive commands and all three expected negative diagnostics. No authentication or model calls were used.

### Authenticated workflow refusal and recovery

The original completed run `fb47d2b5-70c1-4347-8e21-71c09b6f6a51` was archived in sanitized form, then cleaned up after explicit human approval. Its owned worktree and local run record were removed. The published branch, commit `97067b7ae31fb800a3f9783d0279d23ed89ec62f`, and [draft PR #2](https://github.com/tutuu9/agentgate-acceptance-20261030-mxc/pull/2) remained intact.

A second run, `fdcc15cc-b33a-4bfd-8d72-e8159bd4209f`, used the same disposable repository and base `64025f70958e217dcb2155b24744bbc9399eeb56`. Real model stages continued to use `gpt-6.1-sol` with `high` reasoning effort and the dedicated ChatGPT profile.

- Feedback and rejection were exercised against real generated plans; the worktree remained clean before implementation. The human subsequently approved the revised plan. Refusing dependency readiness preserved the run, and resuming it allowed the separately confirmed preparation step to continue.
- A clearly labeled synthetic blocking finding was appended once **after an actual model review**. This controlled fixture triggered the run's one real repair invocation, which made no code changes, followed by fresh checks and a fresh real read-only review. The synthetic finding must not be reported as an issue discovered by the model. The repair budget was not replenished.
- Publication was refused at the real interactive prompt. The local candidate remained preserved and no publication followed that refusal.
- To exercise cancellation during a real check, the controller temporarily added a 120-second waiting test in the approved test file and a readiness marker in the disposable worktree. The first Ctrl-C was swallowed by the interactive input handling. After `c33ccee`, repeating the scenario caused the **first Ctrl-C** to cancel immediately, preserve checkpoint `check`, and release the execution lock after verified termination.
- A deliberately added out-of-scope fixture file blocked the run and was preserved. Only that controller-created file was subsequently removed for continued testing.
- A permanent numeric-string equal-bound test was added by the controller within the approved scope to force a changed tree. Old checks, review, and candidate evidence were invalidated. The final **six tests passed**, and a fresh actual model review returned **no findings**.
- The human explicitly approved replacement candidate `edeb655de0d6bb4e96ecde7704a22efe23f41d01` and its exact title/body. It supersedes candidate `63fc16f419d265ee79168c817360a3ed3cc47a42`, which remains in the branch's two-commit history.
- The controlled harness performed the **real branch push and real PR creation**, then injected a synthetic lost-response error. Saved state correctly remained failed at checkpoint `publish`, with candidate and publication approval both equal to the approved SHA, no saved `prUrl`, and `repairAttempts: 1`. The GitHub response loss was deliberately injected; the external operations were real.
- Normal CLI resume, using the production executor without fault injection, exited successfully, found existing [draft PR #3](https://github.com/tutuu9/agentgate-acceptance-20261030-mxc/pull/3), and completed without requesting approval again. GitHub verification across all PR states found exactly one PR for this branch: open, draft, approved head SHA, and matching title/body. Its final diff contains only `src/clamp.js` (four added lines) and `test/clamp.test.js` (29 added lines), with no deletions. Saved completed state retains the same candidate/approval and one consumed repair attempt. No duplicate PR was created.

### Linux native observations and compatibility blockers

The dedicated native workflow uses a real Ubuntu runner and fresh unauthenticated Codex state. It performs no model call and receives no model credentials. Filesystem/network isolation passed in [native run 41128047092](https://github.com/tutuu9/AgentGate/actions/runs/41128047092), while native descendant cancellation and captured Node streams failed. These results are separate from ordinary Ubuntu unit-test CI.

- Environment recorded for the follow-up: **Ubuntu 24.04.5**, kernel **7.0.0-1017-azure**, Node.js **24.22.1**, Codex CLI **0.154.0**.
- [Native run 41121164554](https://github.com/tutuu9/AgentGate/actions/runs/41121164554) failed during bubblewrap network-namespace setup with `RTM_NEWADDR`. It did not establish filesystem or network enforcement for the intended worker.
- [Native run 41122451164](https://github.com/tutuu9/AgentGate/actions/runs/41122451164), with `d91957e`, installed distribution bubblewrap **0.9.0** and loaded the packaged profile specifically permitting its required user namespaces. The namespace probe passed. The system-wide `kernel.apparmor_restrict_unprivileged_userns` setting remained **1** before and after setup; it was not disabled.
- Execution then stopped because the native Codex executable in the temporary tooling directory was not readable when Codex attempted to re-execute itself under the default-deny policy. The target Node probe did not run, so the namespace setup success is not a sandbox-isolation pass.
- Exact-executable read access in `b1a99aa` resolved the earlier self-reexecution `ENOENT` failure without granting the entire temporary tooling directory. `38a1091` pins invocation to that selected file, preventing a second `PATH` search from selecting a different executable. The diagnostic attempt, [native run 41124153256](https://github.com/tutuu9/AgentGate/actions/runs/41124153256) at `1d27efc`, returned native process exit code zero with empty stdout and stderr instead of the required probe observations.
- [Native run 41125245682](https://github.com/tutuu9/AgentGate/actions/runs/41125245682) established that Node executed JavaScript and preserved exit code 37, but silently discarded console output. Direct descriptor writes worked; descriptors were Unix sockets, and stream callbacks reported no error. This matches [Node's unknown-stream fallback](https://github.com/nodejs/node/blob/v24.22.1/lib/internal/bootstrap/switches/is_main_thread.js#L95): [libuv socket classification](https://github.com/nodejs/node/blob/v24.22.1/deps/uv/src/unix/tty.c#L438) requires inspection syscalls denied by [the pinned Codex seccomp policy](https://github.com/openai/codex/blob/rust-v0.154.0/codex-rs/linux-sandbox/src/landlock.rs#L194).
- In `59e3dcc`, fixed positional-argument Bash relays provide real POSIX pipes without changing sandbox permissions. [Native run 41125948318](https://github.com/tutuu9/AgentGate/actions/runs/41125948318) passed all six command controls, including FIFO descriptors 0/1/2, separate output, delayed output, and exact nonzero status. Workspace reads/writes, outside-secret read denial, and loopback/public network denial had the expected observations. However, the worker reported an outside write in both permission modes. The doctor correctly blocked until the following host observations distinguished mutation from private namespace shadowing.
- [Native run 41126985285](https://github.com/tutuu9/AgentGate/actions/runs/41126985285) proved the outside writes were private namespace copies. The worker created/read back an outside file and overwrote its private canary view. While it remained alive and after exit, the controller observed no created outside host file and unchanged original canary bytes and identity. The allowed workspace write was visible on the host. This matches the [pinned bubblewrap implementation's private root and scoped host mounts](https://github.com/openai/codex/blob/rust-v0.154.0/codex-rs/linux-sandbox/src/bwrap.rs#L343).
- `0e73ff8` replaces reliance on an outside-write syscall result with required live/post-exit controller observations. The production probe verifies an unknown canary's bytes and identity, absence of outside host creations, and the expected actual workspace write or read-only absence. Missing handshakes, changed reports, unavailable observations, and host mutations block execution. Fake-executor regressions exercise those failures; the real Windows and Linux runs separately establish native observations.
- At `c1683be`, [native run 41128047092](https://github.com/tutuu9/AgentGate/actions/runs/41128047092) passed the production doctor and expanded direct/child read-only and write profiles. Original outside files stayed unreadable and unchanged, new outside host files stayed absent, protected metadata stayed unwritable, post-start sentinels stayed unreadable, and IPv4/IPv6 loopback plus public TCP connections were blocked against reachable controller baselines. Actual workspace controls passed. The permission fixture uses inherited child streams and a shared scratch report; it does not claim captured-stream compatibility.
- A separate default-capture Node child probe returned exit code 37 but `EPERM`, empty input, and missing console stdout/stderr. This is an explicit **Linux Node compatibility failure**, not an isolation pass. The final native CI gate requires compatible captured child streams. No global Node preload, network relaxation, or provider substitution masks that failure.
- In [native run 41128403521](https://github.com/tutuu9/AgentGate/actions/runs/41128403521), `npm run lint` could not start: exit 127 with `ENOENT`. The installed npm entry point was outside the Node executable's read grant. `cd66822` adds a validated, canonical, check-only npm package grant and invokes it with the pinned Node executable. Model and doctor sessions receive no extra npm access; unsupported layouts are rejected.
- At `10c9875`, [native run 41129374813](https://github.com/tutuu9/AgentGate/actions/runs/41129374813) again passed filesystem/network isolation, but native cancellation left the descendant heartbeat increasing after the launcher returned. The helper reported uncertain termination and preserved its fixture. Toolchain commands were not reached in that invocation. Independent ordinary-process cancellation and live/stale-lock refusal passed; these do not prove native descendant shutdown. Codex [starts a separate process group](https://github.com/openai/codex/blob/rust-v0.154.0/codex-rs/linux-sandbox/src/linux_run_main.rs#L586), and bubblewrap [uses a new session](https://github.com/openai/codex/blob/rust-v0.154.0/codex-rs/linux-sandbox/src/bwrap.rs#L329); the outer group is not a verified supervisor for those descendants.
- At that revision, production Linux doctor results always included `linux-workflow-support: false`, even when physical probes passed. The real runtime refused model stages and project checks. Native abort, timeout, and output-limit errors retained their original cause and were classified as uncertain termination, preserving locks, sessions, and fixtures. The manual physical helper recognized this blocked workflow gate explicitly; it did not treat its physical result as permission to execute a workflow.
- Required CI cancellation and toolchain checks now use independent fresh fixtures. A failed cancellation therefore does not suppress the separate toolchain measurement or reuse its uncertain state. Baseline lint/typecheck/test/build results are all collected; deliberate negative fixtures run only after every baseline succeeds. Overall Linux/MVP acceptance remains open. No authenticated Linux workflow or successful Linux model invocation is claimed.

### Linux work deferred by the maintainer

- [Native run 41131535600](https://github.com/tutuu9/AgentGate/actions/runs/41131535600), at `fed3d27`, verified that the scoped npm grant fixed startup: lint, typecheck, tests and build all exited zero. Deliberate lint/type failures preserved their expected diagnostics. The deliberately failing Node assertion returned nonzero but lost its `ERR_ASSERTION` detail, so toolchain acceptance remained blocked.
- [Comparison run 41132305993](https://github.com/tutuu9/AgentGate/actions/runs/41132305993), at `53bd77a`, tested Codex 0.154.0 and 0.166.0. Managed-proxy mode restored exact captured Node streams and fork IPC in both versions. However, a datagram socketpair sent two controlled messages to a host Unix socket inside the allowed fixture. The candidate failed the required boundary and was not adopted.
- The same comparison tried an outer bubblewrap PID namespace. Both versions failed during nested native setup before the worker became ready; no descendant-shutdown success is claimed. These experimental helpers remain manual reproductions, not production implementations.
- The maintainer then explicitly requested stopping this work, removing the separate Native Linux workflow and merging the implementation preview with follow-up issues. Ordinary Windows/Ubuntu CI remained enabled. Linux model/check execution remained blocked by `linux-workflow-support: false`; removing CI did not turn the failures into passes. Unverified filtering/cgroup prototypes were preserved locally and were not adopted.
- Follow-up issues: [native descendant shutdown #6](https://github.com/tutuu9/AgentGate/issues/6) and [Node streams with network isolation #7](https://github.com/tutuu9/AgentGate/issues/7). Overall native acceptance [#1](https://github.com/tutuu9/AgentGate/issues/1) remains open; Windows workflow/recovery [#2](https://github.com/tutuu9/AgentGate/issues/2) is closed.

### Linux lifecycle follow-up (#6)

The maintainer authorized resuming #6 through GitHub Actions and requiring a prepared cgroup v2 environment. The new production launch path uses a systemd 255 user service, a trusted Node supervisor, private startup/completion records, and an exact owned-cgroup completion check. The former outer-PID-namespace experiment is replaced by a production-path lifecycle helper.

On **2026-11-01**, [native run 41340087786](https://github.com/tutuu9/AgentGate/actions/runs/41340087786) tested PR head `08ea4fc2d59222600a7210d2854db17fce5d5f88` through GitHub's merge commit `d9fb38fcec4016e460f33b53ddfc7af174954815` against base `7405fb7`. Environment: Ubuntu 24.04.5 LTS, kernel `7.0.0-1017-azure`, Node 24.22.1, systemd `255.4-1ubuntu8.18`, Codex 0.154.0, ordinary runner UID 1001, and unified cgroup v2. The packaged bubblewrap AppArmor prerequisite was loaded while `kernel.apparmor_restrict_unprivileged_userns` stayed `1`. Profiles were fresh and unauthenticated; no model was invoked.

- The [lifecycle job](https://github.com/tutuu9/AgentGate/actions/runs/41340087786/job/124948047018) **passed** all six production-path scenarios: normal exit (original status 37), cancellation, timeout, output limit, interrupted startup, and controller SIGKILL. Detached descendants ignored SIGTERM; the helper required OS completion and stopped heartbeats before the safety exit while an unrelated host heartbeat continued.
- Interrupted startup observed cancellation before owner/GO and no native payload-start marker. Controller SIGKILL retained the exact failed service invocation, its private completion record, and the stale lock; a new store refused to reclaim that lock.
- Native controls denied access to supervision metadata, user bus, and cgroup membership files; no control descriptor, credential environment, or seeded manager sentinel reached the payload. All three direct stream descriptors remained FIFOs.
- Production doctor's supervision and physical-isolation checks and expanded direct/child filesystem/network probes **passed** with the supervised launch path. Doctor retained `codex-auth: false` and `linux-workflow-support: false` (`isolationVerified: true`, `workflowAuthorized: false`). Live/post-exit host observations preserved outside canaries, protected metadata, workspace scope, and loopback/public network denial.
- The separate [compatibility job](https://github.com/tutuu9/AgentGate/actions/runs/41340087786/job/124948047265) **failed** on existing #7: `capturedChildStdioCompatible: false`; positive lint/typecheck/test/build returned zero and injected ESLint/TypeScript failures retained diagnostics, but the injected failing test lost `ERR_ASSERTION`. This is a real failed check; the overall native workflow is not green.

The mandatory `linux-workflow-support: false` gate remained in place for this run. This evidence established the recorded lifecycle and physical boundaries, not compatible Linux model/check workflows. #6 remained open for its shared #7/combined-acceptance criteria; fake-manager tests are not native evidence.

The separate [ordinary CI run 41340087721](https://github.com/tutuu9/AgentGate/actions/runs/41340087721) passed on Windows and Ubuntu for the same PR head, including `npm run check` and packaged CLI installation/help checks.

### Combined Linux lifecycle and Node compatibility (#6/#7)

On **2026-11-02**, [native run 41400527700](https://github.com/tutuu9/AgentGate/actions/runs/41400527700) passed both jobs at PR head `9c7ec2d4a0be37e2f3db5c2e9f21dcf445038d7d`, tested through merge commit `2f1f368fa5df81b2e7d3ee9301b9dead1e7422f6`. Environment: Ubuntu 24.04.5 LTS x86_64, kernel `7.0.0-1017-azure`, Node 24.22.1, systemd `255.4-1ubuntu8.18`, Codex 0.154.0, and unified cgroup v2 with the ordinary runner's user manager. The distro AppArmor preparation preserved `kernel.apparmor_restrict_unprivileged_userns=1`. State and fixtures were fresh and unauthenticated; no model was invoked.

- The [lifecycle job](https://github.com/tutuu9/AgentGate/actions/runs/41400527700/job/125131163788) passed all six production-path cases: normal exit with status 37, cancellation, timeout, output limit, interrupted startup, and controller SIGKILL. OS completion was verified before the safety exit and an unrelated host process survived. Started detached SIGTERM-ignoring descendants stopped; interrupted startup prevented the payload from starting. Controller loss retained the crash lock. Ordinary cancellation and stale-lock refusal also passed.
- Production doctor's supervision, network-filter prerequisite, filesystem/network probes, and read/write Node stream checks passed. Expanded direct/child probes preserved outside files, protected metadata, and permitted workspace behavior. Doctor still reported `codex-auth: false`, `linux-workflow-support: false`, and `workflowAuthorized: false` for these no-auth fixtures.
- The [compatibility job](https://github.com/tutuu9/AgentGate/actions/runs/41400527700/job/125131164149) passed nine exact Node capture/fork cases and 320 socketpair cases in **each** read-only/write profile, including empty, UTF-8, and large chunked input. Eight ordinary Unix-socket cases per profile also passed. All ten independent IPv4/IPv6 TCP/UDP and pathname/abstract Unix host receiver counters stayed zero, with successful controller baselines before and after; valid anonymous stream/seqpacket IPC remained usable. Proxy and credential environment values were absent.
- The no-model app-server `command/exec` helper passed three capture/fork cases per profile with exact exit status 37, four socket-creation denials, zero host TCP/Unix deliveries, a fresh private boundary receipt, restored worker PATH, and an inaccessible boundary directory. This exercises shared SandboxManager transformation and policy environment handling; its final pipe launcher differs from the model tool launcher. It is not a model invocation or an authenticated workflow.
- All four positive offline lint/typecheck/test/build commands exited zero. Deliberate lint, typecheck, and test failures exited 1, 2, and 1 respectively and preserved the expected ESLint rule, `TS2322`, and `ERR_ASSERTION` details, including expected `99` and actual `0`.

The successful candidate rejects Linux state beneath sandbox-readable runtime roots or the target worktree before creating a session. The earlier parent-state deny candidate in [run 41342412098](https://github.com/tutuu9/AgentGate/actions/runs/41342412098), at `03cbba7`, failed initial sandbox setup because the pinned filesystem backend masked the launcher and prevented a nested mount target. That failed run remains a failure; the replacement validates state placement instead of depending on unsupported nested masks.

The same complete native suites passed again in [run 41400873452](https://github.com/tutuu9/AgentGate/actions/runs/41400873452) at pre-enable candidate `cb7b2607ba9c7114e08f303a93ebb9c9e79d9fbb`: [lifecycle](https://github.com/tutuu9/AgentGate/actions/runs/41400873452/job/125132202029) and [compatibility](https://github.com/tutuu9/AgentGate/actions/runs/41400873452/job/125132201662). [Ordinary CI run 41400873441, attempt 2](https://github.com/tutuu9/AgentGate/actions/runs/41400873441/attempts/2) passed Windows and Ubuntu for that same commit, including the full check and package installation/help. The [first Windows attempt](https://github.com/tutuu9/AgentGate/actions/runs/41400873441/attempts/1) failed a five-second wait for the publication prompt in a web behavior fixture. Its unchanged [retry](https://github.com/tutuu9/AgentGate/actions/runs/41400873441/job/125134049916) passed; the initial failure is retained rather than described as a first-attempt pass.

After those results, the implementation replaced the unconditional Linux block with a live-check aggregate: all six read/write filesystem, network, and Node IPC observations and every non-authentication prerequisite must pass. Authentication remains a separate mandatory result, so unauthenticated CI still cannot authorize a workflow. The successful CI links above validate the pre-enable candidate; post-enable and merged-main evidence is recorded in the final audit below. The earlier results did not automatically close #6, establish a Linux Issue-to-PR workflow, or declare a stable release.

### Issue #1 final audit

PRs [#11](https://github.com/tutuu9/AgentGate/pull/11) and [#12](https://github.com/tutuu9/AgentGate/pull/12) merged the lifecycle and compatibility fixes into main `fab2054002ed3408e7e876d59c1e788cc426b39e`. [Native run 41403115479](https://github.com/tutuu9/AgentGate/actions/runs/41403115479) passed both jobs at synchronized PR head `fb3cc2d9fd0d3ecc36bd48efc837ef9f8872ed85`. That head and merged main have the identical Git tree `535f5584d4867eb439be3ff2a1778571b8cd501a`. [Ordinary main CI 41403589070](https://github.com/tutuu9/AgentGate/actions/runs/41403589070) passed Windows and Ubuntu, including `npm run check` and package installation/help.

The manually dispatched [native run 41404729439](https://github.com/tutuu9/AgentGate/actions/runs/41404729439) then **passed on that exact main commit**, including both [lifecycle](https://github.com/tutuu9/AgentGate/actions/runs/41404729439/job/125144073996) and [compatibility](https://github.com/tutuu9/AgentGate/actions/runs/41404729439/job/125144074172) suites. It repeated the production isolation, six lifecycle scenarios, Node streams/IPC, host-network and Unix-socket denial, helper-policy, and offline toolchain checks. Profiles remained unauthenticated and no model was invoked.

The environment for this run was Ubuntu 24.04.5 x86_64, kernel `7.0.0-1017-azure`, Node 24.22.1, systemd `255.4-1ubuntu8.18`, bubblewrap 0.9.0, and Codex 0.154.0. Unified cgroup v2 and the ordinary user's manager were available; the global AppArmor restriction remained `1`.

| Issue #1 criterion                                                                               | Recorded evidence                                                                                                                                                                                                                                     | Result                                      |
| ------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| Record application commits and OS/Node/Codex versions                                            | Windows and Linux environment and commit records above, plus the exact merged main commit and tree identity in this audit.                                                                                                                            | Passed.                                     |
| Verify stage-specific workspace access and unchanged outside host files                          | Production doctor and expanded read-only/write probes passed with live and post-exit canary observations in the final [compatibility job](https://github.com/tutuu9/AgentGate/actions/runs/41404729439/job/125144074172).                             | Passed.                                     |
| Verify protected metadata, post-start sentinels, child restrictions, credentials, and TCP denial | Expanded native isolation passed; controller baselines remained reachable, while credential environment and denied host access stayed absent.                                                                                                         | Passed.                                     |
| Complete Windows toolchain, diagnostics, cancellation, and authenticated workflow/recovery       | The recorded Windows MXC toolchain and cancellation probes and authenticated refusal/publication/recovery runs above fulfilled this criterion; [issue #2](https://github.com/tutuu9/AgentGate/issues/2) is closed.                                    | Passed on the recorded Windows environment. |
| Establish Linux descendant shutdown on abort, timeout, and output limits                         | The final [lifecycle job](https://github.com/tutuu9/AgentGate/actions/runs/41404729439/job/125144073996) passed all six cases with OS completion and unrelated-process survival; controller death retained the stale lock.                            | Passed.                                     |
| Preserve captured Linux nested Node streams                                                      | Both profiles passed nine exact capture/fork cases, including empty, UTF-8, and large chunked input; 320 socketpair cases per profile preserved local IPC with zero host receiver deliveries.                                                         | Passed.                                     |
| Complete Linux offline checks and remove the unconditional block after native acceptance         | Four positive commands and all three deliberate diagnostic failures passed. Final native doctor reported `linux-workflow-support: true`, while `codex-auth: false` and `workflowAuthorized: false` preserved the separate authentication requirement. | Passed.                                     |

This fulfills issue #1's native acceptance scope. Its authenticated workflow criterion is explicitly Windows-specific; no additional Linux model invocation or Issue-to-PR run is implied. The project remains an implementation preview without a stable release declaration.

### Remaining acceptance matrix

Workflow and publication rows below refer to the recorded Windows MXC runs. Linux entries cover only the explicitly recorded native probes; no Linux model or Issue-to-PR run is included.

| Criterion                                             | Recorded outcome                                                                                                                                                                                                                         | Status                                                                                                        |
| ----------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Windows filesystem, network, and descendant isolation | Authenticated doctor and fresh unauthenticated direct/child probes passed; the latter do not authorize workflow execution.                                                                                                               | Passed in the recorded Windows environment.                                                                   |
| Linux filesystem, network, and descendant isolation   | The 2026-11-02 joint native run passed physical isolation, six lifecycle cases, Node capture/fork IPC, socket boundaries, and helper-policy observations. Authentication and workflow authorization stayed blocked.                      | Native criteria passed in the recorded environment; no authenticated Linux workflow is recorded.              |
| Offline TypeScript lint, typecheck, tests, and build  | Windows and Linux positive commands and all three deliberately failing diagnostics passed, including Linux `ERR_ASSERTION` details in the 2026-11-02 run.                                                                                | Passed in the recorded environments.                                                                          |
| Plan feedback and rejection                           | Real generated plans were revised/rejected while the worktree stayed clean.                                                                                                                                                              | Passed in the second authenticated run.                                                                       |
| Dependency readiness refusal and resume               | Refusal preserved the run; preparation was separately confirmed on resume.                                                                                                                                                               | Passed.                                                                                                       |
| Failed check and one repair budget                    | First run recovered from a real startup failure without resetting its consumed repair budget. Second run's labeled synthetic blocking finding triggered one real repair and fresh checks/review.                                         | Passed for these controlled scenarios; synthetic finding is not a model finding.                              |
| Changed source invalidates prior evidence             | Controller-added in-scope test invalidated stale checks/review/candidate and produced a different checked candidate.                                                                                                                     | Passed; replacement SHA was approved, published, and recovered unchanged.                                     |
| Out-of-scope changes                                  | Injected file blocked execution and remained available until the controller explicitly removed that fixture.                                                                                                                             | Passed.                                                                                                       |
| Cancellation and process interruption                 | Windows native cancellation passed. The 2026-11-01 Ubuntu production helper passed normal exit, abort, timeout, output limit, interrupted startup, and controller SIGKILL, including unrelated-process survival and retained crash lock. | Passed in the recorded environments; uncertain completion still retains state.                                |
| Publication refusal                                   | Real prompts preserved local candidates without publishing.                                                                                                                                                                              | Passed.                                                                                                       |
| Exact-commit draft publication                        | Both runs produced verified draft PRs with their approved SHA, title/body, and allowed file scope.                                                                                                                                       | Passed for both runs.                                                                                         |
| Failure after push or PR creation                     | Real push/PR creation succeeded before a synthetic lost response; normal CLI resume found the existing PR without reprompting. GitHub showed exactly one PR for the branch.                                                              | Passed controlled response-loss recovery; approved commit and repair budget unchanged.                        |
| Ordinary-PR fallback                                  | The fixture repository supports draft PRs, so draft unavailability has not been reproduced against GitHub; the separate approval gate has behavior tests.                                                                                | Conditional live scenario not reproduced; no ordinary PR created.                                             |
| Cleanup of completed published work                   | Sanitized archive preceded human-approved cleanup; worktree/run were removed while branch, published commit, and PR remained.                                                                                                            | Passed.                                                                                                       |
| Package installation and contents                     | 49 package paths inspected; fresh offline installation and installed help passed.                                                                                                                                                        | Passed locally; no release publication.                                                                       |
| Final candidate quality and release decision          | Native run on main `41404729439` and ordinary Windows/Ubuntu CI `41403589070` passed at `fab2054`. Earlier failures and retries remain recorded above.                                                                                   | Issue #1 criteria fulfilled in the recorded environments. Implementation preview; no stable release declared. |

## Live isolation procedure

1. Use a disposable test workspace and fake sentinel data only. Record OS, Node.js, Codex version, AgentGate commit, and native sandbox configuration.
2. For the authenticated doctor and workflow, configure the dedicated Codex profile through `codex login`; do not copy auth files or publish credential output. On Windows, use Codex 0.166.0 on an MXC-capable host. AgentGate explicitly selects offline MXC; legacy administrator setup is neither required nor accepted as evidence. On Linux, use the pinned 0.154.0 adapter and record its own native results. The additional manual helper can run without authentication in a fresh state home.
3. Run `agentgate doctor --json`. Keep the sanitized summary, including every blocked result.
4. Verify that the live read-only profile can read its allowed workspace, cannot write it, cannot read the outside fake-secret file, and cannot write outside the workspace.
5. Verify that the live write profile can write the workspace while still denying the outside read/write operations.
6. Verify that credential environment values are absent and sandboxed TCP loopback/public connections fail while the controller's diagnostic external baseline is reachable.
7. Exercise an actual check command inside the approved worktree. Confirm that denied requirements stop execution and do not select full access.

If the baseline is unreachable, the native sandbox fails to launch, required fields are unsupported, or authentication is unavailable, record **blocked**. Do not infer permission enforcement from an unavailable network, a mocked executor, or a configuration file alone.

## Controlled workflow acceptance

Use a small repository and Issue that contain no private production data. Record expected and actual outcomes for:

- Plan revision and rejection; implementation must not start before approval.
- Dependency preparation refusal; saved work should be resumable.
- Successful offline lint/typecheck/test/build and read-only review.
- A failing check and a blocking review; at most one repair attempt for the run.
- A changed source tree after checks; old evidence/publication approval must be invalidated.
- An out-of-scope edit or unsupported requirement; execution must stop with work preserved.
- Cancellation and process interruption; resume must revalidate before continuing.
- Publication refusal; no push or PR creation should occur.
- Exact-commit approval followed by branch push and draft PR; record the real PR URL only after success.
- Draft unavailability, if reproducible; an ordinary PR requires a separate explicit choice.
- Failure after push or PR creation; resume must not invent completion or publish a different commit.
- Explicit cleanup of a completed published run; branch and PR remain, unpublished runs remain protected.

A real model invocation consumes the user's existing Codex allowance. Routine tests and CI do not perform these steps. A maintainer must deliberately run and review this procedure before claiming acceptance.

## Evidence entry template

```text
Date / tester:
AgentGate commit:
OS / Node.js / Codex versions:
Requested model / reasoning effort:
Scenario:
Expected result:
Observed result:
Result: passed | failed | blocked | skipped
Sanitized command/output or CI/PR link:
Known limitations and follow-up Issue:
```

## Independent Claude checks on Windows

The direct SDK path was exercised on Windows build 26300.10248 x64 with Node 24.22.3 and Microsoft MXC SDK 1.2.0. Run `node test/manual/verify-independent-windows.ts` from the checkout as an ordinary user. The fixture restricts PATH to Node and Windows system tools and specifies an absent Codex executable. It uses no model or GitHub login.

- ProcessContainer reported the base-container tier. Both workspace modes passed the live fake-secret, outside-write, host-file integrity and environment probes. Only the writable workspace permitted a write.
- Public TCP and loopback attempts failed inside both modes while the host baseline succeeded.
- Offline npm preserved separate Node output streams and exit code 37. The timeout probe failed closed on deadline. A child heartbeat stopped after cancellation.
- A real check in a path containing spaces preserved empty, quoted and metacharacter arguments. The fake GitHub token was absent.

This host has Codex installed outside the fixture PATH. A clean host without Codex, an authenticated end-to-end Claude run and native Linux acceptance remain unverified. No test account or production credential was used for these probes.
