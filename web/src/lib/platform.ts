/** Cross-platform utilities bridging Website (Browser), PWA, and Capacitor Mobile App. */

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
