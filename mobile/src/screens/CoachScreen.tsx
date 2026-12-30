import React, { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Alert, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import * as Haptics from "expo-haptics";
import { getApiBase, getToken, mobileApi } from "../lib/api";
import { playBase64AudioNative, startNativeRecording, stopNativeRecording } from "../lib/audio";
import { useI18n } from "../lib/i18n";
import { COLORS } from "../theme/colors";
import type { UserProfile } from "../types/api";

interface Turn {
  role: "user" | "coach";
  text: string;
  audio?: { audio_base64: string; mime_type: string } | null;
}

export default function CoachScreen({ user }: { user: UserProfile }) {
  const { t } = useI18n();
  const [turns, setTurns] = useState<Turn[]>([
    {
      role: "coach",
      text: `${t("greeting_namaste")} ${user.name}! Ask me anything about your ${t("daily_safe_to_spend")}, quick-commerce leaks, or Metro trade-offs in ${user.preferred_language}.`,
    },
  ]);
  const [input, setInput] = useState("");
  const [recording, setRecording] = useState(false);
  const [busy, setBusy] = useState(false);
  const [callActive, setCallActive] = useState(false);
  const wsRef = useRef<WebSocket | null>(null);

  useEffect(() => {
    return () => {
      wsRef.current?.close();
    };
  }, []);

  async function toggleLiveCall() {
    if (callActive) {
      try {
        wsRef.current?.send(JSON.stringify({ type: "end" }));
        wsRef.current?.close();
      } catch {}
      wsRef.current = null;
      setCallActive(false);
      return;
    }
    const token = getToken();
    if (!token) return;
    let ticket: string;
    try {
      ({ ticket } = await mobileApi.wsTicket());
    } catch (e) {
      Alert.alert("Call unavailable", (e as Error).message);
      return;
    }
    const wsUrl = `${getApiBase().replace(/^http/, "ws")}/api/sarvam/ws/call-munimji?ticket=${encodeURIComponent(ticket)}&language_code=${encodeURIComponent(user.preferred_language)}`;
    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;
    ws.onopen = () => {
      setCallActive(true);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    };
    ws.onmessage = (ev) => {
      try {
        const msg = JSON.parse(String(ev.data));
        if (msg.event === "coach.text") {
          setTurns((p) => [...p, { role: "coach", text: `📞 ${msg.text}` }]);
        } else if (msg.event === "coach.audio" && msg.audio_base64) {
          playBase64AudioNative(msg.audio_base64, "audio/mpeg").catch(() => {});
        }
      } catch {}
    };
    ws.onclose = () => setCallActive(false);
  }

  async function sendText(q?: string) {
    const msg = (q ?? input).trim();
    if (!msg || busy) return;
    setInput("");
    if (callActive && wsRef.current?.readyState === 1) {
      setTurns((p) => [...p, { role: "user", text: `📞 ${msg}` }]);
      wsRef.current.send(JSON.stringify({ type: "text_turn", text: msg }));
      return;
    }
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
          <Text style={styles.title}>{t("coach_title")}</Text>
          <Text style={styles.sub}>{user.preferred_language} · {user.persona} · Sarvam Streaming</Text>
        </View>
        <TouchableOpacity
          style={[styles.callBtn, callActive && { backgroundColor: COLORS.rose }]}
          onPress={toggleLiveCall}
        >
          <Text style={styles.callText}>{callActive ? "📵 End" : "📞 Live"}</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.briefBtn} onPress={playMorningBriefing} disabled={busy}>
          <Text style={styles.briefText}>🌅 {t("coach_briefing").split(" ")[0]}</Text>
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
  callBtn: { backgroundColor: COLORS.emerald, paddingHorizontal: 10, paddingVertical: 8, borderRadius: 12 },
  callText: { color: "#fff", fontSize: 12, fontWeight: "800" },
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
