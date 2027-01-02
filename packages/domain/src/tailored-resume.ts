/** Words as a resume would be searched for them, so "Node.js" and "node js" are the same. */
const searchable = (text: string): string =>
  ` ${text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}+#]+/gu, ' ')
    .trim()} `;

/** Terms from a job that a tailored resume uses and the original never did. */
export function unsupportedTerms(
  terms: readonly string[],
  tailored: string,
  original: string,
): string[] {
  const [after, before] = [searchable(tailored), searchable(original)];
  return [...new Set(terms)].filter((term) => {
    const wanted = searchable(term);
    return wanted.trim() !== '' && after.includes(wanted) && !before.includes(wanted);
  });
}
