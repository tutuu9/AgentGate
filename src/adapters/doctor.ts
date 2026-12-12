import type { DoctorCheck, SandboxRunner } from '../core/contracts.ts';
import { hasUncertainTermination } from '../core/errors.ts';
import { execute, type Executor } from './process.ts';
import { CODEX_VERSION } from './sandbox.ts';

/** Recovery text is selected locally, never derived from subprocess output. */
export function recoveryHint(name: string): string {
  switch (name) {
    case 'linux-claude-acceptance':
      return 'Independent Claude runs on Linux are blocked pending native acceptance. See issue #48.';
    case 'claude-version':
    case 'claude-prerequisites':
      return 'Install the supported Claude Code version and check AGENTGATE_CLAUDE_PATH.';
    case 'claude-auth':
      return 'Sign in with a Claude subscription in the separate AgentGate Claude profile.';
    case 'claude-permission-boundary':
      return 'Review and accept Claude file permissions for this invocation.';
    case 'mxc-platform':
    case 'claude-platform':
      return 'Check Windows ProcessContainer support, Node 24.21+ and the optional MXC SDK.';
    case 'mxc-tools':
    case 'mxc-isolation':
      return 'Check offline npm and MXC support with agentgate doctor --provider claude.';
    case 'node':
      return 'Select Node.js 24 and restart AgentGate.';
    case 'git':
      return 'Install Git or add it to PATH, then verify git --version.';
    case 'github':
      return 'Check gh auth status. If signed out, run gh auth login. If gh is missing, set AGENTGATE_GH_PATH to its executable.';
    case 'codex-version':
    case 'sandbox-interface':
    case 'codex-prerequisites':
      return `Set AGENTGATE_CODEX_PATH to the native Codex CLI ${CODEX_VERSION} executable and restart AgentGate.`;
    case 'codex-auth':
      return 'Set CODEX_HOME to the codex folder in your AgentGate state directory, then run codex login and choose ChatGPT.';
    case 'codex-integrations':
    case 'codex-mcp':
      return 'Check the dedicated Codex profile and managed defaults for enabled integrations, hooks or MCP servers.';
    case 'platform':
      return 'Use a supported native Windows or Ubuntu 24.04 host. See the platform requirements in the README.';
    case 'sandbox-read-network':
    case 'sandbox-write-network':
      return 'Check host connectivity to 1.1.1.1:443. Keep sandbox networking disabled. Review the network probe in agentgate doctor before retrying.';
    case 'linux-process-supervision':
      return 'Check the systemd user manager, user bus and cgroup v2 prerequisites in the README.';
    case 'linux-workflow-support':
      return 'Resolve the blocked Linux prerequisites or isolation checks above, then retry.';
    case 'sandbox-evidence':
      return 'Repeat the check. If evidence is still missing, verify the native sandbox setup before starting a run.';
    default:
      return 'Review the sandbox requirements in the README and rerun agentgate doctor in your terminal.';
  }
}

/** Call under the run lock. Host checks alone can never establish isolation. */
export async function checkEnvironmentReadiness(
  sandbox: Pick<SandboxRunner, 'doctor'>,
  signal: AbortSignal,
  run: Executor = execute,
): Promise<DoctorCheck[]> {
  const checks = [
    { name: 'node', ok: process.versions.node.split('.')[0] === '24', detail: process.version },
  ];
  for (const [name, command, args] of [
    ['git', 'git', ['--version']],
    ['github', process.env.AGENTGATE_GH_PATH ?? 'gh', ['auth', 'status']],
  ] as const) {
    signal.throwIfAborted();
    try {
      const result = await run({ command, args, timeoutMs: 20_000, signal });
      checks.push({
        name,
        ok: result.exitCode === 0,
        detail:
          result.exitCode === 0
            ? 'Available'
            : 'Unavailable or not authenticated; configure this tool yourself.',
      });
    } catch (error) {
      if (hasUncertainTermination(error)) throw error;
      signal.throwIfAborted();
      checks.push({
        name,
        ok: false,
        detail: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  }
  signal.throwIfAborted();
  const evidence = await sandbox.doctor(signal);
  signal.throwIfAborted();
  if (!evidence.length) {
    checks.push({
      name: 'sandbox-evidence',
      ok: false,
      detail: 'No sandbox isolation evidence was returned.',
    });
  }
  return checks.concat(evidence);
}
