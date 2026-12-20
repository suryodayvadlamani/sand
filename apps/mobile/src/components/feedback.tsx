import { BANDS, DIMENSION_LABELS } from '@sanvad/api-client/labels';
import type { Evaluation, PartialFeedback } from '@sanvad/contracts';
import { MAX_DIMENSION_SCORE, MIN_DIMENSION_SCORE, RUBRIC_DIMENSIONS } from '@sanvad/domain';
import { Text, View } from 'react-native';
import { Badge, Body, Notice } from './ui';

function Points({
  title,
  items,
  numbered = false,
}: {
  title: string;
  items: string[] | undefined;
  numbered?: boolean;
}) {
  if (!items?.length) return null;
  return (
    <View className="gap-1.5">
      <Text accessibilityRole="header" className="text-base font-semibold text-foreground">
        {title}
      </Text>
      {items.map((item, index) => (
        <View key={index} className="flex-row gap-2">
          <Body muted>{numbered ? `${index + 1}.` : '•'}</Body>
          <Body className="flex-1">{item}</Body>
        </View>
      ))}
    </View>
  );
}

/** Written feedback. Renders whatever has arrived, so it works while streaming too. */
export function FeedbackText({ feedback }: { feedback: PartialFeedback }) {
  return (
    <View className="gap-5">
      {feedback.summary && <Text className="text-lg text-foreground">{feedback.summary}</Text>}
      <Points title="What worked" items={feedback.strengths} />
      <Points title="What was missing" items={feedback.gaps} />
      <Points title="A stronger version" items={feedback.betterAnswerOutline} numbered />
      {feedback.retryHint && (
        <View className="rounded-md border-l-4 border-accent bg-muted p-3">
          <Body>
            <Text className="font-bold">Change next time: </Text>
            {feedback.retryHint}
          </Body>
        </View>
      )}
    </View>
  );
}

export function FullFeedback({ evaluation }: { evaluation: Evaluation }) {
  const { label, tone } = BANDS[evaluation.band];
  return (
    <View className="gap-6">
      {evaluation.simulated && (
        <Notice>
          This is simulated feedback for local testing. No AI model read the answer, so ignore the
          scores.
        </Notice>
      )}
      <View className="flex-row items-center gap-3">
        <Text className="text-3xl font-bold text-foreground">
          {evaluation.overall}
          <Text className="text-base text-muted-foreground"> / 100</Text>
        </Text>
        <Badge label={label} tone={tone} />
      </View>
      <View className="gap-2.5">
        {RUBRIC_DIMENSIONS.map((dimension) => (
          <View
            key={dimension}
            accessible
            accessibilityLabel={DIMENSION_LABELS[dimension]}
            accessibilityValue={{
              min: MIN_DIMENSION_SCORE,
              max: MAX_DIMENSION_SCORE,
              now: evaluation.scores[dimension],
            }}
            className="flex-row items-center gap-3"
          >
            <Text className="w-20 text-sm text-foreground">{DIMENSION_LABELS[dimension]}</Text>
            <View className="flex-1 flex-row gap-1">
              {Array.from({ length: MAX_DIMENSION_SCORE }, (_, index) => (
                <View
                  key={index}
                  className={`h-2 flex-1 rounded-sm ${index < evaluation.scores[dimension] ? 'bg-primary' : 'bg-secondary'}`}
                />
              ))}
            </View>
            <Text className="text-sm font-semibold text-foreground">
              {evaluation.scores[dimension]}
            </Text>
          </View>
        ))}
      </View>
      <FeedbackText feedback={evaluation} />
    </View>
  );
}
