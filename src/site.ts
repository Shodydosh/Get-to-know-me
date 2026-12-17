/**
 * Site-wide settings. Empty strings hide the matching link until sh0d provides it.
 * TODO(sh0d): email, instagram and showreel are still missing (see the rebuild plan, "Inputs").
 */
export const SITE = {
  name: 'sh0d',
  role: { en: 'VFX / 3D Artist', vi: 'VFX / 3D Artist' },
  email: '',
  instagram: '', // handle without @
  /** sh0d's showreel on YouTube (can be unlisted). Opens full-screen from "Reel". */
  showreel: '',
  available: true,
} as const;

export const instagramUrl = (handle: string) =>
  `https://www.instagram.com/${handle.replace(/^@/, '')}/`;
