'use client';

import {
  ApiProvider,
  createApiClient,
  createDraftStore,
  shouldRetry,
  type ApiServices,
} from '@sanvad/api-client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { env } from '@/lib/env';

const createServices = (): ApiServices => ({
  client: createApiClient({ baseUrl: env.apiUrl }),
  // Read lazily: localStorage does not exist while the server renders.
  drafts: createDraftStore({
    getItem: (key) => localStorage.getItem(key),
    setItem: (key, value) => localStorage.setItem(key, value),
    removeItem: (key) => localStorage.removeItem(key),
  }),
  createId: () => crypto.randomUUID(),
});

export function Providers({ children }: { children: ReactNode }) {
  const [services] = useState(createServices);
  const [queryClient] = useState(
    () =>
      new QueryClient({ defaultOptions: { queries: { retry: shouldRetry, staleTime: 30_000 } } }),
  );
  return (
    <QueryClientProvider client={queryClient}>
      <ApiProvider services={services}>{children}</ApiProvider>
    </QueryClientProvider>
  );
}
