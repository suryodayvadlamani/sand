import { ApiError, needsOnboarding, useMe } from '@sanvad/api-client';
import { createContext, useState } from 'react';

/** Where this person is in the app. */
export type Stage = 'signed_out' | 'onboarding' | 'ready';

/** Set by the root layout, which is the only place that works the stage out. */
export const StageContext = createContext<Stage>('signed_out');

/**
 * Call this once, in the root layout. A second signed-out caller would refetch as it mounts,
 * and the last known stage is kept while refetching, so the open screen isn't torn down.
 */
export function useResolvedStage(): {
  stage: Stage | undefined;
  error: unknown;
  retry: () => void;
} {
  const { data: me, error, refetch } = useMe();
  const [known, setKnown] = useState<Stage>();

  let current: Stage | undefined;
  if (error instanceof ApiError && error.code === 'UNAUTHENTICATED') current = 'signed_out';
  else if (me) current = needsOnboarding(me) ? 'onboarding' : 'ready';
  if (current && current !== known) setKnown(current);

  return {
    stage: current ?? (error ? undefined : known),
    error,
    retry: () => void refetch(),
  };
}
