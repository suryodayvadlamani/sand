import { toChannels, toKebabCase } from './naming.js';
import { colors, colorTokens, fontSizes, radii, spacingUnit, type ColorScheme } from './tokens.js';

const HEADER = '/* Generated from @sanvad/theme tokens.ts. Do not edit. */\n';

const declarations = (scheme: ColorScheme, format: (hex: string) => string): string =>
  colorTokens
    .map((token) => `  --${toKebabCase(token)}: ${format(colors[scheme][token])};`)
    .join('\n');

/** CSS variables plus the Tailwind 4 theme mapping that shadcn components read. */
export function renderWebCss(): string {
  const asIs = (hex: string): string => hex;
  const colorMap = colorTokens.map((token) => {
    const name = toKebabCase(token);
    return `  --color-${name}: var(--${name});`;
  });
  const radiusMap = Object.entries(radii).map(([name, px]) => `  --radius-${name}: ${px / 16}rem;`);
  const textMap = Object.entries(fontSizes).flatMap(([name, [size, line]]) => [
    `  --text-${name}: ${size / 16}rem;`,
    `  --text-${name}--line-height: ${line / 16}rem;`,
  ]);
  return [
    HEADER,
    `:root {\n  color-scheme: light;\n${declarations('light', asIs)}\n}\n`,
    `.dark {\n  color-scheme: dark;\n${declarations('dark', asIs)}\n}\n`,
    '@custom-variant dark (&:is(.dark *));\n',
    `@theme inline {\n${[...colorMap, ...radiusMap, ...textMap].join('\n')}\n  --spacing: ${spacingUnit / 16}rem;\n}\n`,
  ].join('\n');
}

/** Channel variables for NativeWind, which follow the phone's light or dark setting. */
export function renderNativeCss(): string {
  return [
    HEADER,
    `:root {\n${declarations('light', toChannels)}\n}\n`,
    `@media (prefers-color-scheme: dark) {\n:root {\n${declarations('dark', toChannels)}\n}\n}\n`,
  ].join('\n');
}
