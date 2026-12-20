import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/** Scrolling page that clears the notch and keeps the focused field above the keyboard. */
export function Screen({ children }: { children: ReactNode }) {
  const { top, bottom } = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView
      className="flex-1 bg-background"
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          paddingTop: top + 16,
          paddingBottom: bottom + 24,
          paddingHorizontal: 16,
          gap: 20,
        }}
      >
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
