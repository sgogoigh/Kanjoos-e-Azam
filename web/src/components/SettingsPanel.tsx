"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  Database,
  ExternalLink,
  LogOut,
  Mic,
  Plug,
  Send,
  ShieldCheck,
  Square,
  Trash2,
  User as UserIcon,
  Volume2,
} from "lucide-react";
import { api, API_BASE } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { playBase64Audio } from "@/lib/platform";
import type { MCPConnectionInfo, UserProfile } from "@/types/api";

interface Props {
  user: UserProfile;
  googleConfigured: boolean;
  onUserUpdated: (u: UserProfile) => void;
  onRefreshWorkspace: () => Promise<void>;
  onLogout: () => void;
}

type SettingsTab = "account" | "integrations" | "voice_bots";

export default function SettingsPanel({
  user,
  googleConfigured,
  onUserUpdated,
  onRefreshWorkspace,
  onLogout,
}: Props) {
  const { t } = useI18n();
  const [tab, setTab] = useState<SettingsTab>("account");
  const [banner, setBanner] = useState<string | null>(null);

  // Account & Profile
  const [displayName, setDisplayName] = useState(user.name);
  const [savingProfile, setSavingProfile] = useState(false);
  const [confirmScope, setConfirmScope] = useState<"expenses" | "full" | null>(null);

  // Integrations (MCP + Splitwise API)
  const [mcpConns, setMcpConns] = useState<MCPConnectionInfo[]>([]);
  const [swMode, setSwMode] = useState<"live" | "sandbox">("sandbox");
  const [swKeyConfigured, setSwKeyConfigured] = useState(false);
  const [swKeyInput, setSwKeyInput] = useState("");

  // Voice Cloning (F6)
  const [cloneStatus, setCloneStatus] = useState<Record<string, unknown> | null>(null);
  const [cloneName, setCloneName] = useState("My Kanjoos Conscience");
  const [cloneGender, setCloneGender] = useState("male");
  const [cloneConsent, setCloneConsent] = useState(false);
  const [cloneSample, setCloneSample] = useState<Blob | null>(null);
  const [cloneRecording, setCloneRecording] = useState(false);
  const [cloneTestText, setCloneTestText] = useState("Was that really necessary? Drop ₹250 straight into your Goa Jar!");
  const [cloneBusy, setCloneBusy] = useState(false);
  const mrRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  // WhatsApp & Telegram Bots (F8)
  const [botChannel, setBotChannel] = useState<"whatsapp" | "telegram">("whatsapp");
  const [botInput, setBotInput] = useState("Auto 140, Chai 25");
  const [botHistory, setBotHistory] = useState<Array<{ channel: string; user: string; reply: string }>>([]);
  const [botBusy, setBotBusy] = useState(false);

  useEffect(() => {
    api.listMCP().then((r) => setMcpConns(r.connections)).catch(() => {});
    api
      .listSplitwiseGroups()
      .then((r) => {
        setSwMode(r.splitwise_mode);
        setSwKeyConfigured(r.splitwise_key_configured);
      })
      .catch(() => {});
    api.voiceCloneStatus().then(setCloneStatus).catch(() => {});
  }, []);

  function notify(msg: string) {
    setBanner(msg);
    setTimeout(() => setBanner(null), 5000);
  }

  async function handleSaveProfile() {
    if (!displayName.trim()) return;
    setSavingProfile(true);
    try {
      const updated = await api.updateProfile(displayName.trim());
      onUserUpdated(updated);
      notify("Account display name updated.");
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleReset(scope: "expenses" | "full") {
    const res = await api.resetAccount(scope);
    setConfirmScope(null);
    onUserUpdated(res.user);
    await onRefreshWorkspace();
    notify(
      scope === "expenses"
        ? "Cleared all transactions, nudges & cool-off items. Your preferences & goal jars remain intact."
        : "Full account factory reset complete — restarting onboarding."
    );
  }

  async function handleSeedDemo() {
    const res = await api.seedDemo();
    onUserUpdated(res.user);
    await onRefreshWorkspace();
    notify("Demo Indian dataset restored (expenses, goals, Splitwise group, Cool-Off Vault & subscriptions).");
  }

  async function toggleCloneRecord() {
    if (cloneRecording) {
      mrRef.current?.stop();
      setCloneRecording(false);
      return;
    }
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const mr = new MediaRecorder(stream);
    chunksRef.current = [];
    mr.ondataavailable = (ev) => ev.data.size > 0 && chunksRef.current.push(ev.data);
    mr.onstop = () => {
      stream.getTracks().forEach((tr) => tr.stop());
      setCloneSample(new Blob(chunksRef.current, { type: mr.mimeType || "audio/wav" }));
    };
    mrRef.current = mr;
    mr.start();
    setCloneRecording(true);
  }

  async function handleCreateClone() {
    if (!cloneConsent || !cloneSample) return;
    setCloneBusy(true);
    try {
      await api.createVoiceClone(cloneSample, cloneName, cloneConsent, cloneGender, user.preferred_language);
      setCloneStatus(await api.voiceCloneStatus());
      notify(`Cloned voice "${cloneName}" created via Sarvam Voice Cloning.`);
    } catch (e) {
      notify(`Voice cloning error: ${(e as Error).message}`);
    } finally {
      setCloneBusy(false);
    }
  }

  async function handleBotSim() {
    if (!botInput.trim()) return;
    setBotBusy(true);
    try {
      const res = await api.simulateBot(botChannel, botInput.trim());
      setBotHistory((prev) => [{ channel: botChannel, user: botInput.trim(), reply: String(res.bot_reply || "") }, ...prev]);
      setBotInput("");
      await onRefreshWorkspace();
    } finally {
      setBotBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Masthead */}
      <div className="ledger-rule-top py-4 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="ledger-kicker">02 · ACCOUNT, INTEGRATIONS &amp; DATA CONTROLS</p>
          <h2 className="font-editorial text-2xl sm:text-3xl font-semibold mt-1">{t("nav_settings")}</h2>
          <p className="text-xs text-[var(--text-muted)] mt-1">
            Manage your profile, Google Sign-In, connected MCP/Splitwise adapters, voice cloning, webhooks, and data resets.
          </p>
        </div>
        <button
          onClick={onLogout}
          className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 text-rose-700 px-3.5 py-2 text-xs font-bold hover:bg-rose-50 cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" /> {t("btn_sign_out")}
        </button>
      </div>

      {/* Architectural Underlined Sub-Tabs */}
      <div className="flex flex-wrap border-b border-[var(--border-subtle)] gap-2">
        {(
          [
            ["account", "Account & Data Resets"],
            ["integrations", "Connected Apps & APIs"],
            ["voice_bots", "Voice Clone & Chat Bots"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            data-active={tab === id}
            onClick={() => setTab(id)}
            className="editorial-tab"
          >
            {label}
          </button>
        ))}
      </div>

      {banner && (
        <div className="ledger-sheet px-4 py-3 border-l-[3px] border-l-[var(--accent-jade)] text-xs font-semibold">
          {banner}
        </div>
      )}

      {/* TAB A: ACCOUNT PROFILE & DESTRUCTIVE DATA RESETS */}
      {tab === "account" && (
        <div className="space-y-5">
          <section className="ledger-sheet p-5 space-y-4">
            <div className="flex items-center gap-2">
              <UserIcon className="w-4 h-4 text-[var(--accent-jade)]" />
              <h3 className="font-editorial text-lg font-semibold">Profile &amp; Authentication</h3>
            </div>
            <div className="grid sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="ledger-kicker">DISPLAY NAME</label>
                <div className="flex gap-2">
                  <input
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    className="flex-1 ledger-input px-3 py-2 text-sm"
                  />
                  <button
                    onClick={handleSaveProfile}
                    disabled={savingProfile}
                    className="rounded-lg bg-[var(--text-primary)] text-[var(--bg-surface)] px-3.5 py-2 text-xs font-bold cursor-pointer"
                  >
                    {savingProfile ? "..." : "Update"}
                  </button>
                </div>
              </div>
              <div className="space-y-1">
                <label className="ledger-kicker">REGISTERED EMAIL</label>
                <div className="ledger-input px-3 py-2 text-sm font-mono-num flex items-center justify-between">
                  <span className="truncate">{user.email}</span>
                  <span className="text-[10px] font-bold text-[var(--accent-jade)] inline-flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5" /> {googleConfigured ? "Google OAuth Ready" : "Local JWT"}
                  </span>
                </div>
              </div>
            </div>
          </section>

          {/* Segregated Data Management & Reset Zone */}
          <section className="ledger-sheet p-5 space-y-4 border-l-[3px] border-l-[var(--accent-vermilion)]">
            <div className="flex items-center gap-2">
              <Database className="w-4 h-4 text-[var(--accent-vermilion)]" />
              <div>
                <p className="ledger-kicker">DATA MANAGEMENT &amp; DESTRUCTIVE RESETS</p>
                <h3 className="font-editorial text-lg font-semibold">Reset Ledger or Factory-Reset Account</h3>
              </div>
            </div>

            <div className="divide-y divide-[var(--border-subtle)]">
              <div className="py-3.5 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-bold">Seed Realistic Demo Data</p>
                  <p className="text-xs text-[var(--text-muted)]">
                    Populate realistic Indian expenses, Cool-Off items, Splitwise flatmates &amp; subscriptions (runs only if ledger is empty).
                  </p>
                </div>
                <button
                  onClick={handleSeedDemo}
                  className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-inset)] px-3.5 py-2 text-xs font-bold cursor-pointer"
                >
                  Seed Demo Data
                </button>
              </div>

              <div className="py-3.5 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-bold">Clear Expenses &amp; Activity Ledger</p>
                  <p className="text-xs text-[var(--text-muted)]">
                    Deletes logged expenses, nudges, Udhaar splits &amp; Cool-Off items. Keeps your Preferences, Language, Theme &amp; Goal Jars untouched.
                  </p>
                </div>
                {confirmScope === "expenses" ? (
                  <div className="flex gap-2">
                    <button
                      onClick={() => setConfirmScope(null)}
                      className="rounded-lg border border-[var(--border-subtle)] px-3 py-1.5 text-xs font-semibold cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      onClick={() => handleReset("expenses")}
                      className="rounded-lg bg-[var(--accent-vermilion)] text-white px-3.5 py-1.5 text-xs font-bold cursor-pointer"
                    >
                      Confirm Clear Ledger
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={() => setConfirmScope("expenses")}
                    className="rounded-lg border border-rose-300 text-rose-700 px-3.5 py-2 text-xs font-bold hover:bg-rose-50 cursor-pointer"
                  >
                    Clear Expenses
                  </button>
                )}
              </div>

              <div className="py-3.5 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-bold text-rose-700 flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4" /> Full Account Reset (Factory Wipe)
                  </p>
                  <p className="text-xs text-[var(--text-muted)]">
                    Wipes all expenses, goal jars, shared groups, vault documents, subscriptions, and preferences, then restarts onboarding.
                  </p>
                </div>
                {confirmScope === "full" ? (
                  <div className="flex gap-2">
                    <button
                      onClick={() => setConfirmScope(null)}
                      className="rounded-lg border border-[var(--border-subtle)] px-3 py-1.5 text-xs font-semibold cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      onClick={() => handleReset("full")}
                      className="rounded-lg bg-rose-700 text-white px-3.5 py-1.5 text-xs font-bold cursor-pointer"
                    >
                      Yes, Wipe Everything
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={() => setConfirmScope("full")}
                    className="rounded-lg bg-rose-700 text-white px-3.5 py-2 text-xs font-bold cursor-pointer"
                  >
                    Full Account Reset
                  </button>
                )}
              </div>
            </div>
          </section>
        </div>
      )}

      {/* TAB B: CONNECTED APPS (ZOMATO/SWIGGY MCP + SPLITWISE API) */}
      {tab === "integrations" && (
        <div className="space-y-5">
          <section className="ledger-sheet p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Plug className="w-4 h-4 text-[var(--accent-indigo)]" />
              <div>
                <p className="ledger-kicker">MODEL CONTEXT PROTOCOL (MCP) ADAPTERS</p>
                <h3 className="font-editorial text-lg font-semibold">Zomato, Swiggy &amp; Instamart Connectors</h3>
              </div>
            </div>
            <div className="grid sm:grid-cols-3 gap-3">
              {mcpConns.map((c) => (
                <div key={c.provider} className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="font-mono-num text-xs font-bold uppercase">{c.provider}</span>
                    <span className="font-mono-num text-[10px] px-2 py-0.5 rounded border border-[var(--border-strong)]">
                      {c.mode === "live_mcp" ? "LIVE MCP" : "SANDBOX"}
                    </span>
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={async () => {
                        const next = c.mode === "sandbox" ? "live_mcp" : "sandbox";
                        await api.updateMCP(c.provider, next);
                        setMcpConns((await api.listMCP()).connections);
                        notify(`${c.provider.toUpperCase()} switched to ${next}.`);
                      }}
                      className="flex-1 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] px-2.5 py-1.5 text-[11px] font-bold cursor-pointer"
                    >
                      Toggle Mode
                    </button>
                    <button
                      onClick={async () => {
                        const r = await api.startMCPOAuth(c.provider);
                        window.open(r.authorize_url, "_blank", "noopener,noreferrer");
                        notify(r.note);
                      }}
                      className="rounded-lg bg-[var(--accent-indigo)] text-white px-2.5 py-1.5 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      OAuth <ExternalLink className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="ledger-sheet p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="ledger-kicker">SPLITWISE REST API v3.0</p>
                <h3 className="font-editorial text-lg font-semibold">Splitwise Account Connection</h3>
              </div>
              <button
                onClick={async () => {
                  const next = swMode === "sandbox" ? "live" : "sandbox";
                  await api.updateSplitwiseConfig(next);
                  setSwMode(next);
                  notify(`Splitwise connector switched to ${next.toUpperCase()}.`);
                }}
                className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-inset)] px-3 py-1.5 text-xs font-mono-num font-bold cursor-pointer"
              >
                MODE: {swMode.toUpperCase()}
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              <input
                type="password"
                value={swKeyInput}
                onChange={(e) => setSwKeyInput(e.target.value)}
                placeholder={swKeyConfigured ? "Splitwise API key stored (paste to replace)" : "Paste Splitwise Personal API Key"}
                className="flex-1 min-w-[220px] ledger-input px-3 py-2 text-xs"
              />
              <button
                onClick={async () => {
                  await api.updateSplitwiseConfig("live", swKeyInput);
                  setSwMode("live");
                  if (swKeyInput) setSwKeyConfigured(true);
                  setSwKeyInput("");
                  notify("Splitwise API key saved.");
                }}
                className="rounded-lg bg-[var(--text-primary)] text-[var(--bg-surface)] px-4 py-2 text-xs font-bold cursor-pointer"
              >
                Save API Key
              </button>
            </div>
          </section>
        </div>
      )}

      {/* TAB C: CONSENT VOICE CLONING & WHATSAPP / TELEGRAM BOTS */}
      {tab === "voice_bots" && (
        <div className="space-y-5">
          <section className="ledger-sheet p-5 space-y-4">
            <div>
              <p className="ledger-kicker">SARVAM VOICE CLONING (EXPLICIT CONSENT)</p>
              <h3 className="font-editorial text-lg font-semibold">Custom Reminder Voice</h3>
            </div>
            <label className="flex items-start gap-2.5 rounded-lg bg-[var(--accent-brass-soft)] border border-[var(--border-subtle)] p-3 text-xs cursor-pointer">
              <input type="checkbox" checked={cloneConsent} onChange={(e) => setCloneConsent(e.target.checked)} className="mt-0.5" />
              <span>
                <strong>Explicit Consent:</strong> I confirm this voice belongs to me or a consenting family member for personal savings reminders.
              </span>
            </label>
            <div className="flex flex-wrap gap-2">
              <input value={cloneName} onChange={(e) => setCloneName(e.target.value)} className="flex-1 min-w-[160px] ledger-input px-3 py-2 text-xs" />
              <select value={cloneGender} onChange={(e) => setCloneGender(e.target.value)} className="ledger-input px-3 py-2 text-xs font-bold">
                <option value="male">Male</option>
                <option value="female">Female</option>
              </select>
              <button
                onClick={toggleCloneRecord}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold text-white cursor-pointer ${
                  cloneRecording ? "bg-rose-600" : "bg-[var(--accent-vermilion)]"
                }`}
              >
                {cloneRecording ? <Square className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                {cloneRecording ? "Stop Sample" : cloneSample ? "Re-record 10s" : "Record 10s Sample"}
              </button>
              <button
                onClick={handleCreateClone}
                disabled={cloneBusy || !cloneConsent || !cloneSample}
                className="rounded-lg bg-[var(--text-primary)] text-[var(--bg-surface)] px-4 py-2 text-xs font-bold disabled:opacity-40 cursor-pointer"
              >
                {cloneBusy ? "Cloning..." : "Create Voice"}
              </button>
            </div>
            {Boolean(cloneStatus?.has_cloned_voice) && (
              <div className="rounded-lg bg-[var(--accent-jade-soft)] border border-[var(--border-subtle)] p-3.5 space-y-2.5">
                <div className="flex items-center justify-between text-xs font-bold">
                  <span className="inline-flex items-center gap-1.5 text-[var(--accent-jade)]">
                    <CheckCircle2 className="w-4 h-4" /> Active: {String(cloneStatus?.cloned_voice_name)}
                  </span>
                  <button
                    onClick={async () => {
                      await api.deleteVoiceClone();
                      setCloneStatus(await api.voiceCloneStatus());
                      notify("Cloned voice removed.");
                    }}
                    className="inline-flex items-center gap-1 text-rose-700 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Remove
                  </button>
                </div>
                <div className="flex gap-2">
                  <input value={cloneTestText} onChange={(e) => setCloneTestText(e.target.value)} className="flex-1 ledger-input px-3 py-1.5 text-xs" />
                  <button
                    onClick={async () => {
                      const res = await api.speakClonedVoice(cloneTestText, user.preferred_language);
                      await playBase64Audio(res.audio_base64, res.mime_type);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent-jade)] text-white px-3.5 py-1.5 text-xs font-bold cursor-pointer"
                  >
                    <Volume2 className="w-3.5 h-3.5" /> Speak
                  </button>
                </div>
              </div>
            )}
          </section>

          <section className="ledger-sheet p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Bot className="w-4 h-4 text-[var(--accent-jade)]" />
              <div>
                <p className="ledger-kicker">MESSAGING WEBHOOK BRIDGE</p>
                <h3 className="font-editorial text-lg font-semibold">WhatsApp &amp; Telegram Quick-Log Bots</h3>
              </div>
            </div>
            <div className="grid sm:grid-cols-2 gap-2 font-mono-num text-[11px]">
              <div className="rounded-lg bg-[var(--bg-inset)] border border-[var(--border-subtle)] p-2.5 truncate">
                WA: {API_BASE}/api/bot/whatsapp/webhook
              </div>
              <div className="rounded-lg bg-[var(--bg-inset)] border border-[var(--border-subtle)] p-2.5 truncate">
                TG: {API_BASE}/api/bot/telegram/webhook
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <select
                value={botChannel}
                onChange={(e) => setBotChannel(e.target.value as "whatsapp" | "telegram")}
                className="ledger-input px-3 py-2 text-xs font-bold"
              >
                <option value="whatsapp">WhatsApp</option>
                <option value="telegram">Telegram</option>
              </select>
              <input
                value={botInput}
                onChange={(e) => setBotInput(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleBotSim()}
                className="flex-1 min-w-[180px] ledger-input px-3 py-2 text-xs"
              />
              <button
                onClick={handleBotSim}
                disabled={botBusy}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--text-primary)] text-[var(--bg-surface)] px-4 py-2 text-xs font-bold cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" /> Test Bot
              </button>
            </div>
            {botHistory.map((h, i) => (
              <div key={i} className="rounded-lg bg-[var(--bg-inset)] border border-[var(--border-subtle)] p-3 text-xs space-y-1">
                <p className="font-bold">[{h.channel.toUpperCase()}] {h.user}</p>
                <p className="text-[var(--accent-jade)] font-semibold">{h.reply}</p>
              </div>
            ))}
          </section>
        </div>
      )}
    </div>
  );
}
