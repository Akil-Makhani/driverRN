/**
 * A StyleSheet that follows light/dark mode. Write
 *
 *   const styles = themed(() => ({ card: { backgroundColor: AppColors.white } }));
 *
 * where you would have written StyleSheet.create({...}); read `styles.card`
 * as before. The factory runs on first use, and again after each light/dark
 * switch (core/theme/theme.ts), so it reads the palettes as they are then.
 * In dark mode each colour is adapted by what it paints (adaptColor):
 * white backgrounds become the dark page while white text stays white, pale
 * tints darken, dark text lightens. shadowColor is left alone.
 */
import { StyleSheet } from 'react-native';

import { currentScheme, paletteVersion, schemeColor, schemeTextColor } from '@/core/constants/colors';

/**
 * Which way a colour is darkened depends on what it paints: a background or
 * border (white -> the dark page, pale tint -> dark tint) or text and icons
 * (black/grey -> light, brand blue -> its bright tone, white stays white).
 */
function adaptColor(key: string, value: string): string {
  if (key === 'shadowColor') return value;
  if (/^(background|border|overlay)/i.test(key)) return schemeColor(value);
  return schemeTextColor(value);
}

function adapt(value: any, key = ''): any {
  if (typeof value === 'string') return /color$/i.test(key) ? adaptColor(key, value) : value;
  if (Array.isArray(value)) return value.map((v) => adapt(v, key));
  if (value && typeof value === 'object') {
    const out: any = {};
    for (const k of Object.keys(value)) out[k] = adapt(value[k], k);
    return out;
  }
  return value;
}

export function themed<T extends StyleSheet.NamedStyles<T> | StyleSheet.NamedStyles<any>>(
  factory: () => T & StyleSheet.NamedStyles<any>,
): T {
  let built: T | null = null;
  let builtFor = -1;
  const sheet = (): any => {
    if (built === null || builtFor !== paletteVersion()) {
      const raw = factory();
      built = StyleSheet.create(currentScheme() === 'dark' ? adapt(raw) : raw) as T;
      builtFor = paletteVersion();
    }
    return built;
  };
  return new Proxy({} as any, {
    get: (_t, k) => sheet()[k],
    has: (_t, k) => k in sheet(),
    ownKeys: () => Reflect.ownKeys(sheet()),
    getOwnPropertyDescriptor: (_t, k) =>
      k in sheet() ? { value: sheet()[k], enumerable: true, configurable: true, writable: false } : undefined,
  }) as T;
}
