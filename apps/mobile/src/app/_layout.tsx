import '../global.css';
import { ApiProvider, errorMessage, shouldRetry } from '@sanvad/api-client';
import { ERROR_REPORT_COLLECTION } from '@sanvad/domain';
import * as Sentry from '@sentry/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Screen } from '@/components/screen';
import { Button, Loading, Notice } from '@/components/ui';
import { env } from '@/lib/env';
import { StageContext, useResolvedStage } from '@/lib/stage';
import { services, trackConnection } from '@/lib/services';

// Errors only, without personal data. Screens show private answers, so there is no replay.
if (env.sentryDsn) {
  // Built first because the SDK's type doesn't list dataCollection yet, though it honours it.
  const options = { dsn: env.sentryDsn, dataCollection: ERROR_REPORT_COLLECTION };
  Sentry.init(options);
}
trackConnection();

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: shouldRetry, staleTime: 30_000 } },
});

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <ApiProvider services={services}>
          <StatusBar style="auto" />
          <Navigation />
        </ApiProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}

/** Shows the screens that fit the person's state. The API still checks every request itself. */
function Navigation() {
  const { stage, error, retry } = useResolvedStage();
  if (!stage && error) {
    return (
      <Screen>
        <Notice tone="error">{errorMessage(error)}</Notice>
        <Button title="Try again" onPress={retry} />
      </Screen>
    );
  }
  if (!stage) return <Loading />;
  return (
    <StageContext value={stage}>
      <Stack screenOptions={{ headerShown: false }} />
    </StageContext>
  );
}
