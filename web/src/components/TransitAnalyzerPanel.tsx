"use client";

import { useEffect, useState } from "react";
import { ArrowRight, Car, MapPin, Sparkles, Train, Volume2 } from "lucide-react";
import { api } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { formatINR, getCurrentCoordinates, playBase64Audio } from "@/lib/platform";
import type { UserProfile } from "@/types/api";

interface Props {
  user: UserProfile;
  onUserUpdated: (u: UserProfile) => void;
  onClaimed: () => void;
}

const CITY_PRESETS: Record<string, Array<{ origin: string; dest: string; autoFare: number }>> = {
  Bengaluru: [
    { origin: "Indiranagar", dest: "Majestic", autoFare: 210 },
    { origin: "Koramangala", dest: "Whitefield", autoFare: 340 },
    { origin: "Jayanagar", dest: "MG Road", autoFare: 165 },
  ],
  "Delhi NCR": [
    { origin: "Hauz Khas", dest: "Rajiv Chowk", autoFare: 190 },
    { origin: "Hauz Khas", dest: "Botanical Garden", autoFare: 320 },
    { origin: "Karol Bagh", dest: "Noida Electronic City", autoFare: 380 },
  ],
  Mumbai: [
    { origin: "Andheri", dest: "BKC", autoFare: 250 },
    { origin: "Versova", dest: "Ghatkopar", autoFare: 290 },
    { origin: "Dadar Metro", dest: "CSMT", autoFare: 195 },
  ],
  Hyderabad: [
    { origin: "HITEC City", dest: "LB Nagar", autoFare: 360 },
    { origin: "Raidurg", dest: "Ameerpet", autoFare: 230 },
    { origin: "Miyapur", dest: "MGBS", autoFare: 310 },
  ],
  Pune: [{ origin: "Koregaon Park", dest: "Hinjewadi", autoFare: 280 }],
};

