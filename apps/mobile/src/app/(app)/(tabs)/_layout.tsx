import { colors } from '@sanvad/theme';
import { Tabs } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useColorScheme } from 'react-native';

/** Tab bars take colour values rather than classes, so these read the same tokens directly. */
export default function TabsLayout() {
  const palette = colors[useColorScheme() === 'dark' ? 'dark' : 'light'];
  const icon = (
    ios: 'text.bubble' | 'clock' | 'gearshape',
    android: 'chat' | 'history' | 'settings',
  ) =>
    function TabIcon({ focused }: { focused: boolean }) {
      return (
        <SymbolView
          name={{ ios, android, web: android }}
          tintColor={focused ? palette.primary : palette.mutedForeground}
          size={24}
        />
      );
    };
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: palette.primary,
        tabBarInactiveTintColor: palette.mutedForeground,
        tabBarStyle: { backgroundColor: palette.card, borderTopColor: palette.border },
      }}
    >
      <Tabs.Screen
        name="practice"
        options={{ title: 'Practice', tabBarIcon: icon('text.bubble', 'chat') }}
      />
      <Tabs.Screen
        name="history"
        options={{ title: 'History', tabBarIcon: icon('clock', 'history') }}
      />
      <Tabs.Screen
        name="settings"
        options={{ title: 'Settings', tabBarIcon: icon('gearshape', 'settings') }}
      />
    </Tabs>
  );
}
