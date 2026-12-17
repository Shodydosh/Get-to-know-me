/** One work as the Home slider needs it (serialized into the page as JSON). */
export interface SliderItem {
  href: string;
  title: string;
  year: number;
  cats: string;
  role: string;
  tools: string;
  small: string;
  large: string;
  w: number;
  h: number;
  mp4: string;
  webm: string | null;
}

/**
 * Shared view-transition-name for a work's title, so it morphs between the Home caption,
 * the /works list and the project heading. Built from the slug in the work's URL.
 */
export function workTransitionName(hrefOrSlug: string): string {
  const slug = hrefOrSlug.replace(/\/+$/, '').split('/').pop() ?? '';
  return `work-${slug.replace(/[^a-z0-9-]/gi, '')}`;
}
