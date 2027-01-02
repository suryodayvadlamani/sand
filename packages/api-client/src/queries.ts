import {
  CONSENT_VERSION,
  type AiUserUsageQuery,
  type MyUsageQuery,
  type ConsentPurpose,
  type Me,
  type UpdateProfile,
} from '@sanvad/contracts';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError } from './errors.js';
import { useApi } from './provider.js';

export const queryKeys = {
  me: ['me'],
  credits: ['credits'],
  attempts: ['attempts'],
  attempt: (id: string) => ['attempt', id],
  resumes: ['resumes'],
  tailoredResumes: ['tailored-resumes'],
  roles: ['roles'],
  role: (id: string) => ['roles', id],
  interviews: ['interviews'],
  interview: (id: string) => ['interviews', id],
  coaching: ['coaching'],
  coachingSession: (id: string) => ['coaching', id],
  progress: ['progress'],
  journey: ['journey'],
  aiUsage: (days: number) => ['ai-usage', days],
  aiUserUsage: (query: AiUserUsageQuery) => ['ai-usage', 'by-user', query],
  myUsage: (query: MyUsageQuery) => ['my-usage', query],
} as const;

const MAX_RETRIES = 2;

/** Retries lost requests, never answers the server has already given. */
export const shouldRetry = (failures: number, error: unknown): boolean =>
  !(error instanceof ApiError) && failures < MAX_RETRIES;

export function useMe() {
  const { client } = useApi();
  return useQuery({ queryKey: queryKeys.me, queryFn: client.me });
}

/** Whether someone may use AI feedback: a current "yes" to the current notice. */
export const hasAiConsent = (me: Me): boolean =>
  me.consents.some(
    ({ purpose, granted, version }) =>
      purpose === 'ai_processing' && granted && version === CONSENT_VERSION,
  );

export const needsOnboarding = (me: Me): boolean => me.profile === null || !hasAiConsent(me);

export function useSaveProfile() {
  const { client } = useApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: UpdateProfile) => client.saveProfile(input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.me }),
  });
}

export function useRecordConsent() {
  const { client } = useApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { purpose: ConsentPurpose; granted: boolean }) =>
      client.recordConsent({ ...input, version: CONSENT_VERSION }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.me }),
  });
}

export function useCredits() {
  const { client } = useApi();
  return useQuery({ queryKey: queryKeys.credits, queryFn: client.credits });
}

/** Adds free test credits, where the server allows it. */
export function useAddTestCredits() {
  const { client, createId } = useApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => client.addTestCredits({ requestId: createId() }),
    onSuccess: async (credits) => {
      queryClient.setQueryData(queryKeys.credits, credits);
      await queryClient.invalidateQueries({ queryKey: queryKeys.me });
    },
  });
}

export function useAttempts() {
  const { client } = useApi();
  return useInfiniteQuery({
    queryKey: queryKeys.attempts,
    queryFn: ({ pageParam }) => client.attempts(pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
  });
}

export function useAttempt(id: string) {
  const { client } = useApi();
  return useQuery({ queryKey: queryKeys.attempt(id), queryFn: () => client.attempt(id) });
}

export function useMyUsage(query: MyUsageQuery) {
  const { client } = useApi();
  return useQuery({ queryKey: queryKeys.myUsage(query), queryFn: () => client.myUsage(query) });
}

export function useAiUserUsage(query: AiUserUsageQuery) {
  const { client } = useApi();
  return useQuery({
    queryKey: queryKeys.aiUserUsage(query),
    queryFn: () => client.aiUserUsage(query),
  });
}

export function useAiUsage(days: number) {
  const { client } = useApi();
  return useQuery({ queryKey: queryKeys.aiUsage(days), queryFn: () => client.aiUsage(days) });
}
