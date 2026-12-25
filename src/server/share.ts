import { config } from '~/handrail.config';
import atlas from '~/assets/share-glyphs.json';
import { getArticle, getChange } from './public';
import { crc32, pipe } from './zip';

/**
 * Share images: the title on warm paper, drawn pixel by pixel from letters
 * prepared by scripts/make-share-glyphs.mjs. No image library is needed.
 */
const WIDTH = 1200;
const HEIGHT = 630;
const MARGIN = 84;

type Face = {
  air: number;
  width: number;
  height: number;
  base: number;
  glyphs: Record<string, number[]>;
  kerning: Record<string, number>;
  alpha: Uint8Array;
};
type RGB = [number, number, number];

const toRgb = (hex: string): RGB => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16)) as RGB;

let faces: Promise<{ title: Face; small: Face }> | undefined;
const loadFaces = () =>
  (faces ??= (async () => {
    const open = async (face: (typeof atlas)['title'] | (typeof atlas)['small']): Promise<Face> => ({
      ...face,
      kerning: face.kerning as unknown as Record<string, number>,
      glyphs: face.glyphs as Record<string, number[]>,
      alpha: await pipe(
        Uint8Array.from(atob(face.alpha), (char) => char.charCodeAt(0)),
        new DecompressionStream('deflate')
      )
    });
    return { title: await open(atlas.title), small: await open(atlas.small) };
  })());

const letter = (face: Face, char: string) => face.glyphs[char] ?? face.glyphs['?']!;

function widthOf(face: Face, text: string): number {
  let width = 0;
  for (let i = 0; i < text.length; i++)
    width += letter(face, text[i]!)[2]! + (face.kerning[text.slice(i, i + 2)] ?? 0);
  return width;
}

function wrap(face: Face, text: string, max: number, lines: number): string[] {
  const out: string[] = [];
  let line = '';
  for (const word of text.split(/\s+/)) {
    const next = line ? `${line} ${word}` : word;
    if (line && widthOf(face, next) > max) {
      out.push(line);
      line = word;
    } else line = next;
  }
  out.push(line);
  if (out.length <= lines) return out;
  const kept = out.slice(0, lines);
  kept[lines - 1] = `${kept[lines - 1]!.replace(/[\s,.:;]+$/, '')}…`;
  return kept;
}

