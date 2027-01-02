import { describe, expect, it } from 'vitest';
import { canRetest, coachingScores, retestPassed } from './coaching.js';

describe('coached practice', () => {
  it('averages first and latest tries, leaving skipped questions out', () => {
    expect(coachingScores([[40, 70], [60], []])).toEqual({ first: 50, latest: 65 });
    expect(coachingScores([[], []])).toEqual({ first: null, latest: null });
  });
  it('passes a retest on solid first tries at every question', () => {
    expect(retestPassed([[60], [55], [65]])).toBe(true);
    expect(retestPassed([[90], [90], []])).toBe(false);
    expect(retestPassed([])).toBe(false);
  });
  it('does not pass a retest on tries that followed feedback', () => {
    expect(
      retestPassed([
        [30, 90],
        [30, 90],
      ]),
    ).toBe(false);
  });
  it('can only retest something that can be asked about', () => {
    expect(
      ['rag', 'communication', 'other', 'mock_interview'].map((t) => canRetest(t as 'rag')),
    ).toEqual([true, true, false, false]);
  });
});
