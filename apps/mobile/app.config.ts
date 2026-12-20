import type { ExpoConfig } from 'expo/config';

const config: ExpoConfig = {
  name: 'Sanvad',
  slug: 'sanvad',
  scheme: 'sanvad',
  version: '0.1.0',
  orientation: 'portrait',
  icon: './assets/icon.png',
  // Follows the phone's light or dark setting.
  userInterfaceStyle: 'automatic',
  // Placeholder ids: choose the real ones before the first store build.
  ios: { bundleIdentifier: 'app.sanvad.mobile', supportsTablet: true },
  android: {
    package: 'app.sanvad.mobile',
    adaptiveIcon: { foregroundImage: './assets/icon.png', backgroundColor: '#4F46E5' },
  },
  plugins: [
    'expo-router',
    'expo-secure-store',
    [
      'expo-splash-screen',
      {
        image: './assets/icon.png',
        imageWidth: 120,
        backgroundColor: '#F8FAFC',
        dark: { image: './assets/icon.png', backgroundColor: '#0F172A' },
      },
    ],
  ],
  experiments: { typedRoutes: true },
};

export default config;
