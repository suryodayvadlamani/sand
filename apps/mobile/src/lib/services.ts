import AsyncStorage from '@react-native-async-storage/async-storage';
import { createApiClient, createDraftStore, type ApiServices } from '@sanvad/api-client';
import { onlineManager } from '@tanstack/react-query';
import { randomUUID } from 'expo-crypto';
import { fetch as streamingFetch } from 'expo/fetch';
import * as Network from 'expo-network';
import { authClient } from './auth-client';
import { env } from './env';

/** React Native's own fetch can't stream, so feedback would arrive in one piece without Expo's. */
const doFetch = async (
  url: string,
  { method, headers, body, signal }: RequestInit,
): Promise<Response> =>
  streamingFetch(url, {
    ...(method && { method }),
    ...(headers && { headers }),
    ...(typeof body === 'string' && { body }),
    ...(signal && { signal }),
    credentials: 'omit',
  });

export const services: ApiServices = {
  client: createApiClient({
    baseUrl: env.apiUrl,
    fetch: doFetch,
    headers: async () => ({ cookie: await Promise.resolve(authClient.getCookie()) }),
  }),
  drafts: createDraftStore(AsyncStorage),
  createId: randomUUID,
};

/** Tells TanStack Query, and the offline send queue, when the phone's connection changes. */
export function trackConnection(): void {
  onlineManager.setEventListener((setOnline) => {
    const subscription = Network.addNetworkStateListener((state) =>
      setOnline(state.isConnected ?? true),
    );
    return () => subscription.remove();
  });
}
