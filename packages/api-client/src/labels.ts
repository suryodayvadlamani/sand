import type {
  AnswerOutcome,
  Competency,
  Evaluation,
  ExperienceLevel,
  Question,
} from '@sanvad/contracts';
import type {
  InterviewDimension,
  InterviewDimensionGroup,
  InterviewKind,
  RubricDimension,
  StudyTopic,
} from '@sanvad/domain';

export const COMPETENCY_LABELS: Record<Competency, string> = {
  ownership: 'Ownership',
  leadership: 'Leadership',
  problem_solving: 'Problem solving',
  collaboration: 'Collaboration',
  communication: 'Communication',
  role_fit: 'Role fit',
};
export const DIFFICULTY_LABELS: Record<Question['difficulty'], string> = {
  easy: 'Easy',
  medium: 'Medium',
  hard: 'Hard',
};
export const DIMENSION_LABELS: Record<RubricDimension, string> = {
  relevance: 'Relevance',
  structure: 'Structure',
  evidence: 'Evidence',
  depth: 'Depth',
  clarity: 'Clarity',
};
/** `tone` names a colour token in @sanvad/theme. */
export const BANDS: Record<
  Evaluation['band'],
  { label: string; tone: 'destructive' | 'warning' | 'accent' | 'success' }
> = {
  needs_work: { label: 'Needs work', tone: 'destructive' },
  developing: { label: 'Developing', tone: 'warning' },
  solid: { label: 'Solid', tone: 'accent' },
  strong: { label: 'Strong', tone: 'success' },
};
export const EXPERIENCE_LEVEL_LABELS: Record<ExperienceLevel, string> = {
  student: 'Student or fresher',
  early: 'Early career',
  mid: 'Mid level',
  senior: 'Senior',
  lead: 'Lead or manager',
};
export const INTERVIEW_KIND_LABELS: Record<InterviewKind, string> = {
  mixed: 'Mixed',
  behavioural: 'Behavioural',
  technical: 'Technical',
};
export const INTERVIEW_GROUP_LABELS: Record<InterviewDimensionGroup, string> = {
  behavioural: 'Behavioural',
  technical: 'Technical',
  communication: 'Communication',
};
export const INTERVIEW_DIMENSION_LABELS: Record<InterviewDimension, string> = {
  structure: 'Story structure',
  ownership: 'Ownership',
  impact: 'Impact and results',
  reflection: 'Learning',
  relevance: 'Relevance',
  correctness: 'Correctness',
  depth: 'Depth',
  tradeoffs: 'Trade-offs',
  clarity: 'Clarity',
  conciseness: 'Conciseness',
  directness: 'Directness',
  confidence: 'Confident wording',
};
export const OUTCOMES: Record<
  AnswerOutcome,
  { label: string; tone: 'destructive' | 'warning' | 'accent' | 'success' }
> = {
  strong: { label: 'Strong answer', tone: 'success' },
  right_but_unclear: { label: 'Right idea, reword it', tone: 'accent' },
  partial: { label: 'Partly there', tone: 'warning' },
  incorrect: { label: 'Needs correction', tone: 'destructive' },
};
export const STUDY_TOPIC_LABELS: Record<StudyTopic, string> = {
  transformers: 'Transformers',
  rag: 'Retrieval (RAG)',
  embeddings: 'Embeddings',
  llm_evaluation: 'LLM evaluation',
  agents: 'Agents',
  llm_system_design: 'LLM system design',
  ml_system_design: 'ML system design',
  ml_fundamentals: 'ML fundamentals',
  ml_metrics: 'ML metrics',
  mlops: 'MLOps',
  coding: 'Coding',
  system_design: 'System design',
  product_sense: 'Product sense',
  product_metrics: 'Product metrics',
  prioritisation: 'Prioritisation',
  product_strategy: 'Product strategy',
  user_research: 'User research',
  stakeholder_management: 'Stakeholder management',
  behavioural_stories: 'Behavioural stories',
  communication: 'Communication',
  mock_interview: 'Mock interviews',
  other: 'Other',
};
