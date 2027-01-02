"use client";

import { useEffect, useRef, useState } from "react";
import { Section } from "@/components/PreferencesPanel";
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

export default function SettingsPanel({
  user,
  googleConfigured,
  onUserUpdated,
  onRefreshWorkspace,
  onLogout,
}: Props) {
  const { t } = useI18n();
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
      notify("Name updated.");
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
        ? "Expenses, nudges and cool-off items cleared. Preferences and goals are unchanged."
        : "Account reset. Setup starts again."
    );
  }

  async function handleSeedDemo() {
    const res = await api.seedDemo();
    onUserUpdated(res.user);
    await onRefreshWorkspace();
    notify("Sample data added.");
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
      notify(`Voice "${cloneName}" created.`);
    } catch (e) {
      notify(`Could not create the voice: ${(e as Error).message}`);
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
    <div className="stack min-w-0" role="group" aria-label={t("nav_settings")}>
      <p className="notice" role="status">
        {banner}
      </p>

      <Section title={t("account_title", "Account")} open>
        <p className="text-sub">
          {t("greeting_namaste")}, {user.name}.
        </p>
        <div className="flex flex-wrap items-end gap-2">
          <label className="field-label flex-1 min-w-48">
            Display name
            <input className="input" value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
          </label>
          <button type="button" className="quiet" onClick={handleSaveProfile} disabled={savingProfile}>
            {savingProfile ? "Updating" : "Update name"}
          </button>
        </div>
        <dl className="dl">
          <dt>Email</dt>
          <dd className="break-all">{user.email}</dd>
          <dt>Google sign-in</dt>
          <dd>{googleConfigured ? "Available" : "Not set up"}</dd>
        </dl>
        <button type="button" className="quiet" onClick={onLogout}>
          {t("btn_sign_out")}
        </button>
      </Section>

      <Section title={t("connected_apps_title", "Connected apps")}>
        <ul className="rows">
          {mcpConns.map((c) => (
            <li key={c.provider} className="flex-wrap items-center">
              <span>
                <span className="text-ink-1 capitalize">{c.provider}</span>
                <span className="block meta">{c.mode === "live_mcp" ? "Live" : "Sample data"}</span>
              </span>
              <span className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  className="linkbtn min-h-11"
                  onClick={async () => {
                    const next = c.mode === "sandbox" ? "live_mcp" : "sandbox";
                    await api.updateMCP(c.provider, next);
                    setMcpConns((await api.listMCP()).connections);
                    notify(`${c.provider} now uses ${next === "live_mcp" ? "live data" : "sample data"}.`);
                  }}
                >
                  {c.mode === "sandbox" ? "Use live data" : "Use sample data"}
                </button>
                <button
                  type="button"
                  className="linkbtn min-h-11"
                  onClick={async () => {
                    const r = await api.startMCPOAuth(c.provider);
                    window.open(r.authorize_url, "_blank", "noopener,noreferrer");
                    notify(r.note);
                  }}
                >
                  Connect account
                </button>
              </span>
            </li>
          ))}
        </ul>

        <h3 className="section-title">Splitwise</h3>
        <p className="label">{swMode === "live" ? "Using your live account." : "Using sample data."}</p>
        <button
          type="button"
          className="linkbtn min-h-11"
          onClick={async () => {
            const next = swMode === "sandbox" ? "live" : "sandbox";
            await api.updateSplitwiseConfig(next);
            setSwMode(next);
            notify(next === "live" ? "Splitwise now uses your live account." : "Splitwise now uses sample data.");
          }}
        >
          {swMode === "sandbox" ? "Use live account" : "Use sample data"}
        </button>
        <div className="flex flex-wrap items-end gap-2">
          <label className="field-label flex-1 min-w-52">
            Splitwise API key
            <input
              className="input"
              type="password"
              value={swKeyInput}
              onChange={(e) => setSwKeyInput(e.target.value)}
              placeholder={swKeyConfigured ? "Key saved. Paste to replace." : "Paste your personal key"}
            />
          </label>
          <button
            type="button"
            className="quiet"
            onClick={async () => {
              await api.updateSplitwiseConfig("live", swKeyInput);
              setSwMode("live");
              if (swKeyInput) setSwKeyConfigured(true);
              setSwKeyInput("");
              notify("Splitwise key saved.");
            }}
          >
            Save key
          </button>
        </div>
      </Section>

      <Section title={t("custom_voice_title", "Custom reminder voice")}>
        <label className="check min-h-11">
          <input type="checkbox" checked={cloneConsent} onChange={(e) => setCloneConsent(e.target.checked)} />
          <span>I confirm this voice is mine, or a family member who agreed to it, for savings reminders.</span>
        </label>
        <div className="grid sm:grid-cols-2 gap-3">
          <label className="field-label">
            Voice name
            <input className="input" value={cloneName} onChange={(e) => setCloneName(e.target.value)} />
          </label>
          <label className="field-label">
            Voice type
            <span className="select-wrap w-full">
              <select className="select" value={cloneGender} onChange={(e) => setCloneGender(e.target.value)}>
                <option value="male">Male</option>
                <option value="female">Female</option>
              </select>
            </span>
          </label>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="quiet" aria-pressed={cloneRecording} onClick={toggleCloneRecord}>
            {cloneRecording ? "Stop recording" : cloneSample ? "Record again" : "Record a 10 second sample"}
          </button>
          <button type="button" className="quiet" onClick={handleCreateClone} disabled={cloneBusy || !cloneConsent || !cloneSample}>
            {cloneBusy ? "Creating" : "Create voice"}
          </button>
        </div>
        {Boolean(cloneStatus?.has_cloned_voice) && (
          <div className="space-y-2">
            <p className="label">Current voice: {String(cloneStatus?.cloned_voice_name)}</p>
            <label className="field-label">
              Test sentence
              <input className="input" value={cloneTestText} onChange={(e) => setCloneTestText(e.target.value)} />
            </label>
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                className="quiet"
                onClick={async () => {
                  const res = await api.speakClonedVoice(cloneTestText, user.preferred_language);
                  await playBase64Audio(res.audio_base64, res.mime_type);
                }}
              >
                Play
              </button>
              <button
                type="button"
                className="linkbtn muted min-h-11"
                onClick={async () => {
                  await api.deleteVoiceClone();
                  setCloneStatus(await api.voiceCloneStatus());
                  notify("Voice removed.");
                }}
              >
                Remove voice
              </button>
            </div>
          </div>
        )}
      </Section>

      <Section title={t("chat_bots_title", "WhatsApp and Telegram")}>
        <dl className="dl">
          <dt>WhatsApp address</dt>
          <dd className="break-all">{API_BASE}/api/bot/whatsapp/webhook</dd>
          <dt>Telegram address</dt>
          <dd className="break-all">{API_BASE}/api/bot/telegram/webhook</dd>
        </dl>
        <div className="flex flex-wrap items-end gap-2">
          <label className="field-label">
            Channel
            <span className="select-wrap">
              <select className="select" value={botChannel} onChange={(e) => setBotChannel(e.target.value as "whatsapp" | "telegram")}>
                <option value="whatsapp">WhatsApp</option>
                <option value="telegram">Telegram</option>
              </select>
            </span>
          </label>
          <label className="field-label flex-1 min-w-48">
            Test message
            <input className="input" value={botInput} onChange={(e) => setBotInput(e.target.value)} onKeyDown={(e) => e.key === "Enter" && handleBotSim()} />
          </label>
          <button type="button" className="quiet" onClick={handleBotSim} disabled={botBusy}>
            Send test
          </button>
        </div>
        {botHistory.length > 0 && (
          <ul className="rows">
            {botHistory.map((h, i) => (
              <li key={i} className="flex-col items-start">
                <span>
                  {h.channel === "whatsapp" ? "WhatsApp" : "Telegram"}: {h.user}
                </span>
                <span>{h.reply}</span>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section title={t("your_data_title", "Your data")}>
        <div className="space-y-2">
          <p className="label">Add sample expenses, goals and a shared group. Works only when the ledger is empty.</p>
          <button type="button" className="quiet" onClick={handleSeedDemo}>
            Add sample data
          </button>
        </div>

        <div className="space-y-2">
          <p className="label">Delete expenses, nudges, udhaar and cool-off items. Preferences and goals stay.</p>
          {confirmScope === "expenses" ? (
            <div className="flex flex-wrap items-center gap-3">
              <button type="button" className="quiet" onClick={() => handleReset("expenses")}>
                Confirm delete expenses
              </button>
              <button type="button" className="linkbtn muted min-h-11" onClick={() => setConfirmScope(null)}>
                Cancel
              </button>
            </div>
          ) : (
            <button type="button" className="quiet" onClick={() => setConfirmScope("expenses")}>
              Delete expenses
            </button>
          )}
        </div>

        <div className="space-y-2">
          <p className="label">
            Delete everything: expenses, goals, shared groups, documents, subscriptions and preferences. Setup then starts again.
          </p>
          {confirmScope === "full" ? (
            <div className="flex flex-wrap items-center gap-3">
              <p className="notice err">This cannot be undone.</p>
              <button type="button" className="quiet whitespace-nowrap" onClick={() => handleReset("full")}>
                Delete all
              </button>
              <button type="button" className="linkbtn muted min-h-11" onClick={() => setConfirmScope(null)}>
                Cancel
              </button>
            </div>
          ) : (
            <button type="button" className="quiet" onClick={() => setConfirmScope("full")}>
              Delete everything
            </button>
          )}
        </div>
      </Section>

      <Section title={t("about_title", "About")}>
        <p className="label">Kanjoos runs on models from Sarvam AI.</p>
        <dl className="dl">
          <dt>Speech to text</dt>
          <dd>Saaras v4</dd>
          <dt>Spoken replies</dt>
          <dd>Bulbul</dd>
          <dt>Reading entries and coaching</dt>
          <dd>Sarvam-105B</dd>
          <dt>Sorting need, want and impulse</dt>
          <dd>Sarvam Prism</dd>
          <dt>Translation</dt>
          <dd>Mayura, Sarvam Translate</dd>
          <dt>Reading bills</dt>
          <dd>Sarvam Vision</dd>
        </dl>
      </Section>
    </div>
  );
}
