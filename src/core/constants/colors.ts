/**
 * 1:1 port of lib/utility/common_color.dart, plus a dark mode.
 *
 * Flutter exposed these as `CommonColor.primaryColor({weight})` — a function
 * whose null weight meant "the base shade". Here the base lives at `primary`
 * and the ramp at `primary[100..900]`, which reads better at the call site and
 * costs no lookup. The light values are unchanged; do not restyle.
 *
 * Dark mode (core/theme/theme.ts) swaps the values of these same objects in
 * place, so every `AppColors.x` read after the swap gets the dark colour.
 * Screens are remounted on a switch (app/_layout.tsx) and their StyleSheets
 * are rebuilt (core/theme/themed.ts), so nothing keeps the old colour.
 *
 * The dark colour of each is worked out by `darkColor`, not hand-picked: it
 * flips lightness and keeps the hue. White becomes the near-black page, the
 * near-black text becomes near-white, the pale primary tints become dark
 * tints, and the deep brand blue becomes a bright one - so every pairing that
 * read well in light (white text on a blue button, grey text on white) still
 * reads well in dark, without every screen having to be redrawn by hand.
 */
import { Preference } from '../storage/preference';

const LIGHT_APP = {
  /** CommonColor.primaryColor() with no weight. */
  primary: '#004B64',
  /** CommonColor.textColor() with no weight. */
  text: '#140A09',

  white: '#FFFFFF',
  notificationBadge: '#DB4A4A',
  success500: '#17B26A',
  success50: '#ECFDF3',
  success300: '#75E0A7',
  error500: '#F04438',
  error600: '#D92D20',
  secondary100: '#ECF3F2',
};

/** ColorExtension.primaryColor — the c100..c900 primary ramp. */
const LIGHT_PRIMARY = {
  c100: '#E6EDF0',
  c200: '#CCDBE0',
  c300: '#B3C9D1',
  c400: '#99B7C1',
  c500: '#80A5B2',
  c600: '#6693A2',
  c700: '#4D8193',
  c800: '#336F83',
  c900: '#1A5D74',
};

/** ColorExtension.textColor — the c100..c900 text ramp. */
const LIGHT_TEXT = {
  c100: '#E8E7E6',
  c200: '#D0CECE',
  c300: '#B9B6B5',
  c400: '#A19D9D',
  c500: '#8A8584',
  c600: '#726C6B',
  c700: '#5B5453',
  c800: '#433B3A',
  c900: '#2C2322',
};

const LIGHT_GRADIENT = [LIGHT_APP.white, '#F0F5F5', '#E6EFEE'];

export type ColorScheme = 'light' | 'dark';

// ── Colour maths ─────────────────────────────────────────────

type Rgba = { r: number; g: number; b: number; a: number };

const NAMED: Record<string, string> = { white: '#FFFFFF', black: '#000000' };

function parse(input: string): Rgba | null {
  const s = (NAMED[input.trim().toLowerCase()] ?? input).trim();
  let m = /^#([0-9a-f]{3})$/i.exec(s);
  if (m) {
    const [r, g, b] = m[1].split('').map((c) => parseInt(c + c, 16));
    return { r, g, b, a: 1 };
  }
  m = /^#([0-9a-f]{6})([0-9a-f]{2})?$/i.exec(s);
  if (m) {
    const n = parseInt(m[1], 16);
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255, a: m[2] ? parseInt(m[2], 16) / 255 : 1 };
  }
  m = /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*(?:,\s*([\d.]+)\s*)?\)$/i.exec(s);
  if (m) return { r: +m[1], g: +m[2], b: +m[3], a: m[4] != null ? +m[4] : 1 };
  return null;
}

function toHsl({ r, g, b }: Rgba): [number, number, number] {
  const rn = r / 255, gn = g / 255, bn = b / 255;
  const max = Math.max(rn, gn, bn), min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = max === rn ? (gn - bn) / d + (gn < bn ? 6 : 0) : max === gn ? (bn - rn) / d + 2 : (rn - gn) / d + 4;
  h /= 6;
  return [h, s, l];
}

