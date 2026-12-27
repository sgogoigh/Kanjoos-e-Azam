import React, { useState } from "react";
import { ActivityIndicator, Alert, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import * as Haptics from "expo-haptics";
import { mobileApi } from "../lib/api";
import { playBase64AudioNative, startNativeRecording, stopNativeRecording } from "../lib/audio";
import { COLORS } from "../theme/colors";
import type { UserProfile } from "../types/api";

interface Turn {
  role: "user" | "coach";
  text: string;
  audio?: { audio_base64: string; mime_type: string } | null;
}

export default function CoachScreen({ user }: { user: UserProfile }) {
  const [turns, setTurns] = useState<Turn[]>([
    {
      role: "coach",
      text: `Namaste ${user.name}! Ask me anything about your Safe-to-Spend, Blinkit leaks, or Metro trade-offs in ${user.preferred_language}.`,
    },
  ]);
  const [input, setInput] = useState("");
  const [recording, setRecording] = useState(false);
  const [busy, setBusy] = useState(false);

  async function sendText(q?: string) {
    const msg = (q ?? input).trim();
    if (!msg || busy) return;
    setInput("");
    setTurns((p) => [...p, { role: "user", text: msg }]);
    setBusy(true);
    try {
      const res = await mobileApi.coachChat(msg, true, user.preferred_language);
      setTurns((p) => [...p, { role: "coach", text: res.reply, audio: res.audio }]);
      if (res.audio?.audio_base64) {
        await playBase64AudioNative(res.audio.audio_base64, res.audio.mime_type);
      }
    } catch (e) {
      Alert.alert("Coach", (e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function toggleMic() {
    if (recording) {
      setRecording(false);
      setBusy(true);
      try {
        const uri = await stopNativeRecording();
        const res = await mobileApi.coachVoice(uri, user.preferred_language);
        setTurns((p) => [
          ...p,
          { role: "user", text: `🎙️ ${res.transcript}` },
          { role: "coach", text: res.reply, audio: res.audio },
        ]);
        if (res.audio?.audio_base64) {
          await playBase64AudioNative(res.audio.audio_base64, res.audio.mime_type);
        }
      } catch (e) {
        Alert.alert("Voice Coach", (e as Error).message);
      } finally {
        setBusy(false);
      }
      return;
    }
    try {
      await startNativeRecording();
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
      setRecording(true);
    } catch (e) {
      Alert.alert("Mic", (e as Error).message);
    }
  }

  async function playMorningBriefing() {
    setBusy(true);
    try {
      const res = await mobileApi.morningBriefing();
      setTurns((p) => [...p, { role: "coach", text: `🌅 ${res.reply}`, audio: res.audio }]);
      if (res.audio?.audio_base64) {
        await playBase64AudioNative(res.audio.audio_base64, res.audio.mime_type);
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={styles.screen}>
      <View style={styles.banner}>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Munim-ji Voice Coach</Text>
          <Text style={styles.sub}>{user.preferred_language} · {user.persona} · Sarvam Saaras + Bulbul</Text>
        </View>
        <TouchableOpacity style={styles.briefBtn} onPress={playMorningBriefing} disabled={busy}>
          <Text style={styles.briefText}>🌅 Briefing</Text>
        </TouchableOpacity>
      </View>

      <ScrollView style={styles.chat} contentContainerStyle={{ padding: 14, gap: 10 }}>
        {turns.map((t, i) => (
          <View key={i} style={[styles.bubble, t.role === "user" ? styles.userBubble : styles.coachBubble]}>
            <Text style={[styles.bubbleText, t.role === "user" && { color: "#fff" }]}>{t.text}</Text>
            {t.audio?.audio_base64 && (
              <TouchableOpacity
                style={styles.replayBtn}
                onPress={() => playBase64AudioNative(t.audio!.audio_base64, t.audio!.mime_type)}
              >
                <Text style={styles.replayText}>🔊 Replay Voice</Text>
              </TouchableOpacity>
            )}
          </View>
        ))}
        {busy && <ActivityIndicator color={COLORS.emerald} />}
      </ScrollView>

      <View style={styles.inputBar}>
        <TouchableOpacity style={[styles.micBtn, recording && { backgroundColor: COLORS.rose }]} onPress={toggleMic}>
          <Text style={{ fontSize: 18 }}>{recording ? "⏹" : "🎙️"}</Text>
        </TouchableOpacity>
        <TextInput
          value={input}
          onChangeText={setInput}
          placeholder={`Ask in ${user.preferred_language}...`}
          style={styles.input}
        />
        <TouchableOpacity style={styles.sendBtn} onPress={() => sendText()} disabled={busy}>
          <Text style={{ color: "#fff", fontWeight: "800", fontSize: 13 }}>Ask</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.canvas },
  banner: { backgroundColor: COLORS.pine, padding: 16, flexDirection: "row", alignItems: "center", gap: 10 },
  title: { color: "#fff", fontSize: 16, fontWeight: "800" },
  sub: { color: "#A7F3D0", fontSize: 11, marginTop: 2 },
  briefBtn: { backgroundColor: COLORS.amber, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12 },
  briefText: { color: COLORS.pine, fontSize: 12, fontWeight: "800" },
  chat: { flex: 1 },
  bubble: { maxWidth: "85%", borderRadius: 18, padding: 12 },
  userBubble: { alignSelf: "flex-end", backgroundColor: COLORS.pine },
  coachBubble: { alignSelf: "flex-start", backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border },
  bubbleText: { fontSize: 13, color: COLORS.text, lineHeight: 19 },
  replayBtn: { marginTop: 8, alignSelf: "flex-start" },
  replayText: { color: COLORS.emerald, fontSize: 11, fontWeight: "800" },
  inputBar: { flexDirection: "row", gap: 8, padding: 12, backgroundColor: COLORS.surface, borderTopWidth: 1, borderColor: COLORS.border, alignItems: "center" },
  micBtn: { width: 44, height: 44, borderRadius: 14, backgroundColor: COLORS.saffron, alignItems: "center", justifyContent: "center" },
  input: { flex: 1, backgroundColor: COLORS.canvas, borderWidth: 1, borderColor: COLORS.border, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 10, fontSize: 13 },
  sendBtn: { backgroundColor: COLORS.pine, paddingHorizontal: 14, paddingVertical: 12, borderRadius: 14 },
});
