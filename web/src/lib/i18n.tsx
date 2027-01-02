"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { api } from "@/lib/api";

export const DEFAULT_UI_STRINGS: Record<string, string> = {
  app_name: "Kanjoos-e-Azam",
  tagline: "Say what you spent. See where to save.",
  nav_home: "Ledger",
  nav_ledger: "Ledger",
  nav_buckets_short: "Buckets",
  nav_tools: "Tools",
  nav_buckets: "Buckets",
  nav_goals: "Goals and cool-off",
  nav_splits: "Splits with friends",
  nav_statements: "Statements",
  nav_subscriptions: "Subscriptions",
  nav_food: "Dining",
  nav_commute: "Commute",
  nav_coach: "Ask Munim-ji",
  nav_toolkit: "Money tools",
  nav_preferences: "Preferences",
  nav_settings: "Settings",
  theme_dark: "Dark",
  theme_light: "Light",
  greeting_namaste: "Namaste",
  daily_safe_to_spend: "Left to spend today",
  left_today: "Left to spend today",
  days_left: "days left this month",
  spent_today: "Spent today",
  tomorrow_limit: "Tomorrow's limit",
  convenience_tax: "Delivery and platform fees",
  convenience_tax_sub: "Delivery, platform, packaging and surge fees",
  impulse_spend: "Impulse",
  real_saved: "Saved",
  udhaar_owed: "Friends owe you",
  capture_title: "Log a spend",
  capture_voice_hint: "Speak or type a spend in your language",
  btn_log: "Log",
  btn_scan_bill: "Scan bill",
  btn_sms_paste: "Paste bank SMS",
  btn_speak: "Speak",
  btn_claim_savings: "Save this",
  btn_worth_it: "Worth it",
  btn_impulse_regret: "Impulse",
  btn_split_bill: "Split bill",
  active_nudges: "Ways to save today",
  goal_jars: "Savings goals",
  spend_breakdown: "Month by bucket",
  nightly_triage: "Sort today's entries",
  segregated_buckets: "Buckets",
  filter_all: "All",
  filter_need: "Need",
  filter_want: "Want",
  filter_impulse: "Impulse",
  dost_udhaar: "Udhaar",
  bulk_list: "Weekly grocery list",
  food_title: "What are you craving right now?",
  food_find_swap: "Find a cheaper swap",
  food_cook_instead: "Cook it instead",
  food_cook_voice: "Cook with me",
  transit_title: "Metro or auto",
  transit_detect_gps: "Detect my city",
  transit_compare: "Compare",
  transit_pref_label: "Travel preference",
  coach_title: "Ask Munim-ji",
  coach_briefing: "Morning briefing",
  coach_live_call: "Call Munim-ji",
  tool_cooloff: "24-hour cool-off",
  tool_splitwise: "Splitwise and flatmates",
  tool_subscriptions: "Subscriptions",
  tool_email_statement: "Email a statement",
  tool_chillar_shield: "Chillar sweep and sale shield",
  tool_voice_clone: "Voice clone with consent",
  tool_vault: "Warranties and tax papers",
  tool_bots: "WhatsApp and Telegram bot",
  btn_preferences: "Language, city and travel",
  btn_sign_out: "Sign out",
  offline_queue_banner: "Offline. Entries will sync later.",
  btn_hold_speak: "Hold to speak",
  btn_release_log: "Release to log",
  btn_tap_log: "Tap to log",
  btn_undo: "Undo",
  heard_label: "Heard",
  empty_ledger: "Nothing logged today. Hold the button and say what you spent.",
  offline_entries: "Offline. {n} will sync later.",
  mic_denied: "Microphone is off. Type instead, or allow it in browser settings.",
  tool_reminders: "Daily alerts",
  call_calling: "Calling",
  call_on: "On call",
  call_ended: "Call ended",
  call_failed: "Couldn't connect. Try again.",
  coach_play_reply: "Play reply",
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

    const cacheKey = `kanjoos_ui_i18n_v2_${lang}`;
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
