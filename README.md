<h1 align="center">
  <img src=".github/assets/banner.svg" width="100%" alt="AgentGate — run coding agents locally. Approve the plan and the exact commit." />
</h1>

<p align="center">
  <a href="https://github.com/tutuu9/AgentGate/releases"><img alt="Latest public beta" src="https://img.shields.io/github/v/release/tutuu9/AgentGate?include_prereleases&amp;sort=semver&amp;label=beta&amp;color=128578" /></a>
  <a href="https://github.com/tutuu9/AgentGate/actions/workflows/ci.yml"><img alt="Windows and Ubuntu CI" src="https://github.com/tutuu9/AgentGate/actions/workflows/ci.yml/badge.svg?branch=main" /></a>
  <a href="#requirements"><img alt="Node.js 24" src="https://img.shields.io/badge/Node.js-24-39734b?logo=nodedotjs&amp;logoColor=white" /></a>
  <a href="LICENSE"><img alt="MIT license" src="https://img.shields.io/github/license/tutuu9/AgentGate?color=3465a4" /></a>
</p>

<p align="center">
  <a href="#quick-start"><strong>Quick start</strong></a> ·
  <a href="#the-workflow">Demo</a> ·
  <a href="#use-the-local-web-interface">Web UI</a> ·
  <a href="#inspect-resume-and-clean-up">CLI</a> ·
  <a href="CHANGELOG.md">Changelog</a> ·
  <a href="CONTRIBUTING.md">Contribute</a>
</p>

**AgentGate** turns a GitHub issue into a draft pull request from your local clone. Use the CLI or a private browser tab. Review the plan before any edits, then inspect the diff, checks and independent review before approving a push.

## Quick start

