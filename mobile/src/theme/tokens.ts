/**
 * Jharokha Dusk design tokens for the Expo app.
 *
 * Mirrors web/src/app/globals.css (see docs/DESIGN_REVAMP_PLAN.md). Applied so far to
 * the Daily Safe-to-Spend hero and voice surfaces (dashboard capture mic, Munim-ji coach);
 * other screens still read src/theme/colors.ts and keep their layout.
 */
import { Platform } from "react-native";

/** Fixed palette: the same in light and dark. */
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

export interface DuskTokens {
  parch: string;
  sheet: string;
  ink: string;
  ink2: string;
  ink3: string;
  line: string;
  jadeInk: string;
  vermInk: string;
  brassInk: string;
  roseInk: string;
  ctaA: string;
  ctaB: string;
  onAccent: string;
}

export const LIGHT_TOKENS: DuskTokens = {
  parch: "#F7F0E4",
  sheet: "#FFFCF6",
  ink: "#1E1B17",
  ink2: "#514A40",
  ink3: "#6E665A",
  line: "rgba(80, 62, 34, 0.13)",
  jadeInk: "#12735A",
  vermInk: "#AD3B1E",
  brassInk: "#855A17",
  roseInk: "#9F3F59",
  ctaA: "#C4451F",
  ctaB: "#B34D69",
  onAccent: "#FFFFFF",
};

export const DARK_TOKENS: DuskTokens = {
  parch: "#100E1C",
  sheet: "#1A1729",
  ink: "#FFF4E2",
  ink2: "rgba(255, 244, 226, 0.78)",
  ink3: "rgba(255, 244, 226, 0.6)",
  line: "rgba(255, 231, 194, 0.12)",
  jadeInk: "#34C79B",
  vermInk: "#EF6746",
  brassInk: "#E5AF56",
  roseInk: "#E989A0",
  ctaA: "#C4451F",
  ctaB: "#B34D69",
  onAccent: "#0E0C1E",
};

/** Text and glass on the dusk hero; identical in both themes because the hero is always dark. */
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
  /** Saffron arc fill; vermilion when the day is over budget. */
  fill: PALETTE.saffron,
  fillOver: PALETTE.vermilion,
  fillCaution: PALETTE.brass,
  cream: "#FFF4E2",
  creamInk: "#1E1B17",
} as const;

/**
 * Font families. The web build self-hosts Fraunces / Plus Jakarta Sans / JetBrains Mono via
 * next/font; the Expo app ships no font packages (no new dependencies), so each role maps to
 * the closest platform face. Weights stay at 300-500 to match the web type scale.
 */
export const FONTS = {
  serif: Platform.select({ ios: "Georgia", android: "serif", default: "serif" }) as string,
  sans: Platform.select({ ios: "System", android: "sans-serif", default: "System" }) as string,
  mono: Platform.select({ ios: "Menlo", android: "monospace", default: "monospace" }) as string,
} as const;

export const WEIGHT = { light: "300", regular: "400", medium: "500" } as const;

export const RADIUS = { hero: 22, sheet: 18, chip: 999, button: 14 } as const;

/** Type scale: nothing under 12 except 11px mono kickers. */
export const TYPE = {
  kicker: { fontFamily: FONTS.mono, fontSize: 11, letterSpacing: 1.6, fontWeight: WEIGHT.regular },
  amountHero: { fontFamily: FONTS.serif, fontSize: 52, fontWeight: WEIGHT.light, letterSpacing: -1 },
  amountMono: { fontFamily: FONTS.mono, fontSize: 16, fontWeight: WEIGHT.medium },
  body: { fontFamily: FONTS.sans, fontSize: 13, lineHeight: 20, fontWeight: WEIGHT.regular },
  title: { fontFamily: FONTS.serif, fontSize: 18, fontWeight: WEIGHT.regular },
} as const;

export function duskTokens(mode: "light" | "dark"): DuskTokens {
  return mode === "dark" ? DARK_TOKENS : LIGHT_TOKENS;
}
