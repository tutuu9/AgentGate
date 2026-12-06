import { z } from 'zod';
import type { AgentRunner } from '../core/contracts.ts';
import { ClaudeRunner } from './claude.ts';
import { CodexModelOptionsSchema, CodexRunner } from './codex.ts';

export const ProviderSchema = z.enum(['codex', 'claude']);
export type Provider = z.infer<typeof ProviderSchema>;

export const AgentSelectionOptionsSchema = CodexModelOptionsSchema.extend({
  provider: ProviderSchema.optional(),
  acceptClaudePermissionBoundary: z.boolean().optional(),
});

/** Enforce provider-specific options before starting a workflow. */
export function checkProviderSelection(
  value: z.infer<typeof AgentSelectionOptionsSchema>,
  context: z.RefinementCtx,
): void {
  const claude = value.provider === 'claude';
  if (claude && value.planModel !== undefined)
    context.addIssue({
      code: 'custom',
      path: ['planModel'],
      message: 'A separate planning model is only supported by the Codex provider.',
    });
  if (claude && value.acceptClaudePermissionBoundary !== true)
    context.addIssue({
      code: 'custom',
      path: ['acceptClaudePermissionBoundary'],
      message:
        'The Claude provider runs without OS-level isolation for its file tools; accept its permission boundary explicitly.',
    });
  if (!claude && value.acceptClaudePermissionBoundary !== undefined)
    context.addIssue({
      code: 'custom',
      path: ['acceptClaudePermissionBoundary'],
      message: 'The Claude permission-boundary acceptance applies only to the Claude provider.',
    });
}

export const AgentSelectionSchema =
  AgentSelectionOptionsSchema.strict().superRefine(checkProviderSelection);
export type AgentSelection = z.infer<typeof AgentSelectionSchema>;

export interface ProviderPaths {
  home: string;
  codexPath?: string;
  claudePath?: string;
}

export function createAgentRunner(paths: ProviderPaths, input: AgentSelection): AgentRunner {
  const { provider, acceptClaudePermissionBoundary, planModel, ...model } =
    AgentSelectionSchema.parse(input);
  return provider === 'claude'
    ? new ClaudeRunner({
        home: paths.home,
        claudePath: paths.claudePath,
        acceptPermissionBoundary: acceptClaudePermissionBoundary,
        ...model,
      })
    : new CodexRunner({ home: paths.home, codexPath: paths.codexPath, planModel, ...model });
}
