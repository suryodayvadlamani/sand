const PATTERNS: readonly (readonly [RegExp, string])[] = [
  [/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, '[email removed]'],
  [/\b(?:https?:\/\/|www\.)\S+/gi, '[link removed]'],
  [/\b(?:linkedin|github)\.com\/\S+/gi, '[link removed]'],
  // Indian mobile numbers, with or without +91 / 0 and common separators.
  [/(?<![\d.])(?:(?:\+|00)?91[\s-]?|0)?[6-9]\d{4}[\s-]?\d{5}(?!\d)/g, '[phone removed]'],
  // Other international numbers must carry a plus sign, so years and figures survive.
  [/\+\d{1,3}[\s-]?(?:\(?\d{2,4}\)?[\s-]?){2,4}\d{2,4}(?!\d)/g, '[phone removed]'],
];

// No space inside, so a link that touches another detail takes in its whole marker.
const MARKER = /\[contact-(\d{1,4})\]/g;

const fillMarkers = (text: string, contacts: readonly string[]): string =>
  text.replace(MARKER, (_marker, number: string) => contacts[Number(number) - 1] ?? '');

/**
 * Swaps contact details for numbered markers, so a model can place them in a
 * document without ever seeing them. `restoreContactDetails` puts them back.
 */
export function hideContactDetails(text: string): { text: string; contacts: string[] } {
  const contacts: string[] = [];
  const marker = (found: string): string => {
    const contact = fillMarkers(found, contacts);
    if (!contacts.includes(contact)) contacts.push(contact);
    return `[contact-${contacts.indexOf(contact) + 1}]`;
  };
  const hidden = PATTERNS.reduce((result, [pattern]) => result.replace(pattern, marker), text);
  return { text: hidden, contacts };
}

/** Fills the markers back in, and says which details the text left out. */
export function restoreContactDetails(
  text: string,
  contacts: readonly string[],
): { text: string; missing: string[] } {
  const restored = fillMarkers(text, contacts);
  return { text: restored, missing: contacts.filter((contact) => !restored.includes(contact)) };
}

/** Strips contact details from free text before it is sent to a model. */
export function redactContactDetails(text: string): string {
  return PATTERNS.reduce(
    (result, [pattern, replacement]) => result.replace(pattern, replacement),
    text,
  );
}
