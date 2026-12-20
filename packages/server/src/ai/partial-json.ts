import { Allow, parse } from 'partial-json';
import type { z } from 'zod';

/** Reads the fields finished so far from JSON that is still being written. */
export function parsePartial<T>(schema: z.ZodType<T>, text: string): T | undefined {
  try {
    const result = schema.safeParse(parse(text, Allow.STR | Allow.OBJ | Allow.ARR));
    return result.success ? result.data : undefined;
  } catch {
    return undefined;
  }
}
