"use client";

import { useEffect, useState, type ReactNode } from "react";
import { api, API_BASE } from "@/lib/api";
import { formatINR } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { LANGUAGE_NATIVE, isLanguageVisible, visibleLanguages } from "@/lib/languages";
import { getCurrentCoordinates, playBase64Audio, playStreamingTTS } from "@/lib/platform";
import { useTheme } from "@/lib/theme";
import { getVoiceMode, setVoiceMode, type VoiceMode } from "@/lib/voiceMode";
import type { PersonaOption, SarvamLanguage, UserProfile } from "@/types/api";

interface Props {
  user: UserProfile;
  onUserUpdated: (u: UserProfile) => void;
  onRefreshWorkspace: () => Promise<void>;
}

const CITIES = ["Bengaluru", "Delhi NCR", "Mumbai", "Hyderabad", "Pune", "Chennai", "Kolkata", "Jaipur"];

/** A Settings section that collapses. The summary carries the expanded state for assistive tech. */
export function Section({ title, open, children }: { title: string; open?: boolean; children: ReactNode }) {
  return (
    <details className="sheet group" open={open}>
      <summary className="sheet-head min-h-11 cursor-pointer">
        <h2>{title}</h2>
        <span className="meta group-open:hidden">Show</span>
        <span className="meta hidden group-open:inline">Hide</span>
      </summary>
      <div className="sheet-body space-y-4">{children}</div>
    </details>
  );
}

