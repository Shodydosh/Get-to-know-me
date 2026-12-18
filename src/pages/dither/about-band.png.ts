/**
 * /dither/about-band.png: the whole About portrait as a dot-matrix dither. The page crops it with
 * object-fit: cover at the same object-position as the photo, so the two layers always line up
 * at any band shape (2 : 1 on desktop, 4 : 5 on phones) and nothing is stretched.
 */
import type { APIRoute } from 'astro';
import { ditherPng } from '../../lib/dither';

/** `src/assets/portrait.jpg` is 1334 x 2000 (2 : 3); the dither keeps that aspect. */
// ~160 dots across: with the 1.35 zoom each dot stays ~4.5 px in the ~550 px desktop column (finer grids alias
// into a checker pattern when the browser scales them down).
export const DITHER = { cols: 160, rows: 240, pitch: 6, dot: 4 } as const;
/** Vertical focus of the band crop (hands, eyes, hairline), shared by the dither and the photo. */
export const BAND_Y = '67%';

export const GET: APIRoute = async () => {
  const png = await ditherPng('src/assets/portrait.jpg', {
    ...DITHER,
    gamma: 1.4, // darken mids so the fingers read on the bright hands and face
    floor: 0.06, // keep the dark sleeves and cuff buttons as faint grey dots
    accent: 0.08, // a few red dots where light breaks into shadow
  });
  return new Response(new Uint8Array(png), { headers: { 'Content-Type': 'image/png' } });
};
