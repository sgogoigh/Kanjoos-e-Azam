"use client";

import { useCallback, useEffect, useState } from "react";
import {
  ArrowUpRight,
  Compass,
  CreditCard,
  FileSpreadsheet,
  Flame,
  LayoutDashboard,
  MapPin,
  MessageSquare,
  Moon,
  PiggyBank,
  ReceiptText,
  Settings,
  SlidersHorizontal,
  Sparkles,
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

/** Custom SVG Semicircular Bahi-Khata Safe-to-Spend Arc Dial (Zero Generic Progress Bar!) */
function SafeToSpendDial({ pctUsed, status }: { pctUsed: number; status: string }) {
  const clamped = Math.min(100, Math.max(0, pctUsed));
  const r = 56;
  const halfCircumference = Math.PI * r;
  const strokeDashoffset = halfCircumference * (1 - clamped / 100);
  const strokeColor = status === "over" ? "#EF6746" : status === "caution" ? "#E5AF56" : "#34C79B";

  return (
    <div className="relative w-36 h-24 shrink-0 flex flex-col items-center justify-end">
      <svg viewBox="0 0 140 82" className="w-36 h-22 overflow-visible">
        <path
          d="M 14 70 A 56 56 0 0 1 126 70"
          fill="none"
          stroke="rgba(255,255,255,0.14)"
          strokeWidth="9"
          strokeLinecap="round"
        />
        <path
          d="M 14 70 A 56 56 0 0 1 126 70"
          fill="none"
          stroke={strokeColor}
          strokeWidth="9"
          strokeLinecap="round"
          strokeDasharray={halfCircumference}
          strokeDashoffset={strokeDashoffset}
          style={{ transition: "stroke-dashoffset 0.55s ease" }}
        />
      </svg>
      <div className="absolute bottom-1 text-center">
        <span className="font-mono-num text-lg font-bold text-white">{Math.round(clamped)}%</span>
        <span className="block font-mono-num text-[9px] uppercase tracking-widest text-emerald-200/75">USED TODAY</span>
      </div>
    </div>
  );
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

  if (booting) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center space-y-2.5">
          <div className="mx-auto h-12 w-12 rounded-xl bg-[#10201B] border border-[#E5AF56]/40 text-[#E5AF56] flex items-center justify-center font-editorial font-bold text-2xl">
            ₹
          </div>
          <p className="font-mono-num text-xs uppercase tracking-widest text-[var(--text-muted)]">
            Opening Kanjoos-e-Azam Ledger...
          </p>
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

  // User-First Financial Navigation Groups (Goals, Splits, Statements, Subscriptions — NOT developer/app names!)
  const NAV_GROUPS: Array<{
    heading: string;
    items: Array<{ id: TabId; label: string; icon: typeof LayoutDashboard }>;
  }> = [
    {
      heading: "LEDGER",
      items: [
        { id: "overview", label: t("nav_home", "Overview"), icon: LayoutDashboard },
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

  const MOBILE_BOTTOM_TABS: Array<{ id: TabId; label: string; icon: typeof LayoutDashboard }> = [
    { id: "overview", label: t("nav_home", "Overview").split(" ")[0], icon: LayoutDashboard },
    { id: "transactions", label: t("nav_buckets", "Ledger").split(" ")[0], icon: ReceiptText },
    { id: "goals", label: t("nav_goals", "Goals").split(" ")[0], icon: PiggyBank },
    { id: "splits", label: t("nav_splits", "Splits").split(" ")[0], icon: Users },
    { id: "statements", label: t("nav_statements", "Reports").split(" ")[0], icon: FileSpreadsheet },
    { id: "preferences", label: t("nav_preferences", "Prefs").split(" ")[0], icon: SlidersHorizontal },
  ];

  const todayFormatted = new Intl.DateTimeFormat("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
  }).format(new Date());

  return (
    <div className="min-h-screen pb-24 lg:pb-8 lg:flex">
      {/* ── Architectural Left Navigation Rail ── */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 bg-[var(--bg-sidebar)] border-r border-[var(--border-subtle)] sticky top-0 h-screen justify-between">
        <div className="p-5 space-y-5 overflow-y-auto">
          {/* Editorial Bahi-Khata Masthead */}
          <div className="pb-4 border-b border-[var(--border-subtle)] flex items-center gap-3">
            <div className="h-10 w-10 rounded-lg bg-[#10201B] border border-[#E5AF56]/40 text-[#E5AF56] flex items-center justify-center font-editorial font-bold text-xl shrink-0">
              ₹
            </div>
            <div className="min-w-0">
              <h1 className="font-editorial text-lg font-semibold leading-tight truncate">{t("app_name")}</h1>
              <p className="font-mono-num text-[10px] tracking-widest uppercase text-[var(--text-muted)] truncate">
                {i18nLoading ? "LOCALIZING..." : "BAHI-KHATA · SARVAM"}
              </p>
            </div>
          </div>

          {/* User-Centric Feature Sections */}
          <div className="space-y-4">
            {NAV_GROUPS.map((group) => (
              <div key={group.heading} className="space-y-1">
                <p className="ledger-kicker px-2.5 pb-0.5">{group.heading}</p>
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = tab === item.id;
                  return (
                    <button
                      key={item.id}
                      onClick={() => setTab(item.id)}
                      className={`w-full flex items-center gap-2.5 px-2.5 py-2 text-[13px] font-semibold transition cursor-pointer rounded-r-lg border-l-2 ${
                        active
                          ? "border-l-[var(--accent-vermilion)] bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs"
                          : "border-l-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-surface)]/60 hover:text-[var(--text-primary)]"
                      }`}
                    >
                      <Icon className={`w-4 h-4 shrink-0 ${active ? "text-[var(--accent-vermilion)]" : "text-[var(--text-muted)]"}`} />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            ))}
          </div>

          {/* Compact Kanjoos Rank Folio */}
          {budget && (
            <div className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-3 space-y-2">
              <div className="flex items-center justify-between font-mono-num text-[11px]">
                <span className="font-bold truncate">{budget.rank.current_rank}</span>
                <span className="text-[var(--accent-vermilion)] inline-flex items-center gap-0.5 font-bold">
                  <Flame className="w-3 h-3" /> {dashboard?.streak_days || 1}d
                </span>
              </div>
              <div className="h-1 bg-[var(--bg-inset)] rounded-full overflow-hidden">
                <div className="h-full bg-[var(--accent-jade)]" style={{ width: `${budget.rank.progress_pct}%` }} />
              </div>
              <p className="font-mono-num text-[10px] text-[var(--text-muted)]">
                {budget.rank.next_rank ? `${budget.rank.xp_to_next} XP → ${budget.rank.next_rank}` : "TOP RANK"}
              </p>
            </div>
          )}
        </div>

        {/* Segregated Preferences, Settings & Dark Mode Footer */}
        <div className="p-4 border-t border-[var(--border-subtle)] bg-[var(--bg-sidebar)] space-y-1.5">
          <p className="ledger-kicker px-2">ACCOUNT</p>
          <button
            onClick={() => setTab("preferences")}
            className={`w-full flex items-center gap-2.5 px-2.5 py-2 text-xs font-semibold rounded-r-lg border-l-2 cursor-pointer ${
              tab === "preferences"
                ? "border-l-[var(--accent-vermilion)] bg-[var(--bg-surface)] text-[var(--text-primary)]"
                : "border-l-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-surface)]/60"
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" /> {t("nav_preferences", "Preferences")}
          </button>
          <button
            onClick={() => setTab("settings")}
            className={`w-full flex items-center gap-2.5 px-2.5 py-2 text-xs font-semibold rounded-r-lg border-l-2 cursor-pointer ${
              tab === "settings"
                ? "border-l-[var(--accent-vermilion)] bg-[var(--bg-surface)] text-[var(--text-primary)]"
                : "border-l-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-surface)]/60"
            }`}
          >
            <Settings className="w-3.5 h-3.5" /> {t("nav_settings", "Settings")}
          </button>

          {/* Dedicated Light / Dark Mode Switch */}
          <button
            type="button"
            onClick={toggleTheme}
            className="mt-2 w-full flex items-center justify-between px-3 py-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs font-bold cursor-pointer hover:border-[var(--border-strong)]"
          >
            <span className="inline-flex items-center gap-2">
              {theme === "dark" ? <Moon className="w-3.5 h-3.5 text-[#E5AF56]" /> : <Sun className="w-3.5 h-3.5 text-[#C84323]" />}
              {theme === "dark" ? t("theme_dark", "Dark Mode") : t("theme_light", "Light Mode")}
            </span>
            <span
              className={`w-8 h-4 rounded-full p-0.5 transition flex items-center ${
                theme === "dark" ? "bg-[#E5AF56] justify-end" : "bg-[var(--border-strong)] justify-start"
              }`}
            >
              <span className="w-3 h-3 rounded-full bg-white block shadow-xs" />
            </span>
          </button>
        </div>
      </aside>

      {/* ── Main Editorial Workspace ── */}
      <main className="flex-1 max-w-5xl mx-auto px-4 sm:px-7 py-5 sm:py-7 space-y-6">
        {/* Crisp Editorial Top Header */}
        <header className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[var(--border-subtle)]">
          <div>
            <p className="ledger-kicker">
              {todayFormatted.toUpperCase()} · {user.city.toUpperCase()} · {user.preferred_language}
            </p>
            <h2 className="font-editorial text-2xl sm:text-3xl font-semibold mt-0.5">
              {t("greeting_namaste")}, {user.name.split(" ")[0]}
            </h2>
          </div>

          <div className="flex items-center gap-2">
            {/* Compact Mobile/Tablet Theme Toggle + Settings Shortcut */}
            <button
              type="button"
              onClick={toggleTheme}
              title={theme === "dark" ? "Switch to Light Mode" : "Switch to Dark Mode"}
              className="h-9 px-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer hover:border-[var(--border-strong)]"
            >
              {theme === "dark" ? <Sun className="w-3.5 h-3.5 text-[#E5AF56]" /> : <Moon className="w-3.5 h-3.5 text-[#181614]" />}
              <span className="hidden sm:inline">{theme === "dark" ? "Light" : "Dark"}</span>
            </button>
            <button
              type="button"
              onClick={() => setTab("settings")}
              title={t("nav_settings", "Settings")}
              className="lg:hidden h-9 w-9 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center justify-center cursor-pointer"
            >
              <Settings className="w-4 h-4" />
            </button>
            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-1.5 text-right">
              <p className="ledger-kicker !text-[9px]">{t("real_saved")}</p>
              <p className="font-mono-num text-sm font-bold text-[var(--accent-jade)]">
                {formatINR(dashboard?.total_claimed_savings || 0)}
              </p>
            </div>
          </div>
        </header>

        {/* Mobile Quick Domain Strip (Subscriptions, Dining, Commute, Munim-ji) */}
        <div className="lg:hidden flex gap-1.5 overflow-x-auto pb-1">
          {(
            [
              ["subscriptions", t("nav_subscriptions", "Subscriptions")],
              ["dining", t("nav_food", "Dining")],
              ["commute", t("nav_commute", "Commute")],
              ["coach", t("nav_coach", "Munim-ji")],
              ["settings", t("nav_settings", "Settings")],
            ] as const
          ).map(([id, lbl]) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={`shrink-0 px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                tab === id
                  ? "bg-[var(--text-primary)] text-[var(--bg-surface)] border-[var(--text-primary)]"
                  : "bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-secondary)]"
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>

        {toast && (
          <div className="ledger-sheet border-l-[3px] border-l-[var(--accent-jade)] px-4 py-3 text-xs font-semibold flex items-center justify-between">
            <span>{toast}</span>
            <button onClick={() => setToast(null)} className="text-[var(--text-muted)] cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Quick Multi-Modal Capture Bar on Overview & Transactions */}
        {(tab === "overview" || tab === "transactions") && (
          <CaptureBar
            user={user}
            onExpenseAdded={(msg) => {
              if (msg) flashToast(msg);
              loadWorkspace();
            }}
          />
        )}

        {/* ── TAB: OVERVIEW ── */}
        {tab === "overview" && budget && (
          <div className="space-y-6">
            {/* Hero Architectural Safe-to-Spend Masthead with Custom SVG Arc Dial */}
            <section className="ledger-masthead text-white p-5 sm:p-6 grid lg:grid-cols-12 gap-6 items-center">
              <div className="lg:col-span-7 flex flex-col sm:flex-row sm:items-center gap-5">
                <SafeToSpendDial pctUsed={budget.pct_used_today} status={budget.status} />
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="ledger-kicker !text-emerald-300">{t("daily_safe_to_spend")}</span>
                    <span className="font-mono-num text-[10px] px-2 py-0.5 rounded bg-white/10 text-emerald-100">
                      {budget.days_remaining_inclusive} {t("days_left")}
                    </span>
                  </div>
                  <div className="flex items-baseline gap-2.5">
                    <span className="font-editorial text-4xl sm:text-5xl font-semibold tabular-nums text-white">
                      {formatINR(budget.left_today)}
                    </span>
                    <span className="font-mono-num text-xs text-emerald-100/70">
                      / {formatINR(budget.daily_limit)}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-4 font-mono-num text-[11px] text-emerald-100/80 pt-1">
                    <span>
                      {t("spent_today")}: <strong className="text-white">{formatINR(budget.spent_today)}</strong>
                    </span>
                    <span>
                      {t("tomorrow_limit")}: <strong className="text-[#E5AF56]">{formatINR(budget.projected_tomorrow_limit)}</strong>
                    </span>
                  </div>
                </div>
              </div>

              {/* Right 2×2 Architectural Hairline Telemetry Matrix */}
              <div className="lg:col-span-5 grid grid-cols-2 border border-white/12 rounded-xl overflow-hidden bg-white/[0.04]">
                <div className="p-3.5 border-r border-b border-white/10">
                  <p className="ledger-kicker !text-violet-200/80 !text-[9px]">{t("convenience_tax")}</p>
                  <p className="font-mono-num text-lg font-bold text-[#E5AF56] mt-1">{formatINR(budget.convenience_tax_month)}</p>
                </div>
                <div className="p-3.5 border-b border-white/10">
                  <p className="ledger-kicker !text-rose-200/80 !text-[9px]">{t("impulse_spend")}</p>
                  <p className="font-mono-num text-lg font-bold text-rose-300 mt-1">{formatINR(budget.impulse_spend_month)}</p>
                </div>
                <div className="p-3.5 border-r border-white/10">
                  <p className="ledger-kicker !text-emerald-200/80 !text-[9px]">{t("udhaar_owed")}</p>
                  <p className="font-mono-num text-lg font-bold text-emerald-300 mt-1">
                    {formatINR(dashboard?.pending_udhaar_total || 0)}
                  </p>
                </div>
                <div className="p-3.5">
                  <p className="ledger-kicker !text-emerald-200/80 !text-[9px]">CITY · TRANSIT</p>
                  <p className="font-mono-num text-xs font-bold text-white mt-1.5 truncate flex items-center gap-1">
                    <MapPin className="w-3 h-3 text-[#34C79B] shrink-0" /> {user.city}
                  </p>
                </div>
              </div>
            </section>

            {/* Editorial Smart Nudges ("Was that really necessary?") */}
            {dashboard && dashboard.pending_nudges.length > 0 && (
              <section className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-editorial text-lg font-semibold flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-[var(--accent-vermilion)]" /> {t("active_nudges")}
                  </h3>
                  <span className="ledger-kicker">{dashboard.pending_nudges.length} ACTIVE</span>
                </div>
                <div className="grid md:grid-cols-2 gap-3">
                  {dashboard.pending_nudges.slice(0, 4).map((n) => {
                    const isImpulse = n.nudge_type === "quick_comm_impulse";
                    return (
                      <div
                        key={n.id}
                        className={`ledger-sheet p-4 border-l-[3px] space-y-2.5 ${
                          isImpulse ? "border-l-[var(--accent-vermilion)]" : "border-l-[var(--accent-jade)]"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <span className="ledger-kicker">{n.nudge_type.replaceAll("_", " ")}</span>
                            <h4 className="font-bold text-sm mt-0.5">{n.title}</h4>
                          </div>
                          <button
                            onClick={() => playNudgeVoice(n)}
                            className="shrink-0 inline-flex items-center gap-1 rounded-lg bg-[var(--text-primary)] text-[var(--bg-surface)] px-2.5 py-1.5 font-mono-num text-[11px] font-bold cursor-pointer"
                          >
                            <Volume2 className="w-3 h-3" /> {playingNudgeId === n.id ? "..." : t("btn_speak")}
                          </button>
                        </div>
                        <p className="text-xs text-[var(--text-secondary)] leading-relaxed">{n.message_localized || n.message}</p>
                        <div className="flex flex-wrap gap-2 pt-1">
                          {n.potential_savings_inr > 0 && (
                            <button
                              onClick={() => handleClaimNudge(n)}
                              className="rounded-lg bg-[var(--accent-jade)] text-white px-3 py-1.5 font-mono-num text-[11px] font-bold cursor-pointer"
                            >
                              {t("btn_claim_savings")} · {formatINR(n.potential_savings_inr)}
                            </button>
                          )}
                          {isImpulse && (
                            <button
                              onClick={() => setTab("transactions")}
                              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2.5 py-1.5 text-[11px] font-bold cursor-pointer"
                            >
                              {t("btn_split_bill")}
                            </button>
                          )}
                          <button
                            onClick={() => handleDismissNudge(n.id)}
                            className="text-[11px] font-semibold text-[var(--text-muted)] px-2 py-1.5 hover:text-[var(--text-primary)] cursor-pointer"
                          >
                            {t("btn_worth_it")}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* 2-Column Editorial Folio: Goal Jars + Structured Spend Statement Table */}
            <section className="grid md:grid-cols-2 gap-4">
              <div className="ledger-sheet p-5 space-y-4">
                <div className="flex items-center justify-between pb-2.5 border-b border-[var(--border-subtle)]">
                  <h3 className="font-editorial text-lg font-semibold flex items-center gap-2">
                    <PiggyBank className="w-4 h-4 text-[var(--accent-jade)]" /> {t("goal_jars")}
                  </h3>
                  <button
                    onClick={() => setTab("goals")}
                    className="inline-flex items-center gap-1 font-mono-num text-[11px] font-bold text-[var(--accent-jade)] cursor-pointer hover:underline"
                  >
                    Goals &amp; Cool-Off <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="space-y-4">
                  {dashboard?.goal_jars.map((jar) => (
                    <div key={jar.id} className="space-y-1.5">
                      <div className="flex justify-between text-xs font-semibold">
                        <span>{jar.title}</span>
                        <span className="font-mono-num text-[var(--accent-jade)] font-bold">
                          {formatINR(jar.current_saved)} / {formatINR(jar.target_amount)} ({jar.progress_pct}%)
                        </span>
                      </div>
                      <div className="h-1.5 bg-[var(--bg-inset)] rounded-full overflow-hidden">
                        <div className="h-full bg-[var(--accent-jade)]" style={{ width: `${Math.min(100, jar.progress_pct)}%` }} />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="ledger-sheet p-5 space-y-3">
                <div className="flex items-center justify-between pb-2.5 border-b border-[var(--border-subtle)]">
                  <h3 className="font-editorial text-lg font-semibold">{t("spend_breakdown")}</h3>
                  <button
                    onClick={() => setTab("statements")}
                    className="inline-flex items-center gap-1 font-mono-num text-[11px] font-bold text-[var(--accent-vermilion)] cursor-pointer hover:underline"
                  >
                    Statements <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="divide-y divide-[var(--border-subtle)]">
                  {Object.entries(budget.category_breakdown)
                    .slice(0, 6)
                    .map(([cat, amt]) => {
                      const pct = budget.spent_month_total > 0 ? Math.round((amt / budget.spent_month_total) * 100) : 0;
                      return (
                        <div key={cat} className="py-2 flex items-center justify-between text-xs">
                          <span className="font-semibold">{CATEGORY_LABELS[cat] || cat}</span>
                          <div className="flex items-center gap-3 font-mono-num">
                            <span className="text-[var(--text-muted)] w-9 text-right">{pct}%</span>
                            <span className="font-bold w-20 text-right">{formatINR(amt)}</span>
                          </div>
                        </div>
                      );
                    })}
                </div>
                <div className="pt-2.5 border-t-2 border-[var(--text-primary)] flex justify-between font-mono-num text-xs font-bold">
                  <span>TOTAL MONTH LEDGER</span>
                  <span>{formatINR(budget.spent_month_total)}</span>
                </div>
              </div>
            </section>
          </div>
        )}

        {/* ── TAB: TRANSACTIONS & TRIAGE ── */}
        {tab === "transactions" && <BucketsAndTriage expenses={expenses} onRefresh={loadWorkspace} />}

        {/* ── USER FINANCIAL DOMAINS (GOALS, SPLITS, STATEMENTS, SUBSCRIPTIONS) ── */}
        {(tab === "goals" || tab === "splits" || tab === "statements" || tab === "subscriptions") && (
          <MoneyToolsPanel
            section={tab}
            user={user}
            goalJars={dashboard?.goal_jars || []}
            onRefreshWorkspace={loadWorkspace}
          />
        )}

        {/* ── DAILY SAVINGS: DINING & RECIPES, COMMUTE & TRANSIT, ASK MUNIM-JI ── */}
        {tab === "dining" && <FoodMCPPanel user={user} onClaimed={loadWorkspace} />}
        {tab === "commute" && <TransitAnalyzerPanel user={user} onUserUpdated={setUser} onClaimed={loadWorkspace} />}
        {tab === "coach" && <VoiceCoachPanel user={user} />}

        {/* ── SEGREGATED PREFERENCES & SETTINGS ── */}
        {tab === "preferences" && (
          <PreferencesPanel user={user} onUserUpdated={setUser} onRefreshWorkspace={loadWorkspace} />
        )}
        {tab === "settings" && (
          <SettingsPanel
            user={user}
            googleConfigured={googleConfigured}
            onUserUpdated={setUser}
            onRefreshWorkspace={loadWorkspace}
            onLogout={handleLogout}
          />
        )}
      </main>

      {/* Mobile Bottom Navigation */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-[var(--bg-surface)]/95 backdrop-blur border-t border-[var(--border-subtle)] px-1.5 py-2 flex items-center justify-around">
        {MOBILE_BOTTOM_TABS.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setTab(item.id)}
              className={`flex flex-col items-center gap-0.5 px-2 py-1 rounded-lg text-[10px] font-bold cursor-pointer ${
                active ? "text-[var(--accent-vermilion)]" : "text-[var(--text-muted)]"
              }`}
            >
              <Icon className="w-4 h-4" />
              {item.label}
            </button>
          );
        })}
      </nav>
    </div>
  );
}
