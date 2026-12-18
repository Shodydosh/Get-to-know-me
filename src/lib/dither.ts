/**
 * Build-time dot-matrix dither of an image (refs: dot-matrix posters, 1-bit dithered renders).
 * Runs in Node during `astro build` with sharp and returns a PNG: square dots on a fixed grid,
 * tone by a 4 x 4 ordered (Bayer) threshold, palette colours only: #F8F8F8 for highlights,
 * #888888 for mid-tones, nothing (transparent) in the shadows, so the page's charcoal is the
 * ground. No JS in the page.
 */
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import sharp from 'sharp';

export interface DitherOptions {
  /** Dots per row. */
  cols: number;
  /** Rows. */
  rows: number;
  /** Grid pitch in output pixels. */
  pitch: number;
  /** Dot size in output pixels (≤ pitch). */
  dot: number;
  /** Source region in source pixels (default: whole image). Aspect should match cols : rows. */
  region?: { left: number; top: number; width: number; height: number };
  /** Contrast curve on luminance (1 = linear, < 1 lifts shadows). */
  gamma?: number;
  /** Luminance below which a cell stays empty, so shadows read as clean black. */
  floor?: number;
}

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const HI = [0xf8, 0xf8, 0xf8];
const MID = [0x88, 0x88, 0x88];

const cache = new Map<string, Buffer>();

/** `src` is a path relative to the project root (e.g. `src/assets/portrait.jpg`) or absolute. */
export async function ditherPng(src: string, o: DitherOptions): Promise<Buffer> {
  const key = `${src}|${JSON.stringify(o)}`;
  const hit = cache.get(key);
  if (hit) return hit;

  const img = sharp(resolve(process.cwd(), src));
  let region = o.region;
  if (!region) {
    const m = await img.metadata();
    const w = m.width ?? 1;
    const h = m.height ?? 1;
    // Centre crop to cols : rows.
    const want = o.cols / o.rows;
    const cw = Math.min(w, Math.round(h * want));
    const ch = Math.min(h, Math.round(w / want));
    region = { left: Math.round((w - cw) / 2), top: Math.round((h - ch) / 2), width: cw, height: ch };
  }
  const { data } = await img
    .extract(region)
    .resize(o.cols, o.rows, { fit: 'fill' })
    .greyscale()
    .normalise()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const W = o.cols * o.pitch;
  const H = o.rows * o.pitch;
  const out = Buffer.alloc(W * H * 4); // transparent
  const gamma = o.gamma ?? 1;
  const floor = o.floor ?? 0.12;
  for (let r = 0; r < o.rows; r++) {
    for (let c = 0; c < o.cols; c++) {
      const l = Math.pow(data[r * o.cols + c]! / 255, gamma);
      const thr = (BAYER[(r & 3) * 4 + (c & 3)]! / 16) * 0.92 + 0.06;
      if (l < floor || l < thr) continue;
      const rgb = l > 0.55 ? HI : MID;
      for (let y = 0; y < o.dot; y++) {
        let i = ((r * o.pitch + y) * W + c * o.pitch) * 4;
        for (let x = 0; x < o.dot; x++, i += 4) {
          out[i] = rgb[0]!;
          out[i + 1] = rgb[1]!;
          out[i + 2] = rgb[2]!;
          out[i + 3] = 255;
        }
      }
    }
  }
  const png = await sharp(out, { raw: { width: W, height: H, channels: 4 } })
    .png({ palette: true, colours: 4, compressionLevel: 9, effort: 10 })
    .toBuffer();
  cache.set(key, png);
  return png;
}

/**
 * A work's cover file on disk, read from the `cover:` line of its index.md
 * (the content layer only exposes the processed image).
 */
export function coverPath(entryFilePath: string): string {
  const md = readFileSync(resolve(process.cwd(), entryFilePath), 'utf8');
  const rel = md.match(/^cover:\s*["']?([^"'\s#]+)/m)?.[1] ?? './cover.jpg';
  return resolve(process.cwd(), dirname(entryFilePath), rel);
}
