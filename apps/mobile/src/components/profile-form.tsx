import {
  errorMessage,
  parseProfileForm,
  type ProfileFormErrors,
  type ProfileFormValues,
  useSaveProfile,
} from '@sanvad/api-client';
import { EXPERIENCE_LEVEL_LABELS } from '@sanvad/api-client/labels';
import { experienceLevelSchema, type Profile } from '@sanvad/contracts';
import { INPUT_LIMITS } from '@sanvad/domain';
import { useState, type ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Button, Field, Notice } from './ui';

const toValues = (profile: Profile | null): ProfileFormValues => ({
  targetRole: profile?.targetRole ?? '',
  experienceLevel: profile?.experienceLevel ?? 'early',
  yearsOfExperience: profile ? String(profile.yearsOfExperience) : '',
  skills: profile?.skills.join(', ') ?? '',
  experienceSummary: profile?.experienceSummary ?? '',
});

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
  onSaved?: () => Promise<void>;
  canSubmit?: boolean;
}) {
  const save = useSaveProfile();
  const [values, setValues] = useState(() => toValues(profile));
  const [errors, setErrors] = useState<ProfileFormErrors>({});
  const bind = (name: keyof ProfileFormValues) => ({
    value: values[name],
    error: errors[name],
    onChangeText: (text: string) => setValues((current) => ({ ...current, [name]: text })),
  });

  const submit = async (): Promise<void> => {
    const result = parseProfileForm(values);
    setErrors(result.ok ? {} : result.errors);
    if (!result.ok) return;
    try {
      await save.mutateAsync(result.profile);
      await onSaved?.();
    } catch {
      // Shown from the mutation state below.
    }
  };

  return (
    <View className="gap-5">
      <Field
        label="Role you are preparing for"
        placeholder="Backend engineer"
        {...bind('targetRole')}
      />
      <View accessibilityRole="radiogroup" accessibilityLabel="Level" className="gap-2">
        <Text className="text-sm font-semibold text-foreground">Level</Text>
        <View className="flex-row flex-wrap gap-2">
          {experienceLevelSchema.options.map((level) => {
            const selected = values.experienceLevel === level;
            return (
              <Pressable
                key={level}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                onPress={() => setValues((current) => ({ ...current, experienceLevel: level }))}
                className={`min-h-11 justify-center rounded-md border px-3 ${selected ? 'border-primary bg-primary' : 'border-input bg-card'}`}
              >
                <Text
                  className={selected ? 'font-semibold text-primary-foreground' : 'text-foreground'}
                >
                  {EXPERIENCE_LEVEL_LABELS[level]}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>
      <Field label="Years of experience" keyboardType="number-pad" {...bind('yearsOfExperience')} />
      <Field label="Skills, separated by commas (optional)" {...bind('skills')} />
      <Field
        label="Your work so far (optional)"
        multiline
        className="min-h-28"
        textAlignVertical="top"
        maxLength={INPUT_LIMITS.experienceMaxChars}
        {...bind('experienceSummary')}
      />
      {children}
      {save.error && <Notice tone="error">{errorMessage(save.error)}</Notice>}
      <Button
        title={submitLabel}
        disabled={save.isPending || !canSubmit}
        onPress={() => void submit()}
      />
    </View>
  );
}
