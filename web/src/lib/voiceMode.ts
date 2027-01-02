/** Voice capture mode, chosen in Settings: stream words live, or send the clip after you stop. */
export type VoiceMode = "live" | "after";
const KEY = "kanjoos_voice_mode_v1";

export function getVoiceMode(): VoiceMode {
  try {
    return localStorage.getItem(KEY) === "after" ? "after" : "live";
  } catch {
    return "live";
  }
}

export function setVoiceMode(mode: VoiceMode): void {
  try {
    localStorage.setItem(KEY, mode);
  } catch {}
}
