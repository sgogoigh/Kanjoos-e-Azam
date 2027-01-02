import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import * as Haptics from "expo-haptics";
import * as ImagePicker from "expo-image-picker";
import { mobileApi } from "../lib/api";
import { speakWithSarvamNative, startNativeRecording, stopNativeRecording } from "../lib/audio";
import { formatINR, REGIONAL_VOICE_HINTS } from "../lib/format";
import { useI18n } from "../lib/i18n";
import { enqueueOfflineExpense, flushOfflineQueue, listOfflineQueue, newOfflineRequestId } from "../lib/offlineQueue";
import { COLORS } from "../theme/colors";
import { FONTS, HERO, LEGACY_TYPE as TYPE, PALETTE, WEIGHT } from "../theme/tokens";
import type { DashboardSummary, Nudge, UserProfile } from "../types/api";

interface Props {
  user: UserProfile;
  dashboard: DashboardSummary | null;
  onRefresh: () => Promise<void>;
  onOpenSettings: () => void;
}

export default function DashboardScreen({ user, dashboard, onRefresh, onOpenSettings }: Props) {
  const { t } = useI18n();
  const [text, setText] = useState("");
  const [recording, setRecording] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [offlineCount, setOfflineCount] = useState(0);

  const budget = dashboard?.budget;

  useEffect(() => {
    listOfflineQueue()
      .then((q) => setOfflineCount(q.length))
      .catch(() => {});
  }, []);

  async function handleFlushOffline() {
    setBusy("Syncing queued offline expenses...");
    try {
      const { synced, remaining } = await flushOfflineQueue();
      setOfflineCount(remaining);
      if (synced > 0) {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        Alert.alert("Offline Sync Complete!", `Synced ${synced} queued expense(s). Remaining: ${remaining}.`);
        await onRefresh();
      } else if (remaining > 0) {
        Alert.alert("Still Offline", `${remaining} expense(s) remain safely queued on device.`);
      }
    } finally {
      setBusy(null);
    }
  }

  async function handleTextLog() {
    if (!text.trim()) return;
    const raw = text.trim();
    // One idempotency id per entry, reused if it is queued and retried, so it can never be saved twice.
    const requestId = newOfflineRequestId();
    setBusy("Sarvam 105B + Prism classifying...");
    let res: Awaited<ReturnType<typeof mobileApi.parseText>> | null = null;
    try {
      res = await mobileApi.parseText(raw, "manual", true, requestId);
    } catch (e) {
      if (e instanceof TypeError) {
        // fetch itself failed (no network): queue it. HTTP errors are shown, not queued.
        const queued = await enqueueOfflineExpense(raw, "manual", requestId);
        setOfflineCount(queued.length);
        setText("");
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
        Alert.alert(
          "Saved Offline!",
          `No connection right now — "${raw}" is safely queued (${queued.length} pending) and will sync when you tap the Offline banner!`
        );
      } else {
        Alert.alert("Could not log expense", (e as Error).message || "Please try again.");
      }
    } finally {
      setBusy(null);
    }
    if (!res) return;
    setText("");
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    Alert.alert("Logged!", `Saved ${res.saved_expenses.length} expense(s) via ${res.sarvam_model_used}.`);
    // Outside the try: a refresh failure after a successful save must not queue the entry again.
    await onRefresh().catch(() => {});
  }

  async function toggleMic() {
    if (recording) {
      setRecording(false);
      setBusy("Sarvam Saaras V4 transcribing & extracting...");
      try {
        const uri = await stopNativeRecording();
        const res = await mobileApi.uploadVoiceExpense(uri, user.preferred_language);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        Alert.alert(
          `Heard (${res.stt_model})`,
          `"${res.transcript}"\n\nLogged ${res.parse_result.saved_expenses.length} expense(s)!`
        );
        await onRefresh();
      } catch (e) {
        Alert.alert("Voice Error", (e as Error).message);
      } finally {
        setBusy(null);
      }
      return;
    }

    try {
      await startNativeRecording();
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
      setRecording(true);
    } catch (e) {
      Alert.alert("Microphone", (e as Error).message);
    }
  }

  async function handleScanReceipt(useCamera: boolean) {
    try {
      const perm = useCamera
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        Alert.alert("Permission Required", "Allow camera/photos access to scan UPI screenshots & receipts.");
        return;
      }
      const picked = useCamera
        ? await ImagePicker.launchCameraAsync({ quality: 0.7 })
        : await ImagePicker.launchImageLibraryAsync({ quality: 0.7 });
      if (picked.canceled || !picked.assets[0]?.uri) return;

      setBusy("Sarvam Vision scanning receipt items & fees...");
      const res = await mobileApi.scanReceipt(picked.assets[0].uri);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      Alert.alert(
        "Receipt Scanned",
        `${res.candidate.merchant || "Bill"}: ${formatINR(Number(res.candidate.amount || 0))}`
      );
      await onRefresh();
    } catch (e) {
      Alert.alert("Scan Error", (e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  async function handleClaimNudge(n: Nudge) {
    const amt = Math.max(20, Math.round(n.potential_savings_inr || 50));
    const res = await mobileApi.claimSavings(amt, n.title, n.id);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    Alert.alert("Savings Claimed!", `Dropped ${formatINR(res.claimed_inr)} into ${res.goal_jar.title} (+30 XP)!`);
    await onRefresh();
  }

  const regionalHint = REGIONAL_VOICE_HINTS[user.preferred_language] || REGIONAL_VOICE_HINTS["en-IN"];

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.container}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={async () => {
            setRefreshing(true);
            await onRefresh();
            setRefreshing(false);
          }}
        />
      }
    >
      {/* Top Header */}
      <View style={styles.headerRow}>
        <View>
          <Text style={styles.greeting}>{t("greeting_namaste")}, {user.name.split(" ")[0]} 👋</Text>
          <Text style={styles.subPill}>
            📍 {user.city} · {user.preferred_language} · 🔥 {dashboard?.streak_days || 1}d
          </Text>
        </View>
        <TouchableOpacity style={styles.settingsChip} onPress={onOpenSettings}>
          <Text style={styles.settingsText}>⚙ Prefs</Text>
        </TouchableOpacity>
      </View>

      {/* Offline Sync Queue Banner */}
      {offlineCount > 0 && (
        <TouchableOpacity style={styles.offlineBanner} onPress={handleFlushOffline}>
          <Text style={styles.offlineBannerText}>
            📴 {offlineCount} · {t("offline_queue_banner")}
          </Text>
        </TouchableOpacity>
      )}

      {/* Hero Daily Safe-to-Spend Card */}
      {budget && (
        <View style={styles.heroCard}>
          <Text style={styles.heroLabel}>
            {t("daily_safe_to_spend").toUpperCase()} · {budget.days_remaining_inclusive} {t("days_left").toUpperCase()}
          </Text>
          <Text style={styles.heroAmount}>{formatINR(budget.left_today)}</Text>
          <Text style={styles.heroSub}>
            {t("left_today")} ({formatINR(budget.daily_limit)}) · {budget.rank.current_rank}
          </Text>

          <View style={styles.barTrack}>
            <View
              style={[
                styles.barFill,
                {
                  width: `${Math.min(100, Math.max(0, budget.pct_used_today))}%`,
                  backgroundColor: budget.status === "over" ? HERO.fillOver : budget.status === "caution" ? HERO.fillCaution : HERO.fill,
                },
              ]}
            />
          </View>

          <View style={styles.metricRow}>
            <View style={styles.metricBox}>
              <Text style={styles.metricLabel}>{t("convenience_tax")}</Text>
              <Text style={styles.metricValAmber}>{formatINR(budget.convenience_tax_month)}</Text>
            </View>
            <View style={styles.metricBox}>
              <Text style={styles.metricLabel}>{t("impulse_spend")}</Text>
              <Text style={styles.metricValRose}>{formatINR(budget.impulse_spend_month)}</Text>
            </View>
            <View style={styles.metricBox}>
              <Text style={styles.metricLabel}>{t("real_saved")}</Text>
              <Text style={styles.metricValGreen}>{formatINR(dashboard?.total_claimed_savings || 0)}</Text>
            </View>
          </View>
        </View>
      )}

      {/* Multi-Modal Native Capture Card */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>{t("capture_title")}</Text>
        <View style={styles.captureRow}>
          <TouchableOpacity
            style={[styles.micBtn, recording && styles.micBtnRecording]}
            onPress={toggleMic}
          >
            <Text style={styles.micIcon}>{recording ? "⏹" : "🎙️"}</Text>
          </TouchableOpacity>
          <TextInput
            value={text}
            onChangeText={setText}
            placeholder={regionalHint}
            placeholderTextColor={COLORS.muted}
            style={styles.input}
          />
          <TouchableOpacity style={styles.logBtn} onPress={handleTextLog}>
            <Text style={styles.logBtnText}>{t("btn_log")}</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.actionRow}>
          <TouchableOpacity style={styles.chipBtn} onPress={() => setText(regionalHint)}>
            <Text style={styles.chipBtnText}>✨ Sample ({user.preferred_language})</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.chipBtn} onPress={() => handleScanReceipt(true)}>
            <Text style={styles.chipBtnText}>📸 {t("btn_scan_bill")}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.chipBtn} onPress={() => handleScanReceipt(false)}>
            <Text style={styles.chipBtnText}>🖼️ UPI Screenshot</Text>
          </TouchableOpacity>
        </View>
        {busy && (
          <View style={styles.busyRow}>
            <ActivityIndicator size="small" color={COLORS.emerald} />
            <Text style={styles.busyText}>{busy}</Text>
          </View>
        )}
      </View>

      {/* Active Nudges ("Was that really necessary?") */}
      {dashboard && dashboard.pending_nudges.length > 0 && (
        <View style={{ gap: 10 }}>
          <Text style={styles.sectionHeading}>{t("active_nudges")}</Text>
          {dashboard.pending_nudges.slice(0, 4).map((n) => (
            <View key={n.id} style={styles.card}>
              <View style={styles.headerRow}>
                <Text style={styles.nudgeTitle}>{n.title}</Text>
                <TouchableOpacity
                  style={styles.speakBtn}
                  onPress={() => speakWithSarvamNative(n.message_localized || n.message, user.preferred_language, user.persona)}
                >
                  <Text style={styles.speakBtnText}>🔊 {t("btn_speak")}</Text>
                </TouchableOpacity>
              </View>
              <Text style={styles.muted}>{n.message_localized || n.message}</Text>
              <View style={styles.actionRow}>
                {n.potential_savings_inr > 0 && (
                  <TouchableOpacity style={styles.claimBtn} onPress={() => handleClaimNudge(n)}>
                    <Text style={styles.claimBtnText}>{t("btn_claim_savings")} ({formatINR(n.potential_savings_inr)})</Text>
                  </TouchableOpacity>
                )}
                <TouchableOpacity
                  style={styles.chipBtn}
                  onPress={async () => {
                    await mobileApi.actNudge(n.id, "dismissed");
                    await onRefresh();
                  }}
                >
                  <Text style={styles.chipBtnText}>{t("btn_worth_it")}</Text>
                </TouchableOpacity>
              </View>
            </View>
          ))}
        </View>
      )}

      {/* Goal Jars */}
      {dashboard && dashboard.goal_jars.length > 0 && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>{t("goal_jars")}</Text>
          {dashboard.goal_jars.map((jar) => (
            <View key={jar.id} style={{ gap: 4 }}>
              <View style={styles.headerRow}>
                <Text style={styles.jarTitle}>{jar.title}</Text>
                <Text style={styles.jarPct}>
                  {formatINR(jar.current_saved)} / {formatINR(jar.target_amount)} ({jar.progress_pct}%)
                </Text>
              </View>
              <View style={styles.jarTrack}>
                <View style={[styles.jarFill, { width: `${jar.progress_pct}%` }]} />
              </View>
            </View>
          ))}
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.canvas },
  container: { padding: 16, gap: 14, paddingBottom: 30 },
  headerRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 },
  greeting: { fontSize: 20, fontWeight: "800", color: COLORS.pine },
  subPill: { fontSize: 12, color: COLORS.muted, fontWeight: "600", marginTop: 2 },
  settingsChip: { backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 12 },
  settingsText: { fontSize: 12, fontWeight: "800", color: COLORS.pine },
  offlineBanner: { backgroundColor: "#FEF3C7", borderWidth: 1, borderColor: "#F59E0B", borderRadius: 16, padding: 12 },
  offlineBannerText: { fontSize: 12, fontWeight: "800", color: "#92400E", textAlign: "center" },
  // Jharokha Dusk hero: night-violet card, mono kicker, light serif amount, saffron progress.
  heroCard: {
    backgroundColor: HERO.base,
    borderRadius: 22,
    padding: 18,
    gap: 8,
    borderBottomWidth: 3,
    borderBottomColor: PALETTE.saffron,
    shadowColor: PALETTE.night,
    shadowOpacity: 0.35,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 12 },
    elevation: 6,
  },
  heroLabel: { ...TYPE.kicker, color: HERO.ink3 },
  heroAmount: { ...TYPE.amountHero, color: HERO.ink },
  heroSub: { fontFamily: FONTS.sans, color: HERO.ink2, fontSize: 12, fontWeight: WEIGHT.regular },
  barTrack: { height: 6, borderRadius: 99, backgroundColor: HERO.track, overflow: "hidden", marginTop: 4 },
  barFill: { height: "100%", borderRadius: 99 },
  metricRow: { flexDirection: "row", gap: 8, marginTop: 8 },
  metricBox: { flex: 1, backgroundColor: HERO.glass, borderWidth: 1, borderColor: HERO.glassLine, borderRadius: 14, padding: 10 },
  metricLabel: { fontFamily: FONTS.sans, color: HERO.ink3, fontSize: 12, fontWeight: WEIGHT.regular },
  metricValAmber: { ...TYPE.amountMono, color: HERO.accent, marginTop: 2 },
  metricValRose: { ...TYPE.amountMono, color: HERO.ink, marginTop: 2 },
  metricValGreen: { ...TYPE.amountMono, color: HERO.ink, marginTop: 2 },
  card: { backgroundColor: COLORS.surface, borderRadius: 22, borderWidth: 1, borderColor: COLORS.border, padding: 16, gap: 10 },
  cardTitle: { fontSize: 14, fontWeight: "800", color: COLORS.pine },
  sectionHeading: { fontSize: 14, fontWeight: "800", color: COLORS.pine },
  captureRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  // Voice capture mic: round vermilion orb, rose while recording (matches the web btn-voice).
  micBtn: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: PALETTE.vermilion,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: PALETTE.vermilion,
    shadowOpacity: 0.4,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 6 },
    elevation: 4,
  },
  micBtnRecording: { backgroundColor: PALETTE.rose, borderWidth: 3, borderColor: HERO.accent },
  micIcon: { fontSize: 20 },
  input: { flex: 1, backgroundColor: COLORS.canvas, borderWidth: 1, borderColor: COLORS.border, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 10, fontSize: 13 },
  logBtn: { backgroundColor: COLORS.pine, paddingHorizontal: 14, paddingVertical: 12, borderRadius: 14 },
  logBtnText: { color: "#fff", fontWeight: "800", fontSize: 13 },
  actionRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chipBtn: { backgroundColor: COLORS.canvas, borderWidth: 1, borderColor: COLORS.border, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 12 },
  chipBtnText: { fontSize: 11, fontWeight: "700", color: COLORS.text },
  busyRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  busyText: { fontSize: 12, fontWeight: "700", color: COLORS.emerald },
  nudgeTitle: { flex: 1, fontSize: 14, fontWeight: "800", color: COLORS.text },
  speakBtn: { backgroundColor: COLORS.pine, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10 },
  speakBtnText: { color: "#fff", fontSize: 11, fontWeight: "800" },
  muted: { fontSize: 12, color: COLORS.muted, lineHeight: 18 },
  claimBtn: { backgroundColor: COLORS.emerald, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 12 },
  claimBtnText: { color: "#fff", fontSize: 12, fontWeight: "800" },
  jarTitle: { fontSize: 13, fontWeight: "700", color: COLORS.text },
  jarPct: { fontSize: 12, fontWeight: "800", color: COLORS.emerald },
  jarTrack: { height: 8, borderRadius: 99, backgroundColor: COLORS.canvas, overflow: "hidden" },
  jarFill: { height: "100%", backgroundColor: COLORS.emerald, borderRadius: 99 },
});
