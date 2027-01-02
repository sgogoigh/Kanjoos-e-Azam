"use client";

import { useEffect, useState } from "react";
import { api, API_BASE, setStoredToken } from "@/lib/api";
import { formatINR, getCurrentCoordinates, playBase64Audio } from "@/lib/platform";
import { useI18n } from "@/lib/i18n";
import { visibleLanguages } from "@/lib/languages";
import type { PersonaOption, SarvamLanguage, UserProfile } from "@/types/api";

interface Props {
  user: UserProfile | null;
  googleConfigured: boolean;
  onAuthenticated: (user: UserProfile) => void;
  onComplete: (user: UserProfile) => void;
  isModal?: boolean;
  onClose?: () => void;
}

const TRANSIT_PREFS = [
  { id: "smart_tradeoff", label: "Balance time and money", desc: "Suggest metro or bus when the saving is worth the extra time." },
  { id: "always_suggest", label: "Always save money", desc: "Suggest metro or bus whenever it costs less." },
  { id: "metro_only", label: "Metro only", desc: "Suggest rail metro routes and skip buses." },
  { id: "comfort_first", label: "Comfort first", desc: "Suggest metro only if it is faster or saves ₹150 or more." },
] as const;

const FALLBACK_LANGUAGES: SarvamLanguage[] = [
  { code: "hi-IN", name: "Hindi", native: "हिन्दी", tts: true, mayura: true, codemix_label: "Hinglish" },
  { code: "en-IN", name: "English", native: "English", tts: true, mayura: true, codemix_label: "Indian English" },
  { code: "ta-IN", name: "Tamil", native: "தமிழ்", tts: true, mayura: true, codemix_label: "Tanglish" },
  { code: "te-IN", name: "Telugu", native: "తెలుగు", tts: true, mayura: true, codemix_label: "Tenglish" },
  { code: "kn-IN", name: "Kannada", native: "ಕನ್ನಡ", tts: true, mayura: true, codemix_label: "Kanglish" },
  { code: "bn-IN", name: "Bengali", native: "বাংলা", tts: true, mayura: true, codemix_label: "Benglish" },
];

