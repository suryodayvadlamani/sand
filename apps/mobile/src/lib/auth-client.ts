import { expoClient } from '@better-auth/expo/client';
import { emailOTPClient } from 'better-auth/client/plugins';
import { createAuthClient } from 'better-auth/react';
import * as SecureStore from 'expo-secure-store';
import { env } from './env';

/** The session is kept in the Keychain on iOS and the Keystore on Android. */
export const authClient = createAuthClient({
  baseURL: env.apiUrl,
  plugins: [
    emailOTPClient(),
    expoClient({ scheme: 'sanvad', storagePrefix: 'sanvad', storage: SecureStore }),
  ],
});
