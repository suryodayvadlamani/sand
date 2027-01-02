import { describe, expect, it } from 'vitest';
import {
  createTargetRoleSchema,
  practiceStreamEventSchema,
  submitAnswerSchema,
  updateProfileSchema,
} from './index.js';
import { buildOpenApiDocument } from './openapi.js';

const submission = {
  submissionId: '0b5ff2c4-6a0f-4a53-9a39-0d5cc9c3c8ad',
  questionId: 'c0a1b4f0-5c86-4c9a-8f54-0a9b4f0c7e11',
  answer: 'I led the migration of our billing service.',
  hintUsed: false,
};

describe('contracts', () => {
  it('accepts a valid submission', () => {
    expect(submitAnswerSchema.parse(submission)).toEqual(submission);
  });
  it.each([
    ['answers over the cap', { answer: 'x'.repeat(5_001) }],
    ['answers that are only spaces', { answer: ' '.repeat(50) }],
    ['unknown fields', { credits: 100 }],
  ])('rejects %s', (_name, patch) => {
    expect(submitAnswerSchema.safeParse({ ...submission, ...patch }).success).toBe(false);
  });
  it('rejects mass assignment on the profile', () => {
    const profile = {
      targetRole: 'SRE',
      experienceLevel: 'mid',
      yearsOfExperience: 4,
      skills: [],
      experienceSummary: '',
    };
    expect(updateProfileSchema.safeParse(profile).success).toBe(true);
    expect(updateProfileSchema.safeParse({ ...profile, userId: 'someone-else' }).success).toBe(
      false,
    );
  });
  it('needs a title or a job description for a role', () => {
    const role = { title: '', jobDescription: '', interviewDate: null };
    expect(createTargetRoleSchema.safeParse(role).success).toBe(false);
    expect(createTargetRoleSchema.safeParse({ ...role, title: 'PM' }).success).toBe(true);
  });
  it('accepts partial feedback while streaming', () => {
    const event = { type: 'partial', feedback: { summary: 'Good st' } };
    expect(practiceStreamEventSchema.safeParse(event).success).toBe(true);
  });
  it('documents every route with the shared error body', () => {
    const { paths } = buildOpenApiDocument();
    for (const operations of Object.values(paths ?? {})) {
      for (const operation of Object.values(operations)) {
        expect(operation).toHaveProperty('responses.default');
      }
    }
  });
});
