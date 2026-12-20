import { errorMessage, useAttempts } from '@sanvad/api-client';
import { COMPETENCY_LABELS } from '@sanvad/api-client/labels';
import { Link } from 'expo-router';
import { FlatList, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Body, Loading, Notice, Title } from '@/components/ui';

export default function History() {
  const { top } = useSafeAreaInsets();
  const query = useAttempts();
  if (query.isPending) return <Loading />;
  return (
    <FlatList
      className="bg-background"
      contentContainerStyle={{
        paddingTop: top + 16,
        paddingHorizontal: 16,
        paddingBottom: 24,
        gap: 12,
      }}
      data={query.data?.pages.flatMap((page) => page.items) ?? []}
      keyExtractor={({ id }) => id}
      ListHeaderComponent={<Title>Your answers</Title>}
      ListEmptyComponent={
        query.error ? (
          <Notice tone="error">{errorMessage(query.error)}</Notice>
        ) : (
          <Body muted>Answers you get feedback on are kept here.</Body>
        )
      }
      refreshing={query.isRefetching && !query.isFetchingNextPage}
      onRefresh={() => void query.refetch()}
      onEndReached={() => {
        if (query.hasNextPage && !query.isFetchingNextPage) void query.fetchNextPage();
      }}
      renderItem={({ item }) => (
        <Link href={{ pathname: '/attempt/[id]', params: { id: item.id } }} asChild>
          <Pressable
            accessibilityRole="link"
            className="flex-row items-center gap-4 rounded-xl border border-border bg-card p-4 active:bg-muted"
          >
            <View className="flex-1 gap-1">
              <Text className="text-base font-semibold text-foreground">
                {item.question.prompt}
              </Text>
              <Text className="text-sm text-muted-foreground">
                {COMPETENCY_LABELS[item.question.competency]}
              </Text>
            </View>
            <Text className="text-xl font-bold text-foreground">{item.evaluation?.overall}</Text>
          </Pressable>
        </Link>
      )}
    />
  );
}
