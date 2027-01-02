/** Limits for resumes, roles and their plans, shared by forms and server validation. */
export const PREPARATION_LIMITS = {
  resumeMinChars: 80,
  resumeMaxChars: 20_000,
  resumeTitleMaxChars: 120,
  maxResumes: 10,
  jobDescriptionMaxChars: 20_000,
  maxRoles: 10,
  maxPlanWeeks: 8,
  maxTasksPerWeek: 5,
  maxTailoredPerRole: 5,
} as const;

const DEFAULT_PLAN_WEEKS = 4;
const WEEK_MS = 7 * 24 * 60 * 60 * 1_000;

/** Length of a prep plan: the weeks left until the interview, or four without a future date. */
export function planWeeks(interviewDate: string | null, now: Date = new Date()): number {
  if (interviewDate === null) return DEFAULT_PLAN_WEEKS;
  const weeks = Math.ceil((Date.parse(interviewDate) - now.getTime()) / WEEK_MS);
  if (!(weeks > 0)) return DEFAULT_PLAN_WEEKS;
  return Math.min(weeks, PREPARATION_LIMITS.maxPlanWeeks);
}

/** Share of required skills the profile shows, counted in code so the model never does the maths. */
export function skillMatchPercent(skills: readonly { shown: boolean }[]): number {
  if (skills.length === 0) return 0;
  return Math.round((skills.filter(({ shown }) => shown).length / skills.length) * 100);
}

/** Tidies text read from a file or pasted in, and cuts it to what the API accepts. */
export function cleanDocumentText(text: string): string {
  return (
    text
      .replace(/\r\n?/g, '\n')
      // Postgres text columns cannot hold a null character, which some PDFs contain.
      .replaceAll('\0', '')
      .replace(/[ \t]+\n/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim()
      .slice(0, PREPARATION_LIMITS.resumeMaxChars)
  );
}
