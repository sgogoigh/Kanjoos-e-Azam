import { Platform } from "react-native";
import * as SecureStore from "expo-secure-store";
import type {
  DashboardSummary,
  Expense,
  GoalJar,
  LineItem,
  MCPConnectionInfo,
  PersonaOption,
  SarvamLanguage,
  UdhaarEntry,
  UserProfile,
} from "../types/api";

const TOKEN_KEY = "kanjoos_mobile_jwt";
const API_URL_KEY = "kanjoos_mobile_api_url";

// Android emulator maps host localhost to 10.0.2.2; physical phones use the PC's LAN IP
const DEFAULT_API_BASE =
  process.env.EXPO_PUBLIC_API_URL ||
  (Platform.OS === "android" ? "http://10.0.2.2:8000" : "http://localhost:8000");

let cachedApiBase = DEFAULT_API_BASE;
let cachedToken: string | null = null;

export async function initApiConfig(): Promise<{ apiBase: string; token: string | null }> {
  try {
    const savedUrl = await SecureStore.getItemAsync(API_URL_KEY);
    if (savedUrl) cachedApiBase = savedUrl.replace(/\/$/, "");
    cachedToken = await SecureStore.getItemAsync(TOKEN_KEY);
  } catch {
    // Web fallback or unavailable keystore
  }
  return { apiBase: cachedApiBase, token: cachedToken };
}

export function getApiBase(): string {
  return cachedApiBase;
}

export async function setApiBase(url: string): Promise<void> {
  cachedApiBase = url.trim().replace(/\/$/, "");
  try {
    await SecureStore.setItemAsync(API_URL_KEY, cachedApiBase);
  } catch {}
}

export async function setToken(token: string | null): Promise<void> {
  cachedToken = token;
  try {
    if (token) await SecureStore.setItemAsync(TOKEN_KEY, token);
    else await SecureStore.deleteItemAsync(TOKEN_KEY);
  } catch {}
}

async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {};
  if (!(init.body instanceof FormData)) {
    headers["Content-Type"] = "application/json";
  }
  if (cachedToken) {
    headers["Authorization"] = `Bearer ${cachedToken}`;
  }
  const resp = await fetch(`${cachedApiBase}${path}`, {
    ...init,
    headers: { ...headers, ...(init.headers as Record<string, string> | undefined) },
  });
  if (!resp.ok) {
    const raw = await resp.text().catch(() => resp.statusText);
    let detail = raw;
    try {
      detail = JSON.parse(raw).detail || raw;
    } catch {}
    throw new Error(detail || `HTTP ${resp.status}`);
  }
  return resp.json() as Promise<T>;
}

