const PATTERNS: readonly (readonly [RegExp, string])[] = [
  [/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, '[email removed]'],
  [/\b(?:https?:\/\/|www\.)\S+/gi, '[link removed]'],
  [/\b(?:linkedin|github)\.com\/\S+/gi, '[link removed]'],
  // Indian mobile numbers, with or without +91 / 0 and common separators.
  [/(?<![\d.])(?:(?:\+|00)?91[\s-]?|0)?[6-9]\d{4}[\s-]?\d{5}(?!\d)/g, '[phone removed]'],
  // Other international numbers must carry a plus sign, so years and figures survive.
  [/\+\d{1,3}[\s-]?(?:\(?\d{2,4}\)?[\s-]?){2,4}\d{2,4}(?!\d)/g, '[phone removed]'],
];

/** Strips contact details from free text before it is sent to a model. */
export function redactContactDetails(text: string): string {
  return PATTERNS.reduce(
    (result, [pattern, replacement]) => result.replace(pattern, replacement),
    text,
  );
}
