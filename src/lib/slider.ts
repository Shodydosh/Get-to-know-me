/** One work as the Home slider needs it (serialized into the page as JSON). */
export interface SliderItem {
  href: string;
  title: string;
  year: number;
  cats: string;
  small: string;
  large: string;
  w: number;
  h: number;
  /** Null when the work has no clip: Focus keeps showing the cover. */
  mp4: string | null;
  webm: string | null;
}

/** One still for the Home gallery: its work (index into the SliderItem list) and two sizes. */
export interface SliderStill {
  work: number;
  small: string;
  large: string;
  w: number;
  h: number;
}

/**
 * Shared view-transition-name for a work's title, so it morphs between the Home caption,
 * the /works list and the project heading. Built from the slug in the work's URL.
 */
export function workTransitionName(hrefOrSlug: string): string {
  const slug = hrefOrSlug.replace(/\/+$/, '').split('/').pop() ?? '';
  return `work-${slug.replace(/[^a-z0-9-]/gi, '')}`;
}
