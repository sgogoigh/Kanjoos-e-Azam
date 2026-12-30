/** Cross-platform utilities bridging Website (Browser), PWA, and Capacitor Mobile App. */

import { getStoredToken } from "@/lib/api";

export function formatINR(amount: number): string {
  const neg = amount < 0 ? "-" : "";
  const formatted = new Intl.NumberFormat("en-IN", {
    maximumFractionDigits: 0,
  }).format(Math.round(Math.abs(amount)));
  return `${neg}₹${formatted}`;
}

export function getCurrentCoordinates(): Promise<{ lat: number; lng: number }> {
  return new Promise((resolve, reject) => {
    if (typeof window === "undefined" || !("geolocation" in navigator)) {
      reject(new Error("Geolocation not supported in this browser"));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      (err) => reject(new Error(err.message || "Location permission denied")),
      { enableHighAccuracy: false, timeout: 9000, maximumAge: 60000 }
    );
  });
}

let activeAudio: HTMLAudioElement | null = null;

export function playBase64Audio(audioBase64: string, mimeType = "audio/wav"): Promise<void> {
  return new Promise((resolve, reject) => {
    try {
      if (activeAudio) {
        activeAudio.pause();
        activeAudio = null;
      }
      const audio = new Audio(`data:${mimeType};base64,${audioBase64}`);
      activeAudio = audio;
      audio.onended = () => resolve();
      audio.onerror = () => reject(new Error("Audio playback failed"));
      audio.play().catch(reject);
    } catch (e) {
      reject(e);
    }
  });
}

export async function playStreamingTTS(
  apiBase: string,
  text: string,
  language_code: string,
  persona: string
): Promise<void> {
  const token = getStoredToken();
  const resp = await fetch(`${apiBase}/api/sarvam/tts/stream`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify({ text, language_code, persona }),
  });
  if (!resp.ok) {
    throw new Error(`Streaming TTS failed (${resp.status})`);
  }
  const blob = await resp.blob();
  const url = URL.createObjectURL(blob);
  return new Promise((resolve, reject) => {
    if (activeAudio) {
      activeAudio.pause();
      activeAudio = null;
    }
    const audio = new Audio(url);
    activeAudio = audio;
    audio.onended = () => {
      URL.revokeObjectURL(url);
      resolve();
    };
    audio.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Streaming audio playback failed"));
    };
    audio.play().catch((err) => {
      URL.revokeObjectURL(url);
      reject(err);
    });
  });
}

export function float32ToPcm16(float32: Float32Array, inputSampleRate: number, targetSampleRate = 16000): Int16Array {
  const ratio = inputSampleRate / targetSampleRate;
  const newLen = Math.max(1, Math.round(float32.length / ratio));
  const out = new Int16Array(newLen);
  for (let i = 0; i < newLen; i++) {
    const idx = Math.min(float32.length - 1, Math.round(i * ratio));
    const s = Math.max(-1, Math.min(1, float32[idx]));
    out[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  return out;
}

export function registerServiceWorker(): void {
  if (typeof window !== "undefined" && "serviceWorker" in navigator) {
    navigator.serviceWorker.register("/sw.js").catch(() => {});
  }
}

export const CATEGORY_LABELS: Record<string, string> = {
  food_delivery: "Food Delivery",
  quick_commerce: "Quick-Comm",
  groceries: "Groceries",
  dining: "Chai & Dining",
  commute: "Commute",
  bills: "Bills & Rent",
  shopping: "Shopping",
  entertainment: "Fun & Outings",
  health: "Health",
  other: "Other",
};
