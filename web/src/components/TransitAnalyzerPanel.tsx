"use client";

import { useEffect, useState } from "react";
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
      setStatusMsg(`You are in ${det.city}. Public transport: ${det.has_metro ? det.metro_name : det.bus_name}.`);
      const me = await api.getMe();
      onUserUpdated(me);
    } catch (e) {
      setStatusMsg(`Location is unavailable (${(e as Error).message}). Pick a city below.`);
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
    setStatusMsg(`Added ${formatINR(res.claimed_inr)} to ${res.goal_jar.title}. You earned 30 XP.`);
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

  const saved = Number(result?.money_saved_inr || 0);

  const cheaperBy = autoOpt && transitOpt ? autoOpt.fare_inr - transitOpt.fare_inr : 0;
  const extraMins = Number(result?.extra_mins || 0);
  const timeNote = extraMins > 0 ? `${extraMins} min longer` : extraMins < 0 ? `${Math.abs(extraMins)} min faster` : "same time";

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="section-title">{t("transit_title")}</h3>
        <button type="button" onClick={detectCurrentCity} disabled={detecting} className="quiet">
          {detecting ? "Finding your city" : t("transit_detect_gps")}
        </button>
      </div>

      <section className="space-y-4">
        <div className="seg" role="group" aria-label="City">
          {["Bengaluru", "Delhi NCR", "Mumbai", "Hyderabad", "Pune", "Jaipur"].map((c) => (
            <button
              type="button"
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
              aria-pressed={city === c}
              className="min-h-11"
            >
              {c}
            </button>
          ))}
        </div>

        <div className="space-y-1">
          <p className="label">{t("transit_pref_label")}</p>
          <div className="seg" role="group" aria-label={t("transit_pref_label")}>
            {(
              [
                ["smart_tradeoff", "Balance time and money"],
                ["always_suggest", "Always save money"],
                ["metro_only", "Metro only"],
                ["comfort_first", "Comfort first"],
              ] as const
            ).map(([id, label]) => (
              <button
                type="button"
                key={id}
                onClick={() => updateTransitPref(id)}
                aria-pressed={user.transit_preference === id}
                className="min-h-11"
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid items-end gap-3 sm:grid-cols-[1fr_1fr_160px_auto]">
          <label className="field-label">
            From
            <input value={origin} onChange={(e) => setOrigin(e.target.value)} placeholder="For example, Indiranagar" className="input" />
          </label>
          <label className="field-label">
            To
            <input value={destination} onChange={(e) => setDestination(e.target.value)} placeholder="For example, Majestic" className="input" />
          </label>
          <label className="field-label">
            Auto or cab fare, ₹
            <input type="number" value={autoFare} onChange={(e) => setAutoFare(e.target.value)} placeholder="Optional" className="input num" />
          </label>
          <button type="button" onClick={() => runAnalysis(false)} disabled={loading} className="btn-primary">
            {loading ? "Comparing" : t("transit_compare")}
          </button>
        </div>

        {CITY_PRESETS[city] && (
          <div className="flex flex-wrap gap-x-5 gap-y-1">
            {CITY_PRESETS[city].map((p) => (
              <button
                type="button"
                key={`${p.origin}-${p.dest}`}
                onClick={() => {
                  setOrigin(p.origin);
                  setDestination(p.dest);
                  setAutoFare(String(p.autoFare));
                }}
                className="linkbtn min-h-11"
              >
                {p.origin} to {p.dest}, about ₹{p.autoFare}
              </button>
            ))}
          </div>
        )}

        {statusMsg && (
          <p role="status" className="notice">
            {statusMsg}
          </p>
        )}
      </section>

      {loading && !result && (
        <p role="status" className="empty-inline">
          Comparing fares.
        </p>
      )}

      {result && autoOpt && transitOpt && (
        <section className="sheet">
          <div className="sheet-head">
            <h3>{String(result.headline)}</h3>
            <span>{String(result.city)}</span>
          </div>

          <table className="ledger">
            <caption className="sr-only">Public transport compared with auto or cab</caption>
            <thead>
              <tr>
                <th scope="col">Way to travel</th>
                <th scope="col" className="amt">
                  Fare
                </th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>
                  <span className="what">{transitOpt.mode}</span>
                  <span className="note">
                    {String(result.transit_type) === "metro" ? "Metro rail" : "Public bus"}, about {transitOpt.duration_mins} min door to door,{" "}
                    {timeNote}
                  </span>
                  {transitOpt.lines_used && <span className="note">{transitOpt.lines_used.join(", then ")}</span>}
                  {transitOpt.boarding_station && (
                    <span className="note">
                      Board at {transitOpt.boarding_station}, get off at {transitOpt.alighting_station} ({transitOpt.stops_count} stops)
                      {transitOpt.interchanges && transitOpt.interchanges.length > 0 && `, change at ${transitOpt.interchanges[0].station}`}
                    </span>
                  )}
                  {transitOpt.note && <span className="note">{transitOpt.note}</span>}
                </td>
                <td className="amt">{formatINR(transitOpt.fare_inr)}</td>
              </tr>
              <tr>
                <td>
                  <span className="what">Auto or cab</span>
                  <span className="note">
                    About {autoOpt.duration_mins} min door to door, {String(result.road_distance_km)} km
                  </span>
                </td>
                <td className="amt">{formatINR(autoOpt.fare_inr)}</td>
              </tr>
            </tbody>
          </table>

          <div className="sheet-body space-y-3">
            {cheaperBy > 0 && <p className="saved num text-sub font-medium">Saves {formatINR(cheaperBy)}</p>}
            {Boolean(result.localized_advice) && (
              <p className="text-body text-ink-2" lang={user.preferred_language}>
                {String(result.localized_advice)}
              </p>
            )}
            <dl className="dl">
              <dt>Money saved</dt>
              <dd>{formatINR(saved)}</dd>
              <dt>Saved over 20 trips a month</dt>
              <dd>{formatINR(Number(result.monthly_commute_savings_20_trips || 0))}</dd>
            </dl>
            <div className="flex flex-wrap items-center gap-4">
              <button type="button" onClick={() => runAnalysis(true)} className="quiet">
                Hear the advice
              </button>
              {saved > 0 && (
                <button type="button" onClick={claimCommuteSaving} className="linkbtn min-h-11">
                  I took {transitOpt.mode}. Add {formatINR(saved)} to savings
                </button>
              )}
            </div>
          </div>
        </section>
      )}

      {leaks.length > 0 && (
        <section>
          <h3 className="section-title">Auto routes you pay for often</h3>
          <ul className="rows">
            {leaks.map((lk, i) => (
              <li key={i}>
                <span className="min-w-0">
                  <span className="block text-ink-1">
                    {String(lk.origin)} to {String(lk.destination)}
                  </span>
                  <span className="block text-ink-3">
                    Logged {String(lk.trips_logged)} times. Try {String(lk.recommended_mode)} 3 times a week.
                  </span>
                </span>
                <span className="saved">Saves {formatINR(Number(lk.projected_monthly_savings_3x_week))} a month</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
