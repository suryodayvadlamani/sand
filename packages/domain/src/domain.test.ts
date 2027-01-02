import { describe, expect, it } from 'vitest';
import {
  deliveryOf,
  dimensionsFor,
  interviewOverall,
  isQuoteFrom,
  questionResults,
  questionStatus,
  summarizeInterview,
  unsupportedFigures,
  cleanDocumentText,
  creditActivity,
  ledgerAmount,
  overallScore,
  planWeeks,
  hideContactDetails,
  redactContactDetails,
  restoreContactDetails,
  scoreBand,
  selectNextQuestion,
  skillMatchPercent,
  STUDY_RESOURCES,
  usagePeriodStart,
  MAX_USAGE_PERIODS,
  unsupportedTerms,
} from './index.js';

const uniform = (score: number) => ({
  relevance: score,
  structure: score,
  evidence: score,
  depth: score,
  clarity: score,
});

describe('scoring', () => {
  it('spans 0 to 100', () => {
    expect([1, 3, 5].map((score) => overallScore(uniform(score)))).toEqual([0, 50, 100]);
  });
  it('rejects scores outside the rubric', () => {
    expect(() => overallScore(uniform(6))).toThrow(RangeError);
  });
  it.each([
    [0, 'needs_work'],
    [35, 'developing'],
    [60, 'solid'],
    [80, 'strong'],
  ] as const)('puts %d in %s', (score, band) => {
    expect(scoreBand(score)).toBe(band);
  });
});

describe('credits', () => {
  it('nets to the price when committed and to zero when released', () => {
    expect(ledgerAmount('reserve', 1) + ledgerAmount('commit', 1)).toBe(-1);
    expect(ledgerAmount('reserve', 1) + ledgerAmount('release', 1)).toBe(0);
  });
  it('shows the balance after each entry, leaving out settlements that moved nothing', () => {
    const activity = creditActivity(9, [
      { kind: 'release', amount: 1 },
      { kind: 'reserve', amount: -1 },
      { kind: 'commit', amount: 0 },
      { kind: 'reserve', amount: -1 },
      { kind: 'grant', amount: 10 },
    ]);
    expect(activity.map(({ kind, balanceAfter }) => [kind, balanceAfter])).toEqual([
      ['release', 9],
      ['reserve', 8],
      ['reserve', 9],
      ['grant', 10],
    ]);
  });
  it.each([0, -1, 1.5])('rejects %d credits', (n) => {
    expect(() => ledgerAmount('grant', n)).toThrow(RangeError);
  });
});

describe('contact redaction', () => {
  it.each([
    'mail asha.k+jobs@example.co.in now',
    'call +91 98765 43210 now',
    'call 9876543210 now',
    'call +1 415 555 0134 now',
    'see https://linkedin.com/in/asha now',
    'see linkedin.com/in/asha now',
  ])('removes contact details from "%s"', (text) => {
    expect(redactContactDetails(text)).toMatch(
      /^(mail|call|see) \[(email|phone|link) removed\] now$/,
    );
  });
  it('keeps achievements and dates intact', () => {
    const text =
      'Cut costs by 32% (₹12,50,000) from 2019-2023 for 1200000 users; p95 fell 900ms to 210ms';
    expect(redactContactDetails(text)).toBe(text);
  });
});

describe('tailoring a resume', () => {
  const resume =
    'Asha\nasha@example.com, +91 98765 43210\nSee https://asha.dev/work\nWrite to asha@example.com';
  it('hides contact details behind markers and puts them back', () => {
    const { text, contacts } = hideContactDetails(resume);
    expect(text).not.toMatch(/asha@|98765|asha\.dev/);
    expect(contacts).toHaveLength(3);
    expect(restoreContactDetails(text, contacts)).toEqual({ text: resume, missing: [] });
  });
  it('keeps a link and an email that touch each other whole', () => {
    const header = 'github.com/asha|asha@example.com|+919876543210 Pune';
    const { text, contacts } = hideContactDetails(header);
    expect(text).not.toMatch(/asha|98765/);
    expect(restoreContactDetails(text, contacts)).toEqual({ text: header, missing: [] });
  });
  it('says which details were left out, and drops markers it never made', () => {
    expect(restoreContactDetails('[contact-2] [contact-9]', ['a@b.co', '$& 1'])).toEqual({
      text: '$& 1 ',
      missing: ['a@b.co'],
    });
  });
  it('finds words taken from the job that the resume never used', () => {
    const terms = ['SQL', 'Node.js', 'Go', 'User research', 'Roadmapping'];
    const original = 'Built node js services at Google. SQL.';
    const tailored = 'Node.js services at Google, with SQL and user-research.';
    expect(unsupportedTerms(terms, tailored, original)).toEqual(['User research']);
  });
});

describe('question selection', () => {
  const bank = [
    { id: 'a', competency: 'leadership' },
    { id: 'b', competency: 'ownership' },
    { id: 'c', competency: 'ownership' },
  ];
  it('prefers unseen questions in the weakest competency', () => {
    const next = selectNextQuestion(bank, {
      seenQuestionIds: ['b'],
      averageByCompetency: { leadership: 80, ownership: 40 },
    });
    expect(next?.id).toBe('c');
  });
  it('falls back to the question seen longest ago', () => {
    const next = selectNextQuestion(bank, {
      seenQuestionIds: ['a', 'b', 'c', 'b'],
      averageByCompetency: {},
    });
    expect(next?.id).toBe('c');
  });
  it('returns nothing for an empty bank', () => {
    const empty: typeof bank = [];
    const next = selectNextQuestion(empty, { seenQuestionIds: [], averageByCompetency: {} });
    expect(next).toBeUndefined();
  });
});