export const mobileApi = {
  authStatus: () =>
    apiFetch<{ google_oauth_configured: boolean; sarvam_configured: boolean }>("/api/auth/status"),

  demoSignIn: (name = "Aarav Sharma", email = "aarav@kanjoos.app", seed_demo_data = true) =>
    apiFetch<{ access_token: string; user: UserProfile; google_oauth_configured: boolean }>("/api/auth/demo", {
      method: "POST",
      body: JSON.stringify({ name, email, seed_demo_data }),
    }),

  getMe: () => apiFetch<UserProfile>("/api/auth/me"),

  updateOnboarding: (payload: Record<string, unknown>) =>
    apiFetch<UserProfile>("/api/auth/onboarding", { method: "PATCH", body: JSON.stringify(payload) }),

  getDashboard: () => apiFetch<DashboardSummary>("/api/dashboard/summary"),

  listExpenses: () => apiFetch<Expense[]>("/api/expenses"),

  shiftExpense: (id: string, payload: { intent_tier?: string; triage_status?: string }) =>
    apiFetch<Expense>(`/api/expenses/${id}/shift`, { method: "PATCH", body: JSON.stringify(payload) }),

  splitLineItems: (id: string, line_items: LineItem[]) =>
    apiFetch<Expense>(`/api/expenses/${id}/split-items`, { method: "PUT", body: JSON.stringify({ line_items }) }),

  parseText: (text: string, source_modality: "voice" | "sms" | "manual" = "manual", auto_save = true) =>
    apiFetch<{ saved_expenses: unknown[]; duplicates_skipped: number; sarvam_model_used: string }>(
      "/api/expenses/parse-text",
      { method: "POST", body: JSON.stringify({ text, source_modality, auto_save, use_sarvam: true }) }
    ),

  uploadVoiceExpense: (fileUri: string, languageCode?: string) => {
    const fd = new FormData();
    fd.append("file", { uri: fileUri, name: "expense.m4a", type: "audio/m4a" } as unknown as Blob);
    if (languageCode) fd.append("language_code", languageCode);
    fd.append("auto_save", "true");
    return apiFetch<{
      transcript: string;
      stt_model: string;
      parse_result: { saved_expenses: unknown[]; sarvam_model_used: string };
    }>("/api/expenses/parse-voice", { method: "POST", body: fd });
  },

  scanReceipt: (fileUri: string) => {
    const fd = new FormData();
    fd.append("file", { uri: fileUri, name: "receipt.jpg", type: "image/jpeg" } as unknown as Blob);
    fd.append("auto_save", "true");
    return apiFetch<{ model: string; candidate: { merchant?: string; amount?: number; convenience_fee_total?: number } }>(
      "/api/expenses/scan-receipt",
      { method: "POST", body: fd }
    );
  },

  actNudge: (id: string, action: "accepted" | "dismissed") =>
    apiFetch(`/api/nudges/${id}/action?action=${action}`, { method: "PATCH" }),

  claimSavings: (amount: number, reason: string, nudge_id?: string) =>
    apiFetch<{ claimed_inr: number; goal_jar: GoalJar; kanjoos_xp: number }>("/api/goals/claim-savings", {
      method: "POST",
      body: JSON.stringify({ amount, reason, nudge_id }),
    }),

  listUdhaar: () => apiFetch<UdhaarEntry[]>("/api/udhaar"),
  settleUdhaar: (id: string) => apiFetch<UdhaarEntry>(`/api/udhaar/${id}/settle`, { method: "PATCH" }),

  detectCity: (lat: number, lng: number) =>
    apiFetch<{ city: string; has_metro: boolean; metro_name: string | null; bus_name: string }>(
      "/api/transit/detect-city",
      { method: "POST", body: JSON.stringify({ lat, lng }) }
    ),

  analyzeRoute: (payload: {
    origin: string;
    destination: string;
    city?: string;
    actual_auto_fare?: number;
    generate_voice_advice?: boolean;
  }) => apiFetch<Record<string, unknown>>("/api/transit/analyze", { method: "POST", body: JSON.stringify(payload) }),

  listMCP: () => apiFetch<{ connections: MCPConnectionInfo[] }>("/api/food/mcp/connections"),

  updateMCP: (provider: string, mode: "live_mcp" | "sandbox") =>
    apiFetch(`/api/food/mcp/${provider}`, { method: "PATCH", body: JSON.stringify({ mode }) }),

  startMCPOAuth: (provider: string) =>
    apiFetch<{ authorize_url: string; note: string }>(`/api/food/mcp/oauth/${provider}/start`),

  optimizeFood: (payload: { craving: string; city?: string; min_rating?: number; include_recipe?: boolean }) =>
    apiFetch<Record<string, unknown>>("/api/food/optimize", { method: "POST", body: JSON.stringify(payload) }),

  languages: () => apiFetch<{ languages: SarvamLanguage[]; total: number }>("/api/sarvam/languages"),
  personas: () => apiFetch<{ personas: PersonaOption[] }>("/api/sarvam/personas"),

  tts: (text: string, language_code: string, persona: string) =>
    apiFetch<{ audio_base64: string; mime_type: string; model: string }>("/api/sarvam/tts", {
      method: "POST",
      body: JSON.stringify({ text, language_code, persona }),
    }),

  coachChat: (message: string, include_audio = true, language_code?: string) =>
    apiFetch<{ reply: string; model_used: string; audio?: { audio_base64: string; mime_type: string } | null }>(
      "/api/coach/chat",
      { method: "POST", body: JSON.stringify({ message, include_audio, language_code }) }
    ),

  coachVoice: (fileUri: string, languageCode?: string) => {
    const fd = new FormData();
    fd.append("file", { uri: fileUri, name: "coach.m4a", type: "audio/m4a" } as unknown as Blob);
    if (languageCode) fd.append("language_code", languageCode);
    return apiFetch<{
      transcript: string;
      reply: string;
      model_used: string;
      audio?: { audio_base64: string; mime_type: string } | null;
    }>("/api/coach/voice", { method: "POST", body: fd });
  },

  morningBriefing: () =>
    apiFetch<{ reply: string; audio?: { audio_base64: string; mime_type: string } | null }>(
      "/api/coach/briefing?include_audio=true"
    ),
};
