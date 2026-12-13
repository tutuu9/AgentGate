# Architecture

AgentGate is a local controller with explicit adapters around external tools. CLI and optional loopback browser interfaces share one active run per state home. There is no database service, task queue service, hosted worker, or webhook listener.

## Components

| Component               | Responsibility                                                                                            |
| ----------------------- | --------------------------------------------------------------------------------------------------------- |
| `src/core/contracts.ts` | Zod validation and shared repository, plan, result, run, and adapter contracts.                           |
| `src/core/workflow.ts`  | Durable checkpoints, approvals, scoped execution, checks/review, repair budget, and publication.          |
| `src/core/store.ts`     | Local schema-validated state, atomic replacement, redacted event persistence, and exclusive process lock. |
| `src/core/safety.ts`    | Approval fingerprinting, scope boundaries, credential redaction, and safe terminal output.                |
| `src/adapters/`         | Process execution, Git/GitHub operations, Codex/Claude invocation, provider selection, sandbox preflight. |
| `src/cli/`              | Commands, repository registration, terminal rendering, and human decisions.                               |
| `src/web/`              | Authenticated loopback HTTP, browser decisions, operation coordination, and local static assets.          |

The core uses `AgentRunner`, `SandboxRunner`, `GitHubGateway`, and `UserInteraction` interfaces so tests can exercise behavior with fake providers. Terminal and browser interaction adapters share the same workflow authority. `src/adapters/providers.ts` builds the selected `AgentRunner`: Codex by default, or Claude Code when explicitly selected with its permission-boundary acceptance. Both adapters share the stage prompt and result schemas in `src/adapters/agent-prompt.ts`. Checks always use the Codex `SandboxRunner`.

## Local browser boundary

`agentgate web` serves a fixed allowlist of bundled assets and a JSON API using Node HTTP on `127.0.0.1`. It generates a fresh 256-bit access token in controller memory and prints it only in the launch URL fragment. The browser removes the fragment, retains the token in session storage, and sends it in `X-AgentGate-Token` on every API request. Exact Host validation prevents alternate DNS names from addressing the listener. POST additionally requires the exact Origin, JSON, strict schemas, and at most 64 KiB. No CORS permission or arbitrary file-serving endpoint exists. CSP, no-framing, no-store, no-referrer, and text-only rendering constrain browser content. This protects against unrelated web origins; it is not a sandbox against a compromised browser or trusted local user who possesses the link.

`GET /api/state` exposes registered profiles, run summaries, the latest operation, and the live pending prompt. `GET /api/runs/:id` reads saved details and an available captured publication diff; `GET /api/operations/:id` reports an operation even if preflight failed before creating a run. POST routes start a run, resume it, cancel an operation, answer a prompt, or inspect an idle run. No endpoint directly sets durable approval fields.

The web controller synchronously reserves one operation before asynchronous work. Workflow start/resume owns the existing file lease. Inspection and diagnostics reserve the same web slot and take that lease themselves. Request IDs make start, resume and diagnostic retries idempotent for the lifetime of the server, including after completion. Reuse with different inputs is rejected. The operation ID exists before its run ID, which becomes available through a typed interaction callback or the workflow result. Messages are never parsed for identity.

`POST /api/doctor` accepts only a UUID `requestId` and `provider: "codex"`. It starts the CLI's environment checks under the same cancellation and lock retention rules. A completed diagnostic operation contains individual check results, including any blocked checks. The browser receives trusted labels, booleans and local recovery hints. Process output stays out of the report. Diagnostics never create a run or agent and cannot replace workflow preflight.

Each browser interaction holds one pending promise and an immutable, scrubbed prompt snapshot. Replies must match its unique prompt ID and the plan fingerprint or exact commit. The adapter consumes the prompt once and returns the decision to `Workflow`; ordinary-PR fallback has its own prompt. Refresh and disconnection have no approval or cancellation effect. Cancellation rejects pending promises and aborts work, while shutdown waits for execution to settle. The core retains its lease after uncertain process termination.

