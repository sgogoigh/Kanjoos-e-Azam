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

export function getToken(): string | null {
  return cachedToken;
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

  // Short-lived (60 s) ticket for opening /api/sarvam/ws/* sockets without putting the session token in the URL
  wsTicket: () => apiFetch<{ ticket: string; expires_in: number }>("/api/auth/ws-ticket", { method: "POST" }),

  updateOnboarding: (payload: Record<string, unknown>) =>
    apiFetch<UserProfile>("/api/auth/onboarding", { method: "PATCH", body: JSON.stringify(payload) }),

  resetAccount: (scope: "preferences" | "expenses" | "full") =>
    apiFetch<{ reset: boolean; scope: string; user: UserProfile }>("/api/auth/reset", {
      method: "POST",
      body: JSON.stringify({ scope }),
    }),

  getDashboard: () => apiFetch<DashboardSummary>("/api/dashboard/summary"),

  listExpenses: () => apiFetch<Expense[]>("/api/expenses"),

  shiftExpense: (id: string, payload: { intent_tier?: string; triage_status?: string }) =>
    apiFetch<Expense>(`/api/expenses/${id}/shift`, { method: "PATCH", body: JSON.stringify(payload) }),

  deleteExpense: (id: string) => apiFetch<{ deleted: boolean }>(`/api/expenses/${id}`, { method: "DELETE" }),

  splitLineItems: (id: string, line_items: LineItem[]) =>
    apiFetch<Expense>(`/api/expenses/${id}/split-items`, { method: "PUT", body: JSON.stringify({ line_items }) }),

  parseText: (
    text: string,
    source_modality: "voice" | "sms" | "manual" = "manual",
    auto_save = true,
    client_request_id?: string
  ) =>
    apiFetch<{ saved_expenses: unknown[]; duplicates_skipped: number; sarvam_model_used: string }>(
      "/api/expenses/parse-text",
      {
        method: "POST",
        // client_request_id lets the server drop a retried copy of the same entry (offline queue)
        body: JSON.stringify({ text, source_modality, auto_save, use_sarvam: true, client_request_id }),
      }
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

  // Sprint 2: Full 22-Language UI Localization
  uiStrings: (languageCode: string) =>
    apiFetch<{ language_code: string; strings: Record<string, string>; cached: boolean; model: string }>(
      `/api/sarvam/ui-strings/${encodeURIComponent(languageCode)}`
    ),

  // Feature 1: 24-Hour "Pause & Cool-Off" Vault
  listCoolOff: () => apiFetch<Record<string, unknown>>("/api/cooloff"),
  parkCoolOff: (payload: {
    item_name: string;
    merchant: string;
    amount: number;
    reason?: string;
    cooloff_hours?: number;
    next_10am_ist?: boolean;
  }) => apiFetch<Record<string, unknown>>("/api/cooloff", { method: "POST", body: JSON.stringify(payload) }),
  coolOffCheckinVoice: (itemId: string) =>
    apiFetch<{ message: string; audio?: { audio_base64: string; mime_type: string } | null }>(
      `/api/cooloff/${itemId}/checkin-voice?include_audio=true&use_sarvam=true`,
      { method: "POST" }
    ),
  resolveCoolOff: (itemId: string, decision: "resisted" | "bought") =>
    apiFetch<Record<string, unknown>>(`/api/cooloff/${itemId}/resolve`, {
      method: "POST",
      body: JSON.stringify({ decision }),
    }),

  // Feature 2: Splitwise & Flatmates
  listSplitwiseGroups: () =>
    apiFetch<{
      splitwise_mode: "live" | "sandbox";
      splitwise_key_configured: boolean;
      groups: Array<Record<string, unknown>>;
    }>("/api/splitwise/groups"),
  syncSplitwise: (forceMode: "auto" | "live" | "sandbox" = "auto") =>
    apiFetch<Record<string, unknown>>(`/api/splitwise/sync?force_mode=${forceMode}`, { method: "POST" }),
  updateSplitwiseConfig: (mode: "live" | "sandbox", api_key?: string) =>
    apiFetch<Record<string, unknown>>("/api/splitwise/config", {
      method: "PATCH",
      body: JSON.stringify({ mode, api_key }),
    }),
  addGroupExpense: (
    groupId: string,
    payload: { description: string; amount: number; paid_by_member: string; split_between: string[]; sync_my_share_to_budget?: boolean }
  ) =>
    apiFetch<Record<string, unknown>>(`/api/splitwise/groups/${groupId}/expenses`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  // Feature 3: Subscription Assassin
  auditSubscriptions: () => apiFetch<Record<string, unknown>>("/api/subscriptions/audit"),
  updateSubscriptionStatus: (subId: string, status: "active" | "paused" | "cancelled") =>
    apiFetch<Record<string, unknown>>(`/api/subscriptions/${subId}/status?status=${status}`, { method: "PATCH" }),
  logSubscriptionUse: (subId: string, feeSavedInr = 0) =>
    apiFetch<Record<string, unknown>>(`/api/subscriptions/${subId}/log-use?fee_saved_inr=${feeSavedInr}`, {
      method: "POST",
    }),

  // Feature 4: Purpose-Annotated Statement Emailer
  emailStatement: (recipient_email?: string, include_audio_roast = true) =>
    apiFetch<Record<string, unknown>>("/api/statements/email-report", {
      method: "POST",
      body: JSON.stringify({ recipient_email: recipient_email || null, include_audio_roast, use_sarvam: true }),
    }),

  // Feature 5: Chillar & Sale Shield
  getChillarStatus: () => apiFetch<Record<string, unknown>>("/api/chillar/status"),
  updateChillarSettings: (payload: Record<string, unknown>) =>
    apiFetch<Record<string, unknown>>("/api/chillar/settings", { method: "PATCH", body: JSON.stringify(payload) }),
  logSaleSpend: (merchant: string, amount: number, description = "") =>
    apiFetch<Record<string, unknown>>("/api/chillar/sale-spend", {
      method: "POST",
      body: JSON.stringify({ merchant, amount, description }),
    }),

  // Feature 6: Consent Voice Cloning
  voiceCloneStatus: () => apiFetch<Record<string, unknown>>("/api/voice-clone/status"),
  createVoiceCloneNative: (fileUri: string, name: string, consentConfirmed: boolean, gender: string, languageCode?: string) => {
    const fd = new FormData();
    fd.append("file", { uri: fileUri, name: "clone.m4a", type: "audio/m4a" } as unknown as Blob);
    fd.append("name", name);
    fd.append("consent_confirmed", String(consentConfirmed));
    fd.append("gender", gender);
    if (languageCode) fd.append("language_code", languageCode);
    return apiFetch<Record<string, unknown>>("/api/voice-clone/create", { method: "POST", body: fd });
  },
  speakClonedVoice: (text: string, language_code?: string) =>
    apiFetch<{ audio_base64: string; mime_type: string }>("/api/voice-clone/speak", {
      method: "POST",
      body: JSON.stringify({ text, language_code }),
    }),

  // Feature 7: Bilingual Warranty & Tax Vault
  listVaultDocs: () => apiFetch<{ documents: Array<Record<string, unknown>> }>("/api/vault"),
  translateVaultDoc: (docId: string, target_language_code: string) =>
    apiFetch<{ document: Record<string, unknown>; model_used: string }>(`/api/vault/${docId}/translate`, {
      method: "POST",
      body: JSON.stringify({ target_language_code, use_sarvam: true }),
    }),

  // Feature 8: WhatsApp & Telegram Bot Simulator
  simulateBot: (channel: "whatsapp" | "telegram", message: string) =>
    apiFetch<Record<string, unknown>>("/api/bot/simulate", {
      method: "POST",
      body: JSON.stringify({ channel, message, use_sarvam: true }),
    }),
};
