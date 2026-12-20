export type SelectableQuestion = { id: string; competency: string };
export type SelectionHistory = {
  /** Question ids the person answered or skipped, most recent first. */
  seenQuestionIds: readonly string[];
  /** Mean overall score per competency; competencies without attempts are absent. */
  averageByCompetency: Readonly<Record<string, number>>;
};

const UNPRACTISED_SCORE = 0;

/**
 * Picks the next practice question: unseen before seen, weakest competency
 * first, then the one seen longest ago. Ties break at random.
 */
export function selectNextQuestion<Q extends SelectableQuestion>(
  questions: readonly Q[],
  history: SelectionHistory,
  random: () => number = Math.random,
): Q | undefined {
  const recency = new Map<string, number>();
  history.seenQuestionIds.forEach((id, index) => {
    if (!recency.has(id)) recency.set(id, index);
  });
  return questions
    .map((question) => ({
      question,
      // Higher index means seen longer ago; unseen questions outrank every seen one.
      age: recency.get(question.id) ?? Number.POSITIVE_INFINITY,
      score: history.averageByCompetency[question.competency] ?? UNPRACTISED_SCORE,
      tieBreak: random(),
    }))
    .sort((a, b) => {
      if (a.age === b.age) return a.score - b.score || a.tieBreak - b.tieBreak;
      return b.age > a.age ? 1 : -1;
    })[0]?.question;
}
