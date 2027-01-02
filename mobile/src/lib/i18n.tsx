import React, { createContext, useContext, useEffect, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { mobileApi } from "./api";

export const DEFAULT_UI_STRINGS: Record<string, string> = {
  app_name: "Kanjoos-e-Azam",
  tagline: "Say what you spent. See where to save.",
  nav_home: "Ledger",
  nav_buckets: "Buckets",
  nav_food: "Dining",
  nav_commute: "Commute",
  nav_coach: "Ask Munim-ji",
  nav_toolkit: "Money tools",
  nav_ledger: "Ledger",
  nav_buckets_short: "Buckets",
  nav_tools: "Tools",
  nav_settings: "Settings",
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

interface I18nCtx {
  languageCode: string;
  loading: boolean;
  t: (key: string, fallback?: string) => string;
}

const I18nContext = createContext<I18nCtx>({
  languageCode: "en-IN",
  loading: false,
  t: (key, fallback) => DEFAULT_UI_STRINGS[key] || fallback || key,
});

export function I18nProvider({ languageCode, children }: { languageCode: string; children: React.ReactNode }) {
  const [strings, setStrings] = useState<Record<string, string>>(DEFAULT_UI_STRINGS);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const lang = languageCode || "en-IN";
    if (lang === "en-IN") {
      setStrings(DEFAULT_UI_STRINGS);
      setLoading(false);
      return;
    }

    let cancelled = false;
    const key = `kanjoos_mobile_i18n_v2_${lang}`;
    AsyncStorage.getItem(key)
      .then((raw) => {
        if (!cancelled && raw) {
          setStrings({ ...DEFAULT_UI_STRINGS, ...(JSON.parse(raw) as Record<string, string>) });
        }
      })
      .catch(() => {});

    setLoading(true);
    mobileApi
      .uiStrings(lang)
      .then((res) => {
        if (cancelled) return;
        const merged = { ...DEFAULT_UI_STRINGS, ...(res.strings || {}) };
        setStrings(merged);
        if (res.model !== "fallback-en") {
          AsyncStorage.setItem(key, JSON.stringify(merged)).catch(() => {});
        }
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

  return <I18nContext.Provider value={{ languageCode, loading, t }}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  return useContext(I18nContext);
}
