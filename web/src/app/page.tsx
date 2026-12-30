"use client";

import { useCallback, useEffect, useState } from "react";
import {
  ArrowUpRight,
  Compass,
  CreditCard,
  FileSpreadsheet,
  House,
  MapPin,
  MessageSquare,
  Mic,
  Moon,
  PiggyBank,
  ReceiptText,
  Settings,
  SlidersHorizontal,
  Sun,
  Users,
  UtensilsCrossed,
  Volume2,
  X,
} from "lucide-react";
import AuthOnboardingModal from "@/components/AuthOnboardingModal";
import BucketsAndTriage from "@/components/BucketsAndTriage";
import CaptureBar from "@/components/CaptureBar";
import FoodMCPPanel from "@/components/FoodMCPPanel";
import MoneyToolsPanel from "@/components/MoneyToolsPanel";
import PreferencesPanel from "@/components/PreferencesPanel";
import SettingsPanel from "@/components/SettingsPanel";
import TransitAnalyzerPanel from "@/components/TransitAnalyzerPanel";
import VoiceCoachPanel from "@/components/VoiceCoachPanel";
import { api, API_BASE, getStoredToken, setStoredToken } from "@/lib/api";
import { I18nProvider, useI18n } from "@/lib/i18n";
import { CATEGORY_LABELS, formatINR, playBase64Audio, playStreamingTTS, registerServiceWorker } from "@/lib/platform";
import { ThemeProvider, useTheme } from "@/lib/theme";
import type { DashboardSummary, Expense, Nudge, UserProfile } from "@/types/api";

type TabId =
  | "overview"
  | "transactions"
  | "goals"
  | "splits"
  | "statements"
  | "subscriptions"
  | "dining"
  | "commute"
  | "coach"
  | "preferences"
  | "settings";

/** Native-script label for the language pill (presentation only). */
const LANGUAGE_NATIVE: Record<string, string> = {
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

const TRANSIT_LABEL: Record<UserProfile["transit_preference"], string> = {
  smart_tradeoff: "Metro + Auto",
  always_suggest: "Metro first",
  metro_only: "Metro only",
  comfort_first: "Comfort first",
};

const CATEGORY_ICON: Record<string, string> = {
  food_delivery: "🍛",
  quick_commerce: "🛵",
  groceries: "🛒",
  dining: "☕",
  commute: "🚇",
  bills: "🧾",
  shopping: "🛍️",
  entertainment: "🎬",
  health: "💊",
  other: "₹",
};

const TIER_STYLE: Record<string, { tile: string; tag: string }> = {
  need: { tile: "bg-jade-soft", tag: "tag tag-need" },
  want: { tile: "bg-brass-soft", tag: "tag tag-want" },
  impulse: { tile: "bg-verm-soft", tag: "tag tag-impulse" },
  fee: { tile: "bg-indigo-soft", tag: "tag tag-fee" },
};

export default function KanjoosApp() {
  const [user, setUser] = useState<UserProfile | null>(null);
  return (
    <ThemeProvider>
      <I18nProvider languageCode={user?.preferred_language || "en-IN"}>
        <KanjoosWorkspace user={user} setUser={setUser} />
      </I18nProvider>
    </ThemeProvider>
  );
}

/** Jharokha Dusk arc dial: saffron gradient arc that fills over 600 ms on load. */
function SafeToSpendDial({ pctUsed, status, caption }: { pctUsed: number; status: string; caption: string }) {
  const clamped = Math.min(100, Math.max(0, pctUsed));
  const r = 90;
  const len = Math.PI * r;
  const offset = len * (1 - clamped / 100);
  const stops =
    status === "over" ? ["#FFB4A0", "#EF6746"] : status === "caution" || status === "tight" ? ["#FFE2A3", "#E5AF56"] : ["#FFE2A3", "#F2A541"];

  return (
    <div className="relative w-[220px] h-[130px] shrink-0" role="img" aria-label={`${Math.round(clamped)}% ${caption}`}>
      <svg viewBox="0 0 220 130" width="220" height="130" aria-hidden="true">
        <defs>
          <linearGradient id="dial-gradient" x1="0" x2="1">
            <stop offset="0" stopColor={stops[0]} />
            <stop offset="1" stopColor={stops[1]} />
          </linearGradient>
        </defs>
        <path d="M20 115 A90 90 0 0 1 200 115" fill="none" stroke="rgba(255,244,226,.18)" strokeWidth="12" strokeLinecap="round" />
        <path
          className="dial-arc"
          d="M20 115 A90 90 0 0 1 200 115"
          fill="none"
          stroke="url(#dial-gradient)"
          strokeWidth="12"
          strokeLinecap="round"
          strokeDasharray={len}
          strokeDashoffset={offset}
          style={{ ["--dial-len" as string]: `${len}` }}
        />
      </svg>
      <div className="absolute inset-x-0 bottom-1 text-center font-mono-num text-xs text-hero-ink-2">
        {Math.round(clamped)}% {caption}
      </div>
    </div>
  );
}

function SkeletonOverview() {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Loading your ledger">
      <div className="skeleton h-[270px] rounded-[22px]" />
      <div className="grid lg:grid-cols-[1.15fr_1fr] gap-5">
        <div className="skeleton h-64 rounded-[18px]" />
        <div className="skeleton h-64 rounded-[18px]" />
      </div>
    </div>
  );
}

