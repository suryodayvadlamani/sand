import type { CoachingSession, StartCoaching } from '@sanvad/contracts';
import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useRef } from 'react';
import { useApi } from './provider.js';
import { queryKeys } from './queries.js';

/** Answers use credits, and a retest can change someone's weak topics. */
function refreshAround(queryClient: QueryClient): void {
  for (const queryKey of [queryKeys.me, queryKeys.credits, queryKeys.progress]) {
    void queryClient.invalidateQueries({ queryKey });
  }
  void queryClient.invalidateQueries({ queryKey: queryKeys.coaching, exact: true });
}

export function useCoachingSessions() {
  const { client } = useApi();
  return useQuery({ queryKey: queryKeys.coaching, queryFn: client.coachingSessions });
}

export function useCoachingSession(id: string) {
  const { client } = useApi();
  return useQuery({
    queryKey: queryKeys.coachingSession(id),
    queryFn: () => client.coachingSession(id),
  });
}

function useCoachingMutation<Input>(change: (input: Input) => Promise<CoachingSession>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: change,
    onSuccess: (session) => {
      queryClient.setQueryData(queryKeys.coachingSession(session.id), session);
      refreshAround(queryClient);
    },
  });
}

export function useStartCoaching() {
  const { client } = useApi();
  return useCoachingMutation((input: StartCoaching) => client.startCoaching(input));
}

/** Sends an answer for feedback. Sending the same words again after a failure is safe. */
export function useAnswerCoaching(id: string) {
  const { client, createId } = useApi();
  const pending = useRef<{ key: string; submissionId: string } | null>(null);
  return useCoachingMutation(
    async (input: { questionNumber: number; tries: number; answer: string }) => {
      // The same words at the same try are the same submission, however often they are sent.
      const key = JSON.stringify([input.questionNumber, input.tries, input.answer]);
      if (pending.current?.key !== key) pending.current = { key, submissionId: createId() };
      const { submissionId } = pending.current;
      const { questionNumber, answer } = input;
      return client.answerCoaching(id, { submissionId, questionNumber, answer });
    },
  );
}

export function useCoachingHint(id: string) {
  const { client } = useApi();
  return useCoachingMutation((questionNumber: number) =>
    client.coachingHint(id, { questionNumber }),
  );
}

/** Moves on from a question. After the last one the session is done. */
export function useNextCoachingQuestion(id: string) {
  const { client } = useApi();
  return useCoachingMutation((questionNumber: number) =>
    client.nextCoachingQuestion(id, { questionNumber }),
  );
}

export function useFinishCoaching(id: string) {
  const { client } = useApi();
  return useCoachingMutation(() => client.finishCoaching(id));
}

export function useDeleteCoaching() {
  const { client } = useApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => client.deleteCoaching(id),
    onSuccess: (_result, id) => {
      queryClient.removeQueries({ queryKey: queryKeys.coachingSession(id) });
      refreshAround(queryClient);
    },
  });
}
