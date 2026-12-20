/**
 * The single source of truth for Sanvad's look. The web CSS variables and the
 * NativeWind preset are both generated from this file; never edit those.
 */
export type ColorScheme = 'light' | 'dark';

export const colors = {
  light: {
    background: '#F8FAFC',
    foreground: '#0F172A',
    card: '#FFFFFF',
    cardForeground: '#0F172A',
    popover: '#FFFFFF',
    popoverForeground: '#0F172A',
    primary: '#4F46E5',
    primaryForeground: '#FFFFFF',
    secondary: '#E2E8F0',
    secondaryForeground: '#0F172A',
    muted: '#F1F5F9',
    mutedForeground: '#475569',
    accent: '#0D9488',
    // White on this teal is only 3.7:1, below AA, so text on accent is dark.
    accentForeground: '#0F172A',
    // Accent used as text: the brand teal is too light for body text on a light page.
    accentText: '#0F766E',
    success: '#15803D',
    successForeground: '#FFFFFF',
    warning: '#B45309',
    warningForeground: '#FFFFFF',
    destructive: '#B91C1C',
    destructiveForeground: '#FFFFFF',
    border: '#E2E8F0',
    input: '#7C8CA3',
    ring: '#4F46E5',
  },
  dark: {
    background: '#0F172A',
    foreground: '#E2E8F0',
    card: '#1E293B',
    cardForeground: '#E2E8F0',
    popover: '#1E293B',
    popoverForeground: '#E2E8F0',
    primary: '#818CF8',
    primaryForeground: '#0F172A',
    secondary: '#334155',
    secondaryForeground: '#E2E8F0',
    muted: '#1B2538',
    mutedForeground: '#A3B1C6',
    accent: '#2DD4BF',
    accentForeground: '#0F172A',
    accentText: '#2DD4BF',
    success: '#4ADE80',
    successForeground: '#0F172A',
    warning: '#FBBF24',
    warningForeground: '#0F172A',
    destructive: '#F87171',
    destructiveForeground: '#0F172A',
    border: '#334155',
    input: '#71819A',
    ring: '#818CF8',
  },
} as const satisfies Record<ColorScheme, Record<string, `#${string}`>>;

export type ColorToken = keyof (typeof colors)['light'];

/** Corner radii in pixels. */
export const radii = { sm: 6, md: 8, lg: 12, xl: 16 } as const;

/** Type scale in pixels: [font size, line height]. */
export const fontSizes = {
  xs: [12, 16],
  sm: [14, 20],
  base: [16, 24],
  lg: [18, 28],
  xl: [20, 28],
  '2xl': [24, 32],
  '3xl': [30, 36],
  '4xl': [36, 42],
  '5xl': [48, 52],
} as const satisfies Record<string, readonly [number, number]>;

/** Base spacing step in pixels; Tailwind's numeric scale multiplies it. */
export const spacingUnit = 4;

export const colorTokens = Object.keys(colors.light) as ColorToken[];
