import { describe, expect, it } from 'vitest';
import {
  cleanDocumentText,
  creditActivity,
  ledgerAmount,
  overallScore,
  planWeeks,
  redactContactDetails,
  scoreBand,
  selectNextQuestion,
  skillMatchPercent,
  STUDY_RESOURCES,
  usagePeriodStart,
  MAX_USAGE_PERIODS,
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
