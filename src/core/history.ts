import { z } from 'zod';
import { RunSchema } from './contracts.ts';

// Keep free-form messages and unknown event fields out of both display surfaces.
const Transition = z.object({
  at: z.iso.datetime({ precision: 3 }),
  status: RunSchema.shape.status,
  provider: RunSchema.shape.provider,
  previousChecks: z
    .object({
      passed: z.number().int().nonnegative(),
      total: z.number().int().nonnegative(),
      review: z.enum(['passed', 'blocked', 'pending']),
    })
    .optional(),
});

export interface RunHistory {
  events: z.infer<typeof Transition>[];
  truncated: boolean;
  incomplete: boolean;
}

const MAX_RECORDS = 100;
export const MAX_HISTORY_BYTES = 256 * 1024;

/** When the read starts mid-file, the first byte precedes the requested window. */
export function parseHistory(buffer: Buffer): RunHistory {
  const truncated = buffer.length > MAX_HISTORY_BYTES;
  const start = truncated ? buffer.indexOf(10) + 1 : 0;
  if (truncated && start === 0) return { events: [], truncated, incomplete: true };
  const lines = buffer.toString('utf8', start).split('\n');
  // appendEvent always writes a newline. A concurrent or interrupted append may lack it.
  const result: RunHistory = { events: [], truncated, incomplete: lines.pop() !== '' };
  if (lines.length > MAX_RECORDS) result.truncated = true;
  for (const line of lines.slice(-MAX_RECORDS)) {
    try {
      result.events.push(Transition.parse(JSON.parse(line)));
    } catch {
      result.incomplete = true;
    }
  }
  return result;
}
