import type {
  CallType,
  PracticeFeedback,
  ResumeProfile,
  RolePlan,
  StructuredRequest,
  TaskOutput,
} from '@sanvad/ai';
import { setTimeout as delay } from 'node:timers/promises';
import type { CompletionOptions, LlmClient, LlmCompletion } from './llm-client.js';

const CHUNK_CHARS = 40;
const CHUNK_DELAY_MS = 15;
const NO_USAGE = { inputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0, outputTokens: 0 };

/**
 * Stand-in for local work and tests without an API key. It looks only at length
 * and digits, so its feedback is not a judgement; clients label it as simulated
 * and configuration forbids it in production.
 */
export class SimulatedLlmClient implements LlmClient {
  async complete(
    request: StructuredRequest<unknown>,
    { onText }: CompletionOptions,
  ): Promise<LlmCompletion> {
    const text = JSON.stringify(SIMULATIONS[request.callType](request.input));
    for (let end = CHUNK_CHARS; end < text.length; end += CHUNK_CHARS) {
      onText(text.slice(0, end));
      await delay(CHUNK_DELAY_MS);
    }
    onText(text);
    return {
      model: 'simulated',
      text,
      outcome: 'complete',
      refusalCategory: null,
      usage: NO_USAGE,
      costMicroUsd: 0,
      simulated: true,
    };
  }
}

const SIMULATIONS: { [C in CallType]: (input: string) => TaskOutput<C> } = {
  practice_feedback: simulateFeedback,
  resume_profile: simulateResumeProfile,
  role_plan: simulateRolePlan,
};

/** Copies what simple patterns can find; it does not understand the resume. */
function simulateResumeProfile(input: string): ResumeProfile {
  const years = /(\d{1,2})\+? years/.exec(input)?.[1];
  const known = ['Python', 'SQL', 'AWS', 'Roadmapping', 'User research', 'Analytics'];
  return {
    currentRole: '',
    experienceLevel: 'mid',
    yearsOfExperience: years ? Number(years) : null,
    skills: known.filter((skill) => input.toLowerCase().includes(skill.toLowerCase())),
    experienceSummary: 'Simulated summary: no AI model read this resume.',
    projects: '',
    education: '',
  };
}

function simulateRolePlan(input: string): RolePlan {
  const title = /"jobTitle": "([^"]+)"/.exec(input)?.[1] ?? 'Target role';
  const weeks = Number(/"weeksToPlan": (\d+)/.exec(input)?.[1] ?? 4);
  return {
    title,
    company: '',
    summary: 'Simulated analysis: no AI model read this job description.',
    requiredSkills: [
      { name: 'Communication', shown: true },
      { name: 'Problem solving', shown: true },
      { name: 'Stakeholder management', shown: false },
      { name: 'Measuring results', shown: false },
    ],
    niceToHave: ['Mentoring'],
    rounds: [
      { name: 'Recruiter screen', tests: 'Motivation and background' },
      { name: 'Role interview', tests: 'How you work on the problems in this job' },
      { name: 'Behavioural', tests: 'Ownership and collaboration' },
    ],
    weeks: Array.from({ length: weeks }, (_, index) => ({
      focus: index === weeks - 1 ? 'Polish' : `Gap ${index + 1}`,
      tasks: [
        {
          text: `Write one story about a result you own (${index + 1})`,
          topic: 'behavioural_stories',
        },
        { text: `Explain one past decision in two minutes (${index + 1})`, topic: 'communication' },
        { text: `Answer one practice question aloud (${index + 1})`, topic: 'mock_interview' },
      ],
    })),
  };
}

function simulateFeedback(input: string): PracticeFeedback {
  const answer = input.slice(input.lastIndexOf('<candidate_answer>'));
  const words = answer.split(/\s+/).length;
  const hasFigure = /\d/.test(answer);
  const lengthScore = words > 120 ? 4 : words > 60 ? 3 : 2;
  return {
    summary: `Simulated feedback: your answer is about ${words} words and ${hasFigure ? 'includes' : 'does not include'} a figure.`,
    strengths: hasFigure ? ['You included a number, which makes a result easier to believe.'] : [],
    gaps: hasFigure
      ? ['Say what you personally did at each step.']
      : ['Add one measurable result.'],
    betterAnswerOutline: [
      'Set the scene in one sentence.',
      'Describe the two or three actions you took.',
      'Finish with the result: [measured outcome].',
    ],
    retryHint: hasFigure
      ? 'Spell out your own actions.'
      : 'End with a number that shows the result.',
    scores: {
      relevance: 3,
      structure: lengthScore,
      evidence: hasFigure ? 4 : 2,
      depth: lengthScore,
      clarity: 3,
    },
  };
}
