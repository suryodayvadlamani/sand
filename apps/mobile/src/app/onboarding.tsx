import { errorMessage, hasAiConsent, useMe, useRecordConsent } from '@sanvad/api-client';
import { useState } from 'react';
import { Switch, View } from 'react-native';
import { ProfileForm } from '@/components/profile-form';
import { Screen } from '@/components/screen';
import { StageGate } from '@/components/stage-gate';
import { Body, Notice, Title } from '@/components/ui';

export default function OnboardingScreen() {
  return (
    <StageGate stage="onboarding">
      <Onboarding />
    </StageGate>
  );
}

function Onboarding() {
  const { data: me } = useMe();
  const consent = useRecordConsent();
  const [agreed, setAgreed] = useState(false);
  if (!me) return null;
  const finish = async (): Promise<void> => {
    if (!hasAiConsent(me)) await consent.mutateAsync({ purpose: 'ai_processing', granted: true });
  };
  return (
    <Screen>
      <Title>What are you preparing for?</Title>
      <Body muted>Feedback is judged against your role and level. You can change this later.</Body>
      <ProfileForm
        profile={me.profile}
        submitLabel="Start practising"
        canSubmit={agreed}
        onSaved={finish}
      >
        <View className="flex-row items-center gap-3 rounded-md border border-border bg-card p-3">
          <Switch
            accessibilityLabel="Agree to AI feedback"
            value={agreed}
            onValueChange={setAgreed}
          />
          <Body className="flex-1 text-sm">
            I agree to Sanvad sending my answers, profile, resumes and job descriptions to Anthropic
            to write feedback and prep plans. I can withdraw this in settings.
          </Body>
        </View>
        {consent.error && <Notice tone="error">{errorMessage(consent.error)}</Notice>}
      </ProfileForm>
    </Screen>
  );
}
