import type { Interview, InterviewSummary, StartInterview } from '@sanvad/contracts';
import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useRef } from 'react';
import { useApi } from './provider.js';
import { queryKeys } from './queries.js';

const SCORING_POLL_MS = 2_000;

/** Interviews hold, spend and return credits, so the balance is refreshed with them. */
function refreshAround(queryClient: QueryClient): void {
  for (const queryKey of [queryKeys.me, queryKeys.credits]) {
    void queryClient.invalidateQueries({ queryKey });
  }
  void queryClient.invalidateQueries({ queryKey: queryKeys.interviews, exact: true });
}

const isScoring = ({ status }: Pick<Interview, 'status'>): boolean => status === 'scoring';

/** All interviews. While one is being scored this keeps asking until its result is in. */
export function useInterviews() {
  const { client } = useApi();
  const queryClient = useQueryClient();
  return useQuery({
    queryKey: queryKeys.interviews,
    queryFn: async () => {
      const before = queryClient.getQueryData<InterviewSummary[]>(queryKeys.interviews);
      const interviews = await client.interviews();
      if (before?.some(isScoring) && !interviews.some(isScoring)) {
        for (const queryKey of [queryKeys.progress, queryKeys.me, queryKeys.credits]) {
          void queryClient.invalidateQueries({ queryKey });
        }
      }
      return interviews;
    },
    refetchInterval: ({ state }) => (state.data?.some(isScoring) ? SCORING_POLL_MS : false),
  });
}

/** One interview. While it is being scored this keeps asking until the report is ready. */
export function useInterview(id: string) {
  const { client } = useApi();
  const queryClient = useQueryClient();
  return useQuery({
    queryKey: queryKeys.interview(id),
    queryFn: async () => {
      const before = queryClient.getQueryData<Interview>(queryKeys.interview(id));
      const interview = await client.interview(id);
      if (before?.status === 'scoring' && interview.status !== 'scoring') {
        refreshAround(queryClient);
      }
      return interview;
    },
    refetchInterval: ({ state }) => (state.data?.status === 'scoring' ? SCORING_POLL_MS : false),
  });
}

function useInterviewMutation<Input>(change: (input: Input) => Promise<Interview>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: change,
    onSuccess: (interview) => {
      queryClient.setQueryData(queryKeys.interview(interview.id), interview);
      refreshAround(queryClient);
    },
  });
}

export function useStartInterview() {
  const { client } = useApi();
  return useInterviewMutation((input: StartInterview) => client.startInterview(input));
}

/** Sends an answer, or null to skip. Sending the same words again after a failure is safe. */
export function useAnswerInterview(id: string) {
  const { client, createId } = useApi();
  const pending = useRef<{ key: string; submissionId: string } | null>(null);
  return useInterviewMutation(
    async ({ answer, turns }: { answer: string | null; turns: number }) => {
      // The same answer at the same point is the same submission, however often it is sent.
      const key = JSON.stringify([turns, answer]);
      if (pending.current?.key !== key) pending.current = { key, submissionId: createId() };
      const { submissionId } = pending.current;
      return client.answerInterview(id, { submissionId, answer });
    },
  );
}

export function useFinishInterview(id: string) {
  const { client } = useApi();
  return useInterviewMutation(() => client.finishInterview(id));
}

export function useDeleteInterview() {
  const { client } = useApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => client.deleteInterview(id),
    onSuccess: (_result, id) => {
      queryClient.removeQueries({ queryKey: queryKeys.interview(id) });
      refreshAround(queryClient);
    },
  });
}
