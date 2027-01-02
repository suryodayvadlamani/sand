import {
  updateProfileSchema,
  type Profile,
  type ProfileDraft,
  type UpdateProfile,
} from '@sanvad/contracts';
import { INPUT_LIMITS } from '@sanvad/domain';

/** Profile fields as typed: every value is still text. */
export type ProfileFormValues = Record<keyof UpdateProfile, string>;
export type ProfileFormErrors = Partial<Record<keyof UpdateProfile, string>>;

const MESSAGES: Record<keyof UpdateProfile, string> = {
  targetRole: 'Enter the role you are preparing for.',
  experienceLevel: 'Choose a level.',
  yearsOfExperience: 'Enter a whole number from 0 to 50.',
  skills: `Use up to ${INPUT_LIMITS.maxSkills} skills, each under ${INPUT_LIMITS.skillMaxChars} characters.`,
  experienceSummary: `Keep this under ${INPUT_LIMITS.experienceMaxChars} characters.`,
  currentRole: `Keep this under ${INPUT_LIMITS.currentRoleMaxChars} characters.`,
  projects: `Keep this under ${INPUT_LIMITS.projectsMaxChars} characters.`,
  education: `Keep this under ${INPUT_LIMITS.educationMaxChars} characters.`,
};

/** Starting values for the form, with details read from a resume over what was saved before. */
export function toProfileFormValues(
  profile: Profile | null,
  draft: ProfileDraft | null = null,
): ProfileFormValues {
  const years = draft?.yearsOfExperience ?? profile?.yearsOfExperience;
  const skills = draft?.skills.length ? draft.skills : (profile?.skills ?? []);
  // An empty draft field means the resume doesn't say, so keep what the person wrote.
  const text = (name: 'experienceSummary' | 'currentRole' | 'projects' | 'education'): string =>
    [draft?.[name], profile?.[name]].find(Boolean) ?? '';
  return {
    targetRole: profile?.targetRole ?? '',
    experienceLevel: draft?.experienceLevel ?? profile?.experienceLevel ?? 'early',
    yearsOfExperience: years === undefined ? '' : String(years),
    skills: skills.join(', '),
    experienceSummary: text('experienceSummary'),
    currentRole: text('currentRole'),
    projects: text('projects'),
    education: text('education'),
  };
}

/** Checks typed values with the same schema as the API and names each field to fix. */
export function parseProfileForm(
  values: ProfileFormValues,
): { ok: true; profile: UpdateProfile } | { ok: false; errors: ProfileFormErrors } {
  const years = values.yearsOfExperience.trim();
  const result = updateProfileSchema.safeParse({
    ...values,
    yearsOfExperience: years === '' ? undefined : Number(years),
    skills: values.skills
      .split(',')
      .map((skill) => skill.trim())
      .filter(Boolean),
  });
  if (result.success) return { ok: true, profile: result.data };
  const fields = new Set(result.error.issues.map((issue) => issue.path[0] as keyof UpdateProfile));
  return {
    ok: false,
    errors: Object.fromEntries([...fields].map((field) => [field, MESSAGES[field]])),
  };
}
