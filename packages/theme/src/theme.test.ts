import { describe, expect, it } from 'vitest';
import { contrastRatio } from './contrast.js';
import { renderNativeCss, renderWebCss } from './css.js';
import preset from './nativewind.js';
import { colors, type ColorScheme, type ColorToken } from './tokens.js';

const AA_TEXT = 4.5;
const AA_NON_TEXT = 3;
const schemes: ColorScheme[] = ['light', 'dark'];

const filled: [ColorToken, ColorToken][] = [
  ['foreground', 'background'],
  ['cardForeground', 'card'],
  ['popoverForeground', 'popover'],
  ['primaryForeground', 'primary'],
  ['secondaryForeground', 'secondary'],
  ['accentForeground', 'accent'],
  ['successForeground', 'success'],
  ['warningForeground', 'warning'],
  ['destructiveForeground', 'destructive'],
];
const asText: ColorToken[] = [
  'foreground',
  'mutedForeground',
  'primary',
  'accentText',
  'success',
  'warning',
  'destructive',
];
const surfaces: ColorToken[] = ['background', 'card', 'muted'];

describe.each(schemes)('%s scheme meets WCAG AA', (scheme) => {
  const ratio = (a: ColorToken, b: ColorToken) =>
    contrastRatio(colors[scheme][a], colors[scheme][b]);

  it.each(filled)('%s on %s', (text, fill) => {
    expect(ratio(text, fill)).toBeGreaterThanOrEqual(AA_TEXT);
  });
  it.each(asText.flatMap((text) => surfaces.map((surface) => [text, surface] as const)))(
    '%s as text on %s',
    (text, surface) => {
      expect(ratio(text, surface)).toBeGreaterThanOrEqual(AA_TEXT);
    },
  );
  it.each(['background', 'card'] as const)('input border on %s', (surface) => {
    expect(ratio('input', surface)).toBeGreaterThanOrEqual(AA_NON_TEXT);
  });
});

describe('outputs share the tokens', () => {
  it('matches the known contrast of black on white', () => {
    expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 5);
  });
  it('writes brand colours to web and native', () => {
    expect(renderWebCss()).toContain('--primary: #4F46E5;');
    expect(renderWebCss()).toContain('--primary: #818CF8;');
    expect(renderNativeCss()).toContain('--primary: 79 70 229;');
    expect(renderNativeCss()).toContain('--primary: 129 140 248;');
  });
  it('gives NativeWind the same colour names as the web', () => {
    expect(preset.theme.extend.colors['primary-foreground']).toBe(
      'rgb(var(--primary-foreground) / <alpha-value>)',
    );
  });
});