export async function drawShareImage(title: string, label: string): Promise<Uint8Array> {
  const { title: big, small } = await loadFaces();
  const colors = config.colors.light;
  const paper = toRgb(colors.paper);
  const pixels = new Uint8Array((WIDTH * 3 + 1) * HEIGHT);
  for (let y = 0; y < HEIGHT; y++)
    for (let x = 0; x < WIDTH; x++) pixels.set(paper, y * (WIDTH * 3 + 1) + 1 + x * 3);

  const mix = (x: number, y: number, color: RGB, amount: number) => {
    if (x < 0 || y < 0 || x >= WIDTH || y >= HEIGHT || amount <= 0) return;
    const at = y * (WIDTH * 3 + 1) + 1 + x * 3;
    for (let c = 0; c < 3; c++) pixels[at + c] = pixels[at + c]! + (color[c]! - pixels[at + c]!) * amount;
  };
  const write = (face: Face, text: string, x: number, y: number, color: RGB) => {
    let pen = x;
    for (let i = 0; i < text.length; i++) {
      const [from = 0, width = 0, advance = 0] = letter(face, text[i]!);
      const left = Math.round(pen) - face.air;
      for (let row = 0; row < face.height; row++)
        for (let column = 0; column < width; column++) {
          const at = row * face.width + from + column;
          const alpha = (face.alpha[at >> 1]! >> (at % 2 ? 4 : 0)) & 15;
          if (alpha) mix(left + column, y - face.base + row, color, alpha / 15);
        }
      pen += advance + (face.kerning[text.slice(i, i + 2)] ?? 0);
    }
  };
  /** A thick line with round or flat ends, smooth at the edges. */
  const stroke = (points: [number, number][], thickness: number, color: RGB, isRound: boolean) => {
    const xs = points.map(([x]) => x);
    const ys = points.map(([, y]) => y);
    const half = thickness / 2;
    for (let y = Math.floor(Math.min(...ys) - half - 1); y <= Math.max(...ys) + half + 1; y++)
      for (let x = Math.floor(Math.min(...xs) - half - 1); x <= Math.max(...xs) + half + 1; x++) {
        let best = Infinity;
        for (let i = 1; i < points.length; i++) {
          const [ax, ay] = points[i - 1]!;
          const [bx, by] = points[i]!;
          const length = Math.hypot(bx - ax, by - ay);
          const along = ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / length;
          const across = Math.abs((x - ax) * (by - ay) - (y - ay) * (bx - ax)) / length;
          const past = Math.max(0, -along, along - length);
          const isEnd = (along < 0 && i === 1) || (along > length && i === points.length - 1);
          const distance = isRound
            ? Math.hypot(across, past)
            : Math.max(across, isEnd ? past + half : past);
          best = Math.min(best, distance);
        }
        mix(x, y, color, Math.min(1, Math.max(0, half + 0.5 - best)));
      }
  };

  const ink = toRgb(colors.ink);
  // The mark from the header: a handrail going down 3 steps.
  const mark = (x: number, y: number, scale: number) => {
    const place = (points: [number, number][]) =>
      points.map(([px, py]): [number, number] => [x + px * scale, y + py * scale]);
    for (const [right, top] of [[10, 19], [19, 23], [31, 27]] as const)
      stroke(place([[1, top + 2.1], [right, top + 2.1]]), 4.2 * scale, ink, false);
    stroke(
      place([[5.5, 18], [5.5, 6], [9, 6], [27.5, 17], [27.5, 26]]),
      3.4 * scale,
      toRgb(colors.signal),
      true
    );
  };
  mark(MARGIN - 2, 56, 1.75);
  write(small, config.siteName, MARGIN + 64, 98, ink);
  for (let y = 142; y < 146; y++) for (let x = MARGIN; x < WIDTH - MARGIN; x++) mix(x, y, ink, 1);
  wrap(big, title, WIDTH - 2 * MARGIN, 3).forEach((line, i) => write(big, line, MARGIN, 262 + i * 92, ink));
  write(small, wrap(small, label, WIDTH - 2 * MARGIN, 1)[0]!, MARGIN, HEIGHT - 66, toRgb(colors.quiet));

  const header = new Uint8Array(13);
  const view = new DataView(header.buffer);
  view.setUint32(0, WIDTH);
  view.setUint32(4, HEIGHT);
  header.set([8, 2, 0, 0, 0], 8);
  const parts = [
    Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10),
    chunk('IHDR', header),
    chunk('IDAT', await pipe(pixels, new CompressionStream('deflate'))),
    chunk('IEND', new Uint8Array())
  ];
  const png = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let at = 0;
  for (const part of parts) {
    png.set(part, at);
    at += part.length;
  }
  return png;
}

function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(data.length + 12);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  out.set(new TextEncoder().encode(type), 4);
  out.set(data, 8);
  view.setUint32(data.length + 8, crc32(out.subarray(4, data.length + 8)));
  return out;
}

/** /share/help/slug.png and the like. Only published titles have one. */
export async function shareResponse(path: string): Promise<Response> {
  const missing = new Response('Not found', { status: 404, headers: { 'cache-control': 'no-store' } });
  const [, kind, slug] = /^(home|help|developers|changelog)(?:\/([\w-]+))?\.png$/.exec(path) ?? [];
  let title = '';
  let label = '';
  if (kind === 'home' && !slug) {
    title = 'Find the fix, then get back to the sink.';
    label = config.description.split(':')[0]!;
  } else if ((kind === 'help' || kind === 'developers') && slug) {
    const result = await getArticle(slug, kind === 'help' ? 'help' : 'developer');
    if (result.type === 'moved')
      return new Response(null, { status: 301, headers: { location: `/share${result.path}.png` } });
    if (result.type === 'found') {
      title = result.article.title;
      label = result.article.section.title;
    }
  } else if (kind === 'changelog' && slug) {
    title = (await getChange(slug))?.title ?? '';
    label = 'Changelog';
  }
  if (!title) return missing;
  return new Response((await drawShareImage(title, label)) as Uint8Array<ArrayBuffer>, {
    headers: { 'content-type': 'image/png', 'cache-control': 'public, max-age=86400' }
  });
}
