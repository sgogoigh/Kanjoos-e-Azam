import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import * as Haptics from "expo-haptics";
import * as Location from "expo-location";
import * as WebBrowser from "expo-web-browser";
import { getApiBase, mobileApi, setApiBase, setToken } from "../lib/api";
import { speakWithSarvamNative } from "../lib/audio";
import { formatINR } from "../lib/format";
import { COLORS } from "../theme/colors";
import type { PersonaOption, SarvamLanguage, UserProfile } from "../types/api";

interface Props {
  user: UserProfile | null;
  onAuthenticated: (u: UserProfile) => void;
  onComplete: (u: UserProfile) => void;
}

export default function AuthOnboardingScreen({ user, onAuthenticated, onComplete }: Props) {
  const [step, setStep] = useState<number>(user ? 1 : 0);
  const [backendUrl, setBackendUrl] = useState(getApiBase());
  const [languages, setLanguages] = useState<SarvamLanguage[]>([]);
  const [personas, setPersonas] = useState<PersonaOption[]>([]);
  const [loading, setLoading] = useState(false);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [detecting, setDetecting] = useState(false);

  const [preferredLanguage, setPreferredLanguage] = useState(user?.preferred_language || "hi-IN");
  const [speechStyle, setSpeechStyle] = useState<"codemix" | "native">(user?.speech_style || "codemix");
  const [persona, setPersona] = useState<"strict_parent" | "witty_friend" | "calm_ca">(user?.persona || "witty_friend");
  const [income, setIncome] = useState(String(user?.monthly_income || 50000));
  const [bills, setBills] = useState(String(user?.fixed_bills_total || 20000));
  const [savings, setSavings] = useState(String(user?.monthly_savings_target || 15000));
  const [city, setCity] = useState(user?.city || "Bengaluru");
  const [preferTransit, setPreferTransit] = useState(user?.prefer_public_transit ?? true);
  const [transitPref, setTransitPref] = useState<UserProfile["transit_preference"]>(
    user?.transit_preference || "smart_tradeoff"
  );

  useEffect(() => {
    mobileApi.languages().then((r) => setLanguages(r.languages)).catch(() => {});
    mobileApi.personas().then((r) => setPersonas(r.personas)).catch(() => {});
  }, [step]);

  async function saveBackendUrlAndRefresh() {
    await setApiBase(backendUrl);
    mobileApi.languages().then((r) => setLanguages(r.languages)).catch(() => {});
    mobileApi.personas().then((r) => setPersonas(r.personas)).catch(() => {});
  }

  async function handleGoogleLogin() {
    await saveBackendUrlAndRefresh();
    try {
      const authUrl = `${getApiBase()}/api/auth/google/login?platform=mobile`;
      const result = await WebBrowser.openAuthSessionAsync(authUrl, "kanjoos://auth/callback");
      if (result.type === "success" && result.url) {
        const match = result.url.match(/[?&]token=([^&]+)/);
        if (match) {
          await setToken(decodeURIComponent(match[1]));
          const me = await mobileApi.getMe();
          onAuthenticated(me);
          setStep(1);
        }
      }
    } catch (e) {
      Alert.alert("Google OAuth", (e as Error).message);
    }
  }

  async function handleDemoSignIn() {
    setLoading(true);
    await saveBackendUrlAndRefresh();
    try {
      const res = await mobileApi.demoSignIn("Aarav Sharma", "aarav@kanjoos.app", true);
      await setToken(res.access_token);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      onAuthenticated(res.user);
      setStep(1);
    } catch (e) {
      Alert.alert("Connection Error", `Could not reach ${getApiBase()}: ${(e as Error).message}`);
    } finally {
      setLoading(false);
    }
  }

  async function handlePreviewVoice(p: PersonaOption) {
    setPlayingId(p.id);
    try {
      const sample = p.samples?.[preferredLanguage] || (preferredLanguage === "hi-IN" ? p.sample_hi : p.sample_en);
      await speakWithSarvamNative(sample, preferredLanguage, p.id);
    } catch (e) {
      Alert.alert("Voice Preview", (e as Error).message);
    } finally {
      setPlayingId(null);
    }
  }

  async function handleDetectGPSCity() {
    setDetecting(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== "granted") {
        Alert.alert("Location Permission", "Allow location to auto-detect your city, or pick manually below.");
        return;
      }
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const det = await mobileApi.detectCity(pos.coords.latitude, pos.coords.longitude);
      setCity(det.city);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    } catch (e) {
      Alert.alert("GPS Unavailable", (e as Error).message);
    } finally {
      setDetecting(false);
    }
  }

  async function finishOnboarding() {
    setLoading(true);
    try {
      const updated = await mobileApi.updateOnboarding({
        preferred_language: preferredLanguage,
        speech_style: speechStyle,
        persona,
        monthly_income: Number(income) || 45000,
        fixed_bills_total: Number(bills) || 18000,
        monthly_savings_target: Number(savings) || 12000,
        city,
        prefer_public_transit: preferTransit,
        transit_preference: transitPref,
        onboarding_completed: true,
      });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      onComplete(updated);
    } catch (e) {
      Alert.alert("Save Failed", (e as Error).message);
    } finally {
      setLoading(false);
    }
  }

  const dailyPreview = Math.max(0, Math.round(((Number(income) || 0) - (Number(bills) || 0) - (Number(savings) || 0)) / 30));

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.container}>
      <View style={styles.heroBanner}>
        <Text style={styles.heroBadge}>100% SARVAM AI · MOBILE APP</Text>
        <Text style={styles.heroTitle}>₹ Kanjoos-e-Azam</Text>
        <Text style={styles.heroSub}>22 Indian Languages · Voice Expenses · Metro Trade-Offs · Zomato/Swiggy MCP</Text>
      </View>

      {step === 0 && (
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Sign In & Connect Backend</Text>
          <Text style={styles.muted}>
            Point to your FastAPI server LAN IP when testing on a real phone via Expo Go (e.g. http://192.168.x.x:8000).
          </Text>
          <TextInput
            value={backendUrl}
            onChangeText={setBackendUrl}
            autoCapitalize="none"
            style={styles.input}
            placeholder="http://10.0.2.2:8000"
          />
          <TouchableOpacity style={styles.primaryBtn} onPress={handleDemoSignIn} disabled={loading}>
            {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryBtnText}>Instant Demo Sign-In</Text>}
          </TouchableOpacity>
          <TouchableOpacity style={styles.outlineBtn} onPress={handleGoogleLogin}>
            <Text style={styles.outlineBtnText}>Sign in with Google (Live OAuth)</Text>
          </TouchableOpacity>
        </View>
      )}

      {step === 1 && (
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>1. Pick Your Language (22 Indian + English)</Text>
          <Text style={styles.muted}>Full Sarvam Saaras V4 speech & Bulbul regional voices.</Text>
          <View style={styles.chipGrid}>
            {languages.map((l) => (
              <TouchableOpacity
                key={l.code}
                onPress={() => setPreferredLanguage(l.code)}
                style={[styles.langChip, preferredLanguage === l.code && styles.langChipActive]}
              >
                <Text style={[styles.langNative, preferredLanguage === l.code && { color: COLORS.emerald }]}>{l.native}</Text>
                <Text style={styles.langEn}>{l.name}{l.tts ? " 🔊" : ""}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <View style={styles.rowBetween}>
            <View style={{ flex: 1 }}>
              <Text style={styles.boldLabel}>Code-Mix Mode (Tanglish / Kanglish / Benglish / Hinglish)</Text>
              <Text style={styles.muted}>Mix app names like Blinkit, Zomato & Auto naturally</Text>
            </View>
            <Switch value={speechStyle === "codemix"} onValueChange={(v) => setSpeechStyle(v ? "codemix" : "native")} />
          </View>
          <TouchableOpacity style={styles.pineBtn} onPress={() => setStep(2)}>
            <Text style={styles.primaryBtnText}>Next: Voice Coach Persona →</Text>
          </TouchableOpacity>
        </View>
      )}

      {step === 2 && (
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>2. Choose Your Coach Voice</Text>
          {personas.map((p) => (
            <TouchableOpacity
              key={p.id}
              onPress={() => setPersona(p.id)}
              style={[styles.personaCard, persona === p.id && styles.personaCardActive]}
            >
              <View style={styles.rowBetween}>
                <Text style={styles.boldLabel}>{p.label}</Text>
                <TouchableOpacity style={styles.smallBtn} onPress={() => handlePreviewVoice(p)}>
                  <Text style={styles.smallBtnText}>{playingId === p.id ? "Playing..." : "🔊 Hear"}</Text>
                </TouchableOpacity>
              </View>
              <Text style={styles.muted}>{p.tagline}</Text>
              <Text style={styles.quote}>
                &ldquo;{p.samples?.[preferredLanguage] || p.sample_en}&rdquo;
              </Text>
            </TouchableOpacity>
          ))}
          <TouchableOpacity style={styles.pineBtn} onPress={() => setStep(3)}>
            <Text style={styles.primaryBtnText}>Next: Daily Budget & City →</Text>
          </TouchableOpacity>
        </View>
      )}

      {step === 3 && (
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>3. Daily Safe-to-Spend & City Transit</Text>
          <Text style={styles.fieldLabel}>Monthly Income (₹)</Text>
          <TextInput keyboardType="numeric" value={income} onChangeText={setIncome} style={styles.input} />
          <Text style={styles.fieldLabel}>Fixed Bills & Rent (₹)</Text>
          <TextInput keyboardType="numeric" value={bills} onChangeText={setBills} style={styles.input} />
          <Text style={styles.fieldLabel}>Monthly Savings Goal (₹)</Text>
          <TextInput keyboardType="numeric" value={savings} onChangeText={setSavings} style={styles.input} />

          <View style={styles.previewBox}>
            <Text style={styles.previewLabel}>DAILY SAFE-TO-SPEND</Text>
            <Text style={styles.previewAmt}>{formatINR(dailyPreview)} / day</Text>
          </View>

          <View style={styles.rowBetween}>
            <Text style={styles.boldLabel}>Your City: {city}</Text>
            <TouchableOpacity style={styles.smallBtn} onPress={handleDetectGPSCity} disabled={detecting}>
              <Text style={styles.smallBtnText}>{detecting ? "Locating..." : "📍 Detect GPS"}</Text>
            </TouchableOpacity>
          </View>
          <View style={styles.chipGrid}>
            {["Bengaluru", "Delhi NCR", "Mumbai", "Hyderabad", "Pune", "Chennai", "Kolkata"].map((c) => (
              <TouchableOpacity key={c} onPress={() => setCity(c)} style={[styles.cityChip, city === c && styles.cityChipActive]}>
                <Text style={[styles.cityChipText, city === c && { color: "#fff" }]}>{c}</Text>
              </TouchableOpacity>
            ))}
          </View>

          <View style={styles.rowBetween}>
            <Text style={styles.boldLabel}>Prefer Metro / Public Transit to save ₹?</Text>
            <Switch value={preferTransit} onValueChange={setPreferTransit} />
          </View>
          <View style={styles.chipGrid}>
            {(["smart_tradeoff", "always_suggest", "metro_only", "comfort_first"] as const).map((tp) => (
              <TouchableOpacity
                key={tp}
                onPress={() => setTransitPref(tp)}
                style={[styles.cityChip, transitPref === tp && styles.cityChipActive]}
              >
                <Text style={[styles.cityChipText, transitPref === tp && { color: "#fff" }]}>
                  {tp.replace("_", " ")}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <TouchableOpacity style={styles.primaryBtn} onPress={finishOnboarding} disabled={loading}>
            {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryBtnText}>Launch Kanjoos-e-Azam</Text>}
          </TouchableOpacity>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.canvas },
  container: { padding: 16, gap: 16, paddingBottom: 40 },
  heroBanner: { backgroundColor: COLORS.pine, borderRadius: 24, padding: 20 },
  heroBadge: { color: "#6EE7B7", fontSize: 11, fontWeight: "800", letterSpacing: 1 },
  heroTitle: { color: "#fff", fontSize: 26, fontWeight: "800", marginTop: 4 },
  heroSub: { color: "#D1FAE5", fontSize: 12, marginTop: 6 },
  card: { backgroundColor: COLORS.surface, borderRadius: 24, borderWidth: 1, borderColor: COLORS.border, padding: 18, gap: 12 },
  sectionTitle: { fontSize: 17, fontWeight: "800", color: COLORS.pine },
  muted: { fontSize: 12, color: COLORS.muted },
  fieldLabel: { fontSize: 12, fontWeight: "700", color: COLORS.muted, marginBottom: -6 },
  boldLabel: { fontSize: 13, fontWeight: "800", color: COLORS.text },
  input: { backgroundColor: COLORS.canvas, borderWidth: 1, borderColor: COLORS.border, borderRadius: 14, padding: 12, fontSize: 14, fontWeight: "600" },
  primaryBtn: { backgroundColor: COLORS.saffron, borderRadius: 16, paddingVertical: 14, alignItems: "center" },
  pineBtn: { backgroundColor: COLORS.pine, borderRadius: 16, paddingVertical: 14, alignItems: "center" },
  primaryBtnText: { color: "#fff", fontWeight: "800", fontSize: 14 },
  outlineBtn: { borderWidth: 1.5, borderColor: COLORS.border, borderRadius: 16, paddingVertical: 13, alignItems: "center" },
  outlineBtnText: { color: COLORS.text, fontWeight: "800", fontSize: 14 },
  chipGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  langChip: { width: "47%", borderWidth: 1, borderColor: COLORS.border, borderRadius: 14, padding: 10, backgroundColor: COLORS.canvas },
  langChipActive: { borderColor: COLORS.emerald, backgroundColor: COLORS.emeraldSoft },
  langNative: { fontSize: 14, fontWeight: "800", color: COLORS.text },
  langEn: { fontSize: 11, color: COLORS.muted },
  rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 10 },
  personaCard: { borderWidth: 1, borderColor: COLORS.border, borderRadius: 16, padding: 12, gap: 6 },
  personaCardActive: { borderColor: COLORS.saffron, backgroundColor: COLORS.saffronSoft },
  quote: { fontSize: 12, fontStyle: "italic", color: COLORS.pine, marginTop: 4 },
  smallBtn: { backgroundColor: COLORS.pine, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 10 },
  smallBtnText: { color: "#fff", fontSize: 11, fontWeight: "800" },
  previewBox: { backgroundColor: COLORS.pine, borderRadius: 16, padding: 14 },
  previewLabel: { color: "#6EE7B7", fontSize: 10, fontWeight: "800", letterSpacing: 1 },
  previewAmt: { color: "#fff", fontSize: 24, fontWeight: "800", marginTop: 2 },
  cityChip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 99, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.canvas },
  cityChipActive: { backgroundColor: COLORS.pine, borderColor: COLORS.pine },
  cityChipText: { fontSize: 12, fontWeight: "700", color: COLORS.text },
});
