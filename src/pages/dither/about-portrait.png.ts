/**
 * /dither/about-portrait.png — the About portrait as a dot-matrix dither (face crop, 4 : 5),
 * at 2x so the dots stay crisp on dense screens. The photo on the page uses the same crop.
 */
import type { APIRoute } from 'astro';
import { ditherPng } from '../../lib/dither';

export const PORTRAIT = { cols: 104, rows: 130, pitch: 10, dot: 7 } as const;

export const GET: APIRoute = async () => {
  const png = await ditherPng('src/assets/portrait.png', {
    ...PORTRAIT,
    region: { left: 170, top: 70, width: 560, height: 700 },
    gamma: 0.85,
  });
  return new Response(new Uint8Array(png), { headers: { 'Content-Type': 'image/png' } });
};