function timeOf(iso: string) {
  try {
    return new Intl.DateTimeFormat("en-IN", { hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(iso));
  } catch {
    return "";
  }
}

function KanjoosWorkspace({
  user,
  setUser,
}: {
  user: UserProfile | null;
  setUser: (u: UserProfile | null) => void;
}) {
  const { t, loading: i18nLoading } = useI18n();
  const { theme, toggleTheme } = useTheme();
  const [googleConfigured, setGoogleConfigured] = useState(false);
  const [booting, setBooting] = useState(true);
  const [tab, setTab] = useState<TabId>("overview");

  const [dashboard, setDashboard] = useState<DashboardSummary | null>(null);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [toast, setToast] = useState<string | null>(null);
  const [playingNudgeId, setPlayingNudgeId] = useState<string | null>(null);
  // Bumped to open the voice capture sheet from the header CTA or the mobile centre button.
  const [voiceSignal, setVoiceSignal] = useState(0);

  const loadWorkspace = useCallback(async () => {
    const [dash, exps] = await Promise.all([api.getDashboard(), api.listExpenses()]);
    setDashboard(dash);
    setExpenses(exps);
  }, []);

  useEffect(() => {
    registerServiceWorker();
    api
      .authStatus()
      .then((s) => setGoogleConfigured(s.google_oauth_configured))
      .catch(() => {});

    const token = getStoredToken();
    if (!token) {
      setBooting(false);
      return;
    }
    api
      .getMe()
      .then(async (u) => {
        setUser(u);
        await loadWorkspace();
      })
      .catch(() => {
        setStoredToken(null);
      })
      .finally(() => setBooting(false));
  }, [loadWorkspace, setUser]);

  function flashToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(null), 4000);
  }

  async function playNudgeVoice(nudge: Nudge) {
    if (!user) return;
    setPlayingNudgeId(nudge.id);
    try {
      const text = nudge.message_localized || nudge.message;
      try {
        await playStreamingTTS(API_BASE, text, user.preferred_language, user.persona);
      } catch {
        const audio = await api.tts(text, user.preferred_language, user.persona);
        await playBase64Audio(audio.audio_base64, audio.mime_type);
      }
    } catch (e) {
      flashToast(`Voice playback failed: ${(e as Error).message}`);
    } finally {
      setPlayingNudgeId(null);
    }
  }

  async function handleClaimNudge(nudge: Nudge) {
    const amt = Math.max(20, Math.round(nudge.potential_savings_inr || 50));
    const res = await api.claimSavings(amt, nudge.title, undefined, nudge.id);
    flashToast(`Saved ${formatINR(res.claimed_inr)} into ${res.goal_jar.title} (+30 XP).`);
    await loadWorkspace();
  }

  async function handleDismissNudge(nudgeId: string) {
    await api.actNudge(nudgeId, "dismissed");
    await loadWorkspace();
  }

  function handleLogout() {
    setStoredToken(null);
    setUser(null);
    setDashboard(null);
    setExpenses([]);
  }

  function openVoice() {
    setVoiceSignal((n) => n + 1);
  }

  if (booting) {
    return (
      <div className="min-h-screen flex items-center justify-center" role="status" aria-live="polite">
        <div className="text-center space-y-4 fade-up">
          <div className="mx-auto h-14 w-14 monogram text-3xl">क</div>
          <p className="ledger-kicker">Opening Kanjoos-e-Azam ledger…</p>
          <div className="skeleton h-1.5 w-40 mx-auto" />
        </div>
      </div>
    );
  }

  if (!user || !user.onboarding_completed) {
    return (
      <AuthOnboardingModal
        user={user}
        googleConfigured={googleConfigured}
        onAuthenticated={(u) => {
          setUser(u);
          loadWorkspace().catch(() => {});
        }}
        onComplete={async (u) => {
          setUser(u);
          await loadWorkspace();
        }}
      />
    );
  }

  const budget = dashboard?.budget;

  // User-first financial navigation groups (not developer/app names)
  const NAV_GROUPS: Array<{
    heading: string;
    items: Array<{ id: TabId; label: string; icon: typeof House }>;
  }> = [
    {
      heading: "LEDGER",
      items: [
        { id: "overview", label: t("nav_home", "Overview"), icon: House },
        { id: "transactions", label: t("nav_buckets", "Transactions"), icon: ReceiptText },
      ],
    },
    {
      heading: "MY MONEY",
      items: [
        { id: "goals", label: t("nav_goals", "Goals & Cool-Off"), icon: PiggyBank },
        { id: "splits", label: t("nav_splits", "Splits & Friends"), icon: Users },
        { id: "statements", label: t("nav_statements", "Statements & Vault"), icon: FileSpreadsheet },
        { id: "subscriptions", label: t("nav_subscriptions", "Subscriptions"), icon: CreditCard },
      ],
    },
    {
      heading: "EVERYDAY SAVINGS",
      items: [
        { id: "dining", label: t("nav_food", "Dining & Recipes"), icon: UtensilsCrossed },
        { id: "commute", label: t("nav_commute", "Commute & Transit"), icon: Compass },
        { id: "coach", label: t("nav_coach", "Ask Munim-ji"), icon: MessageSquare },
      ],
    },
  ];

  const MOBILE_BOTTOM_TABS: Array<{ id: TabId; label: string; icon: typeof House }> = [
    { id: "overview", label: t("nav_home", "Overview").split(" ")[0], icon: House },
    { id: "transactions", label: t("nav_buckets", "Ledger").split(" ")[0], icon: ReceiptText },
    { id: "goals", label: t("nav_goals", "Goals").split(" ")[0], icon: PiggyBank },
    { id: "splits", label: t("nav_splits", "Splits").split(" ")[0], icon: Users },
  ];

  const MOBILE_STRIP: Array<[TabId, string]> = [
    ["statements", t("nav_statements", "Reports")],
    ["subscriptions", t("nav_subscriptions", "Subscriptions")],
    ["dining", t("nav_food", "Dining")],
    ["commute", t("nav_commute", "Commute")],
    ["coach", t("nav_coach", "Munim-ji")],
    ["preferences", t("nav_preferences", "Prefs")],
    ["settings", t("nav_settings", "Settings")],
  ];

  const now = new Date();
  const todayKicker = new Intl.DateTimeFormat("en-IN", { weekday: "long", day: "numeric", month: "long" })
    .formatToParts(now)
    .filter((p) => p.type !== "literal")
    .map((p) => p.value)
    .join(" · ")
    .replace(/^(\w+) · (\d+) · (\w+)$/, "$1 · $2 $3");
  const firstName = user.name.split(" ")[0];
  const langLabel = LANGUAGE_NATIVE[user.preferred_language] || user.preferred_language;
  const streakDays = dashboard?.streak_days || user.streak_days || 1;

  // "Where the month went": need / want / impulse from the tier breakdown, fees from convenience tax.
  const tierTotals = budget
    ? {
        need: budget.tier_breakdown?.need || 0,
        want: budget.tier_breakdown?.want || 0,
        impulse: budget.tier_breakdown?.impulse || 0,
        fee: budget.tier_breakdown?.fee || budget.convenience_tax_month || 0,
      }
    : { need: 0, want: 0, impulse: 0, fee: 0 };
  const tierSum = Object.values(tierTotals).reduce((a, b) => a + b, 0);
  const tierPct = (v: number) => (tierSum > 0 ? Math.round((v / tierSum) * 100) : 0);
  const TIERS: Array<{ key: keyof typeof tierTotals; label: string; color: string }> = [
    { key: "need", label: "Need", color: "var(--jade)" },
    { key: "want", label: "Want", color: "var(--brass)" },
    { key: "impulse", label: "Impulse", color: "var(--vermilion)" },
    { key: "fee", label: "Fees", color: "var(--indigo)" },
  ];

  const todayIso = (budget?.as_of_date || now.toISOString()).slice(0, 10);
  const recent = dashboard?.recent_expenses || expenses;
  const todays = recent.filter((e) => (e.occurred_at || "").slice(0, 10) === todayIso);
  const ledgerRows = (todays.length ? todays : recent).slice(0, 5);

  const navButton = (active: boolean) =>
    `w-full flex items-center gap-3 px-2.5 py-2 rounded-[10px] text-sm transition cursor-pointer ${
      active
        ? "bg-sheet-solid/90 text-ink shadow-[0_1px_0_var(--line),0_6px_18px_-12px_rgba(80,62,34,.4)]"
        : "text-ink-2 hover:bg-sheet hover:text-ink"
    }`;

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[250px_1fr]">
      {/* ── Sidebar ── */}
      <aside className="hidden lg:flex lg:flex-col sticky top-0 h-screen bg-[var(--sidebar)] border-r border-line backdrop-blur-md">
        <div className="flex-1 overflow-y-auto px-[18px] pt-6 pb-4">
          <div className="flex items-center gap-3 px-2 pb-6">
            <div className="h-9 w-9 monogram text-[19px]" aria-hidden="true">
              क
            </div>
            <div className="min-w-0">
              <p className="font-editorial text-lg leading-tight truncate">{t("app_name")}</p>
              <p className="text-xs text-ink-3 truncate">{i18nLoading ? "Localizing…" : "Your personal munim"}</p>
            </div>
          </div>

          <nav aria-label="Main" className="space-y-1">
            {NAV_GROUPS.map((group) => (
              <div key={group.heading} className="space-y-0.5">
                <p className="ledger-kicker px-2 pt-3.5 pb-1.5">{group.heading}</p>
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = tab === item.id;
                  return (
                    <button
                      key={item.id}
                      onClick={() => setTab(item.id)}
                      aria-current={active ? "page" : undefined}
                      className={navButton(active)}
                    >
                      <Icon
                        strokeWidth={1.6}
                        className={`w-[17px] h-[17px] shrink-0 ${active ? "text-verm-ink" : "text-ink-3"}`}
                      />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            ))}
          </nav>
        </div>

        <div className="px-[18px] pb-5 space-y-3">
          {/* Kanjoos streak */}
          <div className="rounded-[14px] p-3.5 border border-brass/35 bg-[linear-gradient(140deg,rgba(242,165,65,.18),rgba(200,90,118,.12))]">
            <p className="text-[13px] text-ink-2">Kanjoos streak</p>
            <p className="font-editorial text-2xl leading-tight text-ink mt-0.5">
              {streakDays} days under budget
            </p>
            {budget && (
              <div className="mt-2.5 space-y-1.5">
                <div className="h-1 rounded-full bg-well overflow-hidden">
                  <div className="h-full jar-fill" style={{ width: `${budget.rank.progress_pct}%` }} />
                </div>
                <p className="font-mono-num text-xs text-ink-3 truncate">
                  {budget.rank.current_rank}
                  {budget.rank.next_rank ? ` · ${budget.rank.xp_to_next} XP → ${budget.rank.next_rank}` : " · top rank"}
                </p>
              </div>
            )}
          </div>

          <div className="pt-3 border-t border-line space-y-0.5">
            <p className="ledger-kicker px-2 pb-1">ACCOUNT</p>
            <button onClick={() => setTab("preferences")} aria-current={tab === "preferences" ? "page" : undefined} className={navButton(tab === "preferences")}>
              <SlidersHorizontal strokeWidth={1.6} className="w-4 h-4 text-ink-3" /> {t("nav_preferences", "Preferences")}
            </button>
            <button onClick={() => setTab("settings")} aria-current={tab === "settings" ? "page" : undefined} className={navButton(tab === "settings")}>
              <Settings strokeWidth={1.6} className="w-4 h-4 text-ink-3" /> {t("nav_settings", "Settings")}
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              aria-pressed={theme === "dark"}
              className="mt-1.5 w-full flex items-center justify-between px-3 py-2 rounded-[10px] border border-line bg-sheet text-[13px] text-ink-2 cursor-pointer hover:border-brass"
            >
              <span className="inline-flex items-center gap-2">
                {theme === "dark" ? <Moon className="w-4 h-4 text-brass" /> : <Sun className="w-4 h-4 text-verm-ink" />}
                {theme === "dark" ? t("theme_dark", "Dark Mode") : t("theme_light", "Light Mode")}
              </span>
              <span
                className={`w-8 h-[18px] rounded-full p-0.5 transition flex items-center ${
                  theme === "dark" ? "bg-brass justify-end" : "bg-line-strong justify-start"
                }`}
              >
                <span className="w-3.5 h-3.5 rounded-full bg-sheet-solid block shadow-sm" />
              </span>
            </button>
          </div>
        </div>
      </aside>

      {/* ── Main workspace ── */}
      <main className="min-w-0 px-4 sm:px-7 lg:px-[34px] pt-5 lg:pt-[26px] pb-32 lg:pb-10 space-y-5 max-w-[1240px] w-full">
        {/* Mobile / tablet top bar */}
        <div className="flex items-center justify-between gap-2 lg:hidden">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="h-8 w-8 monogram text-base" aria-hidden="true">
              क
            </div>
            <span className="font-editorial text-base truncate">{t("app_name")}</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className="pill sm:hidden" title={t("real_saved")}>
              <span className="font-mono-num text-jade-ink">{formatINR(dashboard?.total_claimed_savings || 0)}</span>
            </span>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
              className="h-9 w-9 rounded-full border border-line bg-sheet grid place-items-center cursor-pointer"
            >
              {theme === "dark" ? <Sun className="w-4 h-4 text-brass" /> : <Moon className="w-4 h-4 text-ink-2" />}
            </button>
            <button
              type="button"
              onClick={() => setTab("settings")}
              aria-label={t("nav_settings", "Settings")}
              className="h-9 w-9 rounded-full border border-line bg-sheet grid place-items-center cursor-pointer"
            >
              <Settings className="w-4 h-4 text-ink-2" />
            </button>
          </div>
        </div>

        <header className="flex flex-wrap items-end gap-3 sm:gap-4">
          <div className="min-w-0 flex-1">
            <p className="ledger-kicker mb-2 sm:mb-2.5">{todayKicker}</p>
            <h1 className="font-editorial font-light text-[30px] sm:text-[40px] leading-[1.1] tracking-[-0.02em]">
              {t("greeting_namaste")}, <em className="italic text-[var(--rose)]">{firstName}.</em>
            </h1>
          </div>

          <div className="hidden sm:flex flex-wrap items-center gap-2">
            <span className="pill">
              <MapPin className="w-3.5 h-3.5 text-verm-ink" /> {user.city}
            </span>
            <span className="pill" lang={user.preferred_language}>
              {langLabel}
            </span>
            <span className="pill" title={t("real_saved")}>
              <span className="text-ink-3">{t("real_saved")}</span>
              <span className="font-mono-num text-jade-ink">{formatINR(dashboard?.total_claimed_savings || 0)}</span>
            </span>
            <button type="button" onClick={openVoice} className="btn btn-voice h-[42px] pl-3.5 pr-[18px] text-sm">
              <span className="w-[22px] h-[22px] rounded-full bg-hero-ink/20 grid place-items-center">
                <Mic className="w-3 h-3" />
              </span>
              Log by voice
            </button>
          </div>
        </header>

        {/* Mobile quick domain strip */}
        <nav aria-label="More sections" className="lg:hidden flex gap-1.5 overflow-x-auto pb-1 -mx-1 px-1">
          {MOBILE_STRIP.map(([id, lbl]) => (
            <button key={id} onClick={() => setTab(id)} data-active={tab === id} className="chip shrink-0">
              {lbl}
            </button>
          ))}
        </nav>

        {toast && (
          <div role="status" className="ledger-sheet border-l-4 border-l-jade px-4 py-3 text-[13px] flex items-center justify-between gap-3 fade-up">
            <span>{toast}</span>
            <button onClick={() => setToast(null)} aria-label="Dismiss" className="text-ink-3 hover:text-ink cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Voice sheet is mounted everywhere; the text capture bar shows on Transactions (and below the fold on Overview). */}
        {tab === "transactions" && (
          <CaptureBar
            user={user}
            voiceSignal={voiceSignal}
            onExpenseAdded={(msg) => {
              if (msg) flashToast(msg);
              loadWorkspace();
            }}
          />
        )}

        {/* ── TAB: OVERVIEW ── */}
        {tab === "overview" && !budget && <SkeletonOverview />}
        {tab === "overview" && budget && (
          <div className="space-y-5">
            {/* Desktop dusk masthead */}
            <section aria-label={t("daily_safe_to_spend")} className="ledger-masthead hidden md:grid grid-cols-[1.2fr_1fr] min-h-[270px]">
              <div className="flex items-center gap-[26px] pl-[34px] pr-4 py-6">
                <SafeToSpendDial pctUsed={budget.pct_used_today} status={budget.status} caption="of today used" />
                <div className="min-w-0">
                  <p className="hero-kicker">
                    {t("daily_safe_to_spend")} · {budget.days_remaining_inclusive} {t("days_left")}
                  </p>
                  <p className="font-editorial font-light text-[64px] leading-none tracking-[-0.03em] mt-2.5 mb-1.5 tabular-nums whitespace-nowrap">
                    {formatINR(budget.left_today)}
                    <span className="font-mono-num text-sm text-hero-ink-3 tracking-normal ml-1.5">/ {formatINR(budget.daily_limit)}</span>
                  </p>
                  <div className="flex flex-wrap gap-x-[18px] gap-y-1 text-[13.5px] text-hero-ink-2">
                    <span>
                      {t("spent_today")} <b className="font-mono-num text-hero-ink">{formatINR(budget.spent_today)}</b>
                    </span>
                    <span>
                      {t("tomorrow_limit")} <b className="font-mono-num text-hero-ink">{formatINR(budget.projected_tomorrow_limit)}</b>
                    </span>
                  </div>
                </div>
              </div>

              <div className="glass m-6 ml-0 rounded-2xl overflow-hidden grid grid-cols-2">
                {[
                  { label: t("convenience_tax"), value: formatINR(budget.convenience_tax_month) },
                  { label: t("impulse_spend"), value: formatINR(budget.impulse_spend_month) },
                  { label: t("udhaar_owed"), value: formatINR(dashboard?.pending_udhaar_total || 0) },
                  { label: `${user.city} · transit`, value: TRANSIT_LABEL[user.transit_preference] || "Metro + Auto" },
                ].map((cell, i) => (
                  <div
                    key={i}
                    className={`px-5 py-[18px] min-w-0 border-hero-line/70 ${i % 2 === 0 ? "border-r" : ""} ${i < 2 ? "border-b" : ""}`}
                  >
                    <p className="text-xs text-hero-ink-3 truncate">{cell.label}</p>
                    <p className="font-mono-num text-[22px] mt-1.5 text-hero-ink truncate">{cell.value}</p>
                  </div>
                ))}
              </div>
            </section>

            {/* Mobile dusk safe-to-spend card */}
            <section aria-label={t("daily_safe_to_spend")} className="md:hidden space-y-2.5">
              <div className="dusk-hero dusk-hero-v rounded-[24px] p-5 min-h-[210px] bg-position-[center_75%]">
                <p className="hero-kicker">{t("daily_safe_to_spend")}</p>
                <p className="font-editorial font-light text-[46px] leading-none tracking-[-0.03em] mt-2 mb-1 tabular-nums">
                  {formatINR(budget.left_today)}
                </p>
                <p className="text-xs text-hero-ink-2">
                  of <span className="font-mono-num">{formatINR(budget.daily_limit)}</span> · {budget.days_remaining_inclusive} {t("days_left")}
                </p>
                <div className="h-1.5 rounded-full bg-hero-ink/20 mt-3.5 overflow-hidden" role="progressbar" aria-valuenow={Math.round(budget.pct_used_today)} aria-valuemin={0} aria-valuemax={100}>
                  <div
                    className="h-full rounded-full bg-[linear-gradient(90deg,#FFE2A3,var(--saffron))] transition-[width] duration-700"
                    style={{ width: `${Math.min(100, Math.max(0, budget.pct_used_today))}%` }}
                  />
                </div>
                <p className="font-mono-num text-xs text-hero-ink-2 mt-2">
                  {t("spent_today")} {formatINR(budget.spent_today)} · {t("tomorrow_limit")} {formatINR(budget.projected_tomorrow_limit)}
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                {[
                  { label: t("impulse_spend"), value: formatINR(budget.impulse_spend_month) },
                  { label: t("udhaar_owed"), value: formatINR(dashboard?.pending_udhaar_total || 0) },
                  { label: t("convenience_tax"), value: formatINR(budget.convenience_tax_month) },
                  { label: `${user.city} · transit`, value: TRANSIT_LABEL[user.transit_preference] || "Metro + Auto" },
                ].map((c, i) => (
                  <div key={i} className="ledger-sheet rounded-[18px] p-3.5 min-w-0">
                    <p className="text-xs text-ink-3 truncate">{c.label}</p>
                    <p className="font-mono-num text-lg mt-1 truncate">{c.value}</p>
                  </div>
                ))}
              </div>
            </section>

            <div className="grid lg:grid-cols-[1.15fr_1fr] gap-5">
              {/* Nudges + where the month went */}
              <section className="ledger-sheet px-[22px] py-5">
                <div className="flex items-baseline justify-between gap-3">
                  <h2 className="font-editorial text-[22px] tracking-[-0.01em]">{t("active_nudges")}</h2>
                  <span className="font-mono-num text-[11px] tracking-[0.08em] text-ink-3 shrink-0">
                    {dashboard?.pending_nudges.length || 0} ACTIVE
                  </span>
                </div>

                {dashboard && dashboard.pending_nudges.length > 0 ? (
                  dashboard.pending_nudges.slice(0, 4).map((n) => {
                    const isImpulse = n.nudge_type === "quick_comm_impulse";
                    return (
                      <article
                        key={n.id}
                        className="mt-3.5 rounded-[14px] bg-well border border-line px-4 py-3.5 grid grid-cols-[4px_1fr_auto] gap-x-3.5 gap-y-2 items-center"
                      >
                        <i aria-hidden="true" className={`row-span-2 self-stretch rounded ${isImpulse ? "bg-verm" : "bg-jade"}`} />
                        <div className="min-w-0">
                          <h3 className="text-sm font-medium">{n.title}</h3>
                          <p className="text-[13px] text-ink-2 mt-0.5 leading-relaxed">{n.message_localized || n.message}</p>
                        </div>
                        {n.potential_savings_inr > 0 ? (
                          <button
                            onClick={() => handleClaimNudge(n)}
                            title={`${t("btn_claim_savings")} · ${formatINR(n.potential_savings_inr)}`}
                            className="save-chip cursor-pointer hover:brightness-95"
                          >
                            save {formatINR(n.potential_savings_inr)}
                          </button>
                        ) : (
                          <span />
                        )}
                        <div className="col-start-2 col-span-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px]">
                          <button onClick={() => playNudgeVoice(n)} className="inline-flex items-center gap-1 text-ink-2 hover:text-ink cursor-pointer">
                            <Volume2 className="w-3.5 h-3.5" /> {playingNudgeId === n.id ? "Playing…" : t("btn_speak")}
                          </button>
                          {isImpulse && (
                            <button onClick={() => setTab("transactions")} className="text-ink-2 hover:text-ink cursor-pointer">
                              {t("btn_split_bill")}
                            </button>
                          )}
                          <button onClick={() => handleDismissNudge(n.id)} className="text-ink-3 hover:text-ink cursor-pointer">
                            {t("btn_worth_it")}
                          </button>
                        </div>
                      </article>
                    );
                  })
                ) : (
                  <div className="empty-state mt-3.5">
                    <span className="font-editorial text-lg text-ink-2">Sab theek hai.</span>
                    No nudges right now. Munim-ji will speak up when a spend looks avoidable.
                  </div>
                )}

                <p className="ledger-kicker mt-5">Where the month went</p>
                <div className="tier-bar mt-4 mb-3" role="img" aria-label={TIERS.map((x) => `${x.label} ${tierPct(tierTotals[x.key])}%`).join(", ")}>
                  {TIERS.map((x) => (
                    <i key={x.key} style={{ width: `${tierPct(tierTotals[x.key])}%`, background: x.color }} />
                  ))}
                </div>
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-2">
                  {TIERS.map((x) => (
                    <span key={x.key} className="inline-flex items-center">
                      <span className="legend-dot" style={{ background: x.color }} />
                      {x.label} <span className="font-mono-num ml-1">{tierPct(tierTotals[x.key])}%</span>
                    </span>
                  ))}
                </div>
              </section>

              {/* Today's ledger */}
              <section className="ledger-sheet px-[22px] py-5">
                <div className="flex items-baseline justify-between gap-3">
                  <h2 className="font-editorial text-[22px] tracking-[-0.01em]">{todays.length ? "Today's ledger" : "Recent ledger"}</h2>
                  <span className="font-mono-num text-[11px] tracking-[0.08em] text-ink-3 shrink-0">{ledgerRows.length} ENTRIES</span>
                </div>
                {ledgerRows.length === 0 ? (
                  <div className="empty-state mt-3.5">
                    <span className="font-editorial text-lg text-ink-2">Khaata khaali hai.</span>
                    Nothing logged yet. Say an expense with “Log by voice”.
                  </div>
                ) : (
                  <ul className="mt-1.5">
                    {ledgerRows.map((e) => {
                      const tier = TIER_STYLE[e.intent_tier] || TIER_STYLE.need;
                      const credit = e.amount < 0;
                      const meta = [
                        e.source_modality === "voice" ? "by voice" : e.source_modality?.toUpperCase?.() === "SMS" ? "SMS" : "UPI",
                        timeOf(e.occurred_at),
                        e.convenience_fee_total > 0 ? `${formatINR(e.convenience_fee_total)} fees` : "",
                      ].filter(Boolean);
                      return (
                        <li key={e.id} className="grid grid-cols-[34px_1fr_auto] gap-3 items-center py-[11px] border-b border-dashed border-line last:border-b-0">
                          <span className={`w-[34px] h-[34px] rounded-[10px] grid place-items-center text-lg ${tier.tile}`} aria-hidden="true">
                            {CATEGORY_ICON[e.category] || "₹"}
                          </span>
                          <div className="min-w-0">
                            <p className="text-sm font-medium truncate">
                              {e.merchant} <span className={`${tier.tag} ml-1.5 align-[1px]`}>{e.intent_tier}</span>
                            </p>
                            <p className="text-xs text-ink-3 truncate">
                              {CATEGORY_LABELS[e.category] || e.category} · {meta.join(" · ")}
                            </p>
                          </div>
                          <span className={`font-mono-num text-sm text-right ${credit ? "text-jade-ink" : ""}`}>
                            {credit ? "+" : "−"}
                            {formatINR(Math.abs(e.user_share_amount || e.amount)).replace("-", "")}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                )}
                <button
                  onClick={() => setTab("transactions")}
                  className="mt-3 inline-flex items-center gap-1 text-[13px] text-verm-ink hover:underline cursor-pointer"
                >
                  {t("nav_buckets", "Transactions")} <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              </section>
            </div>

            <CaptureBar
              user={user}
              voiceSignal={voiceSignal}
              onExpenseAdded={(msg) => {
                if (msg) flashToast(msg);
                loadWorkspace();
              }}
            />

            {/* Goal jars + month statement */}
            <div className="grid md:grid-cols-2 gap-5">
              <section className="ledger-sheet px-[22px] py-5 space-y-4">
                <div className="flex items-baseline justify-between gap-3">
                  <h2 className="font-editorial text-[22px] tracking-[-0.01em]">{t("goal_jars")}</h2>
                  <button onClick={() => setTab("goals")} className="inline-flex items-center gap-1 text-[13px] text-jade-ink cursor-pointer hover:underline">
                    Goals &amp; Cool-Off <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                </div>
                {dashboard?.goal_jars.length ? (
                  <div className="space-y-4">
                    {dashboard.goal_jars.map((jar) => (
                      <div key={jar.id} className="space-y-1.5">
                        <div className="flex justify-between gap-3 text-[13px]">
                          <span className="truncate">
                            {jar.icon} {jar.title}
                          </span>
                          <span className="font-mono-num text-ink-2 shrink-0">
                            {formatINR(jar.current_saved)} / {formatINR(jar.target_amount)}
                            <span className="text-jade-ink ml-1.5">{jar.progress_pct}%</span>
                          </span>
                        </div>
                        <div className="jar-track">
                          <div className="jar-fill" style={{ width: `${Math.min(100, jar.progress_pct)}%` }} />
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="empty-state">No goal jars yet. Claim a nudge to start one.</div>
                )}
              </section>

              <section className="ledger-sheet px-[22px] py-5">
                <div className="flex items-baseline justify-between gap-3 pb-2">
                  <h2 className="font-editorial text-[22px] tracking-[-0.01em]">{t("spend_breakdown")}</h2>
                  <button onClick={() => setTab("statements")} className="inline-flex items-center gap-1 text-[13px] text-verm-ink cursor-pointer hover:underline">
                    Statements <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="divide-y divide-dashed divide-line">
                  {Object.entries(budget.category_breakdown)
                    .slice(0, 6)
                    .map(([cat, amt]) => {
                      const pct = budget.spent_month_total > 0 ? Math.round((amt / budget.spent_month_total) * 100) : 0;
                      return (
                        <div key={cat} className="py-2.5 flex items-center justify-between gap-3 text-[13px]">
                          <span className="inline-flex items-center gap-2 min-w-0">
                            <span aria-hidden="true">{CATEGORY_ICON[cat] || "₹"}</span>
                            <span className="truncate">{CATEGORY_LABELS[cat] || cat}</span>
                          </span>
                          <span className="flex items-center gap-3 font-mono-num">
                            <span className="text-ink-3 w-10 text-right">{pct}%</span>
                            <span className="w-20 text-right">{formatINR(amt)}</span>
                          </span>
                        </div>
                      );
                    })}
                </div>
                <div className="mt-1 pt-3 border-t border-line-strong flex justify-between font-mono-num text-[13px]">
                  <span className="text-ink-2">TOTAL MONTH LEDGER</span>
                  <span className="font-medium">{formatINR(budget.spent_month_total)}</span>
                </div>
              </section>
            </div>
          </div>
        )}

        {/* ── TAB: TRANSACTIONS & TRIAGE ── */}
        {tab === "transactions" && <BucketsAndTriage expenses={expenses} onRefresh={loadWorkspace} />}

        {/* ── GOALS, SPLITS, STATEMENTS, SUBSCRIPTIONS ── */}
        {(tab === "goals" || tab === "splits" || tab === "statements" || tab === "subscriptions") && (
          <MoneyToolsPanel section={tab} user={user} goalJars={dashboard?.goal_jars || []} onRefreshWorkspace={loadWorkspace} />
        )}

        {/* ── DINING, COMMUTE, ASK MUNIM-JI ── */}
        {tab === "dining" && <FoodMCPPanel user={user} onClaimed={loadWorkspace} />}
        {tab === "commute" && <TransitAnalyzerPanel user={user} onUserUpdated={setUser} onClaimed={loadWorkspace} />}
        {tab === "coach" && <VoiceCoachPanel user={user} />}

        {/* ── PREFERENCES & SETTINGS ── */}
        {tab === "preferences" && <PreferencesPanel user={user} onUserUpdated={setUser} onRefreshWorkspace={loadWorkspace} />}
        {tab === "settings" && (
          <SettingsPanel
            user={user}
            googleConfigured={googleConfigured}
            onUserUpdated={setUser}
            onRefreshWorkspace={loadWorkspace}
            onLogout={handleLogout}
          />
        )}

        {/* Voice sheet host for tabs without a capture bar */}
        {tab !== "overview" && tab !== "transactions" && (
          <CaptureBar
            user={user}
            voiceSignal={voiceSignal}
            sheetOnly
            onExpenseAdded={(msg) => {
              if (msg) flashToast(msg);
              loadWorkspace();
            }}
          />
        )}
      </main>

      {/* Mobile floating glass tab bar with centre voice button */}
      <nav
        aria-label="Primary"
        className="lg:hidden fixed left-3.5 right-3.5 bottom-3.5 z-40 h-[62px] rounded-[22px] glass-tabbar flex items-center justify-around px-1"
      >
        {MOBILE_BOTTOM_TABS.slice(0, 2).map((item) => (
          <MobileTab key={item.id} item={item} active={tab === item.id} onClick={() => setTab(item.id)} />
        ))}
        <button
          type="button"
          onClick={openVoice}
          aria-label="Log by voice"
          className="w-[52px] h-[52px] -mt-[30px] rounded-full btn-voice grid place-items-center shadow-[0_10px_24px_-6px_rgba(196,69,31,.8)] cursor-pointer"
        >
          <Mic className="w-5 h-5" />
        </button>
        {MOBILE_BOTTOM_TABS.slice(2).map((item) => (
          <MobileTab key={item.id} item={item} active={tab === item.id} onClick={() => setTab(item.id)} />
        ))}
      </nav>
    </div>
  );
}

function MobileTab({
  item,
  active,
  onClick,
}: {
  item: { id: string; label: string; icon: typeof House };
  active: boolean;
  onClick: () => void;
}) {
  const Icon = item.icon;
  return (
    <button
      onClick={onClick}
      aria-current={active ? "page" : undefined}
      className={`flex flex-col items-center gap-0.5 px-1.5 py-1 rounded-lg text-xs cursor-pointer min-w-[56px] max-w-[76px] truncate ${
        active ? "text-active" : "text-ink-3"
      }`}
    >
      <Icon strokeWidth={1.6} className="w-[18px] h-[18px]" />
      {item.label}
    </button>
  );
}
