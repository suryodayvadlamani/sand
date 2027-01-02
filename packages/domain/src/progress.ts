import { canRetest } from './coaching.js';
import type { Delivery, InterviewDimension, InterviewScores } from './interview.js';
import { scoreBand, type ScoreBand } from './scoring.js';
import type { StudyTopic } from './study-topics.js';

/** How far back readiness and weak topics look, so old results stop counting. */
export const RECENT_INTERVIEWS = 3;

/** One finished interview for a role. */
export type FinishedInterview = {
  id: string;
  /** Whether every question was asked. Only these are compared with each other. */
  complete: boolean;
  overall: number | null;
  dimensions: InterviewScores;
  delivery: Delivery | null;
  gaps: readonly TopicGap[];
  /** Average correctness of the technical answers on each topic. */
  topics: Partial<Record<StudyTopic, number>>;
};
export type TopicGap = {
  topic: StudyTopic;
  label: string;
  explanation: string;
  /** Position of the answer that showed the gap. */
  question: number;
};
type Counted<Interview> = Interview & { complete: true; overall: number };

/** Interviews that count towards progress. The first of them is the baseline. */
export const countedInterviews = <Interview extends FinishedInterview>(
  interviews: readonly Interview[],
): Counted<Interview>[] =>
  interviews.filter(
    (interview): interview is Counted<Interview> =>
      interview.complete && interview.overall !== null,
  );

/** The average of the latest scores, or null before the first. Takes scores oldest first. */
export function readiness(scores: readonly number[]): number | null {
  const recent = scores.slice(-RECENT_INTERVIEWS);
  if (recent.length === 0) return null;
  return Math.round(recent.reduce((sum, score) => sum + score, 0) / recent.length);
}

export type WeakTopic = {
  topic: StudyTopic;
  label: string;
  explanation: string;
  /** How many recent answers showed it. */
  answers: number;
};

export type PassedRetest = { topic: StudyTopic; at: Date };

/**
 * Topics that came up as gaps in the latest interviews, most frequent first.
 * Takes interviews oldest first, and words each topic as the latest one did.
 * Passing a retest clears a topic until a later interview shows it again.
 */
export function weakTopics(
  interviews: readonly (Pick<FinishedInterview, 'gaps'> & { endedAt: Date })[],
  passed: readonly PassedRetest[],
): WeakTopic[] {
  const found = new Map<StudyTopic, WeakTopic>();
  for (const { gaps, endedAt } of interviews.slice(-RECENT_INTERVIEWS).reverse()) {
    const answers = new Map<StudyTopic, Set<number>>();
    for (const { topic, label, explanation, question } of gaps) {
      if (passed.some((retest) => retest.topic === topic && retest.at > endedAt)) continue;
      if (!found.has(topic)) found.set(topic, { topic, label, explanation, answers: 0 });
      answers.set(topic, (answers.get(topic) ?? new Set()).add(question));
    }
    for (const [topic, questions] of answers) {
      const entry = found.get(topic);
      if (entry) entry.answers += questions.size;
    }
  }
  return [...found.values()].sort((a, b) => b.answers - a.answers);
}

export type TopicScore = { topic: StudyTopic; latest: number; first: number | null };

/** Each topic's latest score beside its first. `first` is null when it came up only once. */
export function topicScores(
  interviews: readonly Pick<FinishedInterview, 'topics'>[],
): TopicScore[] {
  const scores = new Map<StudyTopic, number[]>();
  for (const { topics } of interviews) {
    for (const [topic, score] of Object.entries(topics) as [StudyTopic, number][]) {
      scores.set(topic, [...(scores.get(topic) ?? []), score]);
    }
  }
  return [...scores].map(([topic, values]) => ({
    topic,
    latest: values.at(-1) ?? 0,
    first: values.length > 1 ? (values[0] ?? null) : null,
  }));
}

