'use client';

import {
  errorMessage,
  parseProfileForm,
  type ProfileFormErrors,
  type ProfileFormValues,
  useSaveProfile,
} from '@sanvad/api-client';
import { EXPERIENCE_LEVEL_LABELS } from '@sanvad/api-client/labels';
import { experienceLevelSchema, type Profile, type UpdateProfile } from '@sanvad/contracts';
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
  };
}

/** Validates with the same schema as the API, then saves. */
export function ProfileForm({
  profile,
  submitLabel,
  children,
  onSaved,
  canSubmit = true,
}: {
  profile: Profile | null;
  submitLabel: string;
  children?: ReactNode;
  onSaved?: () => void | Promise<void>;
  canSubmit?: boolean;
}) {
  const save = useSaveProfile();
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
          defaultValue={profile?.targetRole}
          placeholder="Backend engineer"
        />
        {problem('targetRole')}
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <Label htmlFor="experienceLevel">Level</Label>
          <Select
            {...describe('experienceLevel')}
            defaultValue={profile?.experienceLevel ?? 'early'}
          >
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
            defaultValue={profile?.yearsOfExperience}
          />
          {problem('yearsOfExperience')}
        </div>
      </div>
      <div>
        <Label htmlFor="skills">Skills, separated by commas (optional)</Label>
        <Input {...describe('skills')} defaultValue={profile?.skills.join(', ')} />
        {problem('skills')}
      </div>
      <div>
        <Label htmlFor="experienceSummary">Your work so far (optional)</Label>
        <Textarea
          {...describe('experienceSummary')}
          defaultValue={profile?.experienceSummary}
          maxLength={INPUT_LIMITS.experienceMaxChars}
        />
        <p className="mt-1 text-sm text-muted-foreground">
          A few lines help the feedback fit your background.
        </p>
        {problem('experienceSummary')}
      </div>
      {children}
      {save.error && <Alert tone="error">{errorMessage(save.error)}</Alert>}
      <Button type="submit" disabled={save.isPending || !canSubmit}>
        {submitLabel}
      </Button>
    </form>
  );
}
