"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Flame,
  Home,
  Layers,
  LogOut,
  MapPin,
  MessageCircle,
  PiggyBank,
  Settings,
  Sparkles,
  Train,
  Utensils,
  Volume2,
  Wrench,
  X,
} from "lucide-react";
import AuthOnboardingModal from "@/components/AuthOnboardingModal";
import BucketsAndTriage from "@/components/BucketsAndTriage";
import CaptureBar from "@/components/CaptureBar";
import FoodMCPPanel from "@/components/FoodMCPPanel";
import MoneyToolsPanel from "@/components/MoneyToolsPanel";
import TransitAnalyzerPanel from "@/components/TransitAnalyzerPanel";
import VoiceCoachPanel from "@/components/VoiceCoachPanel";
import { api, API_BASE, getStoredToken, setStoredToken } from "@/lib/api";
import { I18nProvider, useI18n } from "@/lib/i18n";
import { CATEGORY_LABELS, formatINR, playBase64Audio, playStreamingTTS, registerServiceWorker } from "@/lib/platform";
import type { DashboardSummary, Expense, Nudge, UserProfile } from "@/types/api";

type TabId = "home" | "buckets" | "food" | "commute" | "coach" | "toolkit";

export default function KanjoosApp() {
  const [user, setUser] = useState<UserProfile | null>(null);
  return (
    <I18nProvider languageCode={user?.preferred_language || "en-IN"}>
      <KanjoosWorkspace user={user} setUser={setUser} />
    </I18nProvider>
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
  const [googleConfigured, setGoogleConfigured] = useState(false);
  const [booting, setBooting] = useState(true);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [tab, setTab] = useState<TabId>("home");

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
  }, [loadWorkspace]);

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
    flashToast(`🎉 Saved ${formatINR(res.claimed_inr)} into ${res.goal_jar.title}! (+30 XP)`);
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
      <div className="min-h-screen flex items-center justify-center bg-[#FAF7F2]">
        <div className="text-center space-y-2">
          <div className="mx-auto h-12 w-12 rounded-2xl bg-[#122620] text-amber-400 flex items-center justify-center font-extrabold text-2xl">
            ₹
          </div>
          <p className="text-sm font-bold text-[#122620]">Loading Kanjoos-e-Azam...</p>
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
  const gaugePct = Math.min(100, Math.max(0, budget?.pct_used_today ?? 0));
  const gaugeColor =
    budget?.status === "over" ? "#E11D48" : budget?.status === "caution" ? "#F59E0B" : "#10B981";

  const NAV_ITEMS: Array<{ id: TabId; label: string; icon: typeof Home }> = [
    { id: "home", label: t("nav_home"), icon: Home },
    { id: "buckets", label: t("nav_buckets"), icon: Layers },
    { id: "food", label: t("nav_food"), icon: Utensils },
    { id: "commute", label: t("nav_commute"), icon: Train },
    { id: "coach", label: t("nav_coach"), icon: MessageCircle },
    { id: "toolkit", label: t("nav_toolkit"), icon: Wrench },
  ];

  return (
    <div className="min-h-screen bg-[#FAF7F2] pb-24 lg:pb-8 lg:flex">
      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 bg-white border-r border-[#EAE2D6] p-5 justify-between sticky top-0 h-screen">
        <div className="space-y-6">
          <div className="flex items-center gap-2.5">
            <div className="h-10 w-10 rounded-2xl bg-[#122620] text-amber-400 flex items-center justify-center font-extrabold text-xl">
              ₹
            </div>
            <div>
              <h1 className="font-extrabold text-base text-[#122620] leading-tight">{t("app_name")}</h1>
              <p className="text-[11px] text-[#6B655E] font-semibold">
                {i18nLoading ? "Translating UI..." : t("tagline")}
              </p>
            </div>
          </div>

          <nav className="space-y-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  onClick={() => setTab(item.id)}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-2xl text-sm font-bold transition cursor-pointer ${
                    tab === item.id ? "bg-[#122620] text-white" : "text-[#6B655E] hover:bg-[#FAF7F2] hover:text-[#1C1917]"
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Rank Progress Card */}
          {budget && (
            <div className="rounded-2xl bg-[#FAF7F2] border border-[#EAE2D6] p-3.5 space-y-2">
              <div className="flex items-center justify-between text-xs font-extrabold">
                <span className="text-[#122620]">{budget.rank.current_rank}</span>
                <span className="text-[#EA580C] inline-flex items-center gap-0.5">
                  <Flame className="w-3.5 h-3.5" /> {dashboard?.streak_days || 1}d
                </span>
              </div>
              <div className="h-2 rounded-full bg-[#EAE2D6] overflow-hidden">
                <div className="h-full bg-[#0F766E] rounded-full" style={{ width: `${budget.rank.progress_pct}%` }} />
              </div>
              <p className="text-[11px] text-[#6B655E]">
                {budget.rank.next_rank ? `${budget.rank.xp_to_next} XP to ${budget.rank.next_rank}` : "Max Kanjoos Rank!"}
              </p>
            </div>
          )}
        </div>

        <div className="space-y-2 pt-4 border-t border-[#EAE2D6]">
          <button
            onClick={() => setShowSettingsModal(true)}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold text-[#6B655E] hover:bg-[#FAF7F2] cursor-pointer"
          >
            <Settings className="w-4 h-4" /> {t("btn_preferences")}
          </button>
          <button
            onClick={handleLogout}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold text-rose-700 hover:bg-rose-50 cursor-pointer"
          >
            <LogOut className="w-4 h-4" /> {t("btn_sign_out")}
          </button>
        </div>
      </aside>

      {/* Main Workspace */}
      <main className="flex-1 max-w-5xl mx-auto px-4 sm:px-6 py-4 sm:py-6 space-y-5">
        {/* Top Bar */}
        <header className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-lg sm:text-xl font-extrabold text-[#122620]">
              {t("greeting_namaste")}, {user.name.split(" ")[0]} 👋
            </h2>
            <div className="flex flex-wrap items-center gap-1.5 mt-0.5 text-xs text-[#6B655E] font-semibold">
              <span className="inline-flex items-center gap-1 bg-white border border-[#EAE2D6] px-2 py-0.5 rounded-full">
                <MapPin className="w-3 h-3 text-[#0F766E]" /> {user.city}
              </span>
              <span className="bg-white border border-[#EAE2D6] px-2 py-0.5 rounded-full">
                {user.preferred_language} · {user.speech_style}
              </span>
              <span className="bg-emerald-50 border border-emerald-200 text-emerald-800 px-2 py-0.5 rounded-full">
                Transit: {user.transit_preference.replace("_", " ")}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowSettingsModal(true)}
              className="lg:hidden p-2 rounded-xl bg-white border border-[#EAE2D6] text-[#122620] cursor-pointer"
              title={t("btn_preferences")}
            >
              <Settings className="w-4 h-4" />
            </button>
            <div className="rounded-2xl bg-white border border-[#EAE2D6] px-3 py-1.5 text-right">
              <p className="text-[10px] font-bold uppercase text-[#6B655E]">{t("real_saved")}</p>
              <p className="text-sm font-extrabold text-[#0F766E] tabular-nums">
                {formatINR(dashboard?.total_claimed_savings || 0)}
              </p>
            </div>
          </div>
        </header>

        {toast && (
          <div className="rounded-2xl bg-[#122620] text-white px-4 py-3 text-sm font-bold flex items-center justify-between shadow-lg">
            <span>{toast}</span>
            <button onClick={() => setToast(null)} className="text-emerald-200 cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Always-Ready Multi-Modal Capture Bar on Home & Buckets */}
        {(tab === "home" || tab === "buckets") && (
          <CaptureBar
            user={user}
            onExpenseAdded={(msg) => {
              if (msg) flashToast(msg);
              loadWorkspace();
            }}
          />
        )}

        {/* TAB 1: HOME DASHBOARD */}
        {tab === "home" && budget && (
          <div className="space-y-5">
            {/* Hero Daily Safe-to-Spend Card */}
            <div className="rounded-3xl bg-[#122620] text-white p-5 sm:p-6 grid md:grid-cols-3 gap-5 items-center shadow-lg">
              <div className="md:col-span-2 space-y-3">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-300">
                    {t("daily_safe_to_spend")}
                  </span>
                  <span className="text-[11px] bg-white/10 px-2 py-0.5 rounded-full font-semibold">
                    {budget.days_remaining_inclusive} {t("days_left")}
                  </span>
                </div>
                <div className="flex items-baseline gap-3">
                  <span className="text-4xl sm:text-5xl font-extrabold tabular-nums">
                    {formatINR(budget.left_today)}
                  </span>
                  <span className="text-sm text-emerald-100/75 font-semibold">
                    {t("left_today")} ({formatINR(budget.daily_limit)})
                  </span>
                </div>
                <div className="h-3 rounded-full bg-white/15 overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{ width: `${gaugePct}%`, backgroundColor: gaugeColor }}
                  />
                </div>
                <div className="flex flex-wrap gap-4 text-xs text-emerald-100/80 pt-1">
                  <span>{t("spent_today")}: <strong className="text-white tabular-nums">{formatINR(budget.spent_today)}</strong></span>
                  <span>{t("tomorrow_limit")}: <strong className="text-white tabular-nums">{formatINR(budget.projected_tomorrow_limit)}</strong></span>
                  <span>{t("udhaar_owed")}: <strong className="text-amber-300 tabular-nums">{formatINR(dashboard?.pending_udhaar_total || 0)}</strong></span>
                </div>
              </div>

              {/* Convenience Tax + Impulse Alert Mini-Panel */}
              <div className="rounded-2xl bg-white/10 p-4 space-y-2.5">
                <div>
                  <p className="text-[11px] uppercase tracking-wider text-violet-200 font-bold">{t("convenience_tax")}</p>
                  <p className="text-2xl font-extrabold tabular-nums text-amber-300">{formatINR(budget.convenience_tax_month)}</p>
                  <p className="text-[11px] text-emerald-100/75">{t("convenience_tax_sub")}</p>
                </div>
                <div className="pt-2 border-t border-white/10 flex justify-between text-xs">
                  <span className="text-rose-200">{t("impulse_spend")}</span>
                  <span className="font-extrabold tabular-nums">{formatINR(budget.impulse_spend_month)}</span>
                </div>
              </div>
            </div>

            {/* Active Smart Nudges ("Was that really necessary?", Metro Wins, Food Swaps) */}
            {dashboard && dashboard.pending_nudges.length > 0 && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-extrabold text-[#122620] flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-[#EA580C]" /> {t("active_nudges")}
                  </h3>
                </div>
                <div className="grid md:grid-cols-2 gap-3">
                  {dashboard.pending_nudges.slice(0, 4).map((n) => (
                    <div key={n.id} className="rounded-3xl bg-white border border-[#EAE2D6] p-4 space-y-2.5 shadow-sm">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full bg-orange-50 text-[#EA580C]">
                            {n.nudge_type.replaceAll("_", " ")}
                          </span>
                          <h4 className="font-extrabold text-sm mt-1">{n.title}</h4>
                        </div>
                        <button
                          onClick={() => playNudgeVoice(n)}
                          className="shrink-0 inline-flex items-center gap-1 rounded-xl bg-[#122620] text-white px-2.5 py-1.5 text-[11px] font-bold cursor-pointer"
                        >
                          <Volume2 className="w-3.5 h-3.5" /> {playingNudgeId === n.id ? "..." : t("btn_speak")}
                        </button>
                      </div>
                      <p className="text-xs text-[#6B655E] leading-relaxed">{n.message_localized || n.message}</p>
                      <div className="flex flex-wrap gap-2 pt-1">
                        {n.potential_savings_inr > 0 && (
                          <button
                            onClick={() => handleClaimNudge(n)}
                            className="rounded-xl bg-[#0F766E] hover:bg-emerald-800 text-white px-3 py-1.5 text-xs font-bold cursor-pointer"
                          >
                            {t("btn_claim_savings")} ({formatINR(n.potential_savings_inr)})
                          </button>
                        )}
                        {n.nudge_type === "quick_comm_impulse" && (
                          <button
                            onClick={() => setTab("buckets")}
                            className="rounded-xl bg-[#FAF7F2] border border-[#EAE2D6] px-3 py-1.5 text-xs font-bold cursor-pointer"
                          >
                            {t("btn_split_bill")}
                          </button>
                        )}
                        <button
                          onClick={() => handleDismissNudge(n.id)}
                          className="rounded-xl text-xs font-semibold text-[#6B655E] px-2 py-1.5 hover:text-[#1C1917] cursor-pointer"
                        >
                          {t("btn_worth_it")}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Goal Jars + Category Breakdown */}
            <div className="grid md:grid-cols-2 gap-4">
              <div className="rounded-3xl bg-white border border-[#EAE2D6] p-5 space-y-3">
                <div className="flex items-center gap-2">
                  <PiggyBank className="w-5 h-5 text-[#0F766E]" />
                  <h3 className="text-sm font-extrabold">{t("goal_jars")}</h3>
                </div>
                <div className="space-y-3">
                  {dashboard?.goal_jars.map((jar) => (
                    <div key={jar.id} className="space-y-1">
                      <div className="flex justify-between text-xs font-bold">
                        <span>{jar.title}</span>
                        <span className="tabular-nums text-[#0F766E]">
                          {formatINR(jar.current_saved)} / {formatINR(jar.target_amount)} ({jar.progress_pct}%)
                        </span>
                      </div>
                      <div className="h-2.5 rounded-full bg-[#FAF7F2] border border-[#EAE2D6] overflow-hidden">
                        <div className="h-full bg-[#0F766E] rounded-full transition-all" style={{ width: `${jar.progress_pct}%` }} />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-3xl bg-white border border-[#EAE2D6] p-5 space-y-3">
                <h3 className="text-sm font-extrabold">{t("spend_breakdown")}</h3>
                <div className="space-y-2">
                  {Object.entries(budget.category_breakdown)
                    .slice(0, 6)
                    .map(([cat, amt]) => {
                      const pct = budget.spent_month_total > 0 ? Math.round((amt / budget.spent_month_total) * 100) : 0;
                      return (
                        <div key={cat} className="space-y-1">
                          <div className="flex justify-between text-xs font-semibold">
                            <span>{CATEGORY_LABELS[cat] || cat}</span>
                            <span className="font-bold tabular-nums">{formatINR(amt)} ({pct}%)</span>
                          </div>
                          <div className="h-2 rounded-full bg-[#FAF7F2] overflow-hidden">
                            <div className="h-full bg-[#EA580C] rounded-full" style={{ width: `${pct}%` }} />
                          </div>
                        </div>
                      );
                    })}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: BUCKETS, SPLITTER & TRIAGE */}
        {tab === "buckets" && <BucketsAndTriage expenses={expenses} onRefresh={loadWorkspace} />}

        {/* TAB 3: FOOD MCP & RECIPES */}
        {tab === "food" && <FoodMCPPanel user={user} onClaimed={loadWorkspace} />}

        {/* TAB 4: DYNAMIC COMMUTE ANALYZER */}
        {tab === "commute" && (
          <TransitAnalyzerPanel user={user} onUserUpdated={setUser} onClaimed={loadWorkspace} />
        )}

        {/* TAB 5: MULTILINGUAL VOICE COACH */}
        {tab === "coach" && <VoiceCoachPanel user={user} />}

        {/* TAB 6: SPRINT 2 MONEY TOOLS (F2-F8) */}
        {tab === "toolkit" && <MoneyToolsPanel user={user} onRefreshWorkspace={loadWorkspace} />}
      </main>

      {/* Mobile Sticky Bottom App Navigation (PWA + Capacitor Native Feel) */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur border-t border-[#EAE2D6] px-2 py-2 flex items-center justify-around">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setTab(item.id)}
              className={`flex flex-col items-center gap-0.5 px-2.5 py-1 rounded-xl text-[10px] font-bold cursor-pointer ${
                active ? "text-[#122620] bg-[#FAF7F2]" : "text-[#6B655E]"
              }`}
            >
              <Icon className={`w-5 h-5 ${active ? "text-[#EA580C]" : ""}`} />
              {item.label.split(" ")[0]}
            </button>
          );
        })}
      </nav>

      {/* Preferences / Re-Onboarding Modal */}
      {showSettingsModal && (
        <AuthOnboardingModal
          user={user}
          googleConfigured={googleConfigured}
          isModal
          onClose={() => setShowSettingsModal(false)}
          onAuthenticated={setUser}
          onComplete={async (u) => {
            setUser(u);
            setShowSettingsModal(false);
            flashToast("Preferences updated (language, city & transit rules)!");
            await loadWorkspace();
          }}
        />
      )}
    </div>
  );
}
