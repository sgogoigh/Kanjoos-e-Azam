import React, { useState } from "react";
import { ActivityIndicator, Alert, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import * as Haptics from "expo-haptics";
import * as Location from "expo-location";
import { mobileApi } from "../lib/api";
import { playBase64AudioNative } from "../lib/audio";
import { formatINR } from "../lib/format";
import { useI18n } from "../lib/i18n";
import { COLORS } from "../theme/colors";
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

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.container}>
      <View style={styles.card}>
        <View style={styles.rowBetween}>
          <Text style={styles.title}>{t("transit_title")}</Text>
          <TouchableOpacity style={styles.gpsBtn} onPress={detectGPS}>
            <Text style={styles.gpsText}>📍 {t("transit_detect_gps")}</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.row}>
          {["Bengaluru", "Delhi NCR", "Mumbai", "Hyderabad", "Pune"].map((c) => (
            <TouchableOpacity
              key={c}
              style={[styles.chip, city === c && styles.chipActive]}
              onPress={() => {
                setCity(c);
                const p = PRESETS[c];
                if (p) {
                  setOrigin(p.origin);
                  setDest(p.dest);
                  setAutoFare(p.auto);
                }
              }}
            >
              <Text style={[styles.chipText, city === c && { color: "#fff" }]}>{c}</Text>
            </TouchableOpacity>
          ))}
        </View>

        <Text style={styles.label}>{t("transit_pref_label")}:</Text>
        <View style={styles.row}>
          {(["smart_tradeoff", "always_suggest", "metro_only", "comfort_first"] as const).map((pref) => (
            <TouchableOpacity
              key={pref}
              style={[styles.chip, user.transit_preference === pref && styles.chipEmerald]}
              onPress={() => changePref(pref)}
            >
              <Text style={[styles.chipText, user.transit_preference === pref && { color: "#fff" }]}>
                {pref.replace("_", " ")}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <TextInput value={origin} onChangeText={setOrigin} placeholder="Origin landmark" style={styles.input} />
        <TextInput value={dest} onChangeText={setDest} placeholder="Destination landmark" style={styles.input} />
        <TextInput keyboardType="numeric" value={autoFare} onChangeText={setAutoFare} placeholder="Auto/Cab Fare ₹" style={styles.input} />

        <TouchableOpacity style={styles.pineBtn} onPress={() => analyze(false)} disabled={loading}>
          {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.whiteText}>Analyze Trade-Off</Text>}
        </TouchableOpacity>
      </View>

      {result && autoOpt && transitOpt && (
        <View style={styles.verdictCard}>
          <View style={styles.rowBetween}>
            <Text style={styles.badge}>
              {result.verdict === "transit_wins" ? "🚇 TRANSIT WINS" : "🛺 HONEST CALL"} · {String(result.city)}
            </Text>
            <TouchableOpacity style={styles.voiceBtn} onPress={() => analyze(true)}>
              <Text style={styles.whiteText}>🔊 Hear</Text>
            </TouchableOpacity>
          </View>
          <Text style={styles.headline}>{String(result.headline)}</Text>
          <View style={styles.compareRow}>
            <View style={styles.box}>
              <Text style={styles.boxLabel}>Auto / Cab</Text>
              <Text style={styles.boxVal}>{formatINR(autoOpt.fare_inr)}</Text>
              <Text style={styles.boxSub}>{autoOpt.duration_mins} mins</Text>
            </View>
            <View style={[styles.box, { borderColor: "#10B981", borderWidth: 1.5 }]}>
              <Text style={styles.boxLabel}>{transitOpt.mode}</Text>
              <Text style={[styles.boxVal, { color: "#6EE7B7" }]}>{formatINR(transitOpt.fare_inr)}</Text>
              <Text style={styles.boxSub}>{transitOpt.duration_mins} mins</Text>
            </View>
          </View>
          {transitOpt.lines_used && (
            <Text style={styles.boxSub}>Route: {transitOpt.lines_used.join(" → ")}</Text>
          )}
          {Number(result.money_saved_inr || 0) > 0 && (
            <TouchableOpacity
              style={styles.claimBtn}
              onPress={async () => {
                const saved = Number(result.money_saved_inr);
                await mobileApi.claimSavings(saved, `Took ${transitOpt.mode} (${origin} -> ${dest})`);
                Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
                Alert.alert("Claimed!", `Added ${formatINR(saved)} into your Goal Jar!`);
                await onClaimed();
              }}
            >
              <Text style={styles.whiteText}>I Took {transitOpt.mode} — Claim {formatINR(Number(result.money_saved_inr))}!</Text>
            </TouchableOpacity>
          )}
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.canvas },
  container: { padding: 16, gap: 12, paddingBottom: 30 },
  card: { backgroundColor: COLORS.surface, borderRadius: 22, borderWidth: 1, borderColor: COLORS.border, padding: 16, gap: 10 },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  title: { fontSize: 15, fontWeight: "800", color: COLORS.pine },
  label: { fontSize: 12, fontWeight: "700", color: COLORS.muted },
  gpsBtn: { backgroundColor: COLORS.emeraldSoft, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10 },
  gpsText: { color: COLORS.emerald, fontSize: 11, fontWeight: "800" },
  chip: { backgroundColor: COLORS.canvas, borderWidth: 1, borderColor: COLORS.border, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 99 },
  chipActive: { backgroundColor: COLORS.pine, borderColor: COLORS.pine },
  chipEmerald: { backgroundColor: COLORS.emerald, borderColor: COLORS.emerald },
  chipText: { fontSize: 11, fontWeight: "700", color: COLORS.text },
  input: { backgroundColor: COLORS.canvas, borderWidth: 1, borderColor: COLORS.border, borderRadius: 14, padding: 11, fontSize: 13 },
  pineBtn: { backgroundColor: COLORS.pine, paddingVertical: 13, borderRadius: 14, alignItems: "center" },
  whiteText: { color: "#fff", fontSize: 12, fontWeight: "800" },
  verdictCard: { backgroundColor: COLORS.pine, borderRadius: 22, padding: 16, gap: 10 },
  badge: { color: "#FBBF24", fontSize: 10, fontWeight: "800", letterSpacing: 1 },
  voiceBtn: { backgroundColor: "rgba(255,255,255,0.16)", paddingHorizontal: 10, paddingVertical: 5, borderRadius: 10 },
  headline: { color: "#fff", fontSize: 16, fontWeight: "800" },
  compareRow: { flexDirection: "row", gap: 10 },
  box: { flex: 1, backgroundColor: "rgba(255,255,255,0.08)", borderRadius: 14, padding: 12 },
  boxLabel: { color: "#D1FAE5", fontSize: 11, fontWeight: "700" },
  boxVal: { color: "#fff", fontSize: 22, fontWeight: "800", marginTop: 2 },
  boxSub: { color: "#D1FAE5", fontSize: 11, marginTop: 2 },
  claimBtn: { backgroundColor: COLORS.saffron, paddingVertical: 12, borderRadius: 14, alignItems: "center" },
});