export default function AuthOnboardingModal({
  user,
  googleConfigured,
  onAuthenticated,
  onComplete,
  isModal = false,
  onClose,
}: Props) {
  const { t } = useI18n();
  const [step, setStep] = useState<number>(user ? 1 : 0);
  const [languages, setLanguages] = useState<SarvamLanguage[]>([]);
  const [personas, setPersonas] = useState<PersonaOption[]>([]);
  const [loading, setLoading] = useState(false);
  const [playingPersona, setPlayingPersona] = useState<string | null>(null);
  const [detectingCity, setDetectingCity] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Onboarding form state
  const [preferredLanguage, setPreferredLanguage] = useState(user?.preferred_language || "hi-IN");
  const [speechStyle, setSpeechStyle] = useState<"codemix" | "native">(user?.speech_style || "codemix");
  const [persona, setPersona] = useState<"strict_parent" | "witty_friend" | "calm_ca">(user?.persona || "witty_friend");
  const [monthlyIncome, setMonthlyIncome] = useState(user?.monthly_income || 50000);
  const [fixedBills, setFixedBills] = useState(user?.fixed_bills_total || 20000);
  const [savingsTarget, setSavingsTarget] = useState(user?.monthly_savings_target || 15000);
  const [goalTitle, setGoalTitle] = useState("Goa Friends Trip");
  const [goalTarget, setGoalTarget] = useState(15000);
  const [city, setCity] = useState(user?.city || "Bengaluru");
  const [preferPublicTransit, setPreferPublicTransit] = useState(user?.prefer_public_transit ?? true);
  const [transitPref, setTransitPref] = useState<"always_suggest" | "smart_tradeoff" | "metro_only" | "comfort_first">(
    user?.transit_preference || "smart_tradeoff"
  );
  const [maxExtraMins, setMaxExtraMins] = useState(user?.max_extra_transit_mins ?? 15);
  const [minSavings, setMinSavings] = useState(user?.min_transit_savings_inr ?? 60);

  useEffect(() => {
    api.languages().then((r) => setLanguages(r.languages)).catch(() => {});
    api.personas().then((r) => setPersonas(r.personas)).catch(() => {});
  }, []);

  const previewDailyLimit = Math.max(0, Math.round((monthlyIncome - fixedBills - savingsTarget) / 30));

  async function handleDemoSignIn() {
    setLoading(true);
    setError(null);
    try {
      const res = await api.demoSignIn("Aarav Sharma", "aarav@kanjoos.app", true);
      setStoredToken(res.access_token);
      onAuthenticated(res.user);
      setStep(1);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }

  function getPersonaSample(p: PersonaOption): string {
    return p.samples?.[preferredLanguage] || (preferredLanguage === "hi-IN" ? p.sample_hi : p.sample_en);
  }

  async function handlePlayPersonaPreview(p: PersonaOption) {
    setPlayingPersona(p.id);
    setError(null);
    try {
      const sampleText = getPersonaSample(p);
      const res = await api.tts(sampleText, preferredLanguage, p.id);
      await playBase64Audio(res.audio_base64, res.mime_type);
    } catch (e) {
      setError(`Could not play the sample. ${(e as Error).message}`);
    } finally {
      setPlayingPersona(null);
    }
  }

  async function handleDetectLocation() {
    setDetectingCity(true);
    setError(null);
    try {
      const coords = await getCurrentCoordinates();
      const det = await api.detectCity(coords.lat, coords.lng);
      setCity(det.city);
    } catch (e) {
      setError(`Location is unavailable (${(e as Error).message}). Pick your city below.`);
    } finally {
      setDetectingCity(false);
    }
  }

  async function handleFinishOnboarding() {
    setLoading(true);
    setError(null);
    try {
      const updated = await api.updateOnboarding({
        preferred_language: preferredLanguage,
        speech_style: speechStyle,
        persona,
        monthly_income: Number(monthlyIncome),
        fixed_bills_total: Number(fixedBills),
        monthly_savings_target: Number(savingsTarget),
        city,
        prefer_public_transit: preferPublicTransit,
        transit_preference: transitPref,
        max_extra_transit_mins: Number(maxExtraMins),
        min_transit_savings_inr: Number(minSavings),
        onboarding_completed: true,
        first_goal_title: goalTitle,
        first_goal_target: Number(goalTarget),
      });
      onComplete(updated);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }

  const wrapperClass = isModal ? "fixed inset-0 z-50 overflow-y-auto bg-paper center-screen" : "center-screen bg-paper";
  const stepTitles = [
    "Choose your language.",
    "Pick your coach voice.",
    "Set your daily limit and first goal.",
    "Tell us your city and how you travel.",
  ];

  return (
    <div className={wrapperClass}>
      <div className="sheet w-full max-w-2xl">
        <div className="sheet-head">
          <h1 className="wordmark" lang="en">
            Kanjoos-e-<b>Azam</b>
          </h1>
          {isModal && onClose && (
            <button type="button" onClick={onClose} className="quiet">
              Close
            </button>
          )}
        </div>

        <div className="sheet-body space-y-5">
          <p className="text-h2 text-ink-1">{t("tagline")}</p>

          <ol className="list-decimal pl-5 text-caption">
            {stepTitles.map((title, i) => (
              <li key={title} aria-current={step === i + 1 ? "step" : undefined} className={step === i + 1 ? "font-medium text-ink-1" : "text-ink-3"}>
                {title}
              </li>
            ))}
          </ol>

          {error && (
            <p className="notice err" role="alert">
              {error}
            </p>
          )}

          {step === 0 && (
            <div className="space-y-4">
              <p className="text-body text-ink-2">
                Say what you spent in your own language, split grocery bills, compare auto fares with the metro, and find
                cheaper dinners or 15-minute recipes.
              </p>

              <div className="flex flex-wrap items-center gap-4">
                <button type="button" onClick={handleDemoSignIn} disabled={loading} className="btn-primary">
                  {loading ? "Starting" : "Try the demo"}
                </button>
                <a
                  href={`${API_BASE}/api/auth/google/login?platform=web`}
                  onClick={(e) => {
                    if (!googleConfigured) {
                      e.preventDefault();
                      setError("Google sign-in is not set up yet. Use the demo instead.");
                    }
                  }}
                  className="quiet"
                >
                  Sign in with Google
                </a>
              </div>

              <p className="meta">The demo adds 14 sample transactions and a Goa savings goal so you can try everything.</p>
            </div>
          )}

          {step === 1 && (
            <div className="space-y-4">
              <h2 className="section-title">Choose your language</h2>

              <div className="grid max-h-60 grid-cols-2 gap-2 overflow-y-auto p-1 sm:grid-cols-3" role="group" aria-label="Language">
                {visibleLanguages(languages.length > 0 ? languages : FALLBACK_LANGUAGES).map((l) => (
                  <button
                    key={l.code}
                    type="button"
                    onClick={() => setPreferredLanguage(l.code)}
                    aria-pressed={preferredLanguage === l.code}
                    className={`min-h-11 cursor-pointer rounded-md border p-3 text-left ${
                      preferredLanguage === l.code ? "border-accent bg-accent-wash" : "border-rule bg-sheet"
                    }`}
                  >
                    <span className="block text-body text-ink-1" lang={l.code}>
                      {l.native}
                    </span>
                    <span className="block text-meta text-ink-3">
                      {l.name}
                      {l.tts ? ", with voice" : ""}
                    </span>
                  </button>
                ))}
              </div>

              <label className="check min-h-11">
                <input
                  type="checkbox"
                  checked={speechStyle === "codemix"}
                  onChange={() => setSpeechStyle(speechStyle === "codemix" ? "native" : "codemix")}
                />
                <span>Mix in English words, as in Hinglish or Tanglish.</span>
              </label>

              <div className="flex justify-end">
                <button type="button" onClick={() => setStep(2)} className="btn-primary">
                  Next: coach voice
                </button>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <h2 className="section-title">Pick your coach voice</h2>

              <ul className="space-y-3">
                {personas.map((p) => (
                  <li
                    key={p.id}
                    className={`rounded-md border p-4 ${persona === p.id ? "border-accent bg-accent-wash" : "border-rule"}`}
                  >
                    <label className="check min-h-11">
                      <input type="radio" name="persona" checked={persona === p.id} onChange={() => setPersona(p.id)} />
                      <span>
                        <span className="block text-body text-ink-1">{p.label}</span>
                        <span className="block">{p.tagline}</span>
                        <span className="mt-1 block text-ink-1" lang={preferredLanguage}>
                          &ldquo;{getPersonaSample(p)}&rdquo;
                        </span>
                      </span>
                    </label>
                    <button type="button" onClick={() => handlePlayPersonaPreview(p)} className="linkbtn min-h-11">
                      {playingPersona === p.id ? "Playing" : "Hear this voice"}
                    </button>
                  </li>
                ))}
              </ul>

              <div className="flex justify-between gap-3">
                <button type="button" onClick={() => setStep(1)} className="quiet">
                  Back
                </button>
                <button type="button" onClick={() => setStep(3)} className="btn-primary">
                  Next: daily limit
                </button>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4">
              <h2 className="section-title">Set your daily limit</h2>

              <div className="grid items-end gap-3 sm:grid-cols-3">
                <label className="field-label">
                  Monthly income or allowance, ₹
                  <input type="number" value={monthlyIncome} onChange={(e) => setMonthlyIncome(Number(e.target.value))} className="input num" />
                </label>
                <label className="field-label">
                  Fixed bills and rent, ₹
                  <input type="number" value={fixedBills} onChange={(e) => setFixedBills(Number(e.target.value))} className="input num" />
                </label>
                <label className="field-label">
                  Monthly savings goal, ₹
                  <input type="number" value={savingsTarget} onChange={(e) => setSavingsTarget(Number(e.target.value))} className="input num" />
                </label>
              </div>

              <div className="box" aria-live="polite">
                <p className="label">You can spend each day</p>
                <p className="figure">{formatINR(previewDailyLimit)}</p>
                <p className="meta">This updates as the month goes on.</p>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="field-label">
                  First savings goal
                  <input type="text" value={goalTitle} onChange={(e) => setGoalTitle(e.target.value)} className="input" />
                </label>
                <label className="field-label">
                  Target amount, ₹
                  <input type="number" value={goalTarget} onChange={(e) => setGoalTarget(Number(e.target.value))} className="input num" />
                </label>
              </div>

              <div className="flex justify-between gap-3">
                <button type="button" onClick={() => setStep(2)} className="quiet">
                  Back
                </button>
                <button type="button" onClick={() => setStep(4)} className="btn-primary">
                  Next: city and travel
                </button>
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="section-title">Your city and travel</h2>
                <button type="button" onClick={handleDetectLocation} disabled={detectingCity} className="quiet">
                  {detectingCity ? "Finding your city" : "Use my location"}
                </button>
              </div>

              <div className="seg" role="group" aria-label="City">
                {["Bengaluru", "Delhi NCR", "Mumbai", "Hyderabad", "Pune", "Chennai", "Kolkata", "Jaipur"].map((c) => (
                  <button key={c} type="button" onClick={() => setCity(c)} aria-pressed={city === c} className="min-h-11">
                    {c}
                  </button>
                ))}
              </div>

              <label className="check min-h-11">
                <input type="checkbox" checked={preferPublicTransit} onChange={() => setPreferPublicTransit(!preferPublicTransit)} />
                <span>Suggest the metro or bus when it saves money.</span>
              </label>

              <fieldset className="grid gap-2 sm:grid-cols-2">
                <legend className="label mb-1">How should we compare trips?</legend>
                {TRANSIT_PREFS.map((tp) => (
                  <label key={tp.id} className={`check rounded-md border p-3 ${transitPref === tp.id ? "border-accent bg-accent-wash" : "border-rule"}`}>
                    <input type="radio" name="transit" checked={transitPref === tp.id} onChange={() => setTransitPref(tp.id)} />
                    <span>
                      <span className="block text-ink-1">{tp.label}</span>
                      <span className="block text-meta text-ink-3">{tp.desc}</span>
                    </span>
                  </label>
                ))}
              </fieldset>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="field-label">
                  Extra minutes you accept: {maxExtraMins}
                  <input
                    type="range"
                    min={5}
                    max={40}
                    value={maxExtraMins}
                    onChange={(e) => setMaxExtraMins(Number(e.target.value))}
                    className="min-h-11 w-full accent-accent"
                  />
                </label>
                <label className="field-label">
                  Smallest saving worth switching: ₹{minSavings}
                  <input
                    type="range"
                    min={20}
                    max={200}
                    step={10}
                    value={minSavings}
                    onChange={(e) => setMinSavings(Number(e.target.value))}
                    className="min-h-11 w-full accent-accent"
                  />
                </label>
              </div>

              <div className="flex justify-between gap-3">
                <button type="button" onClick={() => setStep(3)} className="quiet">
                  Back
                </button>
                <button type="button" onClick={handleFinishOnboarding} disabled={loading} className="btn-primary">
                  {loading ? "Saving" : "Open my ledger"}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
