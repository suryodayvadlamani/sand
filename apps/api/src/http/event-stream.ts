import type { FastifyReply } from 'fastify';
import { PassThrough } from 'node:stream';

const KEEP_ALIVE_MS = 10_000;

export type EventStream<Event> = { send: (event: Event) => void; end: () => void };

/** Opens a server-sent event response. Sending after the client has left does nothing. */
export function openEventStream<Event>(reply: FastifyReply): EventStream<Event> {
  const stream = new PassThrough();
  const write = (text: string): void => {
    if (!stream.destroyed && !stream.writableEnded) stream.write(text);
  };
  const keepAlive = setInterval(() => write(': keep-alive\n\n'), KEEP_ALIVE_MS);
  const stop = (): void => clearInterval(keepAlive);
  stream.on('error', stop);
  stream.on('close', stop);

  void reply
    .header('content-type', 'text/event-stream; charset=utf-8')
    .header('cache-control', 'no-store, no-transform')
    .header('x-accel-buffering', 'no')
    .send(stream);
  return {
    send: (event) => write(`data: ${JSON.stringify(event)}\n\n`),
    end: () => {
      stop();
      if (!stream.destroyed) stream.end();
    },
  };
}
