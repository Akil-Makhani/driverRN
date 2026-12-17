import { TABLES, useLanguageStore, type Language } from '@/core/i18n/language';
import type { Translations } from '@/core/i18n/en';

/**
 * The table to read. In development it is read from the language file every
 * time: Fast Refresh swaps a language file's exports but not the TABLES object
 * built from them at start-up, so newly added text came out blank until the
 * app was fully restarted. Release builds have no Fast Refresh and use TABLES.
 */
/* eslint-disable @typescript-eslint/no-require-imports */
const tableFor = (language: Language): Translations | undefined => {
  if (!__DEV__) return TABLES[language];
  if (language === 'hi') return require('../i18n/hi').hi;
  if (language === 'gu') return require('../i18n/gu').gu;
  return require('../i18n/en').en;
};
/* eslint-enable @typescript-eslint/no-require-imports */

/**
 * UI copy in the driver's chosen language (see core/i18n).
 *
 * Every read goes to the current language's table, so call sites keep writing
 * `Strings.key`. Screens pick up a change because the root layout remounts
 * each screen when the language changes — see app/_layout.tsx.
 *
 * Read it while rendering, never into a module-level constant: a constant is
 * filled once, in whatever language was active when the file loaded, and
 * then shows that language forever (a Hindi popup over an English screen).
 * Wrap such tables in a function instead.
 */
export const Strings: Translations = new Proxy({} as Translations, {
  // A key missing from the table in memory (e.g. Fast Refresh updated a screen
  // but not the language tables) falls back to English, then to '', so a
  // screen calling `.replace()` on it never crashes.
  get: (_, key: string) =>
    tableFor(useLanguageStore.getState().language)?.[key as keyof Translations] ??
    tableFor('en')?.[key as keyof Translations] ??
    '',
});
