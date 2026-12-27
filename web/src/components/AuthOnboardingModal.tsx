"use client";

import { useEffect, useState } from "react";
import { Globe, MapPin, Sparkles, Train, Volume2, Wallet, CheckCircle2, ArrowRight, ShieldCheck } from "lucide-react";
import { api, API_BASE, setStoredToken } from "@/lib/api";
import { formatINR, getCurrentCoordinates, playBase64Audio } from "@/lib/platform";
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
  { id: "smart_tradeoff", label: "Smart Trade-Off", desc: "Recommend Metro/Transit when savings beat your ₹/hr comfort value" },
  { id: "always_suggest", label: "Max Savings Mode", desc: "Always highlight Metro or City Bus whenever it saves money" },
  { id: "metro_only", label: "Metro Only", desc: "Suggest rail metro routes only (skip buses)" },
  { id: "comfort_first", label: "Comfort First", desc: "Suggest Metro only if it's faster or saves ₹150+" },
] as const;

export default function AuthOnboardingModal({
  user,
  googleConfigured,
  onAuthenticated,
  onComplete,
  isModal = false,
  onClose,
}: Props) {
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
      setError(`Voice preview error: ${(e as Error).message}`);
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
      setError(`Location unavailable (${(e as Error).message}). Pick your city manually below.`);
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

  const wrapperClass = isModal
    ? "fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
    : "min-h-screen bg-[#FAF7F2] flex items-center justify-center p-4";

  return (
    <div className={wrapperClass}>
      <div className="w-full max-w-2xl rounded-3xl bg-white border border-[#EAE2D6] shadow-xl overflow-hidden my-auto">
        {/* Header Banner */}
        <div className="bg-[#122620] text-white px-6 py-5 flex items-center justify-between">
          <div>
            <div className="flex items-center gap-2">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-amber-500/20 text-amber-400 font-extrabold text-lg">
                ₹
              </span>
              <h1 className="text-xl font-extrabold tracking-tight">Kanjoos-e-Azam</h1>
              <span className="text-[11px] uppercase tracking-wider bg-emerald-500/20 text-emerald-300 px-2 py-0.5 rounded-full font-semibold">
                100% Sarvam AI
              </span>
            </div>
            <p className="text-xs text-emerald-100/75 mt-1">
              Voice-first Indian money buddy · 22 Languages · Metro Trade-Offs · Zomato/Swiggy MCP
            </p>
          </div>
          {isModal && onClose && (
            <button onClick={onClose} className="text-sm text-emerald-200 hover:text-white px-3 py-1 rounded-lg bg-white/10">
              Close
            </button>
          )}
        </div>

        {/* Step Indicator */}
        {step > 0 && (
          <div className="flex items-center gap-1.5 px-6 pt-4">
            {[1, 2, 3, 4].map((s) => (
              <div
                key={s}
                className={`h-1.5 flex-1 rounded-full transition-all ${
                  step >= s ? "bg-[#0F766E]" : "bg-[#EAE2D6]"
                }`}
              />
            ))}
          </div>
        )}

        <div className="p-6 space-y-5">
          {error && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 text-rose-800 px-4 py-2.5 text-sm">
              {error}
            </div>
          )}

          {/* STEP 0: Sign-In */}
          {step === 0 && (
            <div className="space-y-6 text-center py-4">
              <div className="space-y-2">
                <h2 className="text-2xl font-extrabold text-[#122620]">Track every rupee in 5 seconds flat.</h2>
                <p className="text-sm text-[#6B655E] max-w-md mx-auto">
                  Speak your UPI spends in Hinglish or 22 regional languages, split Blinkit bills, beat auto fares with
                  Metro math, and swap ₹400 cravings for cheaper 4.3★ deals or 15-min recipes.
                </p>
              </div>

              <div className="grid sm:grid-cols-2 gap-3 max-w-lg mx-auto">
                <a
                  href={`${API_BASE}/api/auth/google/login?platform=web`}
                  onClick={(e) => {
                    if (!googleConfigured) {
                      e.preventDefault();
                      setError(
                        "Google OAuth credentials (GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET) aren't set in .env yet — use Instant Demo Sign-In right next to it!"
                      );
                    }
                  }}
                  className="flex items-center justify-center gap-2.5 rounded-2xl border-2 border-[#EAE2D6] bg-white hover:bg-[#FAF7F2] px-5 py-3.5 font-bold text-sm text-[#1C1917] transition"
                >
                  <ShieldCheck className="w-5 h-5 text-blue-600" />
                  Sign in with Google
                </a>

                <button
                  onClick={handleDemoSignIn}
                  disabled={loading}
                  className="flex items-center justify-center gap-2 rounded-2xl bg-[#EA580C] hover:bg-[#C2410C] text-white px-5 py-3.5 font-bold text-sm shadow-md shadow-orange-600/20 transition cursor-pointer disabled:opacity-60"
                >
                  <Sparkles className="w-4 h-4" />
                  {loading ? "Starting..." : "Instant Demo Sign-In"}
                </button>
              </div>

              <p className="text-xs text-[#6B655E]">
                Demo sign-in seeds 14 realistic Indian transactions (Blinkit, Zomato, Uber Auto, Udhaar splits & Goa Jar) so you can test every Sarvam model immediately.
              </p>
            </div>
          )}

          {/* STEP 1: 22 Indian Languages + Code-Mix */}
          {step === 1 && (
            <div className="space-y-4">
              <div className="flex items-center gap-2">
                <Globe className="w-5 h-5 text-[#0F766E]" />
                <h2 className="text-lg font-extrabold">Choose Your Language (22 Indian Languages + English)</h2>
              </div>
              <p className="text-sm text-[#6B655E]">
                Sarvam Saaras V4 hears all 22 scheduled Indian languages; Bulbul speaks naturally in 11+ core regional voices.
              </p>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-60 overflow-y-auto pr-1">
                {(languages.length > 0
                  ? languages
                  : [
                      { code: "hi-IN", name: "Hindi", native: "हिन्दी", tts: true, mayura: true, codemix_label: "Hinglish" },
                      { code: "en-IN", name: "English", native: "English", tts: true, mayura: true, codemix_label: "Indian English" },
                      { code: "ta-IN", name: "Tamil", native: "தமிழ்", tts: true, mayura: true, codemix_label: "Tanglish" },
                      { code: "te-IN", name: "Telugu", native: "తెలుగు", tts: true, mayura: true, codemix_label: "Tenglish" },
                      { code: "kn-IN", name: "Kannada", native: "ಕನ್ನಡ", tts: true, mayura: true, codemix_label: "Kanglish" },
                      { code: "bn-IN", name: "Bengali", native: "বাংলা", tts: true, mayura: true, codemix_label: "Benglish" },
                    ]
                ).map((l) => (
                  <button
                    key={l.code}
                    type="button"
                    onClick={() => setPreferredLanguage(l.code)}
                    className={`rounded-2xl border p-3 text-left transition cursor-pointer ${
                      preferredLanguage === l.code
                        ? "border-[#0F766E] bg-emerald-50/70 ring-2 ring-[#0F766E]/20"
                        : "border-[#EAE2D6] hover:border-[#0F766E]/50"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-sm">{l.native}</span>
                      {l.tts && (
                        <span className="text-[10px] font-semibold bg-emerald-100 text-emerald-800 px-1.5 py-0.5 rounded-full">
                          Voice
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[#6B655E] mt-0.5">{l.name}</p>
                  </button>
                ))}
              </div>

              <div className="rounded-2xl bg-[#FAF7F2] border border-[#EAE2D6] p-3.5 flex items-center justify-between">
                <div>
                  <p className="text-sm font-bold">Natural Code-Mix Mode (Hinglish / Tanglish / Benglish)</p>
                  <p className="text-xs text-[#6B655E]">Speak naturally mixing English apps like Blinkit, Zomato & Auto</p>
                </div>
                <button
                  type="button"
                  onClick={() => setSpeechStyle(speechStyle === "codemix" ? "native" : "codemix")}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition cursor-pointer ${
                    speechStyle === "codemix" ? "bg-[#0F766E] text-white" : "bg-white border border-[#EAE2D6] text-[#1C1917]"
                  }`}
                >
                  {speechStyle === "codemix" ? "Code-Mix ON" : "Pure Regional"}
                </button>
              </div>

              <div className="flex justify-end">
                <button
                  onClick={() => setStep(2)}
                  className="inline-flex items-center gap-2 rounded-2xl bg-[#122620] text-white px-5 py-2.5 text-sm font-bold cursor-pointer hover:bg-[#1b3a31]"
                >
                  Pick Voice Coach <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* STEP 2: Coach Voice Persona + Live Bulbul Audio Preview */}
          {step === 2 && (
            <div className="space-y-4">
              <div className="flex items-center gap-2">
                <Volume2 className="w-5 h-5 text-[#EA580C]" />
                <h2 className="text-lg font-extrabold">Pick Your Kanjoos Coach Persona</h2>
              </div>
              <p className="text-sm text-[#6B655E]">
                Tap <strong>Hear Voice</strong> to preview live Sarvam Bulbul TTS in your chosen language!
              </p>

              <div className="space-y-3">
                {personas.map((p) => (
                  <div
                    key={p.id}
                    onClick={() => setPersona(p.id)}
                    className={`rounded-2xl border p-4 cursor-pointer transition ${
                      persona === p.id
                        ? "border-[#EA580C] bg-orange-50/50 ring-2 ring-orange-500/20"
                        : "border-[#EAE2D6] hover:border-orange-300"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="font-bold text-sm">{p.label}</p>
                        <p className="text-xs text-[#6B655E] mt-0.5">{p.tagline}</p>
                        <p className="text-xs italic text-[#122620] mt-2 bg-white/80 rounded-lg px-2.5 py-1.5 border border-[#EAE2D6]">
                          &ldquo;{getPersonaSample(p)}&rdquo;
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handlePlayPersonaPreview(p);
                        }}
                        className="shrink-0 inline-flex items-center gap-1.5 rounded-xl bg-[#122620] text-white px-3 py-2 text-xs font-bold hover:bg-[#1d3b32] cursor-pointer"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                        {playingPersona === p.id ? "Playing..." : "Hear Voice"}
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex justify-between">
                <button onClick={() => setStep(1)} className="text-sm font-semibold text-[#6B655E] cursor-pointer">
                  Back
                </button>
                <button
                  onClick={() => setStep(3)}
                  className="inline-flex items-center gap-2 rounded-2xl bg-[#122620] text-white px-5 py-2.5 text-sm font-bold cursor-pointer"
                >
                  Set Daily Budget <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* STEP 3: Daily Safe-to-Spend & First Goal Jar */}
          {step === 3 && (
            <div className="space-y-4">
              <div className="flex items-center gap-2">
                <Wallet className="w-5 h-5 text-[#0F766E]" />
                <h2 className="text-lg font-extrabold">Set Your Daily Safe-to-Spend Goal</h2>
              </div>

              <div className="grid sm:grid-cols-3 gap-3">
                <label className="block">
                  <span className="text-xs font-semibold text-[#6B655E]">Monthly Income / Allowance (₹)</span>
                  <input
                    type="number"
                    value={monthlyIncome}
                    onChange={(e) => setMonthlyIncome(Number(e.target.value))}
                    className="mt-1 w-full rounded-xl border border-[#EAE2D6] px-3 py-2 text-sm font-bold tabular-nums"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-semibold text-[#6B655E]">Fixed Bills & Rent (₹)</span>
                  <input
                    type="number"
                    value={fixedBills}
                    onChange={(e) => setFixedBills(Number(e.target.value))}
                    className="mt-1 w-full rounded-xl border border-[#EAE2D6] px-3 py-2 text-sm font-bold tabular-nums"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-semibold text-[#6B655E]">Monthly Savings Goal (₹)</span>
                  <input
                    type="number"
                    value={savingsTarget}
                    onChange={(e) => setSavingsTarget(Number(e.target.value))}
                    className="mt-1 w-full rounded-xl border border-[#EAE2D6] px-3 py-2 text-sm font-bold tabular-nums"
                  />
                </label>
              </div>

              <div className="rounded-2xl bg-[#122620] text-white p-4 flex items-center justify-between">
                <div>
                  <p className="text-xs uppercase tracking-wider text-emerald-300 font-semibold">Computed Daily Safe-to-Spend</p>
                  <p className="text-2xl font-extrabold tabular-nums mt-0.5">{formatINR(previewDailyLimit)} / day</p>
                </div>
                <span className="text-xs text-emerald-100/80 max-w-[200px] text-right">
                  Auto-recalibrates dynamically as the month progresses!
                </span>
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <label className="block">
                  <span className="text-xs font-semibold text-[#6B655E]">First Savings Goal Jar</span>
                  <input
                    type="text"
                    value={goalTitle}
                    onChange={(e) => setGoalTitle(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[#EAE2D6] px-3 py-2 text-sm font-semibold"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-semibold text-[#6B655E]">Target Amount (₹)</span>
                  <input
                    type="number"
                    value={goalTarget}
                    onChange={(e) => setGoalTarget(Number(e.target.value))}
                    className="mt-1 w-full rounded-xl border border-[#EAE2D6] px-3 py-2 text-sm font-bold tabular-nums"
                  />
                </label>
              </div>

              <div className="flex justify-between">
                <button onClick={() => setStep(2)} className="text-sm font-semibold text-[#6B655E] cursor-pointer">
                  Back
                </button>
                <button
                  onClick={() => setStep(4)}
                  className="inline-flex items-center gap-2 rounded-2xl bg-[#122620] text-white px-5 py-2.5 text-sm font-bold cursor-pointer"
                >
                  City & Metro Setup <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* STEP 4: Dynamic City + Metro / Public Transit Preference */}
          {step === 4 && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Train className="w-5 h-5 text-[#0F766E]" />
                  <h2 className="text-lg font-extrabold">Your City & Public Transit Preference</h2>
                </div>
                <button
                  type="button"
                  onClick={handleDetectLocation}
                  disabled={detectingCity}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 px-3 py-1.5 text-xs font-bold hover:bg-emerald-100 cursor-pointer"
                >
                  <MapPin className="w-3.5 h-3.5" />
                  {detectingCity ? "Detecting..." : "Detect My City (GPS)"}
                </button>
              </div>

              <div className="flex flex-wrap gap-2">
                {["Bengaluru", "Delhi NCR", "Mumbai", "Hyderabad", "Pune", "Chennai", "Kolkata", "Jaipur"].map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setCity(c)}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-bold border transition cursor-pointer ${
                      city === c
                        ? "bg-[#122620] text-white border-[#122620]"
                        : "bg-white text-[#1C1917] border-[#EAE2D6] hover:border-[#0F766E]"
                    }`}
                  >
                    {c}
                    {["Bengaluru", "Delhi NCR", "Mumbai", "Hyderabad"].includes(c) ? " 🚇" : ""}
                  </button>
                ))}
              </div>

              <div className="rounded-2xl bg-[#FAF7F2] border border-[#EAE2D6] p-3.5 flex items-center justify-between">
                <div>
                  <p className="text-sm font-bold">Prefer Metro / Public Transport to save money?</p>
                  <p className="text-xs text-[#6B655E]">
                    Dynamically checks Metro or City Bus alternatives whenever you log or query a trip
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setPreferPublicTransit(!preferPublicTransit)}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-bold cursor-pointer ${
                    preferPublicTransit ? "bg-[#0F766E] text-white" : "bg-white border border-[#EAE2D6]"
                  }`}
                >
                  {preferPublicTransit ? "YES — Save Money" : "OFF"}
                </button>
              </div>

              <div className="grid sm:grid-cols-2 gap-2">
                {TRANSIT_PREFS.map((tp) => (
                  <button
                    key={tp.id}
                    type="button"
                    onClick={() => setTransitPref(tp.id)}
                    className={`rounded-2xl border p-3 text-left transition cursor-pointer ${
                      transitPref === tp.id
                        ? "border-[#0F766E] bg-emerald-50/70"
                        : "border-[#EAE2D6] hover:border-[#0F766E]/40"
                    }`}
                  >
                    <p className="text-xs font-extrabold">{tp.label}</p>
                    <p className="text-[11px] text-[#6B655E] mt-0.5">{tp.desc}</p>
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="text-xs font-semibold text-[#6B655E]">Max extra mins okay: {maxExtraMins} min</span>
                  <input
                    type="range"
                    min={5}
                    max={40}
                    value={maxExtraMins}
                    onChange={(e) => setMaxExtraMins(Number(e.target.value))}
                    className="w-full accent-[#0F766E]"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-semibold text-[#6B655E]">Min savings worth switching: ₹{minSavings}</span>
                  <input
                    type="range"
                    min={20}
                    max={200}
                    step={10}
                    value={minSavings}
                    onChange={(e) => setMinSavings(Number(e.target.value))}
                    className="w-full accent-[#0F766E]"
                  />
                </label>
              </div>

              <div className="flex justify-between pt-2">
                <button onClick={() => setStep(3)} className="text-sm font-semibold text-[#6B655E] cursor-pointer">
                  Back
                </button>
                <button
                  onClick={handleFinishOnboarding}
                  disabled={loading}
                  className="inline-flex items-center gap-2 rounded-2xl bg-[#EA580C] hover:bg-[#C2410C] text-white px-6 py-2.5 text-sm font-extrabold shadow-md cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  {loading ? "Saving..." : "Launch Kanjoos-e-Azam"}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
