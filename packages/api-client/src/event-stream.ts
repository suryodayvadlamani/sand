import { practiceStreamEventSchema, type PracticeStreamEvent } from '@sanvad/contracts';
import { NetworkError } from './errors.js';

/** Reads practice events from a response, whatever way the network split the bytes. */
export async function* readPracticeEvents(response: Response): AsyncGenerator<PracticeStreamEvent> {
  if (!response.body) throw new NetworkError('The response had no body');
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  try {
    for (;;) {
      const { done, value } = await reader.read().catch((cause: unknown) => {
        throw new NetworkError('The connection was lost', { cause });
      });
      if (done) return;
      buffer += decoder.decode(value, { stream: true });
      const messages = buffer.split('\n\n');
      buffer = messages.pop() ?? '';
      for (const message of messages) {
        const data = message
          .split('\n')
          .filter((line) => line.startsWith('data: '))
          .map((line) => line.slice('data: '.length))
          .join('\n');
        if (data) yield practiceStreamEventSchema.parse(JSON.parse(data));
      }
    }
  } finally {
    await reader.cancel().catch(() => undefined);
  }
}
