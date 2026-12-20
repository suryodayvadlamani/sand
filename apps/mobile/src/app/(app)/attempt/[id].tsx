import { errorMessage, useAttempt } from '@sanvad/api-client';
import { router, useLocalSearchParams } from 'expo-router';
import { FullFeedback } from '@/components/feedback';
import { Screen } from '@/components/screen';
import { Body, Button, Card, Loading, Notice, Title } from '@/components/ui';

export default function AttemptScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data: attempt, error } = useAttempt(id);
  if (!attempt && !error) return <Loading />;
  return (
    <Screen>
      <Button title="Back" variant="ghost" className="self-start" onPress={() => router.back()} />
      {error && <Notice tone="error">{errorMessage(error)}</Notice>}
      {attempt && (
        <>
          <Title>{attempt.question.prompt}</Title>
          <Body>{attempt.answer}</Body>
          {attempt.evaluation && (
            <Card>
              <FullFeedback evaluation={attempt.evaluation} />
            </Card>
          )}
        </>
      )}
    </Screen>
  );
}
