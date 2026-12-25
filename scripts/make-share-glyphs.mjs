// Draws the letters used on share images into src/assets/share-glyphs.json.
// Run it again after changing the heading or text font: node scripts/make-share-glyphs.mjs
import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { createCanvas, GlobalFonts } from '@napi-rs/canvas';

const at = (path) => fileURLToPath(new URL(path, import.meta.url));
GlobalFonts.registerFromPath(at('../src/assets/fonts/besley-latin-wght-normal.woff2'), 'Heading');
GlobalFonts.registerFromPath(at('../src/assets/fonts/atkinson-hyperlegible-next-latin-wght-normal.woff2'), 'Text');

const letters = [
  ...Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)),
  ...'’‘“”–—…°×½¼éèêëáàâäåãçñöôóòøüúùûíìîïßÉÈÁÀÄÅÇÑÖÓØÜÚ'
];

const AIR = 18;

function face(font, size, weight) {
  const height = Math.ceil(size * 1.4);
  const base = Math.round(size * 1.02);
  const context = createCanvas(200, 200).getContext('2d');
  context.font = `${weight} ${size}px ${font}`;
  const glyphs = {};
  let width = 0;
  for (const letter of letters) {
    const advance = context.measureText(letter).width;
    // Air on both sides, for letters such as j that lean out of their box.
    const box = Math.ceil(advance) + 2 * AIR;
    glyphs[letter] = [width, box, Math.round(advance * 100) / 100];
    width += box;
  }
  const canvas = createCanvas(width, height);
  const draw = canvas.getContext('2d');
  draw.font = context.font;
  draw.fillStyle = '#000';
  for (const letter of letters) draw.fillText(letter, glyphs[letter][0] + AIR, base);
  const { data } = draw.getImageData(0, 0, width, height);
  const alpha = new Uint8Array(Math.ceil((width * height) / 2));
  for (let i = 0; i < width * height; i++) alpha[i >> 1] |= (data[i * 4 + 3] >> 4) << (i % 2 ? 4 : 0);
  const kerning = {};
  for (const a of letters.slice(0, 95))
    for (const b of letters.slice(0, 95)) {
      const by = context.measureText(a + b).width - glyphs[a][2] - glyphs[b][2];
      if (Math.abs(by) >= 0.6) kerning[a + b] = Math.round(by * 10) / 10;
    }
  return { air: AIR, size, width, height, base, glyphs, kerning, alpha: deflateSync(alpha, { level: 9 }).toString('base64') };
}

const file = at('../src/assets/share-glyphs.json');
writeFileSync(
  file,
  JSON.stringify({ title: face('Heading', 78, 640), small: face('Text', 32, 400) })
);
console.log('Wrote src/assets/share-glyphs.json');
