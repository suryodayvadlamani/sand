import type { InterviewNarrative, Profile, TargetRole } from '@sanvad/contracts';
import {
  dimensionsFor,
  INTERVIEW_LIMITS,
  type InterviewKind,
  type InterviewQuestionKind,
  type InterviewScores,
  type StudyTopic,
} from '@sanvad/domain';
import {
  taskRequest,
  type CoachingPlan,
  type InterviewMove,
  type InterviewPlan,
  type InterviewScoring,
} from '../ai-tasks.js';
import { dataBlock } from '../data-block.js';
import type { StructuredRequest } from '../request.js';

/** Long job descriptions are cut, because every turn of the interview sends this again. */
const JOB_DESCRIPTION_CHARS = 3_000;

export type InterviewBackground = {
  profile: Omit<Profile, 'updatedAt'> | null;
  role: Pick<TargetRole, 'title' | 'company' | 'jobDescription' | 'requiredSkills'>;
};
export type InterviewQuestionText = {
  kind: InterviewQuestionKind;
  text: string;
  lookFor: readonly string[];
};
export type ConversationTurn = { speaker: 'interviewer' | 'candidate'; text: string };

const jobBlock = ({ role }: Pick<InterviewBackground, 'role'>): string =>
  dataBlock('job', {
    title: role.title,
    company: role.company,
    requiredSkills: role.requiredSkills.map(({ name }) => name),
    description: role.jobDescription.slice(0, JOB_DESCRIPTION_CHARS),
  });

const backgroundBlocks = ({ profile, role }: InterviewBackground): string =>
  [
    dataBlock(
      'candidate_background',
      profile
        ? {
            currentRole: profile.currentRole ?? '',
            experienceLevel: profile.experienceLevel,
            yearsOfExperience: profile.yearsOfExperience,
            skills: profile.skills,
            experienceSummary: profile.experienceSummary,
            projects: profile.projects ?? '',
            education: profile.education ?? '',
          }
        : { note: 'The person has not filled in a profile.' },
    ),
    jobBlock({ role }),
  ].join('\n\n');

/** What the person has already told us, for checking that a rewrite adds no figures. */
export const backgroundText = (profile: InterviewBackground['profile']): string =>
  profile
    ? [
        profile.yearsOfExperience,
        profile.experienceSummary,
        profile.projects,
        profile.education,
      ].join('\n')
    : '';

const conversationBlock = (turns: readonly ConversationTurn[]): string =>
  dataBlock('conversation', {
    turns: turns.map(
      ({ speaker, text }) => `${speaker === 'interviewer' ? 'Interviewer' : 'Person'}: ${text}`,
    ),
  });

export const interviewPlanRequest = ({
  kind,
  alreadyAsked,
  ...background
}: InterviewBackground & {
  kind: InterviewKind;
  alreadyAsked: readonly string[];
}): StructuredRequest<InterviewPlan> =>
  taskRequest('interview_plan', {
    stableContext: backgroundBlocks(background),
    input: dataBlock('interview_request', {
      interviewType: kind,
      numberOfQuestions: INTERVIEW_LIMITS.questions,
      questionsAlreadyAsked: alreadyAsked,
    }),
  });

export const coachingPlanRequest = ({
  kind,
  count,
  alreadyAsked,
  retest,
  ...background
}: InterviewBackground & {
  kind: InterviewKind;
  count: number;
  alreadyAsked: readonly string[];
  retest: { topic: StudyTopic; gaps: readonly string[] } | null;
}): StructuredRequest<CoachingPlan> =>
  taskRequest('coaching_plan', {
    stableContext: backgroundBlocks(background),
    input: dataBlock('practice_request', {
      ...(retest
        ? { topicToRetest: retest.topic.replaceAll('_', ' '), earlierGaps: retest.gaps }
        : { practiceType: kind }),
      numberOfQuestions: count,
      questionsAlreadyAsked: alreadyAsked,
    }),
  });

/** `turns` covers the current question only: the question, the answers and any follow-ups. */
export const interviewMoveRequest = ({
  role,
  question,
  turns,
}: Pick<InterviewBackground, 'role'> & {
  question: InterviewQuestionText;
  turns: readonly ConversationTurn[];
}): StructuredRequest<InterviewMove> =>
  taskRequest('interview_move', {
    stableContext: jobBlock({ role }),
    input: [
      dataBlock('current_question', {
        question: question.text,
        kind: question.kind,
        strongAnswersCover: question.lookFor,
      }),
      conversationBlock(turns),
    ].join('\n\n'),
  });

export const interviewScoringRequest = ({
  question,
  turns,
  ...background
}: InterviewBackground & {
  question: InterviewQuestionText;
  turns: readonly ConversationTurn[];
}): StructuredRequest<InterviewScoring> =>
  taskRequest('interview_scoring', {
    stableContext: backgroundBlocks(background),
    input: [
      dataBlock('interview_question', {
        question: question.text,
        kind: question.kind,
        strongAnswersCover: question.lookFor,
        dimensionsToScore: dimensionsFor(question.kind),
      }),
      conversationBlock(turns),
    ].join('\n\n'),
  });

export type DebriefInput = {
  roleTitle: string;
  overall: number | null;
  dimensions: InterviewScores;
  skipped: number;
  questions: readonly { question: string; worked: string; missing: readonly string[] }[];
};

export const interviewDebriefRequest = ({
  roleTitle,
  overall,
  dimensions,
  skipped,
  questions,
}: DebriefInput): StructuredRequest<InterviewNarrative> =>
  taskRequest('interview_debrief', {
    stableContext: dataBlock('job', { title: roleTitle }),
    input: [
      dataBlock('results', {
        overall: overall ?? 'not scored',
        scores: Object.entries(dimensions).map(([name, score]) => `${name}: ${score}`),
        questionsSkipped: skipped,
      }),
      ...questions.map(({ question, worked, missing }) =>
        dataBlock('question_result', { question, worked, missing }),
      ),
    ].join('\n\n'),
  });
