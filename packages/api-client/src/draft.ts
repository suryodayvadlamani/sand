import { questionSchema, submitAnswerSchema } from '@sanvad/contracts';
import { z } from 'zod';

/**
 * Work in progress, kept on the device. The submission id is stored with the
 * answer, so sending it again after a restart still can't charge twice.
 */
export const practiceDraftSchema = z.object({
  question: questionSchema,
  answer: z.string(),
  hintUsed: z.boolean(),
  submissionId: submitAnswerSchema.shape.submissionId,
  retryOfAttemptId: submitAnswerSchema.shape.retryOfAttemptId,
});
export type PracticeDraft = z.infer<typeof practiceDraftSchema>;

/** Device storage: localStorage on the web, AsyncStorage on mobile. */
export type KeyValueStorage = {
  getItem: (key: string) => Promise<string | null> | string | null;
  setItem: (key: string, value: string) => Promise<void> | void;
  removeItem: (key: string) => Promise<void> | void;
};

const DRAFT_KEY = 'sanvad.practice-draft';

/** Storage failures (a full disk, private browsing) must never stop someone practising. */
export const createDraftStore = (storage: KeyValueStorage) => ({
  load: async (): Promise<PracticeDraft | null> => {
    try {
      const result = practiceDraftSchema.safeParse(
        JSON.parse((await storage.getItem(DRAFT_KEY)) ?? 'null'),
      );
      return result.success ? result.data : null;
    } catch {
      return null;
    }
  },
  save: async (draft: PracticeDraft): Promise<void> => {
    try {
      await storage.setItem(DRAFT_KEY, JSON.stringify(draft));
    } catch {
      // The draft stays in memory.
    }
  },
  clear: async (): Promise<void> => {
    try {
      await storage.removeItem(DRAFT_KEY);
    } catch {
      // Nothing more can be done.
    }
  },
});
export type DraftStore = ReturnType<typeof createDraftStore>;
