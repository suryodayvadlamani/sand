import { MAX_DIMENSION_SCORE, MIN_DIMENSION_SCORE } from './scoring.js';

/** What a mock interview covers. */
export const INTERVIEW_KINDS = ['mixed', 'behavioural', 'technical'] as const;
export type InterviewKind = (typeof INTERVIEW_KINDS)[number];
export const INTERVIEW_QUESTION_KINDS = ['behavioural', 'technical'] as const;
export type InterviewQuestionKind = (typeof INTERVIEW_QUESTION_KINDS)[number];

export const INTERVIEW_LIMITS = {
  questions: 5,
  maxFollowUps: 2,
  questionMaxChars: 600,
  followUpMaxChars: 600,
  /** Earlier questions for the same role that a new interview should not repeat. */
  questionsToAvoid: 20,
} as const;

/** One credit per question. Questions that are never scored are given back. */
export const MOCK_INTERVIEW_COST_CREDITS = INTERVIEW_LIMITS.questions;

const BEHAVIOURAL = ['structure', 'ownership', 'impact', 'reflection', 'relevance'] as const;
const TECHNICAL = ['correctness', 'depth', 'tradeoffs'] as const;
const COMMUNICATION = ['clarity', 'conciseness', 'directness', 'confidence'] as const;

export const INTERVIEW_DIMENSION_GROUPS = {
  behavioural: BEHAVIOURAL,
  technical: TECHNICAL,
  communication: COMMUNICATION,
} as const;
export type InterviewDimensionGroup = keyof typeof INTERVIEW_DIMENSION_GROUPS;
export const INTERVIEW_DIMENSIONS = [...BEHAVIOURAL, ...TECHNICAL, ...COMMUNICATION] as const;
export type InterviewDimension = (typeof INTERVIEW_DIMENSIONS)[number];
export type InterviewScores = Partial<Record<InterviewDimension, number>>;

/** Every answer is scored on how it is told, plus either the story or the substance. */
export const dimensionsFor = (kind: InterviewQuestionKind): readonly InterviewDimension[] => [
  ...INTERVIEW_DIMENSION_GROUPS[kind],
  ...COMMUNICATION,
];

const average = (values: readonly number[]): number =>
  values.reduce((sum, value) => sum + value, 0) / values.length;
const oneDecimal = (value: number): number => Math.round(value * 10) / 10;

/** From 0 to 100, like a practice answer. Each group counts equally, however many parts it has. */
export function interviewOverall(scores: InterviewScores): number | null {
  const groups = Object.values(INTERVIEW_DIMENSION_GROUPS)
    .map((group: readonly InterviewDimension[]) =>
      group.flatMap((dimension) => scores[dimension] ?? []),
    )
    .filter((values) => values.length > 0)
    .map(average);
  if (groups.length === 0) return null;
  const range = MAX_DIMENSION_SCORE - MIN_DIMENSION_SCORE;
  return Math.round(((average(groups) - MIN_DIMENSION_SCORE) / range) * 100);
}

/** `scores` is null for a question the person skipped, which counts as the lowest score. */
export type QuestionResult = { kind: InterviewQuestionKind; scores: InterviewScores | null };

/** Averages every question's scores. Computed in code so the model never does the maths. */
export function summarizeInterview(results: readonly QuestionResult[]): {
  dimensions: InterviewScores;
  overall: number | null;
} {
  const averages: InterviewScores = {};
  for (const dimension of INTERVIEW_DIMENSIONS) {
    const values = results.flatMap(({ kind, scores }) => {
      if (scores) return scores[dimension] ?? [];
      return dimensionsFor(kind).includes(dimension) ? MIN_DIMENSION_SCORE : [];
    });
    if (values.length > 0) averages[dimension] = average(values);
  }
  return {
    overall: interviewOverall(averages),
    dimensions: Object.fromEntries(
      Object.entries(averages).map(([dimension, value]) => [dimension, oneDecimal(value)]),
    ),
  };
}

export type Delivery = { wordsPerAnswer: number; fillersPer100: number; hedgesPer100: number };