export default function TransitAnalyzerPanel({ user, onUserUpdated, onClaimed }: Props) {
  const { t } = useI18n();
  const [city, setCity] = useState(user.city || "Bengaluru");
  const [origin, setOrigin] = useState(CITY_PRESETS[user.city]?.[0]?.origin || "Indiranagar");
  const [destination, setDestination] = useState(CITY_PRESETS[user.city]?.[0]?.dest || "Majestic");
  const [autoFare, setAutoFare] = useState<string>(String(CITY_PRESETS[user.city]?.[0]?.autoFare || 210));
  const [result, setResult] = useState<Record<string, unknown> | null>(null);
  const [leaks, setLeaks] = useState<Array<Record<string, unknown>>>([]);
  const [loading, setLoading] = useState(false);
  const [detecting, setDetecting] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    api.habitLeaks().then((r) => setLeaks(r.leaks)).catch(() => { });
  }, []);

  async function detectCurrentCity() {
    setDetecting(true);
    setStatusMsg(null);
    try {
      const coords = await getCurrentCoordinates();
      const det = await api.detectCity(coords.lat, coords.lng);
      setCity(det.city);
      const preset = CITY_PRESETS[det.city]?.[0];
      if (preset) {
        setOrigin(preset.origin);
        setDestination(preset.dest);
        setAutoFare(String(preset.autoFare));
      }
      setStatusMsg(`Detected ${det.city} via GPS (${det.has_metro ? det.metro_name : det.bus_name}).`);
      const me = await api.getMe();
      onUserUpdated(me);
    } catch (e) {
      setStatusMsg(`GPS unavailable (${(e as Error).message}). Pick any city chip below!`);
    } finally {
      setDetecting(false);
    }
  }

  async function updateTransitPref(pref: UserProfile["transit_preference"]) {
    const updated = await api.updateOnboarding({
      prefer_public_transit: pref !== "comfort_first",
      transit_preference: pref,
    });
    onUserUpdated(updated);
    if (result) {
      await runAnalysis(false);
    }
  }

  async function runAnalysis(withVoice = false) {
    if (!origin.trim() || !destination.trim()) return;
    setLoading(true);
    setStatusMsg(null);
    try {
      const res = await api.analyzeRoute({
        origin: origin.trim(),
        destination: destination.trim(),
        city: city || undefined,
        actual_auto_fare: autoFare ? Number(autoFare) : undefined,
        generate_voice_advice: withVoice,
      });
      setResult(res);
      if (withVoice && res.audio) {
        const audio = res.audio as { audio_base64: string; mime_type: string };
        await playBase64Audio(audio.audio_base64, audio.mime_type);
      }
    } finally {
      setLoading(false);
    }
  }

  async function claimCommuteSaving() {
    const saved = Number(result?.money_saved_inr || 0);
    if (saved <= 0) return;
    const transitOpt = result?.transit_option as { mode?: string } | undefined;
    const res = await api.claimSavings(saved, `Took ${transitOpt?.mode || "Metro"} (${origin} -> ${destination})`);
    setStatusMsg(`🎉 Claimed ${formatINR(res.claimed_inr)} into ${res.goal_jar.title}! (+30 Kanjoos XP)`);
    onClaimed();
  }

  const autoOpt = result?.auto_option as { fare_inr: number; duration_mins: number } | undefined;
  const transitOpt = result?.transit_option as
    | {
      mode: string;
      lines_used?: string[];
      boarding_station?: string;
      alighting_station?: string;
      stops_count?: number;
      interchanges?: Array<{ station: string; from_line: string; to_line: string }>;
      first_mile?: { mode: string; mins: number; fare_inr: number };
      last_mile?: { mode: string; mins: number; fare_inr: number };
      fare_inr: number;
      duration_mins: number;
      note?: string;
    }
    | undefined;

  const transitWins = result?.verdict === "transit_wins";
  const saved = Number(result?.money_saved_inr || 0);

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="ledger-kicker">Everyday savings · metro graph &amp; public transit</p>
          <h2 className="font-editorial font-light text-[30px] sm:text-[36px] leading-tight tracking-[-0.02em] mt-1.5">{t("transit_title")}</h2>
        </div>
        <button onClick={detectCurrentCity} disabled={detecting} className="btn btn-ghost">
          <MapPin className="w-4 h-4 text-verm-ink" /> {detecting ? "Detecting…" : t("transit_detect_gps")}
        </button>
      </header>

      {/* City, preference and route inputs */}
      <section className="ledger-sheet px-[22px] py-5 space-y-4">
        <div className="flex items-center gap-2">
          <Train className="w-[18px] h-[18px] text-jade-ink" strokeWidth={1.6} />
          <h3 className="font-editorial text-xl">Route &amp; trade-off calculator</h3>
        </div>

        <div className="flex flex-wrap gap-1.5" role="group" aria-label="City">
          {["Bengaluru", "Delhi NCR", "Mumbai", "Hyderabad", "Pune", "Jaipur"].map((c) => (
            <button
              key={c}
              onClick={() => {
                setCity(c);
                const first = CITY_PRESETS[c]?.[0];
                if (first) {
                  setOrigin(first.origin);
                  setDestination(first.dest);
                  setAutoFare(String(first.autoFare));
                }
              }}
              data-active={city === c}
              aria-pressed={city === c}
              className="chip"
            >
              {c}
              {["Bengaluru", "Delhi NCR", "Mumbai", "Hyderabad"].includes(c) ? " 🚇" : " 🚌"}
            </button>
          ))}
        </div>

        <div className="ledger-well p-3 flex flex-wrap items-center justify-between gap-2">
          <span className="text-[13px] text-ink-2">{t("transit_pref_label")}</span>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label={t("transit_pref_label")}>
            {(
              [
                ["smart_tradeoff", "Smart Trade-Off"],
                ["always_suggest", "Always Save Money"],
                ["metro_only", "Metro Only"],
                ["comfort_first", "Comfort First"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                onClick={() => updateTransitPref(id)}
                aria-pressed={user.transit_preference === id}
                className={`chip ${user.transit_preference === id ? "bg-jade-soft text-jade-ink border-jade/40" : ""}`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid sm:grid-cols-[1fr_1fr_160px_auto] gap-2.5">
          <label className="block">
            <span className="ledger-kicker">From</span>
            <input value={origin} onChange={(e) => setOrigin(e.target.value)} placeholder="Origin (e.g. Indiranagar)" className="mt-1 w-full ledger-input px-3.5 py-2.5 text-sm" />
          </label>
          <label className="block">
            <span className="ledger-kicker">To</span>
            <input value={destination} onChange={(e) => setDestination(e.target.value)} placeholder="Destination (e.g. Majestic)" className="mt-1 w-full ledger-input px-3.5 py-2.5 text-sm" />
          </label>
          <label className="block">
            <span className="ledger-kicker">Auto / cab ₹</span>
            <input type="number" value={autoFare} onChange={(e) => setAutoFare(e.target.value)} placeholder="optional" className="mt-1 w-full ledger-input px-3.5 py-2.5 text-sm font-mono-num" />
          </label>
          <button onClick={() => runAnalysis(false)} disabled={loading} className="btn btn-ink self-end h-[46px] rounded-xl px-5">
            {loading ? "Analyzing…" : t("transit_compare")}
          </button>
        </div>

        {CITY_PRESETS[city] && (
          <div className="flex flex-wrap gap-1.5">
            {CITY_PRESETS[city].map((p) => (
              <button
                key={`${p.origin}-${p.dest}`}
                onClick={() => {
                  setOrigin(p.origin);
                  setDestination(p.dest);
                  setAutoFare(String(p.autoFare));
                }}
                className="chip text-xs"
              >
                {p.origin} → {p.dest} <span className="font-mono-num text-ink-3">~₹{p.autoFare}</span>
              </button>
            ))}
          </div>
        )}

        {statusMsg && (
          <p role="status" className="notice notice-ok">
            {statusMsg}
          </p>
        )}
      </section>

      {loading && !result && (
        <div className="grid md:grid-cols-2 gap-4" aria-busy="true">
          <div className="skeleton h-44 rounded-[18px]" />
          <div className="skeleton h-44 rounded-[18px]" />
        </div>
      )}

      {/* Verdict + side-by-side comparison */}
      {result && autoOpt && transitOpt && (
        <div className="space-y-4">
          <section className={transitWins ? "dusk-hero px-6 py-5" : "ledger-sheet border-l-4 border-l-brass px-6 py-5"}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className={transitWins ? "hero-kicker" : "ledger-kicker"}>
                {transitWins ? "🚇 Smart savings verdict" : "🛺 Honest trade-off verdict"} · {String(result.city)}
              </span>
              <button onClick={() => runAnalysis(true)} className={`btn h-9 ${transitWins ? "glass-soft text-hero-ink" : "btn-ghost"}`}>
                <Volume2 className="w-4 h-4" /> Hear voice verdict
              </button>
            </div>
            <p className="font-editorial font-light text-[26px] leading-snug mt-2">{String(result.headline)}</p>
            {Boolean(result.localized_advice) && (
              <p className={`indic-display text-sm italic mt-1 ${transitWins ? "text-hero-ink-2" : "text-ink-2"}`} lang={user.preferred_language}>
                &ldquo;{String(result.localized_advice)}&rdquo;
              </p>
            )}
            <dl className={`grid grid-cols-3 gap-3 mt-4 max-w-xl ${transitWins ? "text-hero-ink-2" : "text-ink-2"}`}>
              <div>
                <dt className="text-xs">Money saved</dt>
                <dd className={`font-mono-num text-lg ${transitWins ? "text-hero-ink" : "text-ink"}`}>{formatINR(saved)}</dd>
              </div>
              <div>
                <dt className="text-xs">Time delta</dt>
                <dd className={`font-mono-num text-lg ${transitWins ? "text-hero-ink" : "text-ink"}`}>
                  {Number(result.extra_mins) <= 0 ? `−${Math.abs(Number(result.extra_mins))} min` : `+${Number(result.extra_mins)} min`}
                </dd>
              </div>
              <div>
                <dt className="text-xs">20 trips / month</dt>
                <dd className={`font-mono-num text-lg ${transitWins ? "text-hero-ink" : "text-ink"}`}>
                  {formatINR(Number(result.monthly_commute_savings_20_trips || 0))}
                </dd>
              </div>
            </dl>
          </section>

          <div className="grid md:grid-cols-2 gap-4">
            {/* Auto / cab */}
            <article className="ledger-sheet px-[22px] py-5 space-y-2">
              <div className="flex items-center gap-2 text-ink-3">
                <Car className="w-5 h-5" strokeWidth={1.6} />
                <span className="ledger-kicker">Auto / cab</span>
              </div>
              <p className="font-mono-num text-[32px] leading-tight">{formatINR(autoOpt.fare_inr)}</p>
              <p className="text-[13px] text-ink-2">
                <span className="font-mono-num">~{autoOpt.duration_mins} min</span> · <span className="font-mono-num">{String(result.road_distance_km)} km</span> door-to-door
              </p>
            </article>

            {/* Metro / public transit with "cheaper" ribbon */}
            <article className="ledger-sheet relative overflow-hidden px-[22px] py-5 space-y-3 border-jade/50 shadow-[0_0_0_1px_var(--jade)_inset]">
              {transitOpt.fare_inr < autoOpt.fare_inr && (
                <span className="absolute top-3.5 -right-9 rotate-45 w-36 text-center bg-jade-ink text-on-accent font-mono-num text-xs py-1 tracking-[0.08em]">
                  CHEAPER
                </span>
              )}
              <div className="flex items-center gap-2 text-jade-ink pr-10">
                <Train className="w-5 h-5" strokeWidth={1.6} />
                <span className="ledger-kicker text-jade-ink">{transitOpt.mode}</span>
                <span className="tag tag-need">{String(result.transit_type) === "metro" ? "Metro rail" : "Public bus"}</span>
              </div>
              <p className="font-mono-num text-[32px] leading-tight text-jade-ink">{formatINR(transitOpt.fare_inr)}</p>
              <p className="text-[13px] text-ink-2">
                <span className="font-mono-num">~{transitOpt.duration_mins} min</span> door-to-door
                {transitOpt.fare_inr < autoOpt.fare_inr && (
                  <span className="save-chip ml-2">save {formatINR(autoOpt.fare_inr - transitOpt.fare_inr)}</span>
                )}
              </p>

              {transitOpt.lines_used && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {transitOpt.lines_used.map((ln, idx) => (
                    <span key={ln} className="inline-flex items-center gap-1">
                      <span className="text-xs px-2.5 py-0.5 rounded-full bg-ink text-parch">{ln}</span>
                      {idx < transitOpt.lines_used!.length - 1 && <ArrowRight className="w-3 h-3 text-ink-3" />}
                    </span>
                  ))}
                </div>
              )}

              {transitOpt.boarding_station && (
                <p className="text-[13px] text-ink-2">
                  Board <b className="text-ink">{transitOpt.boarding_station}</b> → alight <b className="text-ink">{transitOpt.alighting_station}</b>{" "}
                  <span className="font-mono-num">({transitOpt.stops_count} stops)</span>
                  {transitOpt.interchanges && transitOpt.interchanges.length > 0 && (
                    <>
                      {" "}
                      · change at <b className="text-ink">{transitOpt.interchanges[0].station}</b>
                    </>
                  )}
                </p>
              )}
              {transitOpt.note && <p className="text-[13px] text-ink-3">{transitOpt.note}</p>}

              {saved > 0 && (
                <button onClick={claimCommuteSaving} className="btn btn-jade w-full h-11 rounded-xl">
                  <Sparkles className="w-4 h-4" /> I took {transitOpt.mode}: claim <span className="font-mono-num">{formatINR(saved)}</span>
                </button>
              )}
            </article>
          </div>
        </div>
      )}

      {/* Repeat commute leaks */}
      {leaks.length > 0 && (
        <section className="ledger-sheet px-[22px] py-5">
          <h3 className="font-editorial text-xl">Repeat expensive auto routes</h3>
          <ul className="mt-2">
            {leaks.map((lk, i) => (
              <li key={i} className="py-3 flex items-center justify-between gap-3 border-b border-dashed border-line last:border-b-0">
                <div className="min-w-0">
                  <p className="text-sm font-medium">
                    {String(lk.origin)} → {String(lk.destination)}{" "}
                    <span className="font-mono-num text-xs text-ink-3">{String(lk.trips_logged)}× logged</span>
                  </p>
                  <p className="text-[13px] text-ink-3">Switch 3× a week to {String(lk.recommended_mode)}</p>
                </div>
                <span className="save-chip">save {formatINR(Number(lk.projected_monthly_savings_3x_week))}/mo</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
