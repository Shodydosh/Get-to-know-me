import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';
import { youtubeId } from './lib/youtube';

export const CATEGORIES = ['MV', 'CG', 'Compositing', 'Motion', 'Artwork'] as const;

const folderId = ({ entry }: { entry: string }) => entry.split('/')[0]!;

const youtubeUrl = z
  .string()
  .refine((url) => youtubeId(url) !== null, { message: 'Not a YouTube URL with a video ID' });

/** One folder per work: src/content/works/<slug>/index.md (EN). */
const works = defineCollection({
  loader: glob({ pattern: '*/index.md', base: './src/content/works', generateId: folderId }),
  schema: ({ image }) =>
    z.object({
      title: z.string().min(1),
      artist: z.string().optional(),
      client: z.string().optional(),
      director: z.string().optional(),
      year: z.number().int().min(2000).max(2100),
      category: z.array(z.enum(CATEGORIES)).min(1),
      role: z.array(z.string()).min(1),
      tools: z.array(z.string()).default([]),
      /** The artist's original MV, not sh0d's upload. */
      youtube: youtubeUrl.optional(),
      cover: image(),
      /** sh0d's own clip, ≤ 10 s, no audio. clip.webm must sit next to it. Without one the cover stands in. */
      clip: z.string().regex(/^\.\/[\w.-]+\.mp4$/, 'clip must be ./<name>.mp4 next to index.md').optional(),
      featured: z.boolean().default(false),
      order: z.number().default(100),
      draft: z.boolean().default(false),
      summary: z.string().optional(),
      breakdown: z
        .array(z.object({ before: image(), after: image(), label: z.string() }))
        .default([]),
      credits: z.array(z.object({ role: z.string(), name: z.string() })).default([]),
    }),
});

/** Vietnamese copy for each work: src/content/works/<slug>/index.vi.md. */
const worksVi = defineCollection({
  loader: glob({ pattern: '*/index.vi.md', base: './src/content/works', generateId: folderId }),
  schema: z.object({
    title_vi: z.string().optional(),
    summary_vi: z.string().optional(),
    breakdown_labels_vi: z.array(z.string()).optional(),
  }),
});

export const collections = { works, worksVi };
