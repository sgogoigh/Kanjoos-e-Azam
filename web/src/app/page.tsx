"use client";

import { useCallback, useEffect, useState } from "react";
import { ArrowUpRight, Volume2, X } from "lucide-react";
import AuthOnboardingModal from "@/components/AuthOnboardingModal";
import BucketsAndTriage from "@/components/BucketsAndTriage";
import CaptureBar from "@/components/CaptureBar";
import FoodMCPPanel from "@/components/FoodMCPPanel";
import MoneyToolsPanel from "@/components/MoneyToolsPanel";
import PreferencesPanel from "@/components/PreferencesPanel";
import SettingsPanel from "@/components/SettingsPanel";
import TransitAnalyzerPanel from "@/components/TransitAnalyzerPanel";
import VoiceCoachPanel from "@/components/VoiceCoachPanel";
import ToolsList, { type ToolRow } from "@/components/tools/ToolsList";
import TopBar from "@/components/ui/TopBar";
import { api, API_BASE, getStoredToken, setStoredToken } from "@/lib/api";
import { I18nProvider, useI18n } from "@/lib/i18n";
import { LANGUAGE_NATIVE } from "@/lib/languages";
import { CATEGORY_LABELS, formatINR, playBase64Audio, playStreamingTTS, registerServiceWorker } from "@/lib/platform";
import { resolveRoute, routeToHash, type Destination, type Route, type ToolId } from "@/lib/routes";
import { ThemeProvider, useTheme } from "@/lib/theme";
import type { DashboardSummary, Expense, Nudge, UserProfile } from "@/types/api";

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
  const { t } = useI18n();
  const { theme, toggleTheme } = useTheme();
  const [googleConfigured, setGoogleConfigured] = useState(false);
  const [booting, setBooting] = useState(true);
  const [route, setRoute] = useState<Route>({ dest: "ledger" });
  const [languageBusy, setLanguageBusy] = useState(false);

  const [dashboard, setDashboard] = useState<DashboardSummary | null>(null);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [toast, setToast] = useState<string | null>(null);
  const [playingNudgeId, setPlayingNudgeId] = useState<string | null>(null);
  const [voiceSignal] = useState(0);

  const loadWorkspace = useCallback(async () => {
    const [dash, exps] = await Promise.all([api.getDashboard(), api.listExpenses()]);
    setDashboard(dash);
    setExpenses(exps);
  }, []);

  // Deep links and old tab ids (#goals, ?tab=commute) resolve to one of the four destinations.
  useEffect(() => {
    const fromUrl = () => {
      const q = new URLSearchParams(window.location.search).get("tab");
      setRoute(resolveRoute(window.location.hash || q));
    };
    fromUrl();
    window.addEventListener("hashchange", fromUrl);
    return () => window.removeEventListener("hashchange", fromUrl);
  }, []);

  const go = useCallback((next: Route) => {
    setRoute(next);
    try {
      const hash = routeToHash(next);
      if (window.location.hash !== hash) window.history.replaceState(null, "", hash);
    } catch {}
  }, []);

  /** Old call sites pass old tab ids; they land on the new home. */
  const setTab = (id: string) => go(resolveRoute(id));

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
    flashToast(`Saved ${formatINR(res.claimed_inr)} into ${res.goal_jar.title}.`);
    await loadWorkspace();
  }

  async function handleDismissNudge(nudgeId: string) {
    await api.actNudge(nudgeId, "dismissed");
    await loadWorkspace();
  }

  async function handleLanguageChange(code: string) {
    if (!user || code === user.preferred_language) return;
    setLanguageBusy(true);
    try {
      const updated = await api.updateOnboarding({ preferred_language: code });
      setUser(updated);
    } catch (e) {
      flashToast(`Couldn't change the language. ${(e as Error).message}`);
    } finally {
      setLanguageBusy(false);
    }
  }

  function handleLogout() {
    setStoredToken(null);
    setUser(null);
    setDashboard(null);
    setExpenses([]);
  }

  if (booting) {
    return (
      <div className="center-screen" role="status" aria-live="polite">
        <p className="wordmark" aria-label={t("app_name")}>
          Kanjoos-e-<b>Azam</b>
        </p>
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
  const tab = route.dest;
  const navLabels: Record<Destination, string> = {
    ledger: t("nav_ledger", t("nav_home")),
    buckets: t("nav_buckets_short", "Buckets"),
    tools: t("nav_tools", "Tools"),
    settings: t("nav_settings", "Settings"),
  };

  const jars = dashboard?.goal_jars || [];
  const toolRows: ToolRow[] = [
    {
      id: "cooloff",
      name: t("nav_goals", "Goals & Cool-Off"),
      line: jars.length
        ? `${jars.length} ${jars.length === 1 ? "goal" : "goals"}, ${t("real_saved")} ${formatINR(jars.reduce((a, j) => a + j.current_saved, 0))}`
        : "Park a purchase for 24 hours before you buy it",
    },
    {
      id: "splits",
      name: t("nav_splits", "Splits & Friends"),
      line: dashboard?.pending_udhaar_total ? `Friends owe you ${formatINR(dashboard.pending_udhaar_total)}` : "Split a flat or trip bill with friends",
    },
    { id: "statements", name: t("nav_statements", "Statements & Vault"), line: "Email the month, check a bank CSV, keep warranties" },
    { id: "subscriptions", name: t("nav_subscriptions", "Subscriptions"), line: "Find the ones you pay for and no longer use" },
    { id: "dining", name: t("nav_food", "Dining & Recipes"), line: "Compare Swiggy and Zomato, or cook it instead" },
    { id: "commute", name: t("nav_commute", "Commute & Transit"), line: `Metro or auto in ${user.city}` },
    {
      id: "coach",
      name: t("nav_coach", "Ask Munim-ji"),
      line: `Ask about your money by voice in ${LANGUAGE_NATIVE[user.preferred_language] || "your language"}`,
    },
  ];

  function renderTool(id: ToolId) {
    if (!user) return null;
    if (id === "cooloff" || id === "splits" || id === "statements" || id === "subscriptions") {
      return (
        <MoneyToolsPanel
          section={id === "cooloff" ? "goals" : id}
          user={user}
          goalJars={dashboard?.goal_jars || []}
          onRefreshWorkspace={loadWorkspace}
        />
      );
    }
    if (id === "dining") return <FoodMCPPanel user={user} onClaimed={loadWorkspace} />;
    if (id === "commute") return <TransitAnalyzerPanel user={user} onUserUpdated={setUser} onClaimed={loadWorkspace} />;
    return <VoiceCoachPanel user={user} />;
  }

  const todayIso = (budget?.as_of_date || new Date().toISOString()).slice(0, 10);
  const recent = dashboard?.recent_expenses || expenses;
  const todays = recent.filter((e) => (e.occurred_at || "").slice(0, 10) === todayIso);
  const ledgerRows = (todays.length ? todays : recent).slice(0, 5);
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
    { key: "need", label: "Need", color: "var(--need)" },
    { key: "want", label: "Want", color: "var(--want)" },
    { key: "impulse", label: "Impulse", color: "var(--accent)" },
    { key: "fee", label: "Fees", color: "var(--accent-wash)" },
  ];

  return (
    <div className="min-h-screen">
      <TopBar
        current={tab}
        onNavigate={(dest) => go({ dest })}
        labels={navLabels}
        languageCode={user.preferred_language}
        onLanguageChange={handleLanguageChange}
        languageBusy={languageBusy}
        theme={theme}
        themeLabels={{ light: t("theme_light"), dark: t("theme_dark") }}
        onToggleTheme={toggleTheme}
      />

      <main className="page page-single" id="main">
        <div className="stack">
        {toast && (
          <div role="status" className="toast">
            <span>{toast}</span>
            <button onClick={() => setToast(null)} aria-label="Dismiss" className="linkbtn muted">
              <X aria-hidden="true" size={16} />
            </button>
          </div>
        )}

        {tab === "ledger" && !budget && <SkeletonOverview />}
        {tab === "ledger" && budget && (
          <div className="space-y-5">
            {/* Desktop dusk masthead */}
            <section aria-label={t("daily_safe_to_spend")} className="ledger-masthead hidden md:grid grid-cols-[1.2fr_1fr] min-h-[270px]">
              <div className="flex items-center gap-[26px] pl-[34px] pr-4 py-6">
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
                  { label: `${user.city} · transit`, value: user.transit_preference.replaceAll("_", " ") },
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
                  { label: `${user.city} · transit`, value: user.transit_preference.replaceAll("_", " ") },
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
                            ₹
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
                            {jar.title}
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
                            <span aria-hidden="true">₹</span>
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

        {tab === "buckets" && (
          <>
            <CaptureBar
              user={user}
              voiceSignal={voiceSignal}
              onExpenseAdded={(msg) => {
                if (msg) flashToast(msg);
                loadWorkspace();
              }}
            />
            <BucketsAndTriage expenses={expenses} onRefresh={loadWorkspace} />
          </>
        )}

        {tab === "tools" && (
          <ToolsList rows={toolRows} open={route.tool} onToggle={(tool) => go({ dest: "tools", tool })} renderTool={renderTool} />
        )}

        {tab === "settings" && (
          <>
            <PreferencesPanel user={user} onUserUpdated={setUser} onRefreshWorkspace={loadWorkspace} />
            <SettingsPanel
              user={user}
              googleConfigured={googleConfigured}
              onUserUpdated={setUser}
              onRefreshWorkspace={loadWorkspace}
              onLogout={handleLogout}
            />
          </>
        )}
        </div>
      </main>
    </div>
  );
}
