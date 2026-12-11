import type { DoctorCheck } from '../core/contracts.ts';
import { codexRecoveryHint } from '../adapters/doctor.ts';

// Adapter details can contain local paths and process output. Only send trusted labels.
const labels = new Map([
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
    ...(!ok ? { hint: codexRecoveryHint(name) } : {}),
  };
}
