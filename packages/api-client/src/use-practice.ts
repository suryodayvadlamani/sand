import {
  submitAnswerSchema,
  type Attempt,
  type PartialFeedback,
  type Question,
} from '@sanvad/contracts';
import { onlineManager, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { PracticeDraft } from './draft.js';
import { useApi } from './provider.js';
import { queryKeys } from './queries.js';
import { followSubmission, type SubmissionRuntime } from './submission.js';

export type PracticePhase =
  | { name: 'loading' }
  | { name: 'load_failed'; error: unknown }
  | { name: 'answering'; error?: unknown }
  | { name: 'waiting_for_network' }
  | { name: 'evaluating'; feedback: PartialFeedback }
  | { name: 'reviewed'; attempt: Attempt };

const runtime: SubmissionRuntime = {
  wait: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  isOnline: () => onlineManager.isOnline(),
  untilOnline: () =>
    new Promise((resolve) => {
      if (onlineManager.isOnline()) {
        resolve();
        return;
      }
      const unsubscribe = onlineManager.subscribe((online) => {
        if (!online) return;
        unsubscribe();
        resolve();
      });
    }),
};

/** The practice loop shared by web and mobile: question, answer, feedback, retry or next. */
export function usePractice() {
  const { client, drafts, createId } = useApi();
  const queryClient = useQueryClient();
  const [phase, setPhase] = useState<PracticePhase>({ name: 'loading' });
  const [draft, setDraft] = useState<PracticeDraft | null>(null);
  const [hint, setHint] = useState<string | null>(null);
  const started = useRef(false);

  const changeDraft = useCallback(
    (next: PracticeDraft) => {
      setDraft(next);
      void drafts.save(next);
    },
    [drafts],
  );

  const begin = useCallback(
    (question: Question, retryOfAttemptId?: string) => {
      setHint(null);
      changeDraft({
        question,
        answer: '',
        hintUsed: false,
        submissionId: createId(),
        retryOfAttemptId,
      });
      setPhase({ name: 'answering' });
    },
    [changeDraft, createId],
  );

  const loadNext = useCallback(async () => {
    setPhase({ name: 'loading' });
    try {
      begin(await client.nextQuestion());
    } catch (error) {
      setPhase({ name: 'load_failed', error });
    }
  }, [begin, client]);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void drafts.load().then((saved) => {
      if (!saved) return loadNext();
      setDraft(saved);
      setPhase({ name: 'answering' });
      return undefined;
    });
  }, [drafts, loadNext]);

  const setAnswer = (answer: string): void => {
    // Different words are a different submission, so they need their own id.
    if (draft) changeDraft({ ...draft, answer, submissionId: createId() });
  };

  const showHint = async (): Promise<void> => {
    if (!draft) return;
    try {
      const result = await client.hint(draft.question.id);
      setHint(result.hint);
      changeDraft({ ...draft, hintUsed: true });
    } catch (error) {
      setPhase({ name: 'answering', error });
    }
  };

  const skip = async (): Promise<void> => {
    if (!draft) return;
    try {
      await client.skipQuestion(draft.question.id);
      await loadNext();
    } catch (error) {
      setPhase({ name: 'answering', error });
    }
  };

  const submit = async (): Promise<void> => {
    if (!draft) return;
    const { question, ...answer } = draft;
    const input = submitAnswerSchema.safeParse({ ...answer, questionId: question.id });
    if (!input.success) return;
    try {
      const { attempt } = await followSubmission(
        client,
        input.data,
        (update) =>
          setPhase(
            update.status === 'evaluating'
              ? { name: 'evaluating', feedback: update.feedback }
              : { name: 'waiting_for_network' },
          ),
        runtime,
      );
      await drafts.clear();
      setPhase({ name: 'reviewed', attempt });
      for (const queryKey of [queryKeys.me, queryKeys.credits, queryKeys.attempts]) {
        void queryClient.invalidateQueries({ queryKey });
      }
    } catch (error) {
      setPhase({ name: 'answering', error });
    }
  };

  return {
    phase,
    question: draft?.question ?? null,
    answer: draft?.answer ?? '',
    hint,
    canSubmit: submitAnswerSchema.shape.answer.safeParse(draft?.answer).success,
    setAnswer,
    showHint,
    skip,
    submit,
    loadNext,
    retry: () => {
      if (phase.name === 'reviewed') begin(phase.attempt.question, phase.attempt.id);
    },
  };
}