const WORD = /[\p{L}\p{N}][\p{L}\p{N}\p{M}’'-]*/gu;
const FILLER = /\b(?:um+|uh+|erm|you know|basically|actually|literally|honestly|so yeah)\b/gi;
const HEDGE =
  /\b(?:i think|maybe|i guess|probably|sort of|kind of|not sure|i believe|i suppose)\b/gi;
const count = (text: string, pattern: RegExp): number => text.match(pattern)?.length ?? 0;

/** Counted from the person's own words, so these are exact rather than a judgement. */
export function deliveryOf(answers: readonly string[]): Delivery | null {
  const words = answers.reduce((sum, answer) => sum + count(answer, WORD), 0);
  if (words === 0) return null;
  const per100 = (pattern: RegExp): number =>
    oneDecimal((answers.reduce((sum, answer) => sum + count(answer, pattern), 0) / words) * 100);
  return {
    wordsPerAnswer: Math.round(words / answers.length),
    fillersPer100: per100(FILLER),
    hedgesPer100: per100(HEDGE),
  };
}

const plain = (text: string): string =>
  text
    .toLowerCase()
    .replace(/[“”"'’‘`]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

/** A loop, because `/[.…]+$/` takes quadratic time on a long run of dots. */
const withoutTrailingDots = (text: string): string => {
  let end = text.length;
  while (end > 0 && (text[end - 1] === '.' || text[end - 1] === '…')) end -= 1;
  return text.slice(0, end);
};

/** Whether a quote really appears in what the person said, ignoring case, quote marks and spacing. */
export function isQuoteFrom(quote: string, source: string): boolean {
  const wanted = withoutTrailingDots(plain(quote));
  return wanted !== '' && plain(source).includes(wanted);
}

const figuresIn = (text: string): string[] =>
  (text.match(/\d[\d.,]*/g) ?? []).map((figure) => withoutTrailingDots(figure.replaceAll(',', '')));

/** Figures in a rewritten answer that the person never gave, so they can be warned. */
export function unsupportedFigures(text: string, source: string): string[] {
  const given = new Set(figuresIn(source));
  return [...new Set(figuresIn(text))].filter((figure) => !given.has(figure));
}

export type InterviewProgress = { questionIndex: number; followUps: number };

/** Whether the interviewer may still ask a follow-up. Otherwise the next planned question comes. */
export const canFollowUp = ({ followUps }: InterviewProgress): boolean =>
  followUps < INTERVIEW_LIMITS.maxFollowUps;

const TRANSITIONS = ['Thank you.', 'Thanks for that.', 'Understood, thank you.', 'Okay, thanks.'];

export const openingLine = (role: string, questions: number): string =>
  `Thanks for making the time today. This is an interview for the ${role} role. I have ${questions} questions, and I may follow up on your answers. Let’s begin.`;
export const nextQuestionLine = (questionIndex: number, question: string): string =>
  `${TRANSITIONS[questionIndex % TRANSITIONS.length] ?? 'Thank you.'} ${question}`;
export const CLOSING_LINE = 'That is all I wanted to ask. Thank you for your time.';
export const SKIP_LINE = 'I would like to skip this question.';

type AskedQuestion = {
  position: number;
  kind: InterviewQuestionKind;
  evaluation: { scores: readonly { dimension: InterviewDimension; score: number }[] } | null;
};
type Turn = { questionIndex: number; speaker: 'interviewer' | 'candidate'; skipped: boolean };
export type QuestionStatus = 'scored' | 'skipped' | 'not_scored' | 'not_answered';

/** Skipping a follow-up still leaves the question answered. */
export function questionStatus(question: AskedQuestion, turns: readonly Turn[]): QuestionStatus {
  const replies = turns.filter(
    ({ questionIndex, speaker }) => questionIndex === question.position && speaker === 'candidate',
  );
  if (replies.length === 0) return 'not_answered';
  if (replies.every(({ skipped }) => skipped)) return 'skipped';
  return question.evaluation ? 'scored' : 'not_scored';
}

/** What counts towards the score: answers that were scored, and skips. */
export const questionResults = (
  questions: readonly AskedQuestion[],
  turns: readonly Turn[],
): QuestionResult[] =>
  questions.flatMap((question) => {
    const status = questionStatus(question, turns);
    if (status === 'skipped') return { kind: question.kind, scores: null };
    if (status !== 'scored' || !question.evaluation) return [];
    const scores: InterviewScores = Object.fromEntries(
      question.evaluation.scores.map(({ dimension, score }) => [dimension, score]),
    );
    return { kind: question.kind, scores };
  });
