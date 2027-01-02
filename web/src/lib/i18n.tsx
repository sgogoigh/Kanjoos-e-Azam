"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { api } from "@/lib/api";

export const DEFAULT_UI_STRINGS: Record<string, string> = {
  app_name: "Kanjoos-e-Azam",
  tagline: "Smart Multilingual Indian Money Buddy",
  nav_home: "Overview",
  nav_ledger: "Ledger",
  nav_buckets_short: "Buckets",
  nav_tools: "Tools",
  nav_buckets: "Transactions",
  nav_goals: "Goals & Cool-Off",
  nav_splits: "Splits & Friends",
  nav_statements: "Statements & Vault",
  nav_subscriptions: "Subscriptions",
  nav_food: "Dining & Recipes",
  nav_commute: "Commute & Transit",
  nav_coach: "Ask Munim-ji",
  nav_toolkit: "Money Tools",
  nav_preferences: "Preferences",
  nav_settings: "Settings",
  theme_dark: "Dark Mode",
  theme_light: "Light Mode",
  greeting_namaste: "Namaste",
  daily_safe_to_spend: "Daily Safe-to-Spend",
  left_today: "left today",
  days_left: "days left this month",
  spent_today: "Spent today",
  tomorrow_limit: "Tomorrow's limit",
  convenience_tax: "Hidden Convenience Tax",
  convenience_tax_sub: "Delivery, platform, packaging & surge fees",
  impulse_spend: "Impulse / Junk",
  real_saved: "Real Saved",
  udhaar_owed: "Friends owe you",
  capture_title: "Zero-Friction Multi-Modal Capture",
  capture_voice_hint: "Speak or type expenses in your language",
  btn_log: "Log",
  btn_scan_bill: "Scan Bill",
  btn_sms_paste: "Bank SMS Paste",
  btn_speak: "Speak",
  btn_claim_savings: "Claim Savings",
  btn_worth_it: "Worth It",
  btn_impulse_regret: "Impulse / Regret",
  btn_split_bill: "Split Bill",
  active_nudges: "Active Kanjoos Nudges & Swaps",
  goal_jars: "Savings Goal Jars",
  spend_breakdown: "This Month's Spend Breakdown",
  nightly_triage: "Nightly Hisab-Kitab Triage",
  segregated_buckets: "Segregated Expense Buckets",
  filter_all: "All",
  filter_need: "Essential",
  filter_want: "Want",
  filter_impulse: "Impulse",
  dost_udhaar: "Dost Udhaar (Friend Splits)",
  bulk_list: "Weekly Bulk Grocery List",
  food_title: "What are you craving right now?",
  food_find_swap: "Find Cheaper Swap",
  food_cook_instead: "Cook It Instead",
  food_cook_voice: "Cook With Me (Voice)",
  transit_title: "Dynamic Metro vs Auto Analyzer",
  transit_detect_gps: "Detect My City (GPS)",
  transit_compare: "Compare Trade-Off",
  transit_pref_label: "Public Transit Preference",
  coach_title: "Munim-ji Multilingual Voice Coach",
  coach_briefing: "15s Morning Briefing",
  coach_live_call: "Call Munim-ji Live",
  tool_cooloff: "24h Cool-Off Vault",
  tool_splitwise: "Splitwise & Flatmates",
  tool_subscriptions: "Subscription Assassin",
  tool_email_statement: "Email Annotated Statement",
  tool_chillar_shield: "Chillar Sweep & Sale Shield",
  tool_voice_clone: "Consent Voice Clone",
  tool_vault: "Warranty & Tax Vault",
  tool_bots: "WhatsApp & Telegram Bot",
  btn_preferences: "Language · City · Transit",
  btn_sign_out: "Sign Out",
  offline_queue_banner: "Saved offline — tap to sync",
};

interface I18nContextValue {
  languageCode: string;
  strings: Record<string, string>;
  loading: boolean;
  model: string;
  t: (key: string, fallback?: string) => string;
}

const I18nContext = createContext<I18nContextValue>({
  languageCode: "en-IN",
  strings: DEFAULT_UI_STRINGS,
  loading: false,
  model: "base-en",
  t: (key, fallback) => DEFAULT_UI_STRINGS[key] || fallback || key,
});

export function I18nProvider({ languageCode, children }: { languageCode: string; children: ReactNode }) {
  const [strings, setStrings] = useState<Record<string, string>>(DEFAULT_UI_STRINGS);
  const [loading, setLoading] = useState(false);
  const [model, setModel] = useState("base-en");

  // Expose the active language on <html lang> so Indic line-height rules in globals.css apply.
  useEffect(() => {
    try {
      document.documentElement.lang = languageCode || "en-IN";
    } catch {}
  }, [languageCode]);

  useEffect(() => {
    const lang = languageCode || "en-IN";
    if (lang === "en-IN") {
      setStrings(DEFAULT_UI_STRINGS);
      setModel("base-en");
      setLoading(false);
      return;
    }

    const cacheKey = `kanjoos_ui_i18n_v1_${lang}`;
    try {
      const cached = localStorage.getItem(cacheKey);
      if (cached) {
        const parsed = JSON.parse(cached) as Record<string, string>;
        if (parsed && parsed.daily_safe_to_spend) {
          setStrings({ ...DEFAULT_UI_STRINGS, ...parsed });
          setModel("browser-cache");
        }
      }
    } catch {}

    let cancelled = false;
    setLoading(true);
    api
      .uiStrings(lang)
      .then((res) => {
        if (cancelled) return;
        const merged = { ...DEFAULT_UI_STRINGS, ...(res.strings || {}) };
        setStrings(merged);
        setModel(res.model || "sarvam-translate:v1");
        try {
          if (res.model !== "fallback-en") {
            localStorage.setItem(cacheKey, JSON.stringify(merged));
          }
        } catch {}
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [languageCode]);

  const t = (key: string, fallback?: string) => strings[key] || DEFAULT_UI_STRINGS[key] || fallback || key;

  return (
    <I18nContext.Provider value={{ languageCode, strings, loading, model, t }}>
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n() {
  return useContext(I18nContext);
}