describe('usage periods', () => {
  // A Wednesday, late in the UTC day.
  const now = new Date('2026-12-23T22:30:00Z');
  it.each([
    ['day', 1, '2026-12-23'],
    ['day', 7, '2026-12-17'],
    ['week', 1, '2026-12-21'],
    ['week', 2, '2026-12-14'],
    ['month', 1, '2026-12-01'],
    ['month', 12, '2026-01-01'],
    ['month', 13, '2025-12-01'],
  ] as const)('starts %s x%d at %s', (period, count, start) => {
    expect(usagePeriodStart(period, count, now).toISOString()).toBe(`${start}T00:00:00.000Z`);
  });
  it('treats Sunday as the end of the week, not the start', () => {
    expect(usagePeriodStart('week', 1, new Date('2026-12-27T12:00:00Z')).toISOString()).toBe(
      '2026-12-21T00:00:00.000Z',
    );
  });
  it('does not skip a month from the 31st', () => {
    expect(usagePeriodStart('month', 2, new Date('2026-03-31T12:00:00Z')).toISOString()).toBe(
      '2026-02-01T00:00:00.000Z',
    );
  });
  it.each([0, 1.5, MAX_USAGE_PERIODS + 1])('rejects %d periods', (count) => {
    expect(() => usagePeriodStart('day', count, now)).toThrow(RangeError);
  });
});

describe('prep plan', () => {
  const now = new Date('2027-01-02T10:00:00Z');
  it.each([
    [null, 4],
    ['2026-12-01', 4],
    ['2027-01-05', 1],
    ['2027-01-20', 3],
    ['2027-12-01', 8],
  ])('plans for an interview on %s over %i weeks', (date, weeks) => {
    expect(planWeeks(date, now)).toBe(weeks);
  });
  it('counts the share of skills shown', () => {
    expect(skillMatchPercent([{ shown: true }, { shown: true }, { shown: false }])).toBe(67);
    expect(skillMatchPercent([])).toBe(0);
  });
  it('tidies document text', () => {
    expect(cleanDocumentText(' A \r\n\n\n\nB\0 ')).toBe('A\n\nB');
  });
  it('links only to secure pages', () => {
    for (const { url } of Object.values(STUDY_RESOURCES)) expect(url).toMatch(/^https:\/\//);
  });
});

describe('interview scoring', () => {
  it('weighs each group equally and runs from 0 to 100', () => {
    expect(interviewOverall({})).toBeNull();
    expect(interviewOverall({ depth: 1, clarity: 1 })).toBe(0);
    expect(interviewOverall({ depth: 5, clarity: 5 })).toBe(100);
    // One technical score counts as much as three communication scores.
    expect(interviewOverall({ depth: 5, clarity: 1, directness: 1, confidence: 1 })).toBe(50);
  });
  it('counts a skipped question as the lowest score in its own dimensions only', () => {
    const { dimensions } = summarizeInterview([
      { kind: 'behavioural', scores: { impact: 4, clarity: 4 } },
      { kind: 'behavioural', scores: null },
    ]);
    expect(dimensions).toMatchObject({ impact: 2.5, clarity: 2.5, ownership: 1 });
    expect(dimensions).not.toHaveProperty('depth');
    expect(summarizeInterview([])).toEqual({ dimensions: {}, overall: null });
  });
  it('tells scored, skipped, unscored and unanswered questions apart', () => {
    const turn = (questionIndex: number, skipped = false) =>
      ({ questionIndex, speaker: 'candidate', skipped }) as const;
    const ask = (position: number, scored: boolean) => ({
      position,
      kind: 'technical' as const,
      evaluation: scored
        ? { scores: dimensionsFor('technical').map((dimension) => ({ dimension, score: 3 })) }
        : null,
    });
    const questions = [ask(0, true), ask(1, false), ask(2, false), ask(3, false)];
    // The first question is answered and only its follow-up skipped.
    const turns = [turn(0), turn(0, true), turn(1, true), turn(2)];
    expect(questions.map((question) => questionStatus(question, turns))).toEqual([
      'scored',
      'skipped',
      'not_scored',
      'not_answered',
    ]);
    expect(questionResults(questions, turns)).toHaveLength(2);
  });
});

describe('checks on what was said', () => {
  it('accepts only quotes that are really in the answer', () => {
    const answer = 'We cut “failed payments”  by a third, and I led it.';
    expect(isQuoteFrom('we cut failed payments by a third...', answer)).toBe(true);
    expect(isQuoteFrom('we cut costs', answer)).toBe(false);
    expect(isQuoteFrom('', answer)).toBe(false);
    expect(isQuoteFrom('…...', answer)).toBe(false);
  });
  it('finds figures the person never gave', () => {
    const answer = 'We saved 1,200 hours in 2024 across 40 teams.';
    expect(unsupportedFigures('Saved 1200 hours for 40 teams in 2024.', answer)).toEqual([]);
    expect(unsupportedFigures('Saved 4 hours and 35%.', answer)).toEqual(['4', '35']);
  });

  it('checks long runs of dots quickly', () => {
    const dots = '.'.repeat(200_000);
    const started = Date.now();
    expect(isQuoteFrom(`a${dots}b`, 'a')).toBe(false);
    expect(unsupportedFigures(`1${dots}2`, '1')).toEqual([`1${dots}2`]);
    expect(Date.now() - started).toBeLessThan(1000);
  });
  it('counts words, fillers and hedges', () => {
    expect(deliveryOf([])).toBeNull();
    expect(deliveryOf(['I think we basically shipped it on time'])).toEqual({
      wordsPerAnswer: 8,
      fillersPer100: 12.5,
      hedgesPer100: 12.5,
    });
  });
});
