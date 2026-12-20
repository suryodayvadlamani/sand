import { toKebabCase } from './naming.js';
import { colorTokens, fontSizes, radii } from './tokens.js';

const px = (value: number): string => `${value}px`;

/** Tailwind 3 preset for NativeWind. Pair it with `@sanvad/theme/native.css`. */
const preset = {
  darkMode: 'media' as const,
  theme: {
    extend: {
      colors: Object.fromEntries(
        colorTokens.map((token) => {
          const name = toKebabCase(token);
          return [name, `rgb(var(--${name}) / <alpha-value>)`];
        }),
      ),
      borderRadius: Object.fromEntries(
        Object.entries(radii).map(([name, value]) => [name, px(value)]),
      ),
      fontSize: Object.fromEntries(
        Object.entries(fontSizes).map(
          ([name, [size, lineHeight]]): [string, [string, { lineHeight: string }]] => [
            name,
            [px(size), { lineHeight: px(lineHeight) }],
          ],
        ),
      ),
    },
  },
};

export default preset;
