/** One image for the slider: two encoded sizes and the source's dimensions. */
export interface SliderArt {
  small: string;
  large: string;
  w: number;
  h: number;
}

/** Width of the `small` cover files. The slider loads `large` only when a card needs more. */
export const COVER_SMALL = 1024;
/** Width of the `small` still files. */
export const STILL_SMALL = 640;

/** One work as the Home slider needs it (serialized into the page as JSON). */
export interface SliderItem extends SliderArt {
  href: string;
  title: string;
  year: number;
  cats: string;
  /** The point of the art a crop keeps, 0..1 from the top left. */
  focus: [number, number];
  /** Square art, set when the title fills the art: the open card then never crops it. */
  square: SliderArt | null;
  /** Null when the work has no clip: Focus keeps showing the cover. */
  mp4: string | null;
  webm: string | null;
}

/** One still for the Home gallery: its work (index into the SliderItem list) and two sizes. */
export interface SliderStill extends SliderArt {
  work: number;
}

/**
 * Shared view-transition-name for a work's title, so it morphs between the Home caption,
 * the /works list and the project heading. Built from the slug in the work's URL.
 */
export function workTransitionName(hrefOrSlug: string): string {
  const slug = hrefOrSlug.replace(/\/+$/, '').split('/').pop() ?? '';
  return `work-${slug.replace(/[^a-z0-9-]/gi, '')}`;
}
