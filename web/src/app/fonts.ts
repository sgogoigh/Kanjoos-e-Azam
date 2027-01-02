/*
 * Self-hosted fonts (docs/ANTI_SLOP_REDESIGN_PLAN.md section 4.1, open decision 3).
 * Files live in web/public/fonts (fontsource builds of the OFL originals; licences beside them),
 * so `next build` and the Capacitor export never fetch fonts over the network.
 * Each script is its own family with a unicode-range, so a browser downloads a file only when
 * that script is on screen. Latin, Latin-ext (the rupee sign) and Devanagari are preloaded.
 * Generated from the fontsource CSS; keep the ranges in sync if the files change.
 */
import localFont from "next/font/local";

export const bricolage = localFont({
  src: [
    { path: "../../public/fonts/bricolage-grotesque-latin-400.woff2", weight: "400", style: "normal" },
    { path: "../../public/fonts/bricolage-grotesque-latin-500.woff2", weight: "500", style: "normal" },
  ],
  variable: "--font-bricolage",
  display: "swap",
  preload: true,
  adjustFontFallback: "Arial",
  declarations: [{ prop: "unicode-range", value: "U+20-7E, U+A0-A3, U+A5-AC, U+AE-FF, U+131, U+152-153, U+2C6, U+2DA, U+2DC, U+300-304, U+308-309, U+323, U+1EA0-1EA1, U+1EA4-1EAD, U+1EB8-1EB9, U+1EBE-1EC7, U+1ECC-1ECD, U+1ED0-1ED9, U+2002, U+2009, U+200B, U+2013-2014, U+2018-201A, U+201C-201E, U+2022, U+2026, U+202F, U+2032-2033, U+2039-203A, U+2044, U+20AC, U+2122, U+2191, U+2193, U+2212" }],
});

export const notoLatin = localFont({
  src: [
    { path: "../../public/fonts/noto-sans-latin-400.woff2", weight: "400", style: "normal" },
    { path: "../../public/fonts/noto-sans-latin-500.woff2", weight: "500", style: "normal" },
  ],
  variable: "--font-noto-latin",
  display: "swap",
  preload: true,
  adjustFontFallback: false,
  declarations: [{ prop: "unicode-range", value: "U+0, U+D, U+20-7E, U+A0-FF, U+131, U+152-153, U+1D5-1D8, U+1DB-1DC, U+1DE-1DF, U+1FA-1FB, U+22A-22D, U+2BB-2BC, U+2C6, U+2DA, U+2DC, U+300-304, U+308-30A, U+323, U+327, U+329, U+1E08-1E09, U+1E2E-1E2F, U+1E4C-1E4F, U+1EA0-1EA1, U+1EA4-1EAD, U+1EB8-1EB9, U+1EBE-1EC7, U+1ECC-1ECD, U+1ED0-1ED9, U+2002, U+2009, U+200B, U+2013-2014, U+2018-201A, U+201C-201E, U+2022, U+2026, U+202F, U+2032-2033, U+2039-203A, U+2044, U+2066-2069, U+20AC, U+2122, U+2212, U+FEFF, U+FFFD" }],
});

export const notoLatinExt = localFont({
  src: [
    { path: "../../public/fonts/noto-sans-latin-ext-400.woff2", weight: "400", style: "normal" },
    { path: "../../public/fonts/noto-sans-latin-ext-500.woff2", weight: "500", style: "normal" },
  ],
  variable: "--font-noto-latin-ext",
  display: "swap",
  preload: true,
  adjustFontFallback: false,
  declarations: [{ prop: "unicode-range", value: "U+0, U+D, U+20, U+A0, U+100-130, U+132-151, U+154-2BA, U+2BC-2C5, U+2C7-2CC, U+2CE-2D7, U+2DD-301, U+303-304, U+306-309, U+30B-30C, U+30F, U+311, U+31B, U+323-326, U+328-329, U+32D-32E, U+330-331, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C0, U+2113, U+2C60-2C7F, U+A720-A7CA, U+A7D0-A7D1, U+A7D3, U+A7D5-A7D9, U+A7F2-A7FF" }],
});

