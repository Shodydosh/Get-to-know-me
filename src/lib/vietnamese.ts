/**
 * True when a text has letters outside the latin font subset, i.e. ones that live in the
 * "vietnamese" subset (same ranges as its unicode-range). Pages use it to preload that subset
 * only when they show such text: the fonts are display: optional, so a subset that is not there
 * for first paint is replaced by the fallback, letter by letter.
 */
const VIETNAMESE =
  /[\u0102\u0103\u0110\u0111\u0128\u0129\u0168\u0169\u01A0\u01A1\u01AF\u01B0\u0300-\u0309\u0323\u1EA0-\u1EF9\u20AB]/;

export const hasVietnamese = (...texts: (string | undefined)[]) => texts.some((s) => s && VIETNAMESE.test(s));
