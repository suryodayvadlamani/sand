import { competencySchema } from '@sanvad/contracts';
import { describe, expect, it } from 'vitest';
import { QUESTION_BANK } from './question-bank.js';

describe('question bank', () => {
  it('has unique slugs', () => {
    expect(new Set(QUESTION_BANK.map(({ slug }) => slug)).size).toBe(QUESTION_BANK.length);
  });
  it.each(competencySchema.options)('covers %s with a range of questions', (competency) => {
    expect(
      QUESTION_BANK.filter((item) => item.competency === competency).length,
    ).toBeGreaterThanOrEqual(4);
  });
});