function fromHsl(h: number, s: number, l: number): [number, number, number] {
  if (s === 0) return [l, l, l].map((v) => Math.round(v * 255)) as [number, number, number];
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const hue = (t: number) => {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  return [hue(h + 1 / 3), hue(h), hue(h - 1 / 3)].map((v) => Math.round(v * 255)) as [number, number, number];
}

const hex2 = (n: number) => n.toString(16).padStart(2, '0').toUpperCase();

/**
 * The dark-mode colour of a light-mode one, keeping its hue:
 *  - greys, near-whites and deep colours flip lightness (white page ->
 *    near-black page, black text -> near-white text, pale tint -> dark tint,
 *    deep blue -> bright blue);
 *  - bright mid colours (the green, red and amber of a status) stay.
 * A black see-through scrim stays black. Anything it can't read is returned
 * unchanged.
 */
export function darkColor(input: string): string {
  if (typeof input !== 'string') return input;
  const c = parse(input);
  if (!c) return input;
  const [h, s, l] = toHsl(c);
  // Dimming scrims and shadows are black on purpose in both modes.
  if (c.a < 1 && l < 0.15) return input;

  let nl = l;
  let ns = s;
  if (s < 0.25 || l > 0.75 || l < 0.12) {
    // Greys, pale tints and near-black: mirror, kept off pure black/white.
    nl = Math.min(0.93, Math.max(0.08, 1 - l));
    // Near-black text becomes a plain near-white, not a tinted one; pale
    // tints become dark tints, less saturated or they glow.
    if (l < 0.12) ns = s * 0.1;
    else if (l > 0.75) ns = s * 0.45;
  } else if (l < 0.3) {
    // A deep, saturated colour (the brand blue): a bright tone of it.
    nl = 0.62 + (0.3 - l) * 0.5;
  } else if (l < 0.45) {
    // A darkish status ink (amber, dark green): lifted to read on dark.
    nl = l + 0.15;
  }
  const [r, g, b] = fromHsl(h, ns, nl);
  if (c.a < 1) return `rgba(${r}, ${g}, ${b}, ${Math.round(c.a * 1000) / 1000})`;
  return `#${hex2(r)}${hex2(g)}${hex2(b)}`;
}

/**
 * Dark palettes, picked by hand so the app keeps its look: the brand blue
 * stays a blue (a touch lighter, to show on black) with WHITE text on it, as
 * in light mode. `white` stays white - it is the text on blue buttons and
 * cards - and the white PAGES and CARDS are darkened by themed() instead,
 * which knows a backgroundColor from a text color. Only the page, the pale
 * tints, borders and the greys of text change.
 */
const DARK_APP: typeof LIGHT_APP = {
  primary: '#16809F',
  text: '#E8EAEC',
  white: '#FFFFFF',
  notificationBadge: '#E5484D',
  success500: '#2BC47D',
  success50: '#10291D',
  success300: '#1F6B47',
  error500: '#F26157',
  error600: '#F0473B',
  secondary100: '#1B2529',
};

/** The pale tints (100-400) go dark; the deep blues (500-900) stay. */
const DARK_PRIMARY: typeof LIGHT_PRIMARY = {
  c100: '#16262C',
  c200: '#1E333B',
  c300: '#2A4651',
  c400: '#3B5C68',
  c500: LIGHT_PRIMARY.c500,
  c600: LIGHT_PRIMARY.c600,
  c700: LIGHT_PRIMARY.c700,
  c800: LIGHT_PRIMARY.c800,
  c900: LIGHT_PRIMARY.c900,
};

/** Greys flip: light borders become dark, dark text becomes light. */
const DARK_TEXT: typeof LIGHT_TEXT = {
  c100: '#23292D',
  c200: '#2F363A',
  c300: '#41494E',
  c400: '#5E676D',
  c500: '#858E94',
  c600: '#A3ABB0',
  c700: '#BCC3C7',
  c800: '#D3D8DB',
  c900: '#E4E8EA',
};

const DARK_GRADIENT = ['#161C20', '#152126', '#16272D'];

/** Page and card background in dark mode, standing in for white. */
export const DARK_SURFACE = '#13181B';
/** The brand blue as TEXT on the dark page: brighter, to be read. */
export const DARK_PRIMARY_TEXT = '#5FBFE0';

/**
 * Dark tints that are TEXT on a blue card in light mode (the wallet card's
 * labels, the menu's phone number): as a text colour they stay light.
 */
export const DARK_TINT_AS_TEXT: Record<string, string> = Object.fromEntries(
  (['c100', 'c200', 'c300', 'c400'] as const).map((k) => [DARK_PRIMARY[k], LIGHT_PRIMARY[k]]),
);

// ── The live palettes ───────────────────────────────────────

export const AppColors: { -readonly [K in keyof typeof LIGHT_APP]: string } = { ...LIGHT_APP };
export const Primary: { -readonly [K in keyof typeof LIGHT_PRIMARY]: string } = { ...LIGHT_PRIMARY };
export const TextShade: { -readonly [K in keyof typeof LIGHT_TEXT]: string } = { ...LIGHT_TEXT };

/**
 * AppTextStyles.greenGradient — the white → pale-green wash used behind
 * headers, the "trip in process" pill, and table title rows.
 * Flutter drew it topLeft → bottomRight; expo-linear-gradient takes the same
 * as start/end unit coordinates.
 */
export const GreenGradient = {
  colors: [...LIGHT_GRADIENT] as unknown as readonly [string, string, string],
  locations: [0, 0.5, 1] as const,
  start: { x: 0, y: 0 },
  end: { x: 1, y: 1 },
};

let scheme: ColorScheme = 'light';
/** Bumped on every switch; themed() StyleSheets rebuild when it moves. */
let version = 0;
/** Every value the live palettes hold now - already the right colour. */
let paletteValues = new Set<string>(Object.values(LIGHT_APP));

export const currentScheme = (): ColorScheme => scheme;
export const paletteVersion = (): number => version;

/** The light/dark/saturation of a colour, or null if unreadable. */
export function hslOf(value: string): [number, number, number] | null {
  const c = parse(value);
  return c ? toHsl(c) : null;
}

/**
 * A BACKGROUND colour (or border) for the current scheme: palette values are
 * already right, white is the dark surface, other light tints darken, and
 * anything already deep stays.
 */
export function schemeColor(value: string): string {
  if (scheme === 'light' || typeof value !== 'string') return value;
  const v = value.toUpperCase();
  if (v === '#FFFFFF' || v === '#FFF' || v === 'WHITE') return DARK_SURFACE;
  if (paletteValues.has(v)) return value;
  const hsl = hslOf(value);
  if (!hsl) return value;
  const c = parse(value)!;
  // White see-through veils darken; black scrims and deep colours stay.
  if (hsl[2] > 0.7) return darkColor(value);
  if (c.a < 1 && hsl[2] > 0.9) return darkColor(value);
  return value;
}

/**
 * A TEXT / icon colour for the current scheme: dark greys and black become
 * light, the deep brand blue becomes its readable bright tone, a dark tint
 * used as text on a blue card stays light, and status colours stay.
 */
export function schemeTextColor(value: string): string {
  if (scheme === 'light' || typeof value !== 'string') return value;
  const v = value.toUpperCase();
  if (v === AppColors.primary.toUpperCase() || v === LIGHT_APP.primary) return DARK_PRIMARY_TEXT;
  if (DARK_TINT_AS_TEXT[v]) return DARK_TINT_AS_TEXT[v];
  if (paletteValues.has(v)) return value;
  const hsl = hslOf(value);
  if (!hsl) return value;
  const [, s, l] = hsl;
  if (l < 0.45 && (s < 0.3 || l < 0.15)) return darkColor(value);
  if (l < 0.3) return darkColor(value);
  return value;
}

/** Short for inline JSX literals: tc() for a background, ttc() for text. */
export const tc = schemeColor;
export const ttc = (value: string): string => schemeTextColor(value);

/** Background of every page in `s` (for the navigator and system bars). */
export const surfaceOf = (s: ColorScheme): string => (s === 'dark' ? DARK_SURFACE : LIGHT_APP.white);

/** Swaps every palette to `next`. Only core/theme/theme.ts calls this. */
export function applyPalette(next: ColorScheme): void {
  if (next === scheme && version > 0) return;
  scheme = next;
  const dark = next === 'dark';
  Object.assign(AppColors, dark ? DARK_APP : LIGHT_APP);
  Object.assign(Primary, dark ? DARK_PRIMARY : LIGHT_PRIMARY);
  Object.assign(TextShade, dark ? DARK_TEXT : LIGHT_TEXT);
  const g = dark ? DARK_GRADIENT : LIGHT_GRADIENT;
  (GreenGradient.colors as unknown as string[]).splice(0, 3, ...g);
  paletteValues = new Set(
    [...Object.values(AppColors), ...Object.values(Primary), ...Object.values(TextShade)].map((v) => v.toUpperCase()),
  );
  version++;
}

// ── Which scheme to start in ────────────────────────────────

/**
 * Light unless the driver switched to dark with the sun/moon button
 * (ThemeToggle, before the notification bell). Their choice is kept on the
 * phone until they switch back.
 */
const SCHEME_KEY = 'app_theme_scheme';

export function storedScheme(): ColorScheme {
  return Preference.raw.getString(SCHEME_KEY) === 'dark' ? 'dark' : 'light';
}

export function storeScheme(next: ColorScheme): void {
  Preference.raw.set(SCHEME_KEY, next);
}

// Decided here, before any screen module builds a style or a constant from
// these palettes, so the app opens straight in the right scheme.
applyPalette(storedScheme());
