import en from './en.json';
import vi from './vi.json';

export const LOCALES = ['en', 'vi'] as const;
export type Lang = (typeof LOCALES)[number];
export type Key = keyof typeof en;

const dict: Record<Lang, Record<Key, string>> = { en, vi };

/** Translate a UI string. `{name}` placeholders are filled from `vars`. */
export function t(lang: Lang, key: Key, vars: Record<string, string | number> = {}): string {
  const raw = dict[lang][key] ?? dict.en[key];
  return raw.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? `{${k}}`));
}

export function langFromUrl(url: URL): Lang {
  return url.pathname === '/vi' || url.pathname.startsWith('/vi/') ? 'vi' : 'en';
}

/** Path for `path` (written for EN, e.g. "/works/") in `lang`. */
export function localePath(lang: Lang, path = '/'): string {
  const clean = path.startsWith('/') ? path : `/${path}`;
  return lang === 'vi' ? `/vi${clean === '/' ? '/' : clean}` : clean;
}

/** The same page in the other language: never falls back to home. */
export function switchLang(url: URL, to: Lang): string {
  const enPath = url.pathname.replace(/^\/vi(?=\/|$)/, '') || '/';
  // Pages that exist in one language only (404, styleguide) switch to that language's home.
  if (/^\/(404|styleguide)(\/|\.html)?$/.test(enPath)) return localePath(to, '/');
  return localePath(to, enPath) + url.search;
}
