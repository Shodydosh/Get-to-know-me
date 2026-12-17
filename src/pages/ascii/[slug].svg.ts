/**
 * /ascii/<slug>.svg — each work's cover as ASCII art, generated at build time.
 * Shown on /works while the real cover loads in behind it (refs: TRACE, ASCII Art Archive).
 * Separate files instead of inline data URIs so the list page stays light and they cache.
 */
import type { APIRoute, GetStaticPaths } from 'astro';
import { getWorks } from '../../lib/works';
import { asciiFromImage, asciiSvgMarkup, coverPath } from '../../lib/ascii';

/** 16 : 9 at a 1 : 2 cell. */
export const ASCII_COVER = { cols: 128, rows: 36 } as const;

export const getStaticPaths = (async () => {
  const works = await getWorks('en');
  return works.map((w) => ({ params: { slug: w.slug }, props: { file: w.entry.filePath! } }));
}) satisfies GetStaticPaths;

export const GET: APIRoute = async ({ props }) => {
  const ascii = await asciiFromImage(coverPath(props.file as string), { ...ASCII_COVER, gamma: 0.9 });
  return new Response(asciiSvgMarkup(ascii), {
    headers: { 'Content-Type': 'image/svg+xml; charset=utf-8' },
  });
};
