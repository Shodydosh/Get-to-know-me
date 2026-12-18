/**
 * /dither/about-band.png — a wide 10 : 3 band across the About portrait (eyes level) as a
 * dot-matrix dither (hands over the eyes, upside down), for the poster layout. The photo on the page shows the same crop.
 */
import type { APIRoute } from 'astro';
import { ditherPng } from '../../lib/dither';

/** Size of `src/assets/portrait.jpg`. */
export const PORTRAIT = { width: 1334, height: 2000 } as const;
/** Source crop in the portrait (10 : 3); the page's object-position matches it. */
export const BAND = { left: 0, top: 1050, width: 1334, height: 400 } as const;

export const GET: APIRoute = async () => {
  const png = await ditherPng('src/assets/portrait.jpg', {
    cols: 300,
    rows: 90,
    pitch: 6,
    dot: 4,
    region: BAND,
    gamma: 1.9, // the new photo is high-key on the hands and face: darken mids so the fingers read
  });
  return new Response(new Uint8Array(png), { headers: { 'Content-Type': 'image/png' } });
};