export default function PreferencesPanel({ user, onUserUpdated, onRefreshWorkspace }: Props) {
  const { t } = useI18n();
  const { preference, setTheme } = useTheme();
  const [voiceMode, setVoiceModeState] = useState<VoiceMode>("live");

  const [languages, setLanguages] = useState<SarvamLanguage[]>([]);
  const [personas, setPersonas] = useState<PersonaOption[]>([]);

  const [preferredLanguage, setPreferredLanguage] = useState(user.preferred_language || "en-IN");
  const [speechStyle, setSpeechStyle] = useState<"codemix" | "native">(user.speech_style || "codemix");
  const [persona, setPersona] = useState<UserProfile["persona"]>(user.persona || "witty_friend");
  const [income, setIncome] = useState(String(user.monthly_income || 50000));
  const [fixedBills, setFixedBills] = useState(String(user.fixed_bills_total || 18000));
  const [savingsTarget, setSavingsTarget] = useState(String(user.monthly_savings_target || 10000));
  const [city, setCity] = useState(user.city || "Bengaluru");
  const [transitPref, setTransitPref] = useState<UserProfile["transit_preference"]>(
    user.transit_preference || "smart_tradeoff"
  );

  // Chillar & Sale Shield quick prefs
  const [chillarEnabled, setChillarEnabled] = useState(false);
  const [chillarRoundTo, setChillarRoundTo] = useState(10);

  const [saving, setSaving] = useState(false);
  const [detecting, setDetecting] = useState(false);
  const [previewing, setPreviewing] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [banner, setBanner] = useState<{ text: string; error?: boolean } | null>(null);

  useEffect(() => {
    setVoiceModeState(getVoiceMode());
    api.languages().then((r) => setLanguages(r.languages)).catch(() => {});
    api.personas().then((r) => setPersonas(r.personas)).catch(() => {});
    api
      .getChillarStatus()
      .then((c) => {
        setChillarEnabled(Boolean(c.chillar_enabled));
        setChillarRoundTo(Number(c.chillar_round_to || 10));
      })
      .catch(() => {});
  }, []);

  const estimatedDaily = Math.max(0, Math.round((Number(income) - Number(fixedBills) - Number(savingsTarget)) / 30));

  function chooseVoiceMode(mode: VoiceMode) {
    setVoiceMode(mode);
    setVoiceModeState(mode);
  }

  function showBanner(text: string, error?: boolean) {
    setBanner({ text, error });
    setTimeout(() => setBanner(null), 4500);
  }

  async function handleSaveAll() {
    setSaving(true);
    try {
      const updated = await api.updateOnboarding({
        preferred_language: preferredLanguage,
        speech_style: speechStyle,
        persona,
        monthly_income: Number(income) || 50000,
        fixed_bills_total: Number(fixedBills) || 0,
        monthly_savings_target: Number(savingsTarget) || 0,
        city,
        prefer_public_transit: transitPref !== "comfort_first",
        transit_preference: transitPref,
        onboarding_completed: true,
      });
      await api.updateChillarSettings({
        chillar_enabled: chillarEnabled,
        chillar_round_to: chillarRoundTo,
      });
      onUserUpdated(updated);
      await onRefreshWorkspace();
      showBanner("Preferences saved.");
    } catch (e) {
      showBanner(`Could not save preferences: ${(e as Error).message}`, true);
    } finally {
      setSaving(false);
    }
  }

  async function handleDetectGPS() {
    setDetecting(true);
    try {
      const coords = await getCurrentCoordinates();
      const det = await api.detectCity(coords.lat, coords.lng);
      setCity(det.city);
      showBanner(`Detected ${det.city} (${det.has_metro ? det.metro_name : det.bus_name}).`);
    } catch (e) {
      showBanner((e as Error).message, true);
    } finally {
      setDetecting(false);
    }
  }

  async function previewPersonaVoice(p: PersonaOption) {
    setPreviewing(p.id);
    try {
      const sample =
        p.samples?.[preferredLanguage] ||
        (preferredLanguage === "hi-IN" ? p.sample_hi : p.sample_en) ||
        "Namaste! Let's protect your Daily Safe-to-Spend today.";
      try {
        await playStreamingTTS(API_BASE, sample, preferredLanguage, p.id);
      } catch {
        const res = await api.tts(sample, preferredLanguage, p.id);
        await playBase64Audio(res.audio_base64, res.mime_type);
      }
    } finally {
      setPreviewing(null);
    }
  }

  async function handleResetPreferences() {
    setSaving(true);
    try {
      const res = await api.resetAccount("preferences");
      setTheme("light");
      const u = res.user;
      setPreferredLanguage(u.preferred_language);
      setSpeechStyle(u.speech_style);
      setPersona(u.persona);
      setCity(u.city);
      setTransitPref(u.transit_preference);
      setChillarEnabled(false);
      setChillarRoundTo(10);
      setConfirmReset(false);
      onUserUpdated(u);
      await onRefreshWorkspace();
      showBanner("Preferences reset. Your expenses, splits and goals are unchanged.");
    } finally {
      setSaving(false);
    }
  }

  const languageOptions = visibleLanguages(languages);
  const cityOptions = CITIES.includes(city) ? CITIES : [city, ...CITIES];

  return (
    <div className="stack min-w-0" role="group" aria-label={t("nav_preferences")}>
      <div className="head mb-0">
        <h1>{t("nav_settings")}</h1>
        <p>{t("preferences_intro", "Set your language and daily limit.")}</p>
      </div>

      <Section title={t("language_and_city", "Language and city")} open>
        <label className="field-label">
          Language
          <span className="select-wrap w-full">
            <select className="select" value={preferredLanguage} onChange={(e) => setPreferredLanguage(e.target.value)}>
              {languageOptions.length === 0 && isLanguageVisible(preferredLanguage) && (
                <option value={preferredLanguage}>{LANGUAGE_NATIVE[preferredLanguage] || preferredLanguage}</option>
              )}
              {languageOptions.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.name}, {l.native}
                </option>
              ))}
            </select>
          </span>
        </label>
        <div className="seg" role="group" aria-label="Writing style">
          {(
            [
              ["codemix", "Mixed with English"],
              ["native", "Native script only"],
            ] as const
          ).map(([val, lbl]) => (
            <button key={val} type="button" className="min-h-11" aria-pressed={speechStyle === val} onClick={() => setSpeechStyle(val)}>
              {lbl}
            </button>
          ))}
        </div>
        <label className="field-label">
          City
          <span className="select-wrap w-full">
            <select className="select" value={city} onChange={(e) => setCity(e.target.value)}>
              {cityOptions.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </span>
        </label>
        <button type="button" className="linkbtn min-h-11" onClick={handleDetectGPS} disabled={detecting}>
          {detecting ? "Locating" : t("transit_detect_gps")}
        </button>
      </Section>

      <Section title={t("travel_title", "Travel")}>
        <fieldset className="space-y-1">
          <legend className="sr-only">{t("transit_pref_label")}</legend>
          {(
            [
              ["smart_tradeoff", "Balance time and money", "Weigh your time against the fare."],
              ["always_suggest", "Save money first", "Suggest metro and bus."],
              ["metro_only", "Metro only", "Never suggest a bus."],
              ["comfort_first", "Comfort first", "Prefer auto or cab."],
            ] as const
          ).map(([id, title, desc]) => (
            <label key={id} className="check min-h-11">
              <input type="radio" name="transit_preference" checked={transitPref === id} onChange={() => setTransitPref(id)} />
              <span>
                <span className="block text-ink-1">{title}</span>
                <span className="meta">{desc}</span>
              </span>
            </label>
          ))}
        </fieldset>
      </Section>

      <Section title={t("daily_limit_title", "Daily limit")} open>
        <div className="grid sm:grid-cols-3 gap-3">
          <label className="field-label">
            Monthly income (₹)
            <input className="input num" type="number" value={income} onChange={(e) => setIncome(e.target.value)} />
          </label>
          <label className="field-label">
            Fixed monthly bills (₹)
            <input className="input num" type="number" value={fixedBills} onChange={(e) => setFixedBills(e.target.value)} />
          </label>
          <label className="field-label">
            Monthly savings target (₹)
            <input className="input num" type="number" value={savingsTarget} onChange={(e) => setSavingsTarget(e.target.value)} />
          </label>
        </div>
        <p className="label num">Estimated daily limit: {formatINR(estimatedDaily)}.</p>
        <label className="check min-h-11 items-center">
          <input type="checkbox" checked={chillarEnabled} onChange={() => setChillarEnabled(!chillarEnabled)} />
          <span>Move spare change from each spend into your first goal.</span>
        </label>
        <div className="seg" role="group" aria-label="Round up to">
          {[10, 50, 100].map((tier) => (
            <button
              key={tier}
              type="button"
              className="min-h-11 num"
              aria-pressed={chillarEnabled && chillarRoundTo === tier}
              onClick={() => {
                setChillarEnabled(true);
                setChillarRoundTo(tier);
              }}
            >
              ₹{tier}
            </button>
          ))}
        </div>
      </Section>

      <Section title={t("voice_title", "Voice")}>
        <div className="space-y-1">
          <p className="label">Voice mode</p>
          <div className="seg" role="group" aria-label="Voice mode">
            {(
              [
                ["live", "Live"],
                ["after", "After you stop"],
              ] as const
            ).map(([mode, lbl]) => (
              <button key={mode} type="button" className="min-h-11" aria-pressed={voiceMode === mode} onClick={() => chooseVoiceMode(mode)}>
                {lbl}
              </button>
            ))}
          </div>
        </div>
        {personas.length > 0 && (
          <fieldset>
            <legend className="label">Coach voice</legend>
            {personas.map((p) => (
              <div key={p.id} className="flex items-start justify-between gap-3 py-2 border-b border-rule">
                <label className="check min-h-11">
                  <input type="radio" name="persona" checked={persona === p.id} onChange={() => setPersona(p.id)} />
                  <span>
                    <span className="block text-ink-1">{p.label}</span>
                    <span className="meta">{p.tagline}</span>
                  </span>
                </label>
                <button type="button" className="linkbtn min-h-11" aria-label={`Hear ${p.label}`} onClick={() => previewPersonaVoice(p)}>
                  {previewing === p.id ? "Playing" : "Hear"}
                </button>
              </div>
            ))}
          </fieldset>
        )}
      </Section>

      <div className="flex flex-wrap items-center gap-4">
        <button type="button" className="btn-primary" onClick={handleSaveAll} disabled={saving}>
          {saving ? "Saving" : "Save preferences"}
        </button>
        <p className={`notice ${banner?.error ? "err" : ""}`} role="status">
          {banner?.text}
        </p>
      </div>

      <Section title={t("theme_title", "Theme")} open>
        <div className="seg" role="group" aria-label={t("theme_title", "Theme")}>
          {(
            [
              ["light", t("theme_option_light", "Light")],
              ["dark", t("theme_option_dark", "Dark")],
              ["system", t("theme_option_system", "System")],
            ] as const
          ).map(([mode, lbl]) => (
            <button key={mode} type="button" className="min-h-11" aria-pressed={preference === mode} onClick={() => setTheme(mode)}>
              {lbl}
            </button>
          ))}
        </div>
      </Section>

      <Section title={t("reset_preferences_title", "Reset preferences")}>
        <p className="label">
          Sets theme to Light, language to English, city to Bengaluru, and restores the default coach voice, travel and round-up
          settings. Your expenses, goals, splits and documents stay.
        </p>
        {!confirmReset ? (
          <button type="button" className="quiet" onClick={() => setConfirmReset(true)}>
            Reset preferences
          </button>
        ) : (
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" className="quiet" onClick={handleResetPreferences} disabled={saving}>
              Confirm reset
            </button>
            <button type="button" className="linkbtn muted min-h-11" onClick={() => setConfirmReset(false)}>
              Cancel
            </button>
          </div>
        )}
      </Section>
    </div>
  );
}
