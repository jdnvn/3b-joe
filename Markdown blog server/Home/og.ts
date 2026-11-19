// Build-time: draws the 1200×630 link preview image (og-image.png) that render.ts serves at /og-image.png.
// It uses the Moss light palette and the site's monospace look, with the moonrise scene from scenes.ts.
import { Resvg } from '@resvg/resvg-js';
import { SCENES } from './scenes';

const paper = '#f4f4ef', ink = '#242823', muted = '#646b60', accent = '#7d8f6e', pop = '#d98f62', line = '#bfc3b9';
const esc = (t: string) => t.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]!));
const heart = 'M240,102c0,70-103.79,126.66-108.21,129a8,8,0,0,1-7.58,0C119.79,228.66,16,172,16,102A62.07,62.07,0,0,1,78,40c20.65,0,38.73,8.88,50,23.89C139.27,48.88,157.35,40,178,40A62.07,62.07,0,0,1,240,102Z';

const scene = SCENES.find(s => s.name === 'moonrise')!.frames[0].split('\n');
const art = scene.map((l, i) => {
  const parts = l.split(/(\*)/).map(p => p === '*' ? `<tspan fill="${pop}">*</tspan>` : esc(p)).join('');
  return `<text x="700" y="${250 + i * 30}" xml:space="preserve">${parts}</text>`;
}).join('');

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
<rect width="1200" height="630" fill="${paper}"/>
<g font-family="DejaVu Sans Mono" fill="${ink}">
  <text x="96" y="250" font-size="68" font-weight="bold" letter-spacing="-3">Joe Donovan</text>
  <g transform="translate(534 212) scale(0.16)" fill="${pop}"><path d="${heart}"/></g>
  <text x="96" y="312" font-size="28" fill="${muted}">welcome to my corner</text>
  <text x="96" y="350" font-size="28" fill="${muted}">of the internet</text>
  <g font-size="22" fill="${accent}">${art}</g>
  <line x1="96" y1="520" x2="1104" y2="520" stroke="${line}" stroke-width="2"/>
  <text x="96" y="566" font-size="26" fill="${ink}">joe.md</text>
  <text x="1104" y="566" font-size="26" fill="${muted}" text-anchor="end">blog · github</text>
</g>
</svg>`;

// The font files come from the fonts-dejavu-core package installed in the Dockerfile.
const fonts = '/usr/share/fonts/truetype/dejavu';
const png = new Resvg(svg, {
  font: { loadSystemFonts: false, fontFiles: [`${fonts}/DejaVuSansMono.ttf`, `${fonts}/DejaVuSansMono-Bold.ttf`], defaultFontFamily: 'DejaVu Sans Mono' },
}).render().asPng();
await Bun.write('./og-image.png', png);
