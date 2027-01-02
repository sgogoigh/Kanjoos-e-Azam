/**
 * Design tokens for the Expo app: the one colour and type source on mobile.
 *
 * Mirrors web/src/app/globals.css (see docs/ANTI_SLOP_REDESIGN_PLAN.md section 4). The web
 * tests (web/tests/theme-tokens.test.mjs) compare LIGHT and DARK here against the CSS tokens,
 * so the two platforms cannot drift.
 */

export interface Tokens {
  paper: string;
  sheet: string;
  raised: string;
  deep: string;
  ink1: string;
  ink2: string;
  ink3: string;
  edge: string;
  rule: string;
  ruleStrong: string;
  accent: string;
  accentHover: string;
  accentInk: string;
  accentWash: string;
  spent: string;
  saved: string;
  want: string;
  focus: string;
}

export const LIGHT: Tokens = {
  paper: "#F3F5F8",
  sheet: "#FBFCFD",
  raised: "#E8EBF0",
  deep: "#EBEEF2",
  ink1: "#121722",
  ink2: "#444E60",
  ink3: "#5C6576",
  edge: "#7A8393",
  rule: "rgba(18, 23, 34, 0.10)",
  ruleStrong: "rgba(18, 23, 34, 0.22)",
  accent: "#0A47A8",
  accentHover: "#083B8C",
  accentInk: "#F7F9FC",
  accentWash: "#E3EBF7",
  spent: "#A3342B",
  saved: "#1C6E47",
  want: "#858E9D",
  focus: "#0A47A8",
};

export const DARK: Tokens = {
  paper: "#101318",
  sheet: "#161A21",
  raised: "#1F242D",
  deep: "#0B0D11",
  ink1: "#ECEEF2",
  ink2: "#A3AAB6",
  ink3: "#858D9B",
  edge: "#6B7382",
  rule: "rgba(236, 238, 242, 0.09)",
  ruleStrong: "rgba(236, 238, 242, 0.20)",
  accent: "#6E9CFF",
  accentHover: "#8AB0FF",
  accentInk: "#0A1224",
  accentWash: "#17233A",
  spent: "#EC8D84",
  saved: "#5FAF88",
  want: "#6B7382",
  focus: "#8AB0FF",
};

/** Dimming layer behind the bottom sheet. */
export const SCRIM = "rgba(11, 13, 17, 0.55)";

export function tokensFor(mode: "light" | "dark"): Tokens {
  return mode === "dark" ? DARK : LIGHT;
}

/** 4px grid: SPACE[1] = 4 ... SPACE[16] = 64. */
export const SPACE = { 1: 4, 2: 8, 3: 12, 4: 16, 5: 20, 6: 24, 8: 32, 10: 40, 12: 48, 16: 64 } as const;

/** Concentric radii: inner = outer minus padding. */
export const RADIUS = { sm: 4, md: 8, lg: 12, frame: 28 } as const;

export const MOTION = { state: 160, sheet: 240, haptic: 8 } as const;

export type TypeRole = "meta" | "caption" | "body" | "sub" | "h2" | "title" | "figure";
export interface TypeStyle {
  fontSize: number;
  lineHeight: number;
  fontWeight: "400" | "500";
  fontFamily?: string;
}

export const SIZE: Record<TypeRole, number> = { meta: 12, caption: 13, body: 15, sub: 18, h2: 22, title: 28, figure: 40 };

const LINE_LATIN: Record<TypeRole, number> = { meta: 1.45, caption: 1.45, body: 1.5, sub: 1.35, h2: 1.25, title: 1.2, figure: 1.1 };
const LINE_INDIC: Record<TypeRole, number> = { meta: 1.6, caption: 1.65, body: 1.7, sub: 1.5, h2: 1.4, title: 1.35, figure: 1.1 };
const WEIGHT_OF: Record<TypeRole, "400" | "500"> = { meta: "400", caption: "400", body: "400", sub: "500", h2: "500", title: "500", figure: "500" };

/**
 * Font families. Until the bundled fonts load (expo-font), every role uses the platform face
 * (San Francisco, Roboto and the OS Indic fonts) on the same scale. FONT_FAMILY is filled by
 * App.tsx once the bundled files are ready, so styles read it lazily through typeFor().
 */
export const FONT_FAMILY: {
  display?: string;
  displayMedium?: string;
  body?: string;
  bodyMedium?: string;
  devanagari?: string;
  devanagariMedium?: string;
} = {};

const DEVANAGARI = ["hi", "mr", "ne", "kok", "mai", "doi", "brx", "sa"];

function isLatin(lang: string) {
  return !lang || lang.startsWith("en");
}

/** Bundled family for a language and weight, or undefined for the platform face. */
function familyFor(lang: string, weight: "400" | "500", display = false): string | undefined {
  if (isLatin(lang)) {
    if (display && FONT_FAMILY.displayMedium) return FONT_FAMILY.displayMedium;
    return weight === "500" ? FONT_FAMILY.bodyMedium : FONT_FAMILY.body;
  }
  if (DEVANAGARI.includes(lang.split("-")[0])) {
    return weight === "500" ? FONT_FAMILY.devanagariMedium : FONT_FAMILY.devanagari;
  }
  return undefined;
}

/** Medium weight for one text. Android ignores fontWeight on custom families, so swap the file. */
export function mediumFor(lang = "en-IN"): { fontWeight: "400" | "500"; fontFamily?: string } {
  const family = familyFor(lang, "500");
  return family ? { fontFamily: family, fontWeight: "400" } : { fontWeight: "500" };
}

function isTall(lang: string) {
  return lang.startsWith("ta") || lang.startsWith("ml");
}

/** Type scale for a language: absolute line heights, computed per script. */
export function typeFor(lang = "en-IN"): Record<TypeRole, TypeStyle> {
  const latin = isLatin(lang);
  const out = {} as Record<TypeRole, TypeStyle>;
  (Object.keys(SIZE) as TypeRole[]).forEach((role) => {
    let ratio = latin ? LINE_LATIN[role] : LINE_INDIC[role];
    if (!latin && role === "body" && isTall(lang)) ratio = 1.75;
    const weight = WEIGHT_OF[role];
    const display = role === "sub" || role === "h2" || role === "title";
    const family = familyFor(lang, weight, display);
    out[role] = {
      fontSize: SIZE[role],
      lineHeight: Math.round(SIZE[role] * ratio),
      // A bundled file already carries its weight.
      fontWeight: family ? "400" : weight,
      ...(family ? { fontFamily: family } : {}),
    };
  });
  return out;
}

export const TYPE = typeFor("en-IN");

/** Tabular figures for amounts (Noto Sans 500 once bundled). */
export const TABULAR = { fontVariant: ["tabular-nums"] as ["tabular-nums"] };
