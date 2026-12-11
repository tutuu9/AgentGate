import type { DoctorCheck, SandboxRunner } from '../core/contracts.ts';
import { hasUncertainTermination } from '../core/errors.ts';
import { execute, type Executor } from './process.ts';

/** Call under the run lock. Host checks alone can never establish isolation. */
export async function checkCodexEnvironment(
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
