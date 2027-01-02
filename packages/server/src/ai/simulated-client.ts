import type {
  CoachingPlan,
  CallType,
  InterviewMove,
  InterviewPlan,
  InterviewScoring,
  PracticeFeedback,
  ResumeProfile,
  ResumeTailoring,
  RolePlan,
  StructuredRequest,
  TaskOutput,
} from '@sanvad/ai';
import { INTERVIEW_DIMENSIONS, INTERVIEW_LIMITS } from '@sanvad/domain';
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
  resume_tailoring: simulateResumeTailoring,
  role_plan: simulateRolePlan,
  interview_plan: simulateInterviewPlan,
  coaching_plan: simulateCoachingPlan,
  interview_move: simulateInterviewMove,
  interview_scoring: simulateInterviewScoring,
  interview_debrief: () => ({
    headline: 'Simulated debrief: no AI model read this interview.',
    strengths: ['You answered in full sentences.'],
    fixFirst: ['Add one measurable result to each story.'],
    nextSteps: ['Write down the result of your two strongest projects.'],
  }),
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

/** Returns the resume as it was, with a note that nothing was tailored. */
function simulateResumeTailoring(input: string): ResumeTailoring {
  const block = /<resume>\n([^<]*)\n<\/resume>/.exec(input)?.[1] ?? '{"text":""}';
  const { text } = JSON.parse(block) as { text: string };
  return {
    summary: 'Simulated version: no AI model read your resume or this job.',
    text: `${text}\n\nSIMULATED\n- This line stands in for the changes an AI model would make.`,
    changes: ['Added a simulated section at the end.'],
    gaps: ['Measuring results'],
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

function simulateInterviewPlan(input: string): InterviewPlan {
  const type = /"interviewType": "(\w+)"/.exec(input)?.[1] ?? 'mixed';
  const behavioural = [
    'Tell me about a project you are proud of.',
    'Describe a time you disagreed with a colleague.',
    'Tell me about a goal you missed.',
    'Describe a decision you made with little information.',
    'Tell me about a time you changed how your team works.',
  ];
  const technical = [
    'How would you decide what to build first for a new product?',
    'How would you measure whether a launch worked?',
    'When would you choose a simple solution over a flexible one?',
    'How would you find the cause of a sudden drop in usage?',
    'Walk me through how you would plan a risky migration.',
  ];
  return {
    questions: Array.from({ length: INTERVIEW_LIMITS.questions }, (_, index) => {
      const isTechnical = type === 'technical' || (type === 'mixed' && index % 2 === 1);
      return {
        kind: isTechnical ? 'technical' : 'behavioural',
        topic: isTechnical ? 'prioritisation' : 'behavioural_stories',
        text: (isTechnical ? technical : behavioural)[index] ?? '',
        lookFor: ['A clear decision', 'A result'],
      };
    }),
  };
}

function simulateCoachingPlan(input: string): CoachingPlan {
  const count = Number(/"numberOfQuestions": (\d+)/.exec(input)?.[1] ?? 1);
  const type = /"practiceType": "(\w+)"/.exec(input)?.[1] ?? 'mixed';
  const { questions } = simulateInterviewPlan(`"interviewType": "${type}"`);
  return {
    questions: questions.slice(0, count).map((question) => ({
      ...question,
      hint: 'Simulated hint: say what changed because of you.',
    })),
  };
}

/** Follows up when the latest answer has no figure in it. */
function simulateInterviewMove(input: string): InterviewMove {
  const latest = input.slice(input.lastIndexOf('"Person: '));
  return /\d/.test(latest)
    ? { move: 'move_on', say: '' }
    : { move: 'follow_up', say: 'What was the result, in numbers?' };
}

function simulateInterviewScoring(input: string): InterviewScoring {
  const answer = /"Person: ([^"\\]*)/.exec(input)?.[1] ?? '';
  const score = /\d/.test(answer) ? 4 : 2;
  return {
    outcome: score === 4 ? 'strong' : 'partial',
    scores: INTERVIEW_DIMENSIONS.filter((dimension) => input.includes(`"${dimension}"`)).map(
      (dimension, index) => ({
        dimension,
        score,
        evidence: index === 0 ? answer.split(' ').slice(0, 8).join(' ') : '',
      }),
    ),
    worked: 'Simulated assessment: no AI model read this answer.',
    missing: score === 4 ? [] : ['A measurable result.'],
    terms: [],
    rewrite: score === 4 ? null : `${answer} The result was [measured outcome].`,
    changes: score === 4 ? [] : ['Ends with the result.'],
    modelAnswer: null,
    gaps:
      score === 4
        ? []
        : [
            {
              topic: 'behavioural_stories',
              label: 'Ending with a result',
              explanation: 'Interviewers remember what changed because of you.',
            },
          ],
  };
}
