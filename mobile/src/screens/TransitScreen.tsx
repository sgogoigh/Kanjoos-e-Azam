import React, { useState } from "react";
import { Alert } from "react-native";
import * as Haptics from "expo-haptics";
import * as Location from "expo-location";
import LedgerRow from "../components/LedgerRow";
import { Button, Chips, Field, Heading, Link, Page, Sheet, Txt } from "../components/ui";
import { mobileApi } from "../lib/api";
import { playBase64AudioNative } from "../lib/audio";
import { formatINR, TRANSIT_PREFS } from "../lib/format";
import { useI18n } from "../lib/i18n";
import type { UserProfile } from "../types/api";

interface Props {
  user: UserProfile;
  onUserUpdated: (u: UserProfile) => void;
  onClaimed: () => Promise<void>;
}

const PRESETS: Record<string, { origin: string; dest: string; auto: string }> = {
  Bengaluru: { origin: "Indiranagar", dest: "Majestic", auto: "210" },
  "Delhi NCR": { origin: "Hauz Khas", dest: "Rajiv Chowk", auto: "190" },
  Mumbai: { origin: "Andheri", dest: "BKC", auto: "250" },
  Hyderabad: { origin: "HITEC City", dest: "LB Nagar", auto: "360" },
  Pune: { origin: "Koregaon Park", dest: "Hinjewadi", auto: "280" },
};

export default function TransitScreen({ user, onUserUpdated, onClaimed }: Props) {
  const { t } = useI18n();
  const [city, setCity] = useState(user.city || "Bengaluru");
  const [origin, setOrigin] = useState(PRESETS[user.city]?.origin || "Indiranagar");
  const [dest, setDest] = useState(PRESETS[user.city]?.dest || "Majestic");
  const [autoFare, setAutoFare] = useState(PRESETS[user.city]?.auto || "210");
  const [result, setResult] = useState<Record<string, unknown> | null>(null);
  const [loading, setLoading] = useState(false);

  async function detectGPS() {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== "granted") {
      Alert.alert("Location", "Enable location to auto-detect your current city.");
      return;
    }
    const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
    const det = await mobileApi.detectCity(pos.coords.latitude, pos.coords.longitude);
    setCity(det.city);
    const p = PRESETS[det.city];
    if (p) {
      setOrigin(p.origin);
      setDest(p.dest);
      setAutoFare(p.auto);
    }
    const me = await mobileApi.getMe();
    onUserUpdated(me);
    Alert.alert("City Detected", `Switched dynamically to ${det.city} (${det.has_metro ? det.metro_name : det.bus_name}).`);
  }

  async function changePref(pref: UserProfile["transit_preference"]) {
    const upd = await mobileApi.updateOnboarding({
      prefer_public_transit: pref !== "comfort_first",
      transit_preference: pref,
    });
    onUserUpdated(upd);
  }

  async function analyze(withVoice = false) {
    setLoading(true);
    try {
      const res = await mobileApi.analyzeRoute({
        origin: origin.trim(),
        destination: dest.trim(),
        city,
        actual_auto_fare: Number(autoFare) || undefined,
        generate_voice_advice: withVoice,
      });
      setResult(res);
      if (withVoice && res.audio) {
        const a = res.audio as { audio_base64: string; mime_type: string };
        await playBase64AudioNative(a.audio_base64, a.mime_type);
      }
    } catch (e) {
      Alert.alert("Transit Error", (e as Error).message);
    } finally {
      setLoading(false);
    }
  }

  const autoOpt = result?.auto_option as { fare_inr: number; duration_mins: number } | undefined;
  const transitOpt = result?.transit_option as {
    mode: string;
    fare_inr: number;
    duration_mins: number;
    lines_used?: string[];
    boarding_station?: string;
    alighting_station?: string;
  } | undefined;

  function chooseCity(next: string) {
    setCity(next);
    const p = PRESETS[next];
    if (p) {
      setOrigin(p.origin);
      setDest(p.dest);
      setAutoFare(p.auto);
    }
  }

  const saved = Number(result?.money_saved_inr || 0);

  return (
    <Page>
      <Heading>{t("transit_title")}</Heading>
      <Sheet>
        <Chips options={Object.keys(PRESETS).map((c) => ({ id: c, label: c }))} value={city} onChange={chooseCity} />
        <Link label={t("transit_detect_gps")} onPress={detectGPS} />
        <Txt variant="caption" tone="ink3">{t("transit_pref_label")}</Txt>
        <Chips options={TRANSIT_PREFS} value={user.transit_preference} onChange={changePref} />
        <Field value={origin} onChangeText={setOrigin} placeholder="From" />
        <Field value={dest} onChangeText={setDest} placeholder="To" />
        <Field keyboardType="numeric" value={autoFare} onChangeText={setAutoFare} placeholder="Auto or cab fare in ₹" />
        <Button primary label={t("transit_compare")} onPress={() => analyze(false)} loading={loading} />
      </Sheet>

      {result && autoOpt && transitOpt && (
        <>
          <Heading>{String(result.headline)}</Heading>
          <Sheet flush>
            <LedgerRow head title={String(result.city)} amount="Fare" />
            <LedgerRow title="Auto or cab" meta={`${autoOpt.duration_mins} min`} amount={formatINR(autoOpt.fare_inr)} />
            <LedgerRow
              title={transitOpt.mode}
              meta={`${transitOpt.duration_mins} min${saved > 0 ? `, saves ${formatINR(saved)}` : ""}`}
              amount={formatINR(transitOpt.fare_inr)}
            >
              {transitOpt.lines_used && (
                <Txt variant="caption" tone="ink3">{transitOpt.lines_used.join(" → ")}</Txt>
              )}
            </LedgerRow>
          </Sheet>
          <Sheet>
            <Link label="Hear this advice" onPress={() => analyze(true)} />
            {saved > 0 && (
              <Button
                label={`I took ${transitOpt.mode}, save ${formatINR(saved)}`}
                onPress={async () => {
                  await mobileApi.claimSavings(saved, `Took ${transitOpt.mode} (${origin} -> ${dest})`);
                  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
                  Alert.alert("Saved", `${formatINR(saved)} added to your goal.`);
                  await onClaimed();
                }}
              />
            )}
          </Sheet>
        </>
      )}
    </Page>
  );
}