Prompts and operation receipts are ephemeral; the durable run schema stays unchanged. Server restart rotates the token and requires explicit resume through the existing recovery rules. Polling never invokes `GitHubGateway.snapshot`, which stages files. During an operation, only the diff captured by publication approval is exposed. Explicit idle inspection takes the common lease around snapshot/diff and respects uncertain shutdown.

## Task flow

```mermaid
flowchart TD
  I[Selected Issue and registered repository] --> P[Read-only planning]
  P --> A{Human approves plan and checks}
  A -->|Feedback| P
  A -->|Approve| D[Human prepares dependencies]
  D --> W[Implement in worktree]
  W --> C[Offline mandatory checks]
  C --> R[Read-only review]
  C -->|Failure| F{One repair remains}
  R -->|Blocking finding| F
  F -->|Yes, same scope| W
  F -->|No| B[Blocked, work preserved]
  R -->|No blocking findings| H{Human approves exact commit}
  H -->|Approve| G[Push and draft PR]
  H -->|Decline| L[Keep local result]
  G --> M[Human owns merge and deployment]
```

Plan approval binds the run, repository identity and path, base commit/branch, Issue snapshot, worktree/branch, plan, and mandatory check specifications. Scope paths are exact repository-relative file paths or directory prefixes, without glob matching or parent traversal. A prefix such as `src` includes `src/a.ts` but not `src-other/a.ts`.

After implementation, checks and review refer to a source tree snapshot. If source changes, those results and the publication approval are invalidated. The controller creates and verifies a candidate commit, shows its diff and evidence, and binds publication approval to that exact commit. PR creation receives an explicit head branch; agents never run publication themselves.

Creating a remote branch uses an absent-only compare-and-swap: the Git lease expects no existing branch. Although Git spells this protection with `--force-with-lease=<ref>:`, an existing remote branch cannot be overwritten by that operation. Publication must either recognize an already matching approved result or stop on a conflicting branch/commit.

## State and recovery

The default state directory is `~/.agentgate`, overridden by `AGENTGATE_HOME` or `--home`. It is separate from every target repository:

```text
repos/<name>.json       Registered repository and exact check commands
runs/<uuid>.json        Versioned run, results, approvals, and checkpoint
events/<uuid>.jsonl     Redacted transition events
worktrees/<uuid>/      Isolated Git working directory
codex/                 Dedicated native Codex authentication profile
claude/                Dedicated native Claude Code profile (CLAUDE_CONFIG_DIR), when used
runtime/               Temporary controller-created launch/probe directories
run.lock               Exclusive active-process lease
```

Run state has a schema version; unsupported or malformed state is rejected rather than reset. Writes use a private temporary file, file sync, and rename. Existing linked or special storage files and redirected managed directories are rejected where the filesystem APIs can establish them. On Unix, state files request mode `0600` and managed directories `0700`.

Reads and writes through one store instance are serialized per JSON file so browser polling cannot hold a Windows handle across replacement. A transient Windows rename denial from another reader is retried for a bounded interval, revalidating the destination boundary each time. Other failures remain errors, and the temporary file is removed on an ordinary failed write.

The CLI history command and authenticated `GET /api/runs/:id/history` first validate the saved run. They read the tail of its append-only log through a verified file handle, using a fixed end offset and one extra byte to detect a partial first record. Only newline-terminated records with a known status and a UTC transition time are displayed. Opening the timeline requests a snapshot without taking the execution lease or calling Git. Neither approvals nor resume checkpoints are derived from events.

A lock belongs to a PID and random nonce. It is released after a graceful controller exit. Neither live/reused nor dead PIDs authorize automatic lock reclamation: an abruptly terminated controller may leave a worker or check running. A malformed lock also blocks execution.

