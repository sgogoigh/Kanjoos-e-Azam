"use client";

import { useEffect, useState } from "react";
import { Check, Coins, Compass, Globe, Moon, RotateCcw, Sun, Volume2 } from "lucide-react";
import { api, API_BASE } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { formatINR, getCurrentCoordinates, playBase64Audio, playStreamingTTS } from "@/lib/platform";
import { useTheme } from "@/lib/theme";
import type { PersonaOption, SarvamLanguage, UserProfile } from "@/types/api";

interface Props {
  user: UserProfile;
  onUserUpdated: (u: UserProfile) => void;
  onRefreshWorkspace: () => Promise<void>;
}

const CITIES = ["Bengaluru", "Delhi NCR", "Mumbai", "Hyderabad", "Pune", "Chennai", "Kolkata", "Jaipur"];

export default function PreferencesPanel({ user, onUserUpdated, onRefreshWorkspace }: Props) {
  const { t } = useI18n();
  const { theme, setTheme } = useTheme();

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
  const [banner, setBanner] = useState<string | null>(null);

  useEffect(() => {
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

  function showBanner(msg: string) {
    setBanner(msg);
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
      showBanner("Preferences saved across language, budget, transit & Chillar rules.");
    } catch (e) {
      showBanner(`Could not save preferences: ${(e as Error).message}`);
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
      showBanner((e as Error).message);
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
      showBanner("Preferences reset to clean defaults. Your expenses, splits & goals were untouched.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Editorial Section Masthead */}
      <div className="ledger-rule-top py-4 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="ledger-kicker">01 · PERSONALIZATION &amp; DAILY RULES</p>
          <h2 className="font-editorial text-2xl sm:text-3xl font-semibold mt-1">{t("nav_preferences")}</h2>
          <p className="text-xs text-[var(--text-muted)] mt-1">
            Tailor appearance, 22-language script &amp; voice persona, monthly Safe-to-Spend math, and commute rules.
          </p>
        </div>
        <button
          onClick={handleSaveAll}
          disabled={saving}
          className="inline-flex items-center gap-2 rounded-lg bg-[var(--accent-jade)] text-white px-4 py-2.5 text-xs font-bold tracking-wide hover:opacity-90 disabled:opacity-50 cursor-pointer"
        >
          <Check className="w-4 h-4" /> {saving ? "Saving..." : "Save All Preferences"}
        </button>
      </div>

      {banner && (
        <div className="ledger-sheet px-4 py-3 border-l-[3px] border-l-[var(--accent-jade)] text-xs font-semibold">
          {banner}
        </div>
      )}

      {/* 01: Appearance & Dark Mode */}
      <section className="ledger-sheet p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <p className="ledger-kicker">APPEARANCE</p>
            <h3 className="font-editorial text-lg font-semibold mt-0.5">Surface Theme</h3>
          </div>
          <span className="font-mono-num text-[11px] px-2.5 py-1 rounded border border-[var(--border-subtle)] text-[var(--text-muted)]">
            {theme.toUpperCase()}
          </span>
        </div>

        <div className="grid sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => setTheme("light")}
            className={`text-left p-4 rounded-xl border transition cursor-pointer flex items-start gap-3 ${
              theme === "light"
                ? "border-[var(--accent-vermilion)] bg-[var(--accent-vermilion-soft)]"
                : "border-[var(--border-subtle)] bg-[var(--bg-inset)]"
            }`}
          >
            <div className="h-9 w-9 rounded-lg bg-[#F4EFE6] border border-[#DCD3C3] text-[#181614] flex items-center justify-center shrink-0">
              <Sun className="w-4 h-4" />
            </div>
            <div>
              <p className="text-sm font-bold">Bahi-Khata Paper (Light)</p>
              <p className="text-xs text-[var(--text-muted)] mt-0.5">
                Warm archival vellum, hairline dot grid, deep botanical ink &amp; sindoor accents.
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setTheme("dark")}
            className={`text-left p-4 rounded-xl border transition cursor-pointer flex items-start gap-3 ${
              theme === "dark"
                ? "border-[var(--accent-brass)] bg-[var(--accent-brass-soft)]"
                : "border-[var(--border-subtle)] bg-[var(--bg-inset)]"
            }`}
          >
            <div className="h-9 w-9 rounded-lg bg-[#0D1110] border border-[#394842] text-[#E5AF56] flex items-center justify-center shrink-0">
              <Moon className="w-4 h-4" />
            </div>
            <div>
              <p className="text-sm font-bold">Midnight Obsidian &amp; Brass (Dark)</p>
              <p className="text-xs text-[var(--text-muted)] mt-0.5">
                Low-glare charcoal lacquer, burnished brass numerals &amp; jade accents for night reviews.
              </p>
            </div>
          </button>
        </div>
      </section>

      {/* 02: Language, Script & Coach Voice Persona */}
      <section className="ledger-sheet p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="ledger-kicker">SARVAM MULTILINGUAL INTERFACE</p>
            <h3 className="font-editorial text-lg font-semibold mt-0.5 flex items-center gap-2">
              <Globe className="w-4 h-4 text-[var(--accent-jade)]" /> Language, Script &amp; Voice Persona
            </h3>
          </div>
          <div className="flex gap-1.5">
            {(
              [
                ["codemix", "Code-Mix (Natural)"],
                ["native", "Pure Native Script"],
              ] as const
            ).map(([val, lbl]) => (
              <button
                key={val}
                type="button"
                onClick={() => setSpeechStyle(val)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                  speechStyle === val
                    ? "bg-[var(--text-primary)] text-[var(--bg-surface)] border-[var(--text-primary)]"
                    : "border-[var(--border-subtle)] bg-[var(--bg-inset)] text-[var(--text-muted)]"
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>
        </div>

        <div className="grid sm:grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label className="ledger-kicker">PRIMARY LANGUAGE (ALL 22 INDIAN LANGUAGES)</label>
            <select
              value={preferredLanguage}
              onChange={(e) => setPreferredLanguage(e.target.value)}
              className="w-full ledger-input px-3 py-2.5 text-sm font-semibold"
            >
              {languages.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.name} — {l.native} ({l.code})
                </option>
              ))}
            </select>
          </div>
          <div className="rounded-lg bg-[var(--bg-inset)] border border-[var(--border-subtle)] p-3 text-xs text-[var(--text-secondary)]">
            <p className="ledger-kicker mb-1">FULL UI LOCALIZATION</p>
            Switching language dynamically translates every navigation tab, KPI card, button, and voice nudge into your selected script via Sarvam AI.
          </div>
        </div>

        <div className="grid sm:grid-cols-3 gap-3 pt-1">
          {personas.map((p) => {
            const active = persona === p.id;
            return (
              <div
                key={p.id}
                onClick={() => setPersona(p.id)}
                className={`rounded-xl p-3.5 border cursor-pointer transition space-y-2 ${
                  active
                    ? "border-[var(--accent-vermilion)] bg-[var(--accent-vermilion-soft)]"
                    : "border-[var(--border-subtle)] bg-[var(--bg-inset)]"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold">{p.label}</span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      previewPersonaVoice(p);
                    }}
                    className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-bold bg-[var(--bg-surface)] border border-[var(--border-subtle)] cursor-pointer"
                  >
                    <Volume2 className="w-3 h-3" /> {previewing === p.id ? "..." : "Hear"}
                  </button>
                </div>
                <p className="text-xs text-[var(--text-muted)] leading-relaxed">{p.tagline}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* 03: Monthly Budget Formula & Chillar Defaults */}
      <section className="ledger-sheet p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="ledger-kicker">DAILY SAFE-TO-SPEND FORMULA</p>
            <h3 className="font-editorial text-lg font-semibold mt-0.5">Monthly Budget &amp; Micro-Saving Rules</h3>
          </div>
          <div className="text-right">
            <span className="ledger-kicker block">ESTIMATED DAILY LIMIT</span>
            <span className="font-mono-num text-xl font-bold text-[var(--accent-jade)]">
              {formatINR(estimatedDaily)} / day
            </span>
          </div>
        </div>

        <div className="grid sm:grid-cols-3 gap-3">
          <div className="space-y-1">
            <label className="ledger-kicker">MONTHLY INCOME (₹)</label>
            <input
              type="number"
              value={income}
              onChange={(e) => setIncome(e.target.value)}
              className="w-full ledger-input px-3 py-2.5 font-mono-num text-sm font-semibold"
            />
          </div>
          <div className="space-y-1">
            <label className="ledger-kicker">FIXED MONTHLY BILLS (₹)</label>
            <input
              type="number"
              value={fixedBills}
              onChange={(e) => setFixedBills(e.target.value)}
              className="w-full ledger-input px-3 py-2.5 font-mono-num text-sm font-semibold"
            />
          </div>
          <div className="space-y-1">
            <label className="ledger-kicker">MONTHLY SAVINGS TARGET (₹)</label>
            <input
              type="number"
              value={savingsTarget}
              onChange={(e) => setSavingsTarget(e.target.value)}
              className="w-full ledger-input px-3 py-2.5 font-mono-num text-sm font-semibold"
            />
          </div>
        </div>

        <div className="pt-3 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Coins className="w-4 h-4 text-[var(--accent-brass)]" />
            <div>
              <p className="text-xs font-bold">Chillar Round-Up Auto-Sweep</p>
              <p className="text-[11px] text-[var(--text-muted)]">Automatically sweep spare rupee change into your top Goal Jar</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {[10, 50, 100].map((tier) => (
              <button
                key={tier}
                type="button"
                onClick={() => {
                  setChillarEnabled(true);
                  setChillarRoundTo(tier);
                }}
                className={`px-2.5 py-1 rounded text-xs font-mono-num font-bold border cursor-pointer ${
                  chillarEnabled && chillarRoundTo === tier
                    ? "bg-[var(--accent-jade)] text-white border-[var(--accent-jade)]"
                    : "border-[var(--border-subtle)] bg-[var(--bg-inset)]"
                }`}
              >
                ₹{tier}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setChillarEnabled(!chillarEnabled)}
              className="px-2.5 py-1 rounded text-xs font-bold border border-[var(--border-subtle)] cursor-pointer"
            >
              {chillarEnabled ? "ON" : "OFF"}
            </button>
          </div>
        </div>
      </section>

      {/* 04: City & Public Transit Preferences */}
      <section className="ledger-sheet p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="ledger-kicker">COMMUTE ENGINE</p>
            <h3 className="font-editorial text-lg font-semibold mt-0.5 flex items-center gap-2">
              <Compass className="w-4 h-4 text-[var(--accent-jade)]" /> City &amp; Public Transit Preference
            </h3>
          </div>
          <button
            type="button"
            onClick={handleDetectGPS}
            disabled={detecting}
            className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-inset)] px-3 py-1.5 text-xs font-bold cursor-pointer"
          >
            {detecting ? "Locating..." : "Detect City via GPS"}
          </button>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {CITIES.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setCity(c)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                city === c
                  ? "bg-[var(--text-primary)] text-[var(--bg-surface)] border-[var(--text-primary)]"
                  : "border-[var(--border-subtle)] bg-[var(--bg-inset)] text-[var(--text-secondary)]"
              }`}
            >
              {c}
            </button>
          ))}
        </div>

        <div className="grid sm:grid-cols-4 gap-2">
          {(
            [
              ["smart_tradeoff", "Smart Trade-Off", "Value time + rupees"],
              ["always_suggest", "Always Save Money", "Favor Metro & Bus"],
              ["metro_only", "Metro Only", "Skip bus fallback"],
              ["comfort_first", "Comfort First", "Prefer Auto / Cab"],
            ] as const
          ).map(([id, title, desc]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTransitPref(id)}
              className={`p-3 rounded-lg border text-left cursor-pointer ${
                transitPref === id
                  ? "border-[var(--accent-jade)] bg-[var(--accent-jade-soft)]"
                  : "border-[var(--border-subtle)] bg-[var(--bg-inset)]"
              }`}
            >
              <p className="text-xs font-bold">{title}</p>
              <p className="text-[11px] text-[var(--text-muted)] mt-0.5">{desc}</p>
            </button>
          ))}
        </div>
      </section>

      {/* 05: Segregated Preference Reset (Non-Destructive to Ledger Data) */}
      <section className="ledger-sheet p-5 border-l-[3px] border-l-[var(--accent-brass)] flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="ledger-kicker">PREFERENCE RESET (SAFE)</p>
          <h4 className="text-sm font-bold mt-0.5">Reset Preferences to Factory Defaults</h4>
          <p className="text-xs text-[var(--text-muted)] mt-0.5">
            Resets theme (Light), language (English India), persona, city (Bengaluru), transit preference &amp; Chillar defaults. Your expenses, goals, splits, and vault documents remain 100% intact.
          </p>
        </div>
        {!confirmReset ? (
          <button
            type="button"
            onClick={() => setConfirmReset(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] px-3.5 py-2 text-xs font-bold hover:bg-[var(--bg-inset)] cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Reset Preferences
          </button>
        ) : (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setConfirmReset(false)}
              className="rounded-lg border border-[var(--border-subtle)] px-3 py-1.5 text-xs font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleResetPreferences}
              className="rounded-lg bg-[var(--accent-vermilion)] text-white px-3.5 py-1.5 text-xs font-bold cursor-pointer"
            >
              Confirm Preference Reset
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
