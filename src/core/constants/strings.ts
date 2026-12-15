import { TABLES, useLanguageStore } from '@/core/i18n/language';
import type { Translations } from '@/core/i18n/en';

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
    TABLES[useLanguageStore.getState().language]?.[key as keyof Translations] ??
    TABLES.en?.[key as keyof Translations] ??
    '',
});
