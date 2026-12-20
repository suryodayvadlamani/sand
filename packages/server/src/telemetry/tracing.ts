import { context, propagation, SpanStatusCode, trace, type Span } from '@opentelemetry/api';
import { getRPCMetadata, RPCType } from '@opentelemetry/core';

const tracer = trace.getTracer('sanvad');

/** Runs work inside a span and records any failure on it. */
export function withSpan<T>(name: string, work: (span: Span) => Promise<T>): Promise<T> {
  return tracer.startActiveSpan(name, async (span) => {
    try {
      return await work(span);
    } catch (error) {
      span.recordException(error instanceof Error ? error : String(error));
      span.setStatus({ code: SpanStatusCode.ERROR });
      throw error;
    } finally {
      span.end();
    }
  });
}

export type TraceCarrier = Record<string, string>;

/** Captures the current trace so a queued job can continue it. */
export function captureTrace(): TraceCarrier {
  const carrier: TraceCarrier = {};
  propagation.inject(context.active(), carrier);
  return carrier;
}

export const continueTrace = <T>(carrier: TraceCarrier, work: () => Promise<T>): Promise<T> =>
  context.with(propagation.extract(context.active(), carrier), work);

/** Names the route on the current request's span and metrics: `/v1/attempts/:id`, never the real URL. */
export function setHttpRoute(route: string | undefined): void {
  const metadata = getRPCMetadata(context.active());
  if (route && metadata?.type === RPCType.HTTP) metadata.route = route;
}
