import { Redirect } from 'expo-router';
import { useContext, type ReactNode } from 'react';
import { StageContext, type Stage } from '@/lib/stage';

const HOME = {
  signed_out: '/sign-in',
  onboarding: '/onboarding',
  ready: '/practice',
} as const satisfies Record<Stage, string>;

export function GoHome() {
  return <Redirect href={HOME[useContext(StageContext)]} />;
}

/**
 * Shows a screen only to people at its stage and sends everyone else to theirs. The API still
 * checks every request. Expo Router's Stack.Protected is not used because its redirect is lost
 * when the stage changes, which leaves a blank screen after signing in.
 */
export function StageGate({ stage, children }: { stage: Stage; children: ReactNode }) {
  return useContext(StageContext) === stage ? children : <GoHome />;
}
