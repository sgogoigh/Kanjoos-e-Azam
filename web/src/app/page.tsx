"use client";

import { useCallback, useEffect, useState } from "react";
import { WifiOff, X } from "lucide-react";
import AuthOnboardingModal from "@/components/AuthOnboardingModal";
import BucketsAndTriage from "@/components/BucketsAndTriage";
import type { ParsedRow } from "@/components/CaptureBar";
import FoodMCPPanel from "@/components/FoodMCPPanel";
import MoneyToolsPanel from "@/components/MoneyToolsPanel";
import PreferencesPanel from "@/components/PreferencesPanel";
import SettingsPanel from "@/components/SettingsPanel";
import TransitAnalyzerPanel from "@/components/TransitAnalyzerPanel";
import VoiceCoachPanel from "@/components/VoiceCoachPanel";
import LedgerView from "@/components/ledger/LedgerView";
import ToolsList, { type ToolRow } from "@/components/tools/ToolsList";
import TopBar from "@/components/ui/TopBar";
import { api, API_BASE, getStoredToken, setStoredToken } from "@/lib/api";
import { I18nProvider, useI18n } from "@/lib/i18n";
import { LANGUAGE_NATIVE } from "@/lib/languages";
import { formatINR } from "@/lib/format";
import { flushQueue, listQueued, type QueuedEntry } from "@/lib/offlineQueue";
import { playBase64Audio, playStreamingTTS, registerServiceWorker } from "@/lib/platform";
import { resolveRoute, routeToHash, type Destination, type Route, type ToolId } from "@/lib/routes";
import { ThemeProvider, useTheme } from "@/lib/theme";
import type { DashboardSummary, Expense, Nudge, UserProfile } from "@/types/api";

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
  const [now, setNow] = useState(() => new Date());
  const [queued, setQueued] = useState<QueuedEntry[]>([]);
  const [offline, setOffline] = useState(false);
  const [newIds, setNewIds] = useState<Set<string>>(new Set());
  const [undo, setUndo] = useState<{ id: string; until: number } | null>(null);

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

  // Offline: typed entries queue locally and sync when the connection returns.
  useEffect(() => {
    setQueued(listQueued());
    setOffline(typeof navigator !== "undefined" && navigator.onLine === false);
    const goOffline = () => setOffline(true);
    const goOnline = async () => {
      setOffline(false);
      const sent = await flushQueue((e) => api.parseText(e.text, e.modality, true));
      setQueued(listQueued());
      if (sent > 0) {
        flashToast(sent === 1 ? "Synced 1 entry" : `Synced ${sent} entries`);
        loadWorkspace().catch(() => {});
      }
    };
    window.addEventListener("offline", goOffline);
    window.addEventListener("online", goOnline);
    return () => {
      window.removeEventListener("offline", goOffline);
      window.removeEventListener("online", goOnline);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadWorkspace]);

  // The date heading follows the clock across midnight.
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(id);
  }, []);

  // Undo is offered for 8 seconds, or until the next entry.
  useEffect(() => {
    if (!undo) return;
    const id = window.setTimeout(() => setUndo(null), Math.max(0, undo.until - Date.now()));
    return () => window.clearTimeout(id);
  }, [undo]);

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

  function handleExpenseAdded(msg?: string, saved?: ParsedRow[]) {
    const ids = (saved || []).map((r) => String(r.id || "")).filter(Boolean);
    setNewIds(new Set(ids));
    // Undo only for a single new entry with no split or udhaar attached (plan open decision 4).
    const only = saved && saved.length === 1 ? saved[0] : null;
    setUndo(only && only.id && !only.is_split ? { id: String(only.id), until: Date.now() + 8000 } : null);
    if (msg && !ids.length) flashToast(msg);
    loadWorkspace().catch(() => {});
  }

  async function handleUndo(id: string) {
    setUndo(null);
    try {
      await api.deleteExpense(id);
      setNewIds(new Set());
      flashToast("Entry removed");
      await loadWorkspace();
    } catch (e) {
      flashToast(`Couldn't undo. ${(e as Error).message}`);
    }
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

      {offline && (
        <p className="banner" role="status">
          <WifiOff aria-hidden="true" size={16} strokeWidth={1.75} />
          {queued.length
            ? t("offline_entries", "Offline. {n} will sync later.").replace("{n}", queued.length === 1 ? "1 entry" : `${queued.length} entries`)
            : t("offline_queue_banner")}
        </p>
      )}
      <main id="main" className={tab === "ledger" || tab === "buckets" ? "" : "page page-single"}>
        <div className={tab === "ledger" || tab === "buckets" ? "" : "stack"}>
        {toast && (
          <div role="status" className="toast">
            <span>{toast}</span>
            <button onClick={() => setToast(null)} aria-label="Dismiss" className="linkbtn muted">
              <X aria-hidden="true" size={16} />
            </button>
          </div>
        )}

        {tab === "ledger" && (
          <LedgerView
            user={user}
            dashboard={dashboard}
            expenses={expenses}
            now={now}
            queued={queued}
            newIds={newIds}
            undoId={undo?.id || null}
            onUndo={handleUndo}
            onExpenseAdded={handleExpenseAdded}
            onQueued={() => setQueued(listQueued())}
            playingNudgeId={playingNudgeId}
            onPlayNudge={playNudgeVoice}
            onClaimNudge={handleClaimNudge}
            onDismissNudge={handleDismissNudge}
          />
        )}

        {tab === "buckets" && (
          <section aria-label={t("nav_buckets")}>
            <BucketsAndTriage expenses={expenses} onRefresh={loadWorkspace} />
          </section>
        )}

        {tab === "tools" && (
          <>
          <div className="head mb-0">
            <h1>{t("nav_tools")}</h1>
          </div>
          <ToolsList rows={toolRows} open={route.tool} onToggle={(tool) => go({ dest: "tools", tool })} renderTool={renderTool} />
          </>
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