export const notoDevanagari = localFont({
  src: [
    { path: "../../public/fonts/noto-sans-devanagari-devanagari-400.woff2", weight: "400", style: "normal" },
    { path: "../../public/fonts/noto-sans-devanagari-devanagari-500.woff2", weight: "500", style: "normal" },
  ],
  variable: "--font-noto-deva",
  display: "swap",
  preload: true,
  adjustFontFallback: false,
  declarations: [{ prop: "unicode-range", value: "U+D, U+20, U+A0, U+2BC, U+900-97F, U+1CD0-1CF4, U+1CF8-1CF9, U+200B-200D, U+20B9, U+20F0, U+25CC, U+A830-A839, U+A8E0-A8FF, U+11B00-11B09" }],
});

export const notoBengali = localFont({
  src: [
    { path: "../../public/fonts/noto-sans-bengali-bengali-400.woff2", weight: "400", style: "normal" },
    { path: "../../public/fonts/noto-sans-bengali-bengali-500.woff2", weight: "500", style: "normal" },
  ],
  variable: "--font-noto-beng",
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  declarations: [{ prop: "unicode-range", value: "U+0, U+D, U+20, U+A0, U+2BC, U+951-952, U+964-965, U+980-983, U+985-98C, U+98F-990, U+993-9A8, U+9AA-9B0, U+9B2, U+9B6-9B9, U+9BC-9C4, U+9C7-9C8, U+9CB-9CE, U+9D7, U+9DC-9DD, U+9DF-9E3, U+9E6-9FE, U+1CD0, U+1CD2, U+1CD5-1CD6, U+1CD8, U+1CE1, U+1CEA, U+1CED, U+1CF2, U+1CF5-1CF7, U+200B-200D, U+20B9, U+25CC, U+A8F1" }],
});

export const notoGurmukhi = localFont({
  src: [
    { path: "../../public/fonts/noto-sans-gurmukhi-gurmukhi-400.woff2", weight: "400", style: "normal" },
    { path: "../../public/fonts/noto-sans-gurmukhi-gurmukhi-500.woff2", weight: "500", style: "normal" },
  ],
  variable: "--font-noto-guru",
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  declarations: [{ prop: "unicode-range", value: "U+0, U+D, U+20, U+A0, U+951-952, U+964-965, U+A01-A03, U+A05-A0A, U+A0F-A10, U+A13-A28, U+A2A-A30, U+A32-A33, U+A35-A36, U+A38-A39, U+A3C, U+A3E-A42, U+A47-A48, U+A4B-A4D, U+A51, U+A59-A5C, U+A5E, U+A66-A76, U+200B-200D, U+20B9, U+25CC, U+262C, U+A830-A839" }],
});

export const notoGujarati = localFont({
  src: [
    { path: "../../public/fonts/noto-sans-gujarati-gujarati-400.woff2", weight: "400", style: "normal" },
    { path: "../../public/fonts/noto-sans-gujarati-gujarati-500.woff2", weight: "500", style: "normal" },
  ],
  variable: "--font-noto-gujr",
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  declarations: [{ prop: "unicode-range", value: "U+0, U+D, U+20, U+A0, U+951-952, U+964-965, U+A81-A83, U+A85-A8D, U+A8F-A91, U+A93-AA8, U+AAA-AB0, U+AB2-AB3, U+AB5-AB9, U+ABC-AC5, U+AC7-AC9, U+ACB-ACD, U+AD0, U+AE0-AE3, U+AE6-AF1, U+AF9-AFF, U+200B-200D, U+20B9, U+25CC, U+A830-A839" }],
});

export const notoOriya = localFont({
  src: [
    { path: "../../public/fonts/noto-sans-oriya-oriya-400.woff2", weight: "400", style: "normal" },
    { path: "../../public/fonts/noto-sans-oriya-oriya-500.woff2", weight: "500", style: "normal" },
  ],
  variable: "--font-noto-orya",
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  declarations: [{ prop: "unicode-range", value: "U+0, U+D, U+20, U+A0, U+964-965, U+B01-B03, U+B05-B0C, U+B0F-B10, U+B13-B28, U+B2A-B30, U+B32-B33, U+B35-B39, U+B3C-B44, U+B47-B48, U+B4B-B4D, U+B55-B57, U+B5C-B5D, U+B5F-B63, U+B66-B77, U+200B-200D, U+20B9, U+25CC" }],
});

