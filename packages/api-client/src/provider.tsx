import { createContext, useContext, type ReactNode } from 'react';
import type { ApiClient } from './client.js';
import type { DraftStore } from './draft.js';

export type ApiServices = { client: ApiClient; drafts: DraftStore; createId: () => string };

const ApiContext = createContext<ApiServices | null>(null);

export function ApiProvider({
  services,
  children,
}: {
  services: ApiServices;
  children: ReactNode;
}) {
  return <ApiContext value={services}>{children}</ApiContext>;
}

export function useApi(): ApiServices {
  const services = useContext(ApiContext);
  if (!services) throw new Error('useApi must be used inside ApiProvider');
  return services;
}
