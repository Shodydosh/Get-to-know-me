/**
 * Build-time ASCII art from an image (refs: TRACE, ASCII Art Archive).
 * Runs in Node during `astro build` with sharp; the page gets plain text in a <pre>, no JS.
 */
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import sharp from 'sharp';

/** Dark → bright. On a black page, bright pixels get the densest glyphs. */
const RAMP = ' .`:-=+*cox%#@';

export interface AsciiOptions {
  /** Characters per row. */
  cols: number;
  /** Rows. With a 0.6 em glyph advance and 1.2 line height a cell is 1 : 2. */
  rows: number;
  /** Source region to convert, in source pixels (default: whole image). Aspect ≈ cols : rows × 2. */
  region?: { left: number; top: number; width: number; height: number };
  /** Contrast curve applied to luminance (1 = linear, <1 lifts shadows). */
  gamma?: number;
}

const cache = new Map<string, string>();

/** `src` is a path relative to the project root (e.g. `src/assets/portrait.png`) or absolute. */
export async function asciiFromImage(src: string, o: AsciiOptions): Promise<string> {
  const key = `${src}|${o.cols}|${o.rows}|${JSON.stringify(o.region)}|${o.gamma ?? 1}`;
  const hit = cache.get(key);
  if (hit) return hit;

  const img = sharp(resolve(process.cwd(), src));
  let region = o.region;
  if (!region) {
    const m = await img.metadata();
    region = { left: 0, top: 0, width: m.width ?? 1, height: m.height ?? 1 };
  }
  const { data } = await img
    .extract(region)
    .resize(o.cols, o.rows, { fit: 'fill' })
    .greyscale()
    .normalise()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const gamma = o.gamma ?? 1;
  let out = '';
  for (let y = 0; y < o.rows; y++) {
    for (let x = 0; x < o.cols; x++) {
      const v = Math.pow(data[y * o.cols + x]! / 255, gamma);
      out += RAMP[Math.min(RAMP.length - 1, Math.floor(v * RAMP.length))];
    }
    out += '\n';
  }
  cache.set(key, out);
  return out;
}

/**
 * Wrap ASCII art in an SVG data URI. Each line is stretched to the exact row width with
 * textLength, so it lines up whatever monospace font the browser picks, and it scales like
 * an image (no tiny text nodes in the page).
 */
export function asciiSvgMarkup(ascii: string, color = '#ededed'): string {
  const lines = ascii.replace(/\n$/, '').split('\n');
  const cols = lines[0]?.length ?? 0;
  const cw = 6;
  const lh = 12;
  const w = cols * cw;
  const h = lines.length * lh;
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const body = lines
    .map(
      (l, i) =>
        `<text x="0" y="${i * lh + 9.5}" textLength="${w}" lengthAdjust="spacingAndGlyphs">${esc(l)}</text>`,
    )
    .join('');
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">` +
    `<g fill="${color}" font-family="ui-monospace,Consolas,Menlo,monospace" font-size="10" xml:space="preserve">${body}</g></svg>`;
  return svg;
}

/** The same SVG as a data URI, for small art inlined in the page. */
export const asciiSvg = (ascii: string, color?: string) =>
  `data:image/svg+xml,${encodeURIComponent(asciiSvgMarkup(ascii, color))}`;

/**
 * A work's cover file on disk, read from the `cover:` line of its index.md
 * (the content layer only exposes the processed image).
 */
export function coverPath(entryFilePath: string): string {
  const md = readFileSync(resolve(process.cwd(), entryFilePath), 'utf8');
  const rel = md.match(/^cover:\s*["']?([^"'\s#]+)/m)?.[1] ?? './cover.jpg';
  return resolve(process.cwd(), dirname(entryFilePath), rel);
}