If process-tree shutdown cannot be verified, the controller retains the lock, sandbox session, and probe fixtures even when it can report the failure normally. Doctor and other controller operations use the same lease. This requires the same explicit recovery as a stale lock. The first Ctrl+C requests cancellation through the shared controller signal, including while the terminal is between prompts.

For crash recovery, first establish that the complete worker/check process tree has stopped, or restart the machine. Confirm no AgentGate instance remains active, back up the state, and explicitly remove only the exact stale `run.lock` file. Preserve every run record and worktree, then resume. Linux supervision adds OS-owned lifecycle evidence, but a stale lock is still never reclaimed automatically. Preserve any retained supervision record until its exact service and cgroup have been checked; a missing controller PID alone is not completion evidence.

The checkpoint (`plan`, `prepare`, `implement`, `check`, `review`, or `publish`) controls resume. Status reports the current stage or a terminal/blocked outcome. A process crash can leave the last active status on disk; it does not mean the stage succeeded. Resume repeats preflight and checks repository identity and result validity. User cancellation, ordinary failures, and blocked requirements preserve the worktree.

## External boundaries

GitHub operations run in the controller using the user's native `gh` authorization. Issue/model text is passed as data or separate process arguments rather than interpolated into a shell script. Only the selected `github.com` repository is supported; cross-repository publication is outside the preview.

Codex runs with a dedicated profile and a controller-owned launcher outside the target repository. Planning and review receive read-only repository access; implementation and checks receive the profile's restricted worktree write access. Network access for sandboxed tools is disabled. The Codex harness still needs its normal authenticated model connection; “offline checks” does not mean local model inference.

The adapter pins Codex CLI 0.166.0 on Windows and 0.154.0 on Linux, disables external integrations, refuses API-key authentication, and requires live sandbox observations before worker execution. Linux's `linux-workflow-support` result requires successful read/write filesystem and network probes, both Node stream/IPC probes, and every non-authentication prerequisite. Authentication remains a separate mandatory check. Physical diagnostics do not authorize an unauthenticated workflow. Windows explicitly selects MXC with networking disabled. MXC's offline policy denies host loopback as well as external networking. Managed networking is not enabled. Missing MXC capabilities or restrictive managed configuration make execution unavailable; there is no automatic legacy fallback. A legacy setup marker is not required or accepted as isolation evidence.

Windows Node processes use controller-fixed `NODE_OPTIONS=--preserve-symlinks --preserve-symlinks-main`. Node's default script resolution walks ancestor metadata such as `C:\`, which the default-deny policy blocks. The fixed flags support npm and nested Node script loading while retaining the same filesystem grants. They replace untrusted caller options; linked-package module identity differs from default Node behavior and needs project-specific validation.

Linux Codex re-executes its native binary after establishing the restricted filesystem view. The controller resolves that executable, grants read access to its exact canonical file, and invokes the same selected file without searching `PATH` again. Paths or aliases inside the target worktree or AgentGate state are rejected. This does not grant access to its installation directory. Linux execution also needs working bubblewrap user/network namespaces; recorded Ubuntu runs used the distribution's targeted AppArmor profile while preserving the global namespace restriction.

Controller check sessions resolve their command once. For a Linux `npm-cli.js` in a standard `node_modules/npm` package, the factory validates its canonical path and package `name`/`bin` metadata, rejects worktree/state paths and aliases, and grants that package read access. The command uses the controller's Node executable with the validated npm entry point as an argument. Ordinary model and doctor sessions do not receive that additional package grant.

Linux sandbox commands use a fixed Bash transport to provide real POSIX pipes for stdin, stdout, and stderr. Node's usual subprocess transport uses Unix sockets; restricted Codex seccomp prevents the socket inspection that Node needs to identify its standard streams, causing silent output loss. The transport passes executable paths and arguments as positional data, suppresses Bash startup hooks, and drains both output relays. It surrounds the systemd launcher so the service and its worker inherit actual pipes. Missing helpers fail closed. Ordinary controller subprocesses keep their existing process-group behavior.

