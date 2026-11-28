/**
 * Light / dark mode, chosen by the driver with the sun/moon button before the
 * notification bell (ThemeToggle). Light by default; the choice is kept on
 * the phone.
 *
 * A switch swaps the palettes (colors.ts applyPalette), tells Android so its
 * own parts (default text, keyboard, pickers) follow, and changes `scheme`
 * here - which app/_layout.tsx keys every screen on, so each one redraws in
 * the new colours. The navigation stack is kept: the driver stays on the
 * screen they were on.
 */
import { Appearance, Platform } from 'react-native';
import * as SystemUI from 'expo-system-ui';
import { create } from 'zustand';

import {
  applyPalette,
  currentScheme,
  storeScheme,
  surfaceOf,
  type ColorScheme,
} from '@/core/constants/colors';

interface ThemeState {
  scheme: ColorScheme;
  /** The sun/moon button. */
  toggle: () => void;
}

export function syncNativeTheme(scheme: ColorScheme = currentScheme()): void {
  try {
    if (Platform.OS !== 'web') Appearance.setColorScheme(scheme);
  } catch {
    // Older native builds: only the app's own colours change.
  }
  void SystemUI.setBackgroundColorAsync(surfaceOf(scheme)).catch(() => undefined);
}

export const useThemeStore = create<ThemeState>((set, get) => ({
  scheme: currentScheme(),
  toggle() {
    const next: ColorScheme = get().scheme === 'dark' ? 'light' : 'dark';
    storeScheme(next);
    applyPalette(next);
    syncNativeTheme(next);
    set({ scheme: next });
  },
}));
