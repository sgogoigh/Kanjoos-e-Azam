import React, { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet } from "react-native";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { stopNativeRecording } from "../lib/audio";
import { useI18n } from "../lib/i18n";
import { RADIUS, SPACE } from "../theme/tokens";
import { Txt, useUi } from "./ui";

/** A press shorter than this toggles recording instead of ending it. */
const TAP_MS = 250;

interface Props {
  recording: boolean;
  busy: boolean;
  /** Starts recording; resolves false when it could not start. */
  onStart: () => Promise<boolean>;
  onStop: () => void;
}

export default function HoldToSpeak({ recording, busy, onStart, onStop }: Props) {
  const { tokens } = useUi();
  const { t } = useI18n();
  const session = useRef<Promise<boolean> | null>(null);
  const pressedAt = useRef(0);
  const touched = useRef(false);
  const [latched, setLatched] = useState(false);
  const latchedRef = useRef(false);

  function latch(next: boolean) {
    latchedRef.current = next;
    setLatched(next);
  }

  function begin() {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    const started = onStart();
    session.current = started;
    // A start that fails (microphone off) must not leave the button waiting for a release.
    started.then((ok) => {
      if (ok || session.current !== started) return;
      session.current = null;
      latch(false);
    });
  }

  // Waits for the start to finish, so a quick release cannot stop a recorder that does not exist yet.
  function finish() {
    const started = session.current;
    session.current = null;
    latch(false);
    started?.then((ok) => {
      if (ok) onStop();
    });
  }

  // Leaving the screen mid-recording discards the audio and frees the microphone.
  useEffect(
    () => () => {
      session.current?.then((ok) => {
        if (ok) stopNativeRecording().catch(() => {});
      });
    },
    []
  );

  const label = latched
    ? t("btn_tap_log", "Tap to log")
    : recording
      ? t("btn_release_log", "Release to log")
      : t("btn_hold_speak", "Hold to speak");

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ busy }}
      disabled={busy}
      onPressIn={() => {
        touched.current = true;
        if (session.current) return;
        pressedAt.current = Date.now();
        begin();
      }}
      onPressOut={() => {
        if (!session.current) return;
        if (!latchedRef.current && Date.now() - pressedAt.current < TAP_MS) latch(true);
        else finish();
      }}
      // Screen readers activate with a click and no press-in, so toggle for them.
      onPress={() => {
        if (touched.current) {
          touched.current = false;
          return;
        }
        if (session.current) finish();
        else {
          begin();
          latch(true);
        }
      }}
      style={[styles.button, { backgroundColor: recording ? tokens.accentHover : tokens.accent }]}
    >
      {busy ? (
        <ActivityIndicator color={tokens.accentInk} />
      ) : (
        <>
          <Feather name="mic" size={20} color={tokens.accentInk} />
          <Txt strong tone="accentInk">
            {label}
          </Txt>
        </>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 56,
    flexDirection: "row",
    gap: SPACE[2],
    alignItems: "center",
    justifyContent: "center",
    borderRadius: RADIUS.md,
    padding: SPACE[4],
  },
});
