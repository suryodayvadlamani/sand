import { Stack } from 'expo-router';
import { StageGate } from '@/components/stage-gate';

export default function AppLayout() {
  return (
    <StageGate stage="ready">
      <Stack screenOptions={{ headerShown: false }} />
    </StageGate>
  );
}
