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
} from "@/types/api";

export const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
const TOKEN_KEY = "kanjoos_jwt_token";

export function getStoredToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token: string | null): void {
  if (typeof window === "undefined") return;
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers = new Headers(init.headers || {});
  if (!(init.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }
  const resp = await fetch(`${API_BASE}${path}`, { ...init, headers });
  if (!resp.ok) {
    const errText = await resp.text().catch(() => resp.statusText);
    let detail = errText;
    try {
      detail = JSON.parse(errText).detail || errText;
    } catch {}
    throw new Error(detail || `Request failed (${resp.status})`);
  }
  return resp.json() as Promise<T>;
}

export const api = {
  authStatus: () =>
    apiFetch<{ google_oauth_configured: boolean; google_login_url: string; sarvam_configured: boolean }>(
      "/api/auth/status"
    ),

  demoSignIn: (name = "Aarav Sharma", email = "aarav@kanjoos.app", seed_demo_data = true) =>
    apiFetch<{ access_token: string; user: UserProfile; google_oauth_configured: boolean }>("/api/auth/demo", {
      method: "POST",
      body: JSON.stringify({ name, email, seed_demo_data }),
    }),

  getMe: () => apiFetch<UserProfile>("/api/auth/me"),

  // Short-lived (60 s) ticket for opening /api/sarvam/ws/* sockets without putting the session token in the URL
  wsTicket: () => apiFetch<{ ticket: string; expires_in: number }>("/api/auth/ws-ticket", { method: "POST" }),

  updateOnboarding: (payload: Record<string, unknown>) =>
    apiFetch<UserProfile>("/api/auth/onboarding", {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  seedDemo: () => apiFetch<{ seeded: boolean; user: UserProfile }>("/api/auth/seed-demo", { method: "POST" }),

  updateProfile: (name: string) =>
    apiFetch<UserProfile>("/api/auth/profile", { method: "PATCH", body: JSON.stringify({ name }) }),

  resetAccount: (scope: "preferences" | "expenses" | "full") =>
    apiFetch<{ reset: boolean; scope: string; user: UserProfile }>("/api/auth/reset", {
      method: "POST",
      body: JSON.stringify({ scope }),
    }),

  getDashboard: () => apiFetch<DashboardSummary>("/api/dashboard/summary"),

  listExpenses: (params?: { category?: string; intent_tier?: string; triage_status?: string }) => {
    const q = new URLSearchParams();
    if (params?.category) q.set("category", params.category);
    if (params?.intent_tier) q.set("intent_tier", params.intent_tier);
    if (params?.triage_status) q.set("triage_status", params.triage_status);
    const qs = q.toString() ? `?${q.toString()}` : "";
    return apiFetch<Expense[]>(`/api/expenses${qs}`);
  },

  createExpense: (payload: Record<string, unknown>) =>
    apiFetch<{ expense: Expense; nudge: unknown; commute_analysis: unknown; daily_budget: unknown }>(
      "/api/expenses",
      { method: "POST", body: JSON.stringify(payload) }
    ),

  shiftExpense: (id: string, payload: { category?: string; intent_tier?: string; triage_status?: string }) =>
    apiFetch<Expense>(`/api/expenses/${id}/shift`, { method: "PATCH", body: JSON.stringify(payload) }),

  splitLineItems: (id: string, line_items: LineItem[]) =>
    apiFetch<Expense>(`/api/expenses/${id}/split-items`, {
      method: "PUT",
      body: JSON.stringify({ line_items }),
    }),

  deleteExpense: (id: string) => apiFetch<{ deleted: boolean }>(`/api/expenses/${id}`, { method: "DELETE" }),

  parseText: (text: string, source_modality: "voice" | "sms" | "manual" = "manual", auto_save = true) =>
    apiFetch<{
      raw_input: string;
      redacted_input: string;
      detected_language: string;
      candidates: Array<Record<string, unknown>>;
      saved_expenses: Array<Record<string, unknown>>;
      duplicates_skipped: number;
      sarvam_model_used: string;
    }>("/api/expenses/parse-text", {
      method: "POST",
      body: JSON.stringify({ text, source_modality, auto_save, use_sarvam: true }),
    }),

  parseVoice: (audioBlob: Blob, languageCode?: string, autoSave = false) => {
    const fd = new FormData();
    fd.append("file", audioBlob, "voice.webm");
    if (languageCode) fd.append("language_code", languageCode);
    fd.append("auto_save", String(autoSave));
    return apiFetch<{
      transcript: string;
      stt_model: string;
      detected_language: string;
      parse_result: { candidates: Array<Record<string, unknown>>; saved_expenses: Array<Record<string, unknown>>; sarvam_model_used: string };
    }>("/api/expenses/parse-voice", { method: "POST", body: fd });
  },

  scanReceipt: (file: File, autoSave = false) => {
    const fd = new FormData();
    fd.append("file", file);
    fd.append("auto_save", String(autoSave));
    return apiFetch<{ model: string; candidate: Record<string, unknown>; saved: unknown }>(
      "/api/expenses/scan-receipt",
      { method: "POST", body: fd }
    );
  },

  actNudge: (id: string, action: "accepted" | "dismissed") =>
    apiFetch(`/api/nudges/${id}/action?action=${action}`, { method: "PATCH" }),

  claimSavings: (amount: number, reason: string, goal_jar_id?: string, nudge_id?: string) =>
    apiFetch<{ claimed_inr: number; total_claimed_savings: number; kanjoos_xp: number; goal_jar: GoalJar }>(
      "/api/goals/claim-savings",
      { method: "POST", body: JSON.stringify({ amount, reason, goal_jar_id, nudge_id }) }
    ),

  createGoal: (title: string, target_amount: number) =>
    apiFetch<GoalJar>("/api/goals", { method: "POST", body: JSON.stringify({ title, target_amount }) }),

  listUdhaar: () => apiFetch<UdhaarEntry[]>("/api/udhaar"),
  settleUdhaar: (id: string) => apiFetch<UdhaarEntry>(`/api/udhaar/${id}/settle`, { method: "PATCH" }),

  listBulkItems: () =>
    apiFetch<Array<{ id: string; item_name: string; estimated_price: number; added_from_merchant: string; purchased: boolean }>>(
      "/api/bulk-list"
    ),
  addBulkItem: (item_name: string, estimated_price = 0, added_from_merchant = "Quick-Commerce") =>
    apiFetch("/api/bulk-list", {
      method: "POST",
      body: JSON.stringify({ item_name, estimated_price, added_from_merchant }),
    }),

  // Transit
  listCities: () =>
    apiFetch<{ cities: Array<{ name: string; has_metro: boolean; metro_name: string | null; bus_name: string; lines: string[]; sample_places: string[] }> }>(
      "/api/transit/cities"
    ),
  detectCity: (lat?: number, lng?: number, query_hint?: string) =>
    apiFetch<{ city: string; source: string; has_metro: boolean; metro_name: string | null; bus_name: string }>(
      "/api/transit/detect-city",
      { method: "POST", body: JSON.stringify({ lat, lng, query_hint }) }
    ),
  analyzeRoute: (payload: {
    origin: string;
    destination: string;
    city?: string;
    actual_auto_fare?: number;
    generate_voice_advice?: boolean;
  }) => apiFetch<Record<string, unknown>>("/api/transit/analyze", { method: "POST", body: JSON.stringify(payload) }),
  habitLeaks: () => apiFetch<{ leaks: Array<Record<string, unknown>> }>("/api/transit/habit-leaks"),

  // Food MCP
  listMCP: () => apiFetch<{ connections: MCPConnectionInfo[] }>("/api/food/mcp/connections"),
  updateMCP: (provider: string, mode: "live_mcp" | "sandbox", server_url?: string, access_token?: string) =>
    apiFetch(`/api/food/mcp/${provider}`, {
      method: "PATCH",
      body: JSON.stringify({ mode, server_url, access_token }),
    }),
  startMCPOAuth: (provider: string) =>
    apiFetch<{ provider: string; authorize_url: string; callback_uri: string; note: string }>(
      `/api/food/mcp/oauth/${provider}/start`
    ),
  optimizeFood: (payload: {
    craving: string;
    city?: string;
    min_rating?: number;
    dietary?: string;
    include_recipe?: boolean;
    force_mode?: "auto" | "live_mcp" | "sandbox";
  }) => apiFetch<Record<string, unknown>>("/api/food/optimize", { method: "POST", body: JSON.stringify(payload) }),

  // Sarvam & Voice Coach
  languages: () => apiFetch<{ languages: SarvamLanguage[]; total: number }>("/api/sarvam/languages"),
  personas: () => apiFetch<{ personas: PersonaOption[] }>("/api/sarvam/personas"),
  tts: (text: string, language_code: string, persona: string) =>
    apiFetch<{ audio_base64: string; mime_type: string; model: string; speaker: string }>("/api/sarvam/tts", {
      method: "POST",
      body: JSON.stringify({ text, language_code, persona }),
    }),
  coachChat: (message: string, include_audio = true, language_code?: string) =>
    apiFetch<{ reply: string; model_used: string; audio?: { audio_base64: string; mime_type: string } | null }>(
      "/api/coach/chat",
      { method: "POST", body: JSON.stringify({ message, include_audio, language_code }) }
    ),
  coachVoice: (audioBlob: Blob, languageCode?: string) => {
    const fd = new FormData();
    fd.append("file", audioBlob, "coach.webm");
    if (languageCode) fd.append("language_code", languageCode);
    return apiFetch<{
      transcript: string;
      reply: string;
      stt_model: string;
      model_used: string;
      audio?: { audio_base64: string; mime_type: string } | null;
    }>("/api/coach/voice", { method: "POST", body: fd });
  },
  morningBriefing: (include_audio = true) =>
    apiFetch<{ reply: string; audio?: { audio_base64: string; mime_type: string } | null }>(
      `/api/coach/briefing?include_audio=${include_audio}`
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
    category?: string;
    reason?: string;
    cooloff_hours?: number;
    next_10am_ist?: boolean;
  }) => apiFetch<Record<string, unknown>>("/api/cooloff", { method: "POST", body: JSON.stringify(payload) }),
  coolOffCheckinVoice: (itemId: string) =>
    apiFetch<{ item_id: string; message: string; llm_model: string; audio?: { audio_base64: string; mime_type: string } | null }>(
      `/api/cooloff/${itemId}/checkin-voice?include_audio=true&use_sarvam=true`,
      { method: "POST" }
    ),
  resolveCoolOff: (itemId: string, decision: "resisted" | "bought", goal_jar_id?: string) =>
    apiFetch<Record<string, unknown>>(`/api/cooloff/${itemId}/resolve`, {
      method: "POST",
      body: JSON.stringify({ decision, goal_jar_id: goal_jar_id || null }),
    }),
  deleteCoolOff: (itemId: string) => apiFetch<{ deleted: boolean }>(`/api/cooloff/${itemId}`, { method: "DELETE" }),

  // Feature 2: Splitwise & Flatmates Settlement
  listSplitwiseGroups: () =>
    apiFetch<{
      splitwise_mode: "live" | "sandbox";
      splitwise_key_configured: boolean;
      groups: Array<Record<string, unknown>>;
    }>("/api/splitwise/groups"),
  createSplitwiseGroup: (name: string, members: Array<{ name: string; upi_id?: string; is_self?: boolean }>) =>
    apiFetch<Record<string, unknown>>("/api/splitwise/groups", {
      method: "POST",
      body: JSON.stringify({ name, members }),
    }),
  addGroupExpense: (
    groupId: string,
    payload: {
      description: string;
      amount: number;
      paid_by_member: string;
      split_between: string[];
      sync_my_share_to_budget?: boolean;
    }
  ) =>
    apiFetch<Record<string, unknown>>(`/api/splitwise/groups/${groupId}/expenses`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateSplitwiseConfig: (mode: "live" | "sandbox", api_key?: string) =>
    apiFetch<{ splitwise_mode: string; splitwise_key_configured: boolean }>("/api/splitwise/config", {
      method: "PATCH",
      body: JSON.stringify({ mode, api_key }),
    }),
  syncSplitwise: (forceMode: "auto" | "live" | "sandbox" = "auto") =>
    apiFetch<Record<string, unknown>>(`/api/splitwise/sync?force_mode=${forceMode}`, { method: "POST" }),

  // Feature 3: Subscription Assassin
  auditSubscriptions: () => apiFetch<Record<string, unknown>>("/api/subscriptions/audit"),
  addSubscription: (payload: {
    name: string;
    amount: number;
    category: string;
    billing_day: number;
    billing_cycle?: string;
    logged_uses_this_month?: number;
    fee_savings_this_month?: number;
  }) => apiFetch<Record<string, unknown>>("/api/subscriptions", { method: "POST", body: JSON.stringify(payload) }),
  updateSubscriptionStatus: (subId: string, status: "active" | "paused" | "cancelled") =>
    apiFetch<Record<string, unknown>>(`/api/subscriptions/${subId}/status?status=${status}`, { method: "PATCH" }),
  logSubscriptionUse: (subId: string, feeSavedInr = 0) =>
    apiFetch<Record<string, unknown>>(`/api/subscriptions/${subId}/log-use?fee_saved_inr=${feeSavedInr}`, {
      method: "POST",
    }),

  // Feature 4: Purpose-Annotated Statement Emailer & Bank CSV Audit
  emailStatement: (recipient_email?: string, include_audio_roast = true) =>
    apiFetch<Record<string, unknown>>("/api/statements/email-report", {
      method: "POST",
      body: JSON.stringify({ recipient_email: recipient_email || null, include_audio_roast, use_sarvam: true }),
    }),
  auditBankCsv: (csv_text: string) =>
    apiFetch<Record<string, unknown>>("/api/statements/audit-csv", {
      method: "POST",
      body: JSON.stringify({ csv_text }),
    }),

  // Feature 5: Chillar Auto-Sweep & Sale Shield
  getChillarStatus: () => apiFetch<Record<string, unknown>>("/api/chillar/status"),
  updateChillarSettings: (payload: Record<string, unknown>) =>
    apiFetch<Record<string, unknown>>("/api/chillar/settings", { method: "PATCH", body: JSON.stringify(payload) }),
  logSaleSpend: (merchant: string, amount: number, description = "") =>
    apiFetch<Record<string, unknown>>("/api/chillar/sale-spend", {
      method: "POST",
      body: JSON.stringify({ merchant, amount, description }),
    }),

  // Feature 6: Consent-Based Voice Cloning
  voiceCloneStatus: () => apiFetch<Record<string, unknown>>("/api/voice-clone/status"),
  createVoiceClone: (file: Blob, name: string, consentConfirmed: boolean, gender: string, languageCode?: string) => {
    const fd = new FormData();
    fd.append("file", file, "voice-sample.wav");
    fd.append("name", name);
    fd.append("consent_confirmed", String(consentConfirmed));
    fd.append("gender", gender);
    if (languageCode) fd.append("language_code", languageCode);
    return apiFetch<Record<string, unknown>>("/api/voice-clone/create", { method: "POST", body: fd });
  },
  speakClonedVoice: (text: string, language_code?: string) =>
    apiFetch<{ audio_base64: string; mime_type: string; voice_id: string }>("/api/voice-clone/speak", {
      method: "POST",
      body: JSON.stringify({ text, language_code }),
    }),
  deleteVoiceClone: () => apiFetch<{ cleared: boolean }>("/api/voice-clone", { method: "DELETE" }),

  // Feature 7: Bilingual Receipt Warranty & Tax Vault
  listVaultDocs: () => apiFetch<{ documents: Array<Record<string, unknown>> }>("/api/vault"),
  createVaultDoc: (payload: Record<string, unknown>) =>
    apiFetch<Record<string, unknown>>("/api/vault", { method: "POST", body: JSON.stringify(payload) }),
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
