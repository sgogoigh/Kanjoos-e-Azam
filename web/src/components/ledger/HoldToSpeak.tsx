"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { Mic } from "lucide-react";

/**
 * Hold to speak (pattern from kokonutui hold-button, without motion/react or cva).
 * - Pointer: press starts, release stops after a 300ms drain so the last word is kept.
 * - Keyboard: Space or Enter held (ignoring key repeat) behaves the same.
 * - A short press (under 250ms) toggles instead: recording continues until the next press,
 *   so switch and keyboard users who cannot hold still get a working button.
 */
const TAP_MS = 250;
const DRAIN_MS = 300;
const HOLD_KEYS = new Set([" ", "Enter"]);

interface Props {
  recording: boolean;
  disabled?: boolean;
  onStart: () => void;
  onStop: () => void;
  holdLabel: string;
  releaseLabel: string;
  className?: string;
}

export default function HoldToSpeak({ recording, disabled, onStart, onStop, holdLabel, releaseLabel, className = "" }: Props) {
  const pressedAt = useRef<number | null>(null);
  const latched = useRef(false);
  const drainTimer = useRef<number | null>(null);
  const [pressing, setPressing] = useState(false);

  useEffect(() => {
    if (!recording) latched.current = false;
  }, [recording]);

  useEffect(
    () => () => {
      if (drainTimer.current) window.clearTimeout(drainTimer.current);
    },
    []
  );

  function stopAfterDrain() {
    if (drainTimer.current) window.clearTimeout(drainTimer.current);
    drainTimer.current = window.setTimeout(() => {
      drainTimer.current = null;
      onStop();
    }, DRAIN_MS);
  }

  function press() {
    if (disabled && !recording) return;
    if (latched.current || recording) {
      // Second press in toggle mode, or a press while a recording is running: stop.
      latched.current = false;
      pressedAt.current = null;
      stopAfterDrain();
      return;
    }
    pressedAt.current = performance.now();
    setPressing(true);
    onStart();
  }

  function release() {
    if (pressedAt.current === null) return;
    const held = performance.now() - pressedAt.current;
    pressedAt.current = null;
    setPressing(false);
    if (held < TAP_MS) {
      latched.current = true;
      return;
    }
    stopAfterDrain();
  }

  const held = recording || pressing;

  return (
    <button
      type="button"
      className={`hold ${held ? "is-held" : ""} ${className}`}
      disabled={disabled && !recording}
      aria-pressed={recording}
      onPointerDown={(e: PointerEvent<HTMLButtonElement>) => {
        if (e.button !== 0) return;
        e.preventDefault();
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {}
        press();
      }}
      onPointerUp={release}
      onPointerCancel={release}
      onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e: KeyboardEvent<HTMLButtonElement>) => {
        if (!HOLD_KEYS.has(e.key)) return;
        e.preventDefault();
        if (!e.repeat) press();
      }}
      onKeyUp={(e: KeyboardEvent<HTMLButtonElement>) => {
        if (!HOLD_KEYS.has(e.key)) return;
        e.preventDefault();
        release();
      }}
    >
      <span className="hold-label">
        <Mic aria-hidden="true" size={18} strokeWidth={1.75} />
        {recording ? releaseLabel : holdLabel}
      </span>
      <span className="fill" aria-hidden="true" />
    </button>
  );
}

/**
 * 48-bar waveform (pattern from ai-voice): samples the microphone every 70ms and writes
 * transforms in one rAF loop. Rest level 0.12. Under reduced motion it draws still levels.
 */
const BARS = 48;
const REST = 0.12;

export function Waveform({ stream }: { stream: MediaStream | null }) {
  const barsRef = useRef<Array<HTMLElement | null>>([]);

  useEffect(() => {
    const bars = barsRef.current;
    const still = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const draw = (levels: number[]) =>
      levels.forEach((lv, i) => {
        const el = bars[i];
        if (el) el.style.transform = `scaleY(${Math.max(REST, Math.min(1, lv))})`;
      });
    if (still || !stream) {
      draw(Array.from({ length: BARS }, (_, i) => REST + 0.5 * Math.abs(Math.sin(i * 0.7)) * (still ? 1 : 0)));
      return;
    }
    let ctx: AudioContext | null = null;
    let raf = 0;
    try {
      ctx = new AudioContext();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      ctx.createMediaStreamSource(stream).connect(analyser);
      const buf = new Uint8Array(analyser.fftSize);
      const levels = Array.from({ length: BARS }, () => REST);
      let last = 0;
      const tick = (now: number) => {
        if (now - last >= 70) {
          last = now;
          analyser.getByteTimeDomainData(buf);
          let sum = 0;
          for (let i = 0; i < buf.length; i++) {
            const v = (buf[i] - 128) / 128;
            sum += v * v;
          }
          levels.shift();
          levels.push(REST + Math.sqrt(sum / buf.length) * 3);
          draw(levels);
        }
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    } catch {
      draw(Array.from({ length: BARS }, () => REST));
    }
    return () => {
      cancelAnimationFrame(raf);
      ctx?.close().catch(() => {});
    };
  }, [stream]);

  return (
    <span className="wave" aria-hidden="true">
      {Array.from({ length: BARS }, (_, i) => (
        <i key={i} ref={(el) => void (barsRef.current[i] = el)} />
      ))}
    </span>
  );
}
