export type Plan = {
  id: 'free' | 'monthly';
  name: string;
  priceInr: number;
  period: string;
  summary: string;
};

/**
 * Plan facts shown on the pricing page. Included answers for paid plans are
 * deliberately absent: they are set after the model evaluation (build phase 3).
 */
export const PLANS: readonly Plan[] = [
  {
    id: 'free',
    name: 'Free',
    priceInr: 0,
    period: 'once',
    summary: 'Try scored practice before you pay.',
  },
  {
    id: 'monthly',
    name: '30-day plan',
    priceInr: 899,
    period: '30 days',
    summary: 'Regular practice in the weeks before your interviews.',
  },
];

/** Limits shared by forms and server validation. */
export const INPUT_LIMITS = {
  answerMinChars: 20,
  answerMaxChars: 5_000,
  targetRoleMaxChars: 120,
  experienceMaxChars: 2_000,
  currentRoleMaxChars: 120,
  projectsMaxChars: 2_000,
  educationMaxChars: 500,
  maxSkills: 30,
  skillMaxChars: 40,
} as const;
