import { writeFileSync } from 'node:fs';
import { renderNativeCss, renderWebCss } from './css.js';

writeFileSync(new URL('./web.css', import.meta.url), renderWebCss());
writeFileSync(new URL('./native.css', import.meta.url), renderNativeCss());
