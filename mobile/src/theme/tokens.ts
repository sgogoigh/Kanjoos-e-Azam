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
export const FONT_FAMILY: { display?: string; body?: string; bodyMedium?: string; displayMedium?: string } = {};

function isTall(lang: string) {
  return lang.startsWith("ta") || lang.startsWith("ml");
}

/** Type scale for a language: absolute line heights, computed per script. */
export function typeFor(lang = "en-IN"): Record<TypeRole, TypeStyle> {
  const latin = !lang || lang.startsWith("en");
  const out = {} as Record<TypeRole, TypeStyle>;
  (Object.keys(SIZE) as TypeRole[]).forEach((role) => {
    let ratio = latin ? LINE_LATIN[role] : LINE_INDIC[role];
    if (!latin && role === "body" && isTall(lang)) ratio = 1.75;
    const weight = WEIGHT_OF[role];
    const display = latin && (role === "sub" || role === "h2" || role === "title");
    const family = display ? FONT_FAMILY.display : weight === "500" ? FONT_FAMILY.bodyMedium : FONT_FAMILY.body;
    out[role] = {
      fontSize: SIZE[role],
      lineHeight: Math.round(SIZE[role] * ratio),
      fontWeight: weight,
      ...(family && latin ? { fontFamily: family } : {}),
    };
  });
  return out;
}

export const TYPE = typeFor("en-IN");

/** Tabular figures for amounts (Noto Sans 500 once bundled). */
export const TABULAR = { fontVariant: ["tabular-nums"] as ["tabular-nums"] };

// ---------------------------------------------------------------------------------------------
// Legacy Jharokha exports, kept only so screens that have not migrated yet still compile.
// Removed in phase 5 of docs/ANTI_SLOP_REDESIGN_PLAN.md once every screen reads the tokens above.
// ---------------------------------------------------------------------------------------------
import { Platform } from "react-native";

export const PALETTE = {
  night: "#151638",
  violet: "#3B2A5E",
  rose: "#C85A76",
  saffron: "#F2A541",
  brass: "#D9A55B",
  jade: "#1F9E7A",
  vermilion: "#D9502F",
  indigo: "#4B47A8",
} as const;

export const HERO = {
  base: "#2B1F4C",
  panel: "#120F24",
  ink: "#FFF4E2",
  ink2: "rgba(255, 244, 226, 0.8)",
  ink3: "rgba(255, 231, 194, 0.72)",
  accent: "#FFC98A",
  glass: "rgba(255, 255, 255, 0.08)",
  glassLine: "rgba(255, 231, 194, 0.2)",
  track: "rgba(255, 255, 255, 0.16)",
  fill: PALETTE.saffron,
  fillOver: PALETTE.vermilion,
  fillCaution: PALETTE.brass,
  cream: "#FFF4E2",
  creamInk: "#1E1B17",
} as const;

export const FONTS = {
  serif: Platform.select({ ios: "Georgia", android: "serif", default: "serif" }) as string,
  sans: Platform.select({ ios: "System", android: "sans-serif", default: "System" }) as string,
  mono: Platform.select({ ios: "Menlo", android: "monospace", default: "monospace" }) as string,
} as const;

export const WEIGHT = { light: "300", regular: "400", medium: "500" } as const;

export const LEGACY_TYPE = {
  kicker: { fontFamily: FONTS.mono, fontSize: 12, fontWeight: WEIGHT.regular },
  amountHero: { fontFamily: FONTS.serif, fontSize: 40, fontWeight: WEIGHT.medium },
  amountMono: { fontFamily: FONTS.mono, fontSize: 15, fontWeight: WEIGHT.medium },
  body: { fontFamily: FONTS.sans, fontSize: 13, lineHeight: 20, fontWeight: WEIGHT.regular },
  title: { fontFamily: FONTS.serif, fontSize: 18, fontWeight: WEIGHT.regular },
} as const;
