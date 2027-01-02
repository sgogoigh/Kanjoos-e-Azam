import React, { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Alert, ScrollView, StyleSheet, View } from "react-native";
import * as Haptics from "expo-haptics";
import { Button, Field, IconButton, Link, Txt, ui, useUi } from "../components/ui";
import { getApiBase, getToken, mobileApi } from "../lib/api";
import { playBase64AudioNative, startNativeRecording, stopNativeRecording } from "../lib/audio";
import { useI18n } from "../lib/i18n";
import { RADIUS, SPACE } from "../theme/tokens";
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
      text: `${t("greeting_namaste")} ${user.name}. Ask me what is left to spend today, what quick delivery cost you, or whether the metro beats an auto.`,
    },
  ]);
  const [input, setInput] = useState("");
  const [recording, setRecording] = useState(false);
  const [busy, setBusy] = useState(false);
  const [call, setCall] = useState<"idle" | "calling" | "on" | "ended" | "failed">("idle");
  const callActive = call === "on";
  const { tokens } = useUi();
  const wsRef = useRef<WebSocket | null>(null);

  useEffect(() => {
    return () => {
      wsRef.current?.close();
    };
  }, []);

  async function toggleLiveCall() {
    if (call === "calling" || callActive) {
      try {
        wsRef.current?.send(JSON.stringify({ type: "end" }));
        wsRef.current?.close();
      } catch {}
      wsRef.current = null;
      setCall("ended");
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
    setCall("calling");
    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;
    ws.onopen = () => {
      setCall("on");
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    };
    ws.onmessage = (ev) => {
      try {
        const msg = JSON.parse(String(ev.data));
        if (msg.event === "coach.text") {
          setTurns((p) => [...p, { role: "coach", text: `${msg.text}` }]);
        } else if (msg.event === "coach.audio" && msg.audio_base64) {
          playBase64AudioNative(msg.audio_base64, "audio/mpeg").catch(() => {});
        }
      } catch {}
    };
    ws.onclose = () => setCall((prev) => (prev === "calling" ? "failed" : "ended"));
  }

  async function sendText(q?: string) {
    const msg = (q ?? input).trim();
    if (!msg || busy) return;
    setInput("");
    if (callActive && wsRef.current?.readyState === 1) {
      setTurns((p) => [...p, { role: "user", text: `${msg}` }]);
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
          { role: "user", text: `${res.transcript}` },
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
      setTurns((p) => [...p, { role: "coach", text: `${res.reply}`, audio: res.audio }]);
      if (res.audio?.audio_base64) {
        await playBase64AudioNative(res.audio.audio_base64, res.audio.mime_type);
      }
    } finally {
      setBusy(false);
    }
  }

  const callLabel = {
    idle: "",
    calling: "Calling",
    on: "On call",
    ended: "Call ended",
    failed: "Couldn't connect. Try again.",
  }[call];
  const ending = call === "calling" || call === "on";

  return (
    <View style={[ui.flex, { backgroundColor: tokens.paper }]}>
      <View style={[styles.bar, { backgroundColor: tokens.sheet, borderColor: tokens.rule }]}>
        <Txt variant="sub">{t("coach_title")}</Txt>
        <View style={ui.row}>
          <Button primary={!ending} label={ending ? "End call" : t("coach_live_call")} onPress={toggleLiveCall} />
          <Link label={t("coach_briefing")} onPress={() => { if (!busy) playMorningBriefing(); }} />
        </View>
        {callLabel ? (
          <Txt variant="caption" tone="ink2" accessibilityLiveRegion="polite">
            {callLabel}
          </Txt>
        ) : null}
      </View>

      <ScrollView style={ui.flex} contentContainerStyle={styles.chat}>
        {turns.map((turn, i) => (
          <View
            key={i}
            style={[
              styles.turn,
              turn.role === "user"
                ? { alignSelf: "flex-end", backgroundColor: tokens.accentWash, borderColor: tokens.accentWash }
                : { alignSelf: "flex-start", backgroundColor: tokens.sheet, borderColor: tokens.rule },
            ]}
          >
            <Txt>{turn.text}</Txt>
            {turn.audio?.audio_base64 && (
              <Link label="Replay voice" onPress={() => playBase64AudioNative(turn.audio!.audio_base64, turn.audio!.mime_type)} />
            )}
          </View>
        ))}
        {busy && <ActivityIndicator color={tokens.accent} />}
      </ScrollView>

      <View style={[styles.input, { backgroundColor: tokens.sheet, borderColor: tokens.rule }]}>
        <IconButton name={recording ? "square" : "mic"} label={recording ? "Stop recording" : "Speak"} active={recording} onPress={toggleMic} />
        <Field value={input} onChangeText={setInput} placeholder={`Ask in ${user.preferred_language}`} onSubmitEditing={() => sendText()} style={ui.flex} />
        <Button label="Ask" onPress={() => sendText()} disabled={busy} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { padding: SPACE[4], gap: SPACE[2], borderBottomWidth: StyleSheet.hairlineWidth },
  chat: { padding: SPACE[4], gap: SPACE[2] },
  turn: { maxWidth: "85%", borderWidth: 1, borderRadius: RADIUS.lg, padding: SPACE[3] },
  input: { flexDirection: "row", gap: SPACE[2], padding: SPACE[3], borderTopWidth: StyleSheet.hairlineWidth },
});
