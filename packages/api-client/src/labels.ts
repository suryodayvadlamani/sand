import type { Competency, Evaluation, ExperienceLevel, Question } from '@sanvad/contracts';
import type { RubricDimension } from '@sanvad/domain';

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
