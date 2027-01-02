const PATTERNS: readonly (readonly [RegExp, string])[] = [
  [/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, '[email removed]'],
  [/\b(?:https?:\/\/|www\.)\S+/gi, '[link removed]'],
  [/\b(?:linkedin|github)\.com\/\S+/gi, '[link removed]'],
  // Indian mobile numbers, with or without +91 / 0 and common separators.
  [/(?<![\d.])(?:(?:\+|00)?91[\s-]?|0)?[6-9]\d{4}[\s-]?\d{5}(?!\d)/g, '[phone removed]'],
  // Other international numbers must carry a plus sign, so years and figures survive.
  [/\+\d{1,3}[\s-]?(?:\(?\d{2,4}\)?[\s-]?){2,4}\d{2,4}(?!\d)/g, '[phone removed]'],
];

/**
 * Swaps contact details for numbered markers, so a model can place them in a
 * document without ever seeing them. `restoreContactDetails` puts them back.
 */
export function hideContactDetails(text: string): { text: string; contacts: string[] } {
  const contacts: string[] = [];
  const marker = (found: string): string => {
    if (!contacts.includes(found)) contacts.push(found);
    return `[contact ${contacts.indexOf(found) + 1}]`;
  };
  const hidden = PATTERNS.reduce((result, [pattern]) => result.replace(pattern, marker), text);
  return { text: hidden, contacts };
}

/** Fills the markers back in, and says which details the text left out. */
export function restoreContactDetails(
  text: string,
  contacts: readonly string[],
): { text: string; missing: string[] } {
  const used = new Set<string>();
  const restored = text.replace(/\[contact (\d{1,4})\]/g, (_marker, number: string) => {
    const contact = contacts[Number(number) - 1];
    if (contact === undefined) return '';
    used.add(contact);
    return contact;
  });
  return { text: restored, missing: contacts.filter((contact) => !used.has(contact)) };
}

/** Strips contact details from free text before it is sent to a model. */
export function redactContactDetails(text: string): string {
  return PATTERNS.reduce(
    (result, [pattern, replacement]) => result.replace(pattern, replacement),
    text,
  );
}
