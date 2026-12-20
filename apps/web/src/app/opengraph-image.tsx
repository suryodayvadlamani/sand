import { colors } from '@sanvad/theme';
import { ImageResponse } from 'next/og';
import { SITE } from '@/lib/site';

export const alt = `${SITE.name}: ${SITE.tagline}`;
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default function OpenGraphImage() {
  const { background, foreground, primary, accent } = colors.dark;
  return new ImageResponse(
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        padding: 80,
        background,
        color: foreground,
      }}
    >
      <div style={{ fontSize: 44, fontWeight: 700, color: primary }}>{SITE.name}</div>
      <div style={{ fontSize: 76, fontWeight: 700, lineHeight: 1.1, maxWidth: 900 }}>
        {SITE.tagline}
      </div>
      <div style={{ width: 160, height: 12, borderRadius: 6, background: accent }} />
    </div>,
    size,
  );
}
