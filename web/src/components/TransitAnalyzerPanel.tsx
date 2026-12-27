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
    api.habitLeaks().then((r) => setLeaks(r.leaks)).catch(() => {});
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

  return (
    <div className="space-y-6">
      <div className="ledger-rule-top py-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="ledger-kicker">EVERYDAY SAVINGS · 4-METRO DIJKSTRA &amp; PUBLIC TRANSIT</p>
          <h2 className="font-editorial text-2xl sm:text-3xl font-semibold mt-1">{t("transit_title")}</h2>
        </div>
        <button
          onClick={detectCurrentCity}
          disabled={detecting}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-jade-soft)] border border-[var(--accent-jade)]/30 text-[var(--accent-jade)] px-3 py-2 text-xs font-bold cursor-pointer"
        >
          <MapPin className="w-3.5 h-3.5" /> {detecting ? "..." : t("transit_detect_gps")}
        </button>
      </div>

      {/* Dynamic City + User Transit Preference Header */}
      <div className="ledger-sheet p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Train className="w-4 h-4 text-[var(--accent-jade)]" />
            <h3 className="font-editorial text-lg font-semibold">Route &amp; Trade-Off Calculator</h3>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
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
              className={`px-3 py-1 rounded-full text-xs font-bold border cursor-pointer ${
                city === c ? "bg-[#122620] text-white border-[#122620]" : "bg-[#FAF7F2] border-[#EAE2D6] text-[#6B655E]"
              }`}
            >
              {c}
              {["Bengaluru", "Delhi NCR", "Mumbai", "Hyderabad"].includes(c) ? " 🚇" : " 🚌"}
            </button>
          ))}
        </div>

        {/* User Public Transit Preference Toggle */}
        <div className="rounded-2xl bg-[#FAF7F2] border border-[#EAE2D6] p-3 flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-bold text-[#122620]">{t("transit_pref_label")}:</span>
          <div className="flex flex-wrap gap-1.5">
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
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                  user.transit_preference === id ? "bg-[#0F766E] text-white" : "bg-white border border-[#EAE2D6] text-[#6B655E]"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Route Inputs */}
        <div className="grid sm:grid-cols-4 gap-2.5">
          <input
            value={origin}
            onChange={(e) => setOrigin(e.target.value)}
            placeholder="Origin (e.g. Indiranagar)"
            className="rounded-2xl border border-[#EAE2D6] bg-[#FAF7F2] px-3.5 py-2.5 text-sm font-medium"
          />
          <input
            value={destination}
            onChange={(e) => setDestination(e.target.value)}
            placeholder="Destination (e.g. Majestic)"
            className="rounded-2xl border border-[#EAE2D6] bg-[#FAF7F2] px-3.5 py-2.5 text-sm font-medium"
          />
          <input
            type="number"
            value={autoFare}
            onChange={(e) => setAutoFare(e.target.value)}
            placeholder="Auto/Cab ₹ (optional)"
            className="rounded-2xl border border-[#EAE2D6] bg-[#FAF7F2] px-3.5 py-2.5 text-sm font-bold tabular-nums"
          />
          <button
            onClick={() => runAnalysis(false)}
            disabled={loading}
            className="rounded-2xl bg-[#122620] hover:bg-[#1b3a31] text-white px-4 py-2.5 text-sm font-extrabold cursor-pointer"
          >
            {loading ? "Analyzing..." : "Compare Trade-Off"}
          </button>
        </div>

        {/* Preset Routes */}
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
                className="text-[11px] px-2.5 py-1 rounded-full bg-[#FAF7F2] hover:bg-emerald-50 border border-[#EAE2D6] font-semibold cursor-pointer"
              >
                {p.origin} → {p.dest} (Auto ~₹{p.autoFare})
              </button>
            ))}
          </div>
        )}

        {statusMsg && <p className="text-xs font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2">{statusMsg}</p>}
      </div>

      {/* Trade-Off Comparison Cards */}
      {result && autoOpt && transitOpt && (
        <div className="space-y-4">
          <div
            className={`rounded-3xl p-5 border ${
              result.verdict === "transit_wins"
                ? "bg-[#122620] text-white border-[#122620]"
                : "bg-amber-50 text-[#1C1917] border-amber-200"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-extrabold uppercase tracking-wider text-amber-400">
                {result.verdict === "transit_wins" ? "🚇 Smart Savings Verdict" : "🛺 Honest Trade-Off Verdict"} · {String(result.city)}
              </span>
              <button
                onClick={() => runAnalysis(true)}
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs font-bold cursor-pointer ${
                  result.verdict === "transit_wins" ? "bg-white/15 hover:bg-white/25 text-white" : "bg-[#122620] text-white"
                }`}
              >
                <Volume2 className="w-3.5 h-3.5" /> Hear Voice Verdict
              </button>
            </div>
            <p className="text-lg font-extrabold mt-2">{String(result.headline)}</p>
            {Boolean(result.localized_advice) && (
              <p className="text-xs opacity-85 mt-1 italic">&ldquo;{String(result.localized_advice)}&rdquo;</p>
            )}
            <div className="flex flex-wrap items-center gap-3 mt-3 text-xs font-bold">
              <span>Money Saved: {formatINR(Number(result.money_saved_inr || 0))}</span>
              <span>·</span>
              <span>
                Time Delta:{" "}
                {Number(result.extra_mins) <= 0
                  ? `${Math.abs(Number(result.extra_mins))} mins FASTER`
                  : `+${Number(result.extra_mins)} extra mins`}
              </span>
              <span>·</span>
              <span>20 Trips/Mo Savings: {formatINR(Number(result.monthly_commute_savings_20_trips || 0))}</span>
            </div>
          </div>

          <div className="grid md:grid-cols-2 gap-4">
            {/* Auto / Cab Card */}
            <div className="rounded-3xl bg-white border border-[#EAE2D6] p-5 space-y-2">
              <div className="flex items-center gap-2 text-[#6B655E]">
                <Car className="w-5 h-5" />
                <span className="text-xs font-extrabold uppercase">Auto / Cab Option</span>
              </div>
              <p className="text-2xl font-extrabold tabular-nums">{formatINR(autoOpt.fare_inr)}</p>
              <p className="text-sm font-semibold text-[#6B655E]">
                ~{autoOpt.duration_mins} mins · {String(result.road_distance_km)} km door-to-door
              </p>
            </div>

            {/* Metro / Public Transit Card */}
            <div className="rounded-3xl bg-white border-2 border-[#0F766E] p-5 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-[#0F766E]">
                  <Train className="w-5 h-5" />
                  <span className="text-xs font-extrabold uppercase">{transitOpt.mode}</span>
                </div>
                <span className="text-xs font-extrabold bg-emerald-100 text-emerald-800 px-2.5 py-0.5 rounded-full">
                  {String(result.transit_type) === "metro" ? "Metro Rail" : "Public Bus"}
                </span>
              </div>
              <p className="text-2xl font-extrabold tabular-nums text-[#0F766E]">{formatINR(transitOpt.fare_inr)}</p>
              <p className="text-sm font-semibold text-[#6B655E]">~{transitOpt.duration_mins} mins door-to-door</p>

              {transitOpt.lines_used && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {transitOpt.lines_used.map((ln, idx) => (
                    <span key={ln} className="inline-flex items-center gap-1">
                      <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-[#122620] text-white">{ln}</span>
                      {idx < transitOpt.lines_used!.length - 1 && <ArrowRight className="w-3 h-3 text-[#6B655E]" />}
                    </span>
                  ))}
                </div>
              )}

              {transitOpt.boarding_station && (
                <p className="text-xs text-[#6B655E]">
                  Board <strong>{transitOpt.boarding_station}</strong> → Alight <strong>{transitOpt.alighting_station}</strong> (
                  {transitOpt.stops_count} stops)
                  {transitOpt.interchanges && transitOpt.interchanges.length > 0 && (
                    <> · Change at <strong>{transitOpt.interchanges[0].station}</strong></>
                  )}
                </p>
              )}
              {transitOpt.note && <p className="text-xs text-[#6B655E]">{transitOpt.note}</p>}

              {Number(result.money_saved_inr || 0) > 0 && (
                <button
                  onClick={claimCommuteSaving}
                  className="w-full rounded-2xl bg-[#EA580C] hover:bg-[#C2410C] text-white py-2.5 text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" /> I Took {transitOpt.mode} — Claim {formatINR(Number(result.money_saved_inr))}!
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Repeat Commute Leaks */}
      {leaks.length > 0 && (
        <div className="rounded-3xl bg-white border border-[#EAE2D6] p-5 space-y-2.5">
          <h4 className="text-sm font-extrabold">Repeat Expensive Auto Routes Detected</h4>
          <div className="space-y-2">
            {leaks.map((lk, i) => (
              <div key={i} className="rounded-2xl bg-[#FAF7F2] px-4 py-3 flex items-center justify-between text-xs">
                <div>
                  <p className="font-bold">
                    {String(lk.origin)} → {String(lk.destination)} ({String(lk.trips_logged)}x logged)
                  </p>
                  <p className="text-[#6B655E]">Switch 3x/week to {String(lk.recommended_mode)}</p>
                </div>
                <span className="font-extrabold text-[#0F766E] tabular-nums">
                  Save {formatINR(Number(lk.projected_monthly_savings_3x_week))}/mo
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