export const notoTamil = localFont({
  src: [
    { path: "../../public/fonts/noto-sans-tamil-tamil-400.woff2", weight: "400", style: "normal" },
    { path: "../../public/fonts/noto-sans-tamil-tamil-500.woff2", weight: "500", style: "normal" },
  ],
  variable: "--font-noto-taml",
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  declarations: [{ prop: "unicode-range", value: "U+0, U+D, U+20, U+A0, U+964-965, U+B82-B83, U+B85-B8A, U+B8E-B90, U+B92-B95, U+B99-B9A, U+B9C, U+B9E-B9F, U+BA3-BA4, U+BA8-BAA, U+BAE-BB9, U+BBE-BC2, U+BC6-BC8, U+BCA-BCD, U+BD0, U+BD7, U+BE6-BFA, U+200B-200D, U+20B9, U+25CC" }],
});

export const notoTelugu = localFont({
  src: [
    { path: "../../public/fonts/noto-sans-telugu-telugu-400.woff2", weight: "400", style: "normal" },
    { path: "../../public/fonts/noto-sans-telugu-telugu-500.woff2", weight: "500", style: "normal" },
  ],
  variable: "--font-noto-telu",
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  declarations: [{ prop: "unicode-range", value: "U+0, U+D, U+20, U+A0, U+951-952, U+964-965, U+C00-C0C, U+C0E-C10, U+C12-C28, U+C2A-C39, U+C3C-C44, U+C46-C48, U+C4A-C4D, U+C55-C56, U+C58-C5A, U+C5D, U+C60-C63, U+C66-C6F, U+C77-C7F, U+1CDA, U+1CF2, U+200B-200D, U+25CC" }],
});

export const notoKannada = localFont({
  src: [
    { path: "../../public/fonts/noto-sans-kannada-kannada-400.woff2", weight: "400", style: "normal" },
    { path: "../../public/fonts/noto-sans-kannada-kannada-500.woff2", weight: "500", style: "normal" },
  ],
  variable: "--font-noto-knda",
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  declarations: [{ prop: "unicode-range", value: "U+0, U+D, U+20, U+A0, U+951-952, U+964-965, U+C80-C8C, U+C8E-C90, U+C92-CA8, U+CAA-CB3, U+CB5-CB9, U+CBC-CC4, U+CC6-CC8, U+CCA-CCD, U+CD5-CD6, U+CDD-CDE, U+CE0-CE3, U+CE6-CEF, U+CF1-CF3, U+1CD0, U+1CD2, U+1CDA, U+1CF2, U+1CF4, U+200B-200D, U+20B9, U+25CC, U+A830-A835" }],
});

export const notoMalayalam = localFont({
  src: [
    { path: "../../public/fonts/noto-sans-malayalam-malayalam-400.woff2", weight: "400", style: "normal" },
    { path: "../../public/fonts/noto-sans-malayalam-malayalam-500.woff2", weight: "500", style: "normal" },
  ],
  variable: "--font-noto-mlym",
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  declarations: [{ prop: "unicode-range", value: "U+0, U+D, U+20, U+A0, U+307, U+323, U+951-952, U+964-965, U+D00-D0C, U+D0E-D10, U+D12-D44, U+D46-D48, U+D4A-D4F, U+D54-D63, U+D66-D7F, U+1CDA, U+200B-200D, U+20B9, U+25CC, U+A830-A832" }],
});

export const FONT_VARIABLES = [bricolage, notoLatin, notoLatinExt, notoDevanagari, notoBengali, notoGurmukhi, notoGujarati, notoOriya, notoTamil, notoTelugu, notoKannada, notoMalayalam].map((f) => f.variable).join(" ");
