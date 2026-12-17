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
  mp4: string;
  webm: string | null;
}
