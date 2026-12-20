import { updateProfileSchema, type UpdateProfile } from '@sanvad/contracts';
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
};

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
