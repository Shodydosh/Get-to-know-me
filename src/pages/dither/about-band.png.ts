/**
 * /dither/about-band.png — a wide 10 : 3 band across the About portrait (eyes level) as a
 * dot-matrix dither, for the poster layout. The photo on the page shows the same crop.
 */
import type { APIRoute } from 'astro';
import { ditherPng } from '../../lib/dither';

/** Source crop in the 900 × 900 portrait; the page's object-position matches it. */
export const BAND = { left: 0, top: 220, width: 900, height: 270 } as const;

export const GET: APIRoute = async () => {
  const png = await ditherPng('src/assets/portrait.png', {
    cols: 300,
    rows: 90,
    pitch: 6,
    dot: 4,
    region: BAND,
    gamma: 0.85,
  });
  return new Response(new Uint8Array(png), { headers: { 'Content-Type': 'image/png' } });
};
