import { describe, expect, it } from 'vitest';
import {
  countedInterviews,
  milestones,
  nextStep,
  readiness,
  topicScores,
  weakTopics,
  type FinishedInterview,
  type TopicGap,
} from './progress.js';

const interview = (id: string, more: Partial<FinishedInterview> = {}): FinishedInterview => ({
  id,
  complete: true,
  overall: 50,
  dimensions: {},
  delivery: null,
  gaps: [],
  topics: {},
  ...more,
});
const gap = (topic: TopicGap['topic'], label: string, question: number): TopicGap => ({
  topic,
  label,
  explanation: '',
  question,
});
const delivery = (fillersPer100: number) => ({
  wordsPerAnswer: 90,
  fillersPer100,
  hedgesPer100: 0,
});

describe('readiness', () => {
  it('averages the latest three scores', () => {
    expect(readiness([])).toBeNull();
    expect(readiness([40])).toBe(40);
    expect(readiness([0, 50, 60, 71])).toBe(60);
  });
  it('leaves out interviews that ended early or have no score', () => {
    const all = [
      interview('a', { complete: false }),
      interview('b', { overall: null }),
      interview('c'),
    ];
    expect(countedInterviews(all).map(({ id }) => id)).toEqual(['c']);
  });
});

describe('topics', () => {
  const day = (number: number) => new Date(Date.UTC(2027, 0, number));
  const on = (number: number, gaps: TopicGap[]) => ({ gaps, endedAt: day(number) });
  it('counts each answer once per topic, and words a topic as the latest interview did', () => {
    const weak = weakTopics(
      [
        on(1, [gap('rag', 'Old wording', 0), gap('agents', 'Tools', 1)]),
        on(2, [gap('rag', 'Chunking', 0), gap('rag', 'Reranking', 0)]),
      ],
      [],
    );
    expect(weak).toMatchObject([
      { topic: 'rag', label: 'Chunking', answers: 2 },
      { topic: 'agents', answers: 1 },
    ]);
  });
  it('forgets gaps that have not come up in three interviews', () => {
    const clean = [on(2, []), on(3, []), on(4, [])];
    expect(weakTopics([on(1, [gap('rag', 'Chunking', 0)]), ...clean], [])).toEqual([]);
  });
  it('clears a topic once its retest is passed, until a later interview shows it again', () => {
    const first = on(1, [gap('rag', 'Chunking', 0), gap('agents', 'Tools', 1)]);
    const passed = [{ topic: 'rag' as const, at: day(2) }];
    expect(weakTopics([first], passed).map(({ topic }) => topic)).toEqual(['agents']);
    const again = on(3, [gap('rag', 'Reranking', 0)]);
    expect(weakTopics([first, again], passed)).toMatchObject([
      { topic: 'rag', label: 'Reranking', answers: 1 },
      { topic: 'agents' },
    ]);
  });
  it('compares the latest score on a topic with its first', () => {
    expect(
      topicScores([
        interview('a', { topics: { rag: 2, agents: 3 } }),
        interview('b', { topics: { rag: 4 } }),
      ]),
    ).toEqual([
      { topic: 'rag', latest: 4, first: 2 },
      { topic: 'agents', latest: 3, first: null },
    ]);
  });
});

describe('milestones', () => {
  it('marks each first once', () => {
    const counted = countedInterviews([
      interview('a', { overall: 48, delivery: delivery(4) }),
      interview('b', { overall: 57, delivery: delivery(3) }),
      interview('c', { overall: 60, delivery: delivery(2), dimensions: { clarity: 4, depth: 3 } }),
      interview('d', { overall: 90, delivery: delivery(0), dimensions: { clarity: 5 } }),
    ]);
    expect(milestones(counted)).toEqual([
      { kind: 'baseline_set', interviewId: 'a', value: 48, from: null, dimension: null },
      { kind: 'first_solid', interviewId: 'c', value: 60, from: null, dimension: null },
      { kind: 'above_baseline', interviewId: 'c', value: 60, from: 48, dimension: null },
      { kind: 'fillers_halved', interviewId: 'c', value: 2, from: 4, dimension: null },
      { kind: 'strong_dimension', interviewId: 'c', value: 4, from: null, dimension: 'clarity' },
    ]);
  });
  it('has none without interviews, and no filler milestone when there were none to lose', () => {
    expect(milestones([])).toEqual([]);
    const counted = countedInterviews([
      interview('a', { delivery: delivery(0) }),
      interview('b', { delivery: delivery(0) }),
    ]);
    expect(milestones(counted).map(({ kind }) => kind)).toEqual(['baseline_set']);
  });
});

describe('the next step', () => {
  const coaching = [{ id: 'old', status: 'done' }];
  const weakTopic = { topic: 'rag' as const, label: 'Chunking', explanation: '', answers: 2 };
  const role = (roleId: string, score: number | null, weak = [weakTopic]) => ({
    roleId,
    readiness: score,
    weakTopics: weak,
  });
  it('goes from adding a role to a baseline, a retest and trying again', () => {
    const interviews = [{ id: 'i', status: 'done' }];
    expect(nextStep({ roles: [], interviews: [], coaching })).toEqual({ kind: 'add_role' });
    expect(nextStep({ roles: [role('a', 50), role('b', null)], interviews, coaching })).toEqual({
      kind: 'take_baseline',
      roleId: 'b',
    });
    expect(nextStep({ roles: [role('a', 50)], interviews, coaching })).toMatchObject({
      kind: 'retest_topic',
      weakTopic,
    });
    expect(nextStep({ roles: [role('a', 50, [])], interviews, coaching })).toEqual({
      kind: 'take_interview',
      roleId: 'a',
    });
  });
  it('offers to score a failed interview again, until a newer one is taken', () => {
    const roles = [role('a', null)];
    const failed = { id: 'f', status: 'failed' };
    expect(nextStep({ roles, interviews: [failed], coaching })).toEqual({
      kind: 'retry_scoring',
      interviewId: 'f',
    });
    const interviews = [{ id: 'i', status: 'done' }, failed];
    expect(nextStep({ roles, interviews, coaching }).kind).toBe('take_baseline');
  });
  it('puts an unfinished interview first, then one being scored', () => {
    const roles = [role('a', null)];
    const scoring = { id: 's', status: 'scoring' };
    expect(
      nextStep({ roles, interviews: [scoring, { id: 'i', status: 'active' }], coaching }),
    ).toEqual({
      kind: 'continue_interview',
      interviewId: 'i',
    });
    expect(nextStep({ roles, interviews: [scoring], coaching }).kind).toBe('await_report');
  });
  it('returns to unfinished practice before anything but an interview', () => {
    const practising = [{ id: 'p', status: 'active' }];
    expect(nextStep({ roles: [], interviews: [], coaching: practising })).toEqual({
      kind: 'continue_coaching',
      sessionId: 'p',
    });
    const interviews = [{ id: 'i', status: 'active' }];
    expect(nextStep({ roles: [], interviews, coaching: practising }).kind).toBe(
      'continue_interview',
    );
  });
  it('does not offer a retest of a gap that names no topic', () => {
    const roles = [role('a', 50, [{ ...weakTopic, topic: 'other' as 'rag' }])];
    expect(nextStep({ roles, interviews: [], coaching }).kind).toBe('take_interview');
  });
});