The steps below use Codex, the default agent. For independent Claude Code on Windows, follow the [Claude setup](#use-the-claude-code-provider) instead.

1. **Install** with Node.js 24 and npm. [Verify and install a public beta](#install-the-beta-tarball) or [build from source](#install-from-source).
2. **Connect** GitHub CLI and a separate ChatGPT login for Codex. Check the [Windows or Ubuntu requirements](#requirements) and [configure authentication](#configure-authentication-and-state).
3. **Run** these commands with your own local clone. Confirm the mandatory checks during registration. Continue only when every required diagnostic passes.

```sh
agentgate doctor
agentgate repo add /path/to/your/clone --name example
agentgate web
```

Open the private link and paste an issue URL from that repository. Prefer the terminal? [Run an issue from the CLI](#run-an-issue).

> [!NOTE]
> The [public builds](https://github.com/tutuu9/AgentGate/releases) are betas. This branch documents the `0.2.0-beta.3` candidate, including the redesigned workspace, provider handoff, Codex planning models, diagnostics and run history. See the [changelog](CHANGELOG.md) for what shipped in each archive.

## The workflow

![AgentGate demo showing plan approval, worktree preparation, a one-line fix and the decision to publish or keep it locally](.github/assets/approvals.gif)

_Sample issue with simulated agents, checks and GitHub. [View a still screenshot](#use-the-local-web-interface)._

| Stage                           | What happens                                                                                                             |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| GitHub issue                    | AgentGate reads the issue from your registered repository and proposes a plan.                                           |
| **Gate 1 · Approve the plan**   | Check the base commit, paths and required commands. Approve, request a revision or stop.                                 |
| Worktree                        | You prepare dependencies. The agent edits in a separate worktree. Checks run offline, followed by an independent review. |
| **Gate 2 · Approve the commit** | Inspect the diff, results and exact commit. Authorize a push and draft PR, or keep the work local and resume later.      |

A failed check or blocking finding allows one repair attempt within scope. If GitHub cannot create a draft, AgentGate asks again before opening a regular PR. The branch may already have been pushed. You control merging and deployment.

## Key properties

- **Codex by default.** Choose a [planning model](#run-an-issue) separately. Live sandbox probes and subscription authentication must pass before execution.
- **Optional [Claude Code](#use-the-claude-code-provider).** Its file tools rely on permission rules without OS-level isolation. You must accept this on each invocation. Independent checks require Windows MXC and Node.js 24.21+ in the 24.x line. Independent Claude execution on Linux is blocked.
- **Local control.** The controller keeps GitHub credentials out of agents and checks. [Inspect or resume a run](#inspect-resume-and-clean-up) after interruption. Prior approvals are revalidated.

## Install the beta tarball

Download the matching `.tgz` archive and `SHA256SUMS` from **one** [GitHub prerelease](https://github.com/tutuu9/AgentGate/releases) into an empty directory. Use Node.js 24 and npm. Check the archive name against the version you chose, then verify the digest before installing.

**Windows PowerShell**

```powershell
$files = @(Get-ChildItem -File -Filter 'agentgate-*.tgz')
if ($files.Count -ne 1 -or $files[0].Name -cnotmatch '^agentgate-\d+\.\d+\.\d+-beta\.\d+\.tgz$') { throw 'Expected one beta archive.' }
$archive = $files[0].Name
$digest = (Get-FileHash -Algorithm SHA256 -LiteralPath $archive -ErrorAction Stop).Hash.ToLowerInvariant()
$expected = (Get-Content -LiteralPath .\SHA256SUMS -Raw -ErrorAction Stop).TrimEnd()
if ($expected -cne "$digest  $archive") { throw 'SHA-256 verification failed.' }
npm.cmd install --prefix .\agentgate-beta --ignore-scripts ".\$archive"
if ($LASTEXITCODE -ne 0) { throw 'Installation failed.' }
.\agentgate-beta\node_modules\.bin\agentgate.cmd --version
.\agentgate-beta\node_modules\.bin\agentgate.cmd --help
```

**Ubuntu**

```sh
set -- agentgate-*.tgz
[ "$#" -eq 1 ] && [ -f "$1" ] &&
  archive="$1" &&
  sha256sum "$archive" | diff - SHA256SUMS &&
  npm install --prefix ./agentgate-beta --ignore-scripts "./$archive" &&
  ./agentgate-beta/node_modules/.bin/agentgate --version &&
  ./agentgate-beta/node_modules/.bin/agentgate --help
```

`--version` should match the archive version. Use that same launcher for the `agentgate` commands below, or add its `node_modules/.bin` directory to your PATH. Installing the tarball can require registry access for runtime dependencies. Once installed, help and version work offline. For Codex, configure separate GitHub and ChatGPT logins and run `agentgate doctor`. For [Claude Code](#use-the-claude-code-provider), include optional dependencies and use the provider-specific diagnostics.

## Install from source

<details>
<summary>Build and link a trusted checkout</summary>

From a trusted checkout, build and link the CLI locally.

```sh
git clone https://github.com/tutuu9/AgentGate.git
cd AgentGate
npm ci
npm run check
npm link
agentgate --help
agentgate --version
```

`npm run check` includes the build. Alternatively, run `npm run build` and use `node dist/cli/main.js --help` without a global link. `npm pack` creates an installable local tarball; this is not a public release or registry publication.

`--version` prints the version from the CLI's own `package.json`; the help banner uses the same metadata. Both commands work offline without authentication or an interactive terminal and do not initialize state.

</details>

## Requirements

- Node.js **24** and npm; Git; GitHub CLI (`gh`) authenticated to your own GitHub account.
- A local repository with an `origin` on `github.com` and permission to push a branch and create a PR. Public and private repositories are supported by the workflow; GitHub account and organization policies still apply.
- For Codex, **Codex CLI 0.166.0 on Windows or 0.154.0 on Linux**, with ChatGPT authentication in a separate AgentGate profile. Other versions fail the compatibility check until explicitly validated.
- Native Windows with Microsoft Execution Containers (MXC), or the supported Linux environment below. Windows selects MXC explicitly and blocks execution if the device or managed policy cannot support it; there is no legacy fallback. See [MXC compatibility](https://learn.chatgpt.com/docs/windows/windows-sandbox#mxc-compatibility).
- For independent Claude workflows, **Claude Code CLI 2.1.287** on supported Windows with Node.js 24.21+ (24.x) for `--provider claude`, signed in with your Claude subscription in a separate AgentGate profile. This provider runs without OS-level isolation for its file tools; see [Use the Claude Code provider](#use-the-claude-code-provider).
- Dependencies and check tools that can run offline. The preview targets Node.js/TypeScript repositories and one active run per AgentGate state directory.

<details>
<summary>Ubuntu prerequisites, isolation checks and recovery</summary>

Linux execution needs distribution-provided `bubblewrap` and permission to create sandbox namespaces. On Ubuntu 24.04, a missing distro `bwrap-userns-restrict` AppArmor profile can prevent startup; see the [official Linux sandbox prerequisites](https://learn.chatgpt.com/docs/sandboxing#prerequisites). Recorded native runs used the packaged profile, preserved the system-wide AppArmor setting, and ran Codex as the ordinary runner user. Every live doctor check and separate ChatGPT authentication remain mandatory.

Linux also requires Ubuntu 24.04, systemd 255 with a running user manager and its local bus, unified cgroup v2, `/bin/bash`, `/usr/bin/cat`, and `/usr/bin/env`. The `linux-process-supervision` doctor check verifies these prerequisites before native execution. AgentGate starts a separate user service for each sandbox invocation and checks the owned cgroup before releasing runtime state. It never provisions the manager, invokes `sudo`, or falls back to process-group-only termination. See [Linux supervision and recovery](docs/architecture.md#linux-process-supervision).

The Node compatibility boundary additionally requires Linux x86_64, distro Python 3.12, and bubblewrap 0.9. The `linux-network-filter` check verifies its trusted helpers. AgentGate retains the isolated network namespace and denies network sockets while allowing anonymous stream/seqpacket socketpairs used by Node subprocesses. Datagram/raw socketpairs remain unsupported. Unknown launch forms or missing enforcement evidence block execution; no managed proxy is enabled.

Keep Linux AgentGate state outside the target worktree and readable runtime roots (including the Node installation, `/usr`, and `/etc`). These locations are rejected before session creation because the pinned filesystem backend cannot preserve launcher access beneath an explicitly masked parent.

Earlier native acceptance found a surviving descendant after cancellation and incompatible captured stdin/stdout/stderr of nested Node processes (`EPERM`, missing input, and discarded output). The combined 2026-11-02 native runs passed those checks with the production supervision and IPC boundary. Production doctor now derives `linux-workflow-support` from the live filesystem, network, Node IPC, and prerequisite results; authentication is checked separately. An unconfirmed stop retains the lock, service metadata, sessions, and fixtures, including the original abort, timeout, or output-limit cause.

</details>

Controller npm checks support the standard `node_modules/npm` installation layout. AgentGate validates that package and runs its selected entry point with the controller's Node.js 24. Only the npm package receives additional read access for those checks; an unsupported layout or a runtime inside the worktree/state directory is rejected.

macOS, GitHub Enterprise hosts, cross-repository forks, hosted workers, and webhooks are not implemented in this preview.

## Platform status

Windows MXC has recorded authenticated CLI and browser workflows through draft PR creation, including refusal and recovery. On the supported Ubuntu environment, native checks passed for filesystem and network isolation, process lifecycle, Node compatibility, and offline project checks. These Linux checks ran without authentication or a model call. An authenticated Linux Issue-to-PR run is tracked separately. [Platform evidence](docs/acceptance.md) · [Browser evidence](docs/web-acceptance.md) · [Linux follow-up #19](https://github.com/tutuu9/AgentGate/issues/19)

<details>
<summary>Windows isolation details</summary>

Windows uses explicit MXC isolation with networking disabled. The earlier legacy Windows attempt with Codex 0.154.0 failed the outside-file read and loopback-network boundaries; that backend is no longer selected. Every environment must pass the real probes before model execution. See the [acceptance record](docs/acceptance.md) for measured results.

</details>

## Configure authentication and state

State defaults to `~/.agentgate`. Keep it outside target repositories. `--home <path>` overrides `AGENTGATE_HOME`, which overrides that default. The CLI reads process environment variables; it does **not** load `.env` files. See [.env.example](.env.example) for optional executable paths.

On Windows, configure native executables rather than `.cmd` or `.bat` launchers. AgentGate resolves npm through its JavaScript entry point; other batch wrappers are unsupported. If Codex or `gh` is not available as a native executable on `PATH`, set its explicit executable path using the variables in `.env.example`.

For a custom Linux Codex installation outside standard system runtime paths, set `AGENTGATE_CODEX_PATH` to its native executable. Linux grants that exact canonical file read access so Codex can re-execute itself inside the sandbox; it does not expose the installation directory. Keep it outside the target worktree and AgentGate state directory. A package-manager wrapper that launches another ungranted executable may fail preflight; select the native binary instead.

Use your existing native GitHub CLI login:

```sh
gh auth status
```

If needed, authenticate through `gh auth login` yourself. AgentGate does not create or store its own GitHub token. The existing `gh` login may have wider repository permissions than the profile you select in AgentGate.

Sign in to a dedicated Codex profile through the native login flow. Do not copy authentication files or tokens from another profile. For the default state home:

```powershell
# PowerShell
$env:CODEX_HOME = Join-Path $HOME '.agentgate/codex'
codex login
```

```sh
# Linux shell
CODEX_HOME="$HOME/.agentgate/codex" codex login
```

For a custom state home, use its `codex` subdirectory instead. Select ChatGPT authentication. AgentGate refuses API-key authentication and has no paid API fallback. Existing subscription limits still apply; AgentGate does not make those limits unlimited or purchase credits.

On Windows, use Codex 0.166.0 on a device that supports MXC. This backend does not require the legacy administrator setup, sandbox users, or firewall provisioning. AgentGate requests `windows.sandbox="mxc"` with networking disabled, including host loopback. Managed networking is not enabled; its different loopback contract would not satisfy these checks. Unsupported native capabilities or policies block execution rather than selecting a legacy backend. The installed CLI can be selected with `AGENTGATE_CODEX_PATH` without changing another Codex installation.

Run the preflight before using a real repository:

```sh
agentgate doctor
```

Every mandatory check must report `PASS`. `BLOCKED` means the requirement is unavailable or unverified. The doctor checks the CLI contract and authentication and attempts real filesystem/network probes. It makes a diagnostic TCP connection to `1.1.1.1:443` from the controller and tests denied connections from the sandbox; a missing baseline is blocked, not counted as isolation evidence. It does not invoke a model.

If the sandbox returns no evidence, `doctor` reports `BLOCKED sandbox-evidence` and exits with code 2. In Codex mode, blocked checks include a suggested next step. For example, check `gh auth status` and sign in with `gh auth login` if needed. Run `agentgate doctor` again after fixing the problem. Suggestions are never executed automatically. The `--json` output keeps the same array of `name`, `ok` and `detail` fields.

## Run an Issue

Replace the example paths, repository owner, and Issue number with a repository you control:

```sh
agentgate repo add /absolute/path/to/my-repository --name example
agentgate run https://github.com/YOUR-OWNER/YOUR-REPO/issues/123 --repo example
```

<details>
<summary>Custom checks, model selection and dependency preparation</summary>

Use a native Windows path when running in PowerShell. Registration suggests existing `lint`, `typecheck`, `test`, and `build` npm scripts and asks you to confirm the exact commands. To supply an explicit list, create a JSON file and pass `--checks /path/to/checks.json`:

```json
[
  { "name": "typecheck", "command": "npm", "args": ["run", "typecheck"], "timeoutMs": 600000 },
  { "name": "test", "command": "npm", "args": ["test"], "timeoutMs": 600000 }
]
```

Commands and arguments are separate values, not shell snippets. Every listed check is mandatory; do not omit a required check just to obtain a green result. Registration and CLI approvals require an interactive terminal and default to declining; there is no `--yes` bypass. The local web interface requests the same workflow decisions in the browser.

To select the model and reasoning effort explicitly for every agent stage in a run:

```sh
agentgate run https://github.com/YOUR-OWNER/YOUR-REPO/issues/123 --repo example --model gpt-6.1-sol --reasoning-effort high
agentgate resume RUN-ID --model gpt-6.1-sol --reasoning-effort high
```

Set `--plan-model <id>` to use a separate Codex model for the first plan and its revisions. Implementation, repair, and review use `--model` or the pinned CLI's default. Without a planning override, planning uses the same model selection as the other stages.

These options apply to the current invocation; repeat them on `resume`. AgentGate ignores the Codex user configuration during agent execution, so configure the selection through these flags. Omitting the flags leaves model selection to the pinned CLI's defaults. The selected model must be available to the authenticated account; AgentGate does not retry with a different model or API billing if it is unavailable.

After plan approval, the CLI shows the worktree and pauses for dependency preparation. Review dependency scripts before running an installer there, then confirm that the approved checks work offline. AgentGate does not install packages automatically or supply production secrets. Changes outside the approved path scope block progress rather than silently expanding the plan.

On Windows, agent and check Node processes receive fixed `--preserve-symlinks --preserve-symlinks-main` options so script loading works without reading denied ancestor-directory metadata. Caller-supplied `NODE_OPTIONS` are discarded. This changes module identity for linked packages; projects using linked native modules need their own compatibility checks.

</details>

## Use the local web interface

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/assets/web-ui-dark.png" />
  <img src=".github/assets/web-ui-light.png" alt="AgentGate browser interface asking for publication approval: the run's repository, branch, exact and base commits, linked issue, and a colored diff, with run history in the sidebar." />
</picture>

_The [local web interface](#use-the-local-web-interface) waiting for publication approval. The repository, issue and diff are sample data._

Register repositories and their mandatory checks with `agentgate repo add`, then start:

```sh
agentgate web
# Optional fixed port and state home:
agentgate web --port 4317 --home /absolute/path/to/agentgate-state
```

Open the private link printed in the terminal. The server binds only to `127.0.0.1`; the default port `0` chooses a free port. Keep it running while using the browser. Starting the server does not run a doctor, invoke a model, or start a workflow, and does not require an interactive terminal. The same native preflight and authentication checks run before every workflow start or resume.

The browser lists registered repositories and saved runs. Start an issue by URL. You can select the provider, model, and reasoning effort, and set a separate planning model for Codex. Review each decision: approve or revise the plan, confirm that you prepared dependencies in the worktree, then inspect the diff, checks, review, exact commit, and proposed PR text before publication. Creating an ordinary PR when a draft is unavailable needs a separate decision. Registration, check configuration, authentication, and cleanup remain CLI tasks.

Select **Check Codex** or **Check Claude Code** to run the same checks before registering a repository or entering an issue URL. This uses temporary files, tests network access to `1.1.1.1:443` and takes the run lock. Use **Cancel check** to stop it. Review each `BLOCKED` result, follow its suggested next step and select the button again to retry. The report is local to this server session. It creates no run, calls no model and grants no approval. Each agent has its own settings and diagnostic report. Selecting a saved run opens its current stage, log, approvals and available actions.

The interface polls saved state without changing the Git index. During active work, a diff is available once the workflow presents it for publication approval. For an inactive run, **Inspect diff** takes the same exclusive lock used by the CLI. Another active controller or an uncertain shutdown blocks that inspection instead of modifying a live index.

Reloading or closing a browser tab does not cancel work or answer a prompt. Use **Stop run**, or Ctrl+C in the server terminal, to request cancellation. AgentGate preserves unpublished work. After restarting the server, open its new link and explicitly resume a saved run. Existing durable approvals are revalidated by the core, and stale process locks require the documented manual recovery.

The link contains a fresh per-server access token in its URL fragment. The page moves it to tab-scoped session storage and removes the fragment from the address bar. Treat the link as private: anyone who can use that token on this machine can control this server. API requests require the token; mutations also require the exact local Origin and JSON. Do not forward the port or publish the link. The browser never receives GitHub or model credentials. Untrusted issue, code, and report text is displayed as text rather than executable HTML.

## Use the Claude Code provider

Codex is the default provider. You can instead select the Claude Code CLI explicitly for planning, implementation, and review. Starting with the `0.2.0-beta.3` candidate, Claude uses Microsoft MXC directly on supported Windows systems. Earlier public betas still require Codex for checks.

Use Node.js 24.21 or later in the 24.x line and include optional dependencies when installing. AgentGate uses `@microsoft/mxc-sdk@1.2.0` and requires native ProcessContainer support. Microsoft collects [required MXC diagnostics](https://github.com/microsoft/mxc/blob/v1.2.0/docs/telemetry.md). Mandatory commands run offline. If the SDK, native probes or Claude subscription checks are unavailable, execution stops.

On Linux, Claude diagnostics can exercise disposable bubblewrap probes. Independent execution remains blocked pending native acceptance in [#48](https://github.com/tutuu9/AgentGate/issues/48). Codex keeps its existing Linux requirements.

**Boundary.** Claude Code has no operating-system sandbox for its file tools. Its own sandbox is unavailable on native Windows and covers only shell commands on Linux. AgentGate therefore removes every command-running and web tool and keeps Claude in the worktree through Claude Code's permission rules (`--restricted`, `dontAsk`, no prompts). This is weaker than the Codex boundary: it relies on Claude Code enforcing its own rules. You must accept it explicitly for every `run` and `resume`; there is no persistent setting. See [ADR 009](docs/decisions.md#adr-009-claude-code-provider-behind-an-accepted-permission-boundary).

**Login.** AgentGate runs your installed, unmodified `claude` executable. It never offers its own login and never reads, copies, or stores Claude credentials. Sign in yourself with your Claude subscription in a dedicated profile under the state home:

```powershell
# PowerShell
$env:CLAUDE_CONFIG_DIR = Join-Path $HOME '.agentgate/claude'
claude auth login --claudeai
```

```sh
# Linux shell
CLAUDE_CONFIG_DIR="$HOME/.agentgate/claude" claude auth login --claudeai
```

For a custom state home, use its `claude` subdirectory instead. AgentGate blocks Console or API-key authentication, any API-key source, and third-party providers. It never falls back to API billing. Your subscription's usage limits still apply. Set `AGENTGATE_CLAUDE_PATH` if the native `claude` executable is not on `PATH`.

```sh
agentgate doctor --provider claude --accept-claude-permission-boundary
agentgate run https://github.com/YOUR-OWNER/YOUR-REPO/issues/123 --repo example --provider claude --accept-claude-permission-boundary
agentgate resume RUN-ID --provider claude --accept-claude-permission-boundary --model sonnet --reasoning-effort high
```

Doctor reports `claude-permission-boundary` as `BLOCKED` until you accept it, and requires Claude Code exactly `2.1.287`. Resume defaults to the saved provider. Select a different provider with `--provider` and confirm the handoff. In the workspace, stop active work, wait for shutdown, then select **Switch agent**. A legacy run requires an explicit selection. The target receives the issue, worktree, plan, diff and repair context. AgentGate keeps the branch and active-time budget, repeats checks and review, and requests a fresh decision for the exact commit. No provider switch happens automatically.

## Inspect, resume, and clean up

| Command                            | Purpose                                                                                                    |
| ---------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `agentgate status`                 | List saved runs.                                                                                           |
| `agentgate status <run-id> --json` | Read a saved run.                                                                                          |
| `agentgate history <run-id>`       | Show recent status changes in recorded order. Add `--json` for structured output.                          |
| `agentgate inspect <run-id>`       | Show saved details and the current diff when available.                                                    |
| `agentgate resume <run-id>`        | Revalidate prerequisites and continue from its saved checkpoint.                                           |
| `agentgate cleanup <run-id>`       | Confirm cleanup of a completed published run's worktree and local reports; preserve the Git branch and PR. |

Ctrl+C cancels active work. Failed, cancelled, blocked, or crash-interrupted work is preserved. A crash may leave an in-progress status; it is not evidence of completion. Resume rechecks the stored repository/check configuration and source snapshot. Changed files invalidate their previous checks, review, and publication approval. A changed check configuration requires renewed plan approval. Changed repository identity or base branch requires a new run.

To see where work stopped or a check ran again, open **Run timeline** on the selected run or use `agentgate history <run-id>`. Choose **Refresh timeline** for a fresh snapshot. Both views work during an active run and after a restart. They show UTC times and statuses only. Use `status` for the current saved state.

<details>
<summary>Timeline limits, recovery, budgets and exit codes</summary>

History covers up to 100 records from the last 256 KiB of the event log. In JSON, `events` contains the validated `at` and `status` pairs. `truncated` flags omitted earlier data and `incomplete` flags malformed or unfinished records in the window. An existing run without a log returns an empty list. A crash can interrupt logging, so the timeline cannot establish that a step succeeded or that a user gave approval.

A crashed controller can leave its run lock while an orphan worker is still active. AgentGate does not reclaim that lock merely because its PID is gone. Verify that the entire worker/check process tree has stopped, or restart the machine; back up the state and remove only the exact stale `run.lock` after confirming no AgentGate process remains. Keep every run record and worktree. See [recovery details](docs/architecture.md#state-and-recovery).

The default active execution budget is 60 minutes per run, excluding time spent waiting for you. An agent invocation is limited to 30 minutes; each check is limited to at most 10 minutes. An exhausted active budget requires a new explicitly scoped run. There is one automatic repair attempt, shared between check failures and blocking review findings.

Exit code `2` reports blocked doctor checks or a saved failed/blocked/cancelled run; `1` reports an invocation error. Exit code `0` can also mean that work is waiting for your approval or preparation: inspect the printed status before treating a command as completed.

</details>

## Boundaries and limitations

Git worktrees separate changes; they are not a security sandbox. Codex runs use the native Codex permission boundary. Independent Claude runs use direct MXC for checks. The optional Claude Code provider instead relies on Claude Code's own permission rules after your explicit acceptance. GitHub credentials remain in the controller, and agents do not receive controller credential environment variables. Live verification is still required for each supported environment; see [security](SECURITY.md).

The controller records validated structured results and redacted diagnostics rather than raw model reasoning. Redaction is a best-effort safeguard, not proof that arbitrary output contains no secrets. Keep authentication caches, production credentials, and unrelated private files out of the worktree. Local state can contain private Issue text and code-related reports.

## Development

Read [CONTRIBUTING.md](CONTRIBUTING.md), [architecture](docs/architecture.md), [decisions](docs/decisions.md), and the [roadmap](docs/roadmap.md). Tests use fake providers and disposable repositories; they must not use real model credentials or paid APIs. CI is configured for Windows and Ubuntu with Node.js 24.

<details>
<summary>Native Linux validation history</summary>

A Native Linux lifecycle workflow jointly exercises [#6](https://github.com/tutuu9/AgentGate/issues/6) and [#7](https://github.com/tutuu9/AgentGate/issues/7) on disposable Ubuntu runners without authentication or model calls. After both fixes merged, [native acceptance on main](https://github.com/tutuu9/AgentGate/actions/runs/41404729439) and [Windows/Ubuntu CI](https://github.com/tutuu9/AgentGate/actions/runs/41403589070) passed at `fab2054`, completing the native criteria in [#1](https://github.com/tutuu9/AgentGate/issues/1). Historical failures and environment limitations remain in the acceptance record. This does not establish an authenticated Linux Issue-to-PR workflow or a stable release.

</details>

[Report a vulnerability privately](SECURITY.md#reporting-a-vulnerability) · [MIT license](LICENSE)