export const MILESTONES = [
  'baseline_set',
  'first_solid',
  'above_baseline',
  'fillers_halved',
  'strong_dimension',
] as const;
export type MilestoneKind = (typeof MILESTONES)[number];
export type Milestone = {
  kind: MilestoneKind;
  interviewId: string;
  /** The score or count reached, and where it started when that matters. */
  value: number;
  from: number | null;
  dimension: InterviewDimension | null;
};

/** Points above the baseline that are worth marking. */
const BASELINE_GAIN = 10;
const STRONG_DIMENSION_SCORE = 4;
const SOLID_BANDS: readonly ScoreBand[] = ['solid', 'strong'];

/** Firsts in one role's counted interviews, oldest first. Each kind happens at most once. */
export function milestones(interviews: readonly Counted<FinishedInterview>[]): Milestone[] {
  const [baseline] = interviews;
  if (!baseline) return [];
  const reached = new Map<MilestoneKind, Milestone>();
  for (const { id: interviewId, overall, delivery, dimensions } of interviews) {
    const mark = (
      kind: MilestoneKind,
      value: number,
      more: Partial<Pick<Milestone, 'from' | 'dimension'>> = {},
    ): void => {
      if (reached.has(kind)) return;
      reached.set(kind, { kind, interviewId, value, from: null, dimension: null, ...more });
    };
    if (interviewId === baseline.id) mark('baseline_set', overall);
    if (SOLID_BANDS.includes(scoreBand(overall))) mark('first_solid', overall);
    if (overall - baseline.overall >= BASELINE_GAIN) {
      mark('above_baseline', overall, { from: baseline.overall });
    }
    const before = baseline.delivery?.fillersPer100 ?? 0;
    if (delivery && before > 0 && delivery.fillersPer100 <= before / 2) {
      mark('fillers_halved', delivery.fillersPer100, { from: before });
    }
    const [strongest] = (Object.entries(dimensions) as [InterviewDimension, number][]).sort(
      ([, a], [, b]) => b - a,
    );
    if (strongest && strongest[1] >= STRONG_DIMENSION_SCORE) {
      mark('strong_dimension', strongest[1], { dimension: strongest[0] });
    }
  }
  return [...reached.values()];
}

export type NextStep =
  | { kind: 'continue_interview'; interviewId: string }
  | { kind: 'continue_coaching'; sessionId: string }
  | { kind: 'add_role' }
  | { kind: 'await_report'; interviewId: string }
  | { kind: 'retry_scoring'; interviewId: string }
  | { kind: 'take_baseline'; roleId: string }
  | { kind: 'retest_topic'; roleId: string; weakTopic: WeakTopic }
  | { kind: 'take_interview'; roleId: string };

/** The one thing to do next. Takes everything newest first. */
export function nextStep({
  roles,
  interviews,
  coaching,
}: {
  roles: readonly { roleId: string; readiness: number | null; weakTopics: readonly WeakTopic[] }[];
  interviews: readonly { id: string; status: string }[];
  coaching: readonly { id: string; status: string }[];
}): NextStep {
  const active = interviews.find(({ status }) => status === 'active');
  if (active) return { kind: 'continue_interview', interviewId: active.id };
  const practising = coaching.find(({ status }) => status === 'active');
  if (practising) return { kind: 'continue_coaching', sessionId: practising.id };
  const scoring = interviews.find(({ status }) => status === 'scoring');
  if (scoring) return { kind: 'await_report', interviewId: scoring.id };
  const [newest] = interviews;
  if (newest?.status === 'failed') return { kind: 'retry_scoring', interviewId: newest.id };
  const [latest] = roles;
  if (!latest) return { kind: 'add_role' };
  const unmeasured = roles.find((role) => role.readiness === null);
  if (unmeasured) return { kind: 'take_baseline', roleId: unmeasured.roleId };
  const weakTopic = latest.weakTopics.find(({ topic }) => canRetest(topic));
  if (weakTopic) return { kind: 'retest_topic', roleId: latest.roleId, weakTopic };
  return { kind: 'take_interview', roleId: latest.roleId };
}
