import type { DoctorCheck } from '../core/contracts.ts';
import { recoveryHint } from '../adapters/doctor.ts';

// Adapter details can contain local paths and process output. Only send trusted labels.
const labels = new Map([
  ['linux-claude-acceptance', 'Claude on Linux'],
  ['linux-offline-npm', 'Offline npm'],
  ['claude-platform', 'Claude platform'],
  ['claude-auth', 'Claude subscription'],
  ['claude-version', 'Claude Code version'],
  ['claude-permission-boundary', 'File permission consent'],
  ['claude-prerequisites', 'Claude installation'],
  ['mxc-platform', 'Microsoft MXC'],
  ['mxc-tools', 'Offline npm and child shutdown'],
  ['mxc-isolation', 'Process isolation'],
  ['node', 'Node.js 24'],
  ['git', 'Git'],
  ['github', 'GitHub CLI authentication'],
  ['platform', 'Supported operating system'],
  ['codex-version', 'Codex CLI version'],
  ['codex-integrations', 'Disabled integrations'],
  ['codex-mcp', 'Disabled MCP servers'],
  ['codex-auth', 'ChatGPT login'],
  ['codex-prerequisites', 'Codex prerequisites'],
  ['sandbox-interface', 'Sandbox interface'],
  ['sandbox-doctor', 'Sandbox diagnostics'],
  ['sandbox-evidence', 'Sandbox isolation evidence'],
  ['sandbox-probe', 'Sandbox probe'],
  ['sandbox-read', 'Read-only filesystem'],
  ['sandbox-write', 'Workspace write access'],
  ['sandbox-read-network', 'Read-only network isolation'],
  ['sandbox-write-network', 'Workspace network isolation'],
  ['linux-network-filter', 'Linux network filter'],
  ['linux-process-supervision', 'Linux process supervision'],
  ['linux-node-streams-read', 'Read-only Node IPC'],
  ['linux-node-streams-write', 'Workspace Node IPC'],
  ['linux-workflow-support', 'Linux workflow support'],
]);

export function browserCheck({ name, ok }: DoctorCheck) {
  return {
    label: labels.get(name) ?? 'Sandbox check',
    ok,
    ...(!ok ? { hint: recoveryHint(name) } : {}),
  };
}
