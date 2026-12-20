import { redactContactDetails } from '@sanvad/domain';

export type DataFields = Readonly<Record<string, string | number | readonly string[]>>;

/**
 * Wraps text written by other people so a model reads it as data. Contact
 * details are removed, and angle brackets are escaped so the text can never
 * close its own block and pose as instructions.
 */
export function dataBlock(tag: string, fields: DataFields): string {
  const clean = Object.fromEntries(
    Object.entries(fields).map(([key, value]) => [key, sanitize(value)]),
  );
  const json = JSON.stringify(clean, null, 2).replaceAll('<', '\\u003c').replaceAll('>', '\\u003e');
  return `<${tag}>\n${json}\n</${tag}>`;
}

function sanitize(value: DataFields[string]): unknown {
  if (typeof value === 'string') return redactContactDetails(value);
  if (typeof value === 'number') return value;
  return value.map(redactContactDetails);
}