This transport does not replace pipes created later by Node processes inside the sandbox. The separate IPC boundary below fixes their captured streams. Manual diagnostics separate physical isolation, lifecycle, offline toolchain, and captured-stream observations using fresh fixtures. The combined native workflow for [#6](https://github.com/tutuu9/AgentGate/issues/6) and [#7](https://github.com/tutuu9/AgentGate/issues/7), plus ordinary Windows/Ubuntu CI, passed for the candidate preceding Linux workflow enablement. Measured results and historical failures belong in [acceptance.md](acceptance.md); [PR #12 checks](https://github.com/tutuu9/AgentGate/pull/12/checks) track final-head validation.

The #7 implementation uses a controller-owned bubblewrap launcher to retain Codex's filesystem rules and isolated network namespace while replacing its incompatible inner network syscall filter. Only the pinned helper's validated invocation is adapted. The replacement denies socket creation, connection/listener operations, process-memory access, and io_uring; it permits anonymous Unix stream/seqpacket socketpairs, their inspection, and shutdown. Datagram/raw pairs, unknown flags/protocols, and alternate syscall ABIs fail closed. This avoids both managed-proxy approvals and proxy-side DNS behavior.

The private bubblewrap shim and supervision records are outside sandbox filesystem grants; the separate session launcher is intentionally readable. The shim's PATH prefix reaches Codex's sandbox helper and is removed before target execution. A private enforcement receipt is mandatory for each direct sandbox invocation; doctor separately verifies nested Node sync/async streams and fork IPC in both filesystem modes. Model stages retain the same offline permission profile and disabled approvals. Unknown helper arguments or missing prerequisites never select an unrestricted fallback. The native compatibility helper verifies host receiver counters as well as child observations; successful child syscalls are not automatically treated as either isolation or an escape.

Linux state placement is checked before creating the session. State cannot be at or beneath the target worktree, Node executable directory, or Codex 0.154.0's minimal read roots: `/bin`, `/sbin`, `/usr`, `/etc`, `/lib`, `/lib64`, `/nix/store`, and `/run/current-system/sw`. Existing aliases are resolved for this check; the npm runtime separately rejects state overlap. The ordinary layout with managed worktrees below state remains supported. These constraints keep private sibling directories outside readable mounts. A deny on the state parent is not used because the pinned backend would also mask the read-only launcher.

Native isolation and its limitations require real acceptance evidence. Mocked subprocess responses, generated configuration, and prompts alone cannot prove that an operating-system boundary is enforced.

## Claude Code provider

`ClaudeRunner` is an `AgentRunner` for the user's installed Claude Code CLI 2.1.287 on Windows and Linux ([ADR 009](decisions.md#adr-009-claude-code-provider-behind-an-accepted-permission-boundary)). Unlike Codex, Claude Code has no operating-system sandbox for its file tools, so this provider runs under an explicitly accepted permission-rule boundary.

Before every stage, its doctor checks four things:

- the platform is Windows or Linux;
- the user accepted the boundary for this invocation;
- `claude --version` reports exactly the pinned version;
- `claude auth status --json` reports a first-party `claude.ai` subscription login with no API-key source.

A missing or unexpected value blocks the stage before any model call. The runner uses the same controller-allowlisted environment as Codex agents. It removes the Codex variables and sets `CLAUDE_CONFIG_DIR` to the state home's `claude/` profile. It also disables the autoupdater and nonessential traffic.

Each stage runs `claude -p` with the worktree as its working directory and the task data on stdin. Every argument is fixed by the controller:

- `--restricted` removes command-running tools and WebFetch, ignores user, project and local settings files, and confines file tools to the working directory.
- `--tools` allows `Read,Glob,Grep`; implementation adds `Edit,Write`, plus an `Edit(./**)` allow rule.
- `dontAsk` permissions with `--permission-prompts none` deny anything else.
- Deny rules also cover command, web and subagent tools, and edits to `.git`, `.claude`, `.agents`, `.codex` and `.aws`.
- MCP servers, hooks, slash commands and session persistence are disabled. Settings force `claudeai` login.

The runner accepts only a `result` envelope with `subtype: success`, `is_error: false` and a `structured_output` that satisfies the stage's Zod schema. It discards the raw envelope and transcript text. A private scratch directory under `runtime/` provides temporary files and is retained only after uncertain process termination.

This boundary is enforced by Claude Code itself, not by the operating system, so the Codex doctor's filesystem and network observations do not apply to it. The model process needs its normal Anthropic connection. Process shutdown uses the controller's process-tree termination rather than Linux cgroup supervision. On Windows the controller selects direct Microsoft MXC for Claude checks. Shared live probes verify read and write policies, fake credential isolation, loopback and external TCP denial. Claude diagnostics also verify Node and npm streams, timeout and child shutdown. The controller does not invoke Codex for this path.

### Resuming and switching

CLI and web record the provider and check environment on each new run. Resume under the execution lock verifies the previous provider, target and saved update time against the explicit handoff. A failed target preflight preserves the previous provider. On a switch or environment change, reconcile any pending publication, retain a summary of previous results in history and invalidate check, review and publication decisions. Preserve a matching candidate only after verifying its tree and HEAD. Never reuse consent to Claude file permissions.

## Linux process supervision

The initial supervision target is Ubuntu 24.04 with systemd 255, unified cgroup v2, and an already running user manager and local user bus. AgentGate verifies prerequisites through `linux-process-supervision`; it does not install packages, start a manager with elevated privileges, or weaken AppArmor. CI prepares its disposable runner separately. Missing support blocks native sandbox execution without falling back to POSIX process-group killing.

Each sandbox invocation uses a uniquely named `agentgate-<uuid>.service`. A trusted Node supervisor is the service's main process; Codex and its descendants belong to that service's cgroup even after creating new process groups or sessions. The controller records a nonce, controller process identity, service invocation identity, and cgroup identity in a private `runtime/supervision-*` directory outside worker-visible grants. The supervisor waits for an explicit GO record. The controller issues it only after verifying readiness, effective service properties, and ownership; cancellation during startup prevents GO. Worker processes receive only the existing sanitized environment, not the user manager's environment or its bus.

The supervisor observes Codex's exit and controller identity. Losing the controller, cancellation, timeout, or output overflow triggers whole-service shutdown. It records the actual command result separately and exits with infrastructure status `200`; the service deliberately remains failed until inspection so systemd cannot discard its invocation evidence. This status is not the command's exit code. The controller requires the same invocation, a terminal service without a pending job, and a verified empty or removed owned cgroup before returning a command result or a confirmed interruption. A missing unit or stopped heartbeat alone is insufficient.

After confirmed completion, only the owned failed unit is reset and its private runtime record removed. If creation or shutdown cannot be established, `ProcessError('termination')` retains the original cause and leaves the lock, service evidence, session, and fixtures for manual recovery. The supervisor's crash detection does not authorize automatic stale-lock reclamation. Keep the saved supervision record when inspecting a stale service; never stop all `agentgate-*` units or remove unrelated cgroups as recovery.

## Budgets and retention

Each run has a 60-minute active budget, persisted across resume. Human waiting time is excluded; individual agent stages have a 30-minute process timeout and checks have a maximum 10-minute timeout. There is one repair attempt for the entire run. No recurring scheduler or automatic billing fallback exists.

The controller persists the start of an active operation before launching it. If the operation never records a confirmed end, recovery conservatively counts elapsed downtime against the budget. A crash therefore cannot reset the execution allowance.

Stored records omit raw model reasoning and redact recognized credentials. They can still contain private task/code context. Cleanup is explicit and limited by the CLI to completed published runs; the Git branch and PR remain available. Unpublished changes are not automatically removed.
