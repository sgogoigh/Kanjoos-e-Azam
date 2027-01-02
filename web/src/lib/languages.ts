/**
 * Languages offered in the UI. Urdu, Sindhi and Kashmiri are right-to-left; they stay hidden until
 * RTL layout ships (docs/ANTI_SLOP_REDESIGN_PLAN.md open decision 6). Set NEXT_PUBLIC_ENABLE_RTL=1
 * to show them for testing.
 */
export const RTL_LANGUAGES = ["ur-IN", "sd-IN", "ks-IN"];

export const RTL_ENABLED = process.env.NEXT_PUBLIC_ENABLE_RTL === "1";

/** Native-script names, used for the language menu. */
export const LANGUAGE_NATIVE: Record<string, string> = {
  "en-IN": "English",
  "hi-IN": "हिन्दी",
  "bn-IN": "বাংলা",
  "ta-IN": "தமிழ்",
  "te-IN": "తెలుగు",
  "kn-IN": "ಕನ್ನಡ",
  "ml-IN": "മലയാളം",
  "mr-IN": "मराठी",
  "gu-IN": "ગુજરાતી",
  "pa-IN": "ਪੰਜਾਬੀ",
  "od-IN": "ଓଡ଼ିଆ",
  "as-IN": "অসমীয়া",
  "ur-IN": "اردو",
  "ne-IN": "नेपाली",
  "sa-IN": "संस्कृतम्",
  "kok-IN": "कोंकणी",
  "mai-IN": "मैथिली",
  "doi-IN": "डोगरी",
  "brx-IN": "बड़ो",
  "sd-IN": "سنڌي",
  "ks-IN": "کٲشُر",
  "mni-IN": "মৈতৈলোন্",
  "sat-IN": "ᱥᱟᱱᱛᱟᱲᱤ",
};

export function isLanguageVisible(code: string): boolean {
  return RTL_ENABLED || !RTL_LANGUAGES.includes(code);
}

export function visibleLanguageCodes(): string[] {
  return Object.keys(LANGUAGE_NATIVE).filter(isLanguageVisible);
}

/** Filter a backend language list the same way. */
export function visibleLanguages<T extends { code: string }>(list: T[]): T[] {
  return list.filter((l) => isLanguageVisible(l.code));
}
