'use client';

import {
  errorMessage,
  parseProfileForm,
  type ProfileFormErrors,
  type ProfileFormValues,
  toProfileFormValues,
  useSaveProfile,
} from '@sanvad/api-client';
import { EXPERIENCE_LEVEL_LABELS } from '@sanvad/api-client/labels';
import {
  experienceLevelSchema,
  type Profile,
  type ProfileDraft,
  type UpdateProfile,
} from '@sanvad/contracts';
import { INPUT_LIMITS } from '@sanvad/domain';
import { useState, type SubmitEvent, type ReactNode } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input, Label, Select, Textarea } from '@/components/ui/field';

function readForm(form: HTMLFormElement): ProfileFormValues {
  const data = new FormData(form);
  const text = (name: keyof ProfileFormValues): string => {
    const value = data.get(name);
    return typeof value === 'string' ? value : '';
  };
  return {
    targetRole: text('targetRole'),
    experienceLevel: text('experienceLevel'),
    yearsOfExperience: text('yearsOfExperience'),
    skills: text('skills'),
    experienceSummary: text('experienceSummary'),
    currentRole: text('currentRole'),
    projects: text('projects'),
    education: text('education'),
  };
}

/** Validates with the same schema as the API, then saves. */
export function ProfileForm({
  profile,
  draft = null,
  submitLabel,
  children,
  onSaved,
  canSubmit = true,
}: {
  profile: Profile | null;
  /** Details read from a resume, shown for checking. Give the form a new `key` with each draft. */
  draft?: ProfileDraft | null;
  submitLabel: string;
  children?: ReactNode;
  onSaved?: () => void | Promise<void>;
  canSubmit?: boolean;
}) {
  const save = useSaveProfile();
  const initial = toProfileFormValues(profile, draft);
  const [errors, setErrors] = useState<ProfileFormErrors>({});

  const submit = async (event: SubmitEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    const result = parseProfileForm(readForm(event.currentTarget));
    if (!result.ok) {
      setErrors(result.errors);
      return;
    }
    setErrors({});
    try {
      await save.mutateAsync(result.profile);
      await onSaved?.();
    } catch {
      // Shown from the mutation state below.
    }
  };
  const describe = (name: keyof UpdateProfile) => ({
    id: name,
    name,
    ...(errors[name] && { 'aria-invalid': true, 'aria-describedby': `${name}-error` }),
  });
  const problem = (name: keyof UpdateProfile) =>
    errors[name] && (
      <p id={`${name}-error`} className="mt-1 text-sm text-destructive">
        {errors[name]}
      </p>
    );

  return (
    <form noValidate onSubmit={(event) => void submit(event)} className="space-y-5">
      <div>
        <Label htmlFor="targetRole">Role you are preparing for</Label>
        <Input
          {...describe('targetRole')}
          defaultValue={initial.targetRole}
          placeholder="Backend engineer"
        />
        {problem('targetRole')}
      </div>
      <div>
        <Label htmlFor="currentRole">Current role (optional)</Label>
        <Input
          {...describe('currentRole')}
          defaultValue={initial.currentRole}
          maxLength={INPUT_LIMITS.currentRoleMaxChars}
        />
        {problem('currentRole')}
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <Label htmlFor="experienceLevel">Level</Label>
          <Select {...describe('experienceLevel')} defaultValue={initial.experienceLevel}>
            {experienceLevelSchema.options.map((level) => (
              <option key={level} value={level}>
                {EXPERIENCE_LEVEL_LABELS[level]}
              </option>
            ))}
          </Select>
        </div>
        <div>
          <Label htmlFor="yearsOfExperience">Years of experience</Label>
          <Input
            {...describe('yearsOfExperience')}
            type="number"
            min={0}
            max={50}
            inputMode="numeric"
            defaultValue={initial.yearsOfExperience}
          />
          {problem('yearsOfExperience')}
        </div>
      </div>
      <div>
        <Label htmlFor="skills">Skills, separated by commas (optional)</Label>
        <Input {...describe('skills')} defaultValue={initial.skills} />
        {problem('skills')}
      </div>
      <div>
        <Label htmlFor="experienceSummary">Your work so far (optional)</Label>
        <Textarea
          {...describe('experienceSummary')}
          defaultValue={initial.experienceSummary}
          maxLength={INPUT_LIMITS.experienceMaxChars}
        />
        <p className="mt-1 text-sm text-muted-foreground">
          A few lines help the feedback fit your background.
        </p>
        {problem('experienceSummary')}
      </div>
      <div>
        <Label htmlFor="projects">Projects (optional)</Label>
        <Textarea
          {...describe('projects')}
          defaultValue={initial.projects}
          maxLength={INPUT_LIMITS.projectsMaxChars}
        />
        {problem('projects')}
      </div>
      <div>
        <Label htmlFor="education">Education (optional)</Label>
        <Input
          {...describe('education')}
          defaultValue={initial.education}
          maxLength={INPUT_LIMITS.educationMaxChars}
        />
        {problem('education')}
      </div>
      {children}
      {save.error && <Alert tone="error">{errorMessage(save.error)}</Alert>}
      <Button type="submit" disabled={save.isPending || !canSubmit}>
        {submitLabel}
      </Button>
    </form>
  );
}
