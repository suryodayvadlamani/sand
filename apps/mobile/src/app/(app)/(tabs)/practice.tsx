import { errorMessage, useMe, usePractice } from '@sanvad/api-client';
import { COMPETENCY_LABELS, DIFFICULTY_LABELS } from '@sanvad/api-client/labels';
import { INPUT_LIMITS } from '@sanvad/domain';
import { View } from 'react-native';
import { FeedbackText, FullFeedback } from '@/components/feedback';
import { Screen } from '@/components/screen';
import { Badge, Body, Button, Card, Field, Loading, Notice, Title } from '@/components/ui';

export default function Practice() {
  const { data: me } = useMe();
  const practice = usePractice();
  const { phase, question, answer, hint } = practice;

  if (phase.name === 'load_failed') {
    return (
      <Screen>
        <Notice tone="error">{errorMessage(phase.error)}</Notice>
        <Button title="Try again" onPress={() => void practice.loadNext()} />
      </Screen>
    );
  }
  if (phase.name === 'loading' || !question) return <Loading />;

  const answering = phase.name === 'answering';
  return (
    <Screen>
      <View className="flex-row items-center gap-2">
        <Badge label={COMPETENCY_LABELS[question.competency]} />
        <Badge label={DIFFICULTY_LABELS[question.difficulty]} />
        <Body muted className="ml-auto text-sm">
          Credits: {me?.creditBalance}
        </Body>
      </View>
      <Title>{question.prompt}</Title>
      {hint && <Notice>{hint}</Notice>}
      <Field
        label="Your answer"
        multiline
        textAlignVertical="top"
        className="min-h-48"
        value={answer}
        editable={answering}
        maxLength={INPUT_LIMITS.answerMaxChars}
        placeholder="Write it the way you would say it."
        onChangeText={practice.setAnswer}
      />
      {answering && phase.error !== undefined && (
        <Notice tone="error">{errorMessage(phase.error)}</Notice>
      )}
      {phase.name === 'waiting_for_network' && (
        <Notice>
          You are offline. Your answer is saved and will be sent when the connection returns.
        </Notice>
      )}

      {phase.name === 'reviewed' ? (
        <>
          {phase.attempt.evaluation && (
            <Card>
              <FullFeedback evaluation={phase.attempt.evaluation} />
            </Card>
          )}
          <Button title="Try this question again" onPress={practice.retry} />
          <Button
            title="Next question"
            variant="outline"
            onPress={() => void practice.loadNext()}
          />
        </>
      ) : (
        <>
          <Button
            title="Get feedback"
            disabled={!answering || !practice.canSubmit}
            onPress={() => void practice.submit()}
          />
          <View className="flex-row gap-2">
            <Button
              title="Hint"
              variant="outline"
              className="flex-1"
              disabled={!answering || hint !== null}
              onPress={() => void practice.showHint()}
            />
            <Button
              title="Skip"
              variant="ghost"
              className="flex-1"
              disabled={!answering}
              onPress={() => void practice.skip()}
            />
          </View>
        </>
      )}
      {phase.name === 'evaluating' && (
        <Card>
          <Body className="font-semibold text-accent-text">Reading your answer…</Body>
          <FeedbackText feedback={phase.feedback} />
        </Card>
      )}
    </Screen>
  );
}
