import React, { useEffect, useState } from "react";
import { Alert, Pressable, StyleSheet, Switch, View } from "react-native";
import * as Haptics from "expo-haptics";
import * as Location from "expo-location";
import * as WebBrowser from "expo-web-browser";
import { Button, Chips, Field, Link, Page, Sheet, Txt, ui, useUi } from "../components/ui";
import { getApiBase, mobileApi, setApiBase, setToken } from "../lib/api";
import { speakWithSarvamNative } from "../lib/audio";
import { formatINR, TRANSIT_PREFS } from "../lib/format";
import { RADIUS, SPACE } from "../theme/tokens";
import type { PersonaOption, SarvamLanguage, UserProfile } from "../types/api";

interface Props {
  user: UserProfile | null;
  onAuthenticated: (u: UserProfile) => void;
  onComplete: (u: UserProfile) => void;
}

export default function AuthOnboardingScreen({ user, onAuthenticated, onComplete }: Props) {
  const { tokens } = useUi();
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

  const switchColors = { true: tokens.accent, false: tokens.edge };
  const choice = (selected: boolean) => [
    styles.choice,
    { borderColor: selected ? tokens.accent : tokens.rule, backgroundColor: selected ? tokens.accentWash : tokens.sheet },
  ];

  return (
    <Page>
      <View style={ui.inset}>
        <Txt variant="title" accessibilityRole="header">Kanjoos-e-Azam</Txt>
        <Txt tone="ink2">Say what you spent. See where to save.</Txt>
      </View>

      {step === 0 && (
        <Sheet>
          <Txt variant="sub">Sign in</Txt>
          <Txt variant="caption" tone="ink3">
            Server address. On a real phone use your computer's network address, for example http://192.168.1.5:8000.
          </Txt>
          <Field value={backendUrl} onChangeText={setBackendUrl} autoCapitalize="none" placeholder="http://10.0.2.2:8000" />
          <Button primary label="Try the demo" onPress={handleDemoSignIn} loading={loading} />
          <Button label="Sign in with Google" onPress={handleGoogleLogin} />
        </Sheet>
      )}

      {step === 1 && (
        <Sheet>
          <Txt variant="sub">1. Pick your language.</Txt>
          <View style={ui.wrap}>
            {languages.map((l) => (
              <Pressable
                key={l.code}
                accessibilityRole="button"
                accessibilityState={{ selected: preferredLanguage === l.code }}
                onPress={() => setPreferredLanguage(l.code)}
                style={[choice(preferredLanguage === l.code), styles.language]}
              >
                <Txt>{l.native}</Txt>
                <Txt variant="meta" tone="ink3">
                  {l.name}
                  {l.tts ? ", with voice" : ""}
                </Txt>
              </Pressable>
            ))}
          </View>
          <View style={ui.between}>
            <View style={ui.flex}>
              <Txt>Mix English words in</Txt>
              <Txt variant="caption" tone="ink3">Say app names like Blinkit, Zomato and Auto naturally.</Txt>
            </View>
            <Switch
              accessibilityLabel="Mix English words in"
              value={speechStyle === "codemix"}
              onValueChange={(v) => setSpeechStyle(v ? "codemix" : "native")}
              trackColor={switchColors}
            />
          </View>
          <Button primary label="Next: coach voice" onPress={() => setStep(2)} />
        </Sheet>
      )}

      {step === 2 && (
        <Sheet>
          <Txt variant="sub">2. Choose your coach's voice.</Txt>
          {personas.map((p) => (
            <View key={p.id} style={choice(persona === p.id)}>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected: persona === p.id }}
                onPress={() => setPersona(p.id)}
              >
                <Txt strong>{p.label}</Txt>
                <Txt variant="caption" tone="ink2">{p.tagline}</Txt>
                <Txt variant="caption" tone="ink3">“{p.samples?.[preferredLanguage] || p.sample_en}”</Txt>
              </Pressable>
              <Link label={playingId === p.id ? "Playing" : "Hear it"} onPress={() => handlePreviewVoice(p)} />
            </View>
          ))}
          <Button primary label="Next: budget and city" onPress={() => setStep(3)} />
        </Sheet>
      )}

      {step === 3 && (
        <Sheet>
          <Txt variant="sub">3. Set your budget and city.</Txt>
          <Txt variant="caption" tone="ink3">Monthly income (₹)</Txt>
          <Field accessibilityLabel="Monthly income" keyboardType="numeric" value={income} onChangeText={setIncome} />
          <Txt variant="caption" tone="ink3">Rent and fixed bills (₹)</Txt>
          <Field accessibilityLabel="Rent and fixed bills" keyboardType="numeric" value={bills} onChangeText={setBills} />
          <Txt variant="caption" tone="ink3">Monthly savings goal (₹)</Txt>
          <Field accessibilityLabel="Monthly savings goal" keyboardType="numeric" value={savings} onChangeText={setSavings} />

          <Txt variant="caption" tone="ink3">You can spend each day</Txt>
          <Txt variant="title">{formatINR(dailyPreview)}</Txt>

          <Txt>Your city: {city}</Txt>
          <Link label={detecting ? "Locating" : "Detect from GPS"} onPress={() => { if (!detecting) handleDetectGPSCity(); }} />
          <Chips
            options={["Bengaluru", "Delhi NCR", "Mumbai", "Hyderabad", "Pune", "Chennai", "Kolkata"].map((c) => ({ id: c, label: c }))}
            value={city}
            onChange={setCity}
          />

          <View style={ui.between}>
            <Txt style={ui.flex}>Prefer public transport?</Txt>
            <Switch
              accessibilityLabel="Prefer public transport"
              value={preferTransit}
              onValueChange={setPreferTransit}
              trackColor={switchColors}
            />
          </View>
          <Chips options={TRANSIT_PREFS} value={transitPref} onChange={setTransitPref} />

          <Button primary label="Open my ledger" onPress={finishOnboarding} loading={loading} />
        </Sheet>
      )}
    </Page>
  );
}

const styles = StyleSheet.create({
  language: { width: "47%" },
  choice: { borderWidth: 1, borderRadius: RADIUS.md, padding: SPACE[3] },
});
