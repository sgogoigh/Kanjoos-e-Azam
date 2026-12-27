"use client";

import { useEffect, useRef, useState } from "react";
import {
  Bot,
  CheckCircle2,
  Clock,
  Coins,
  CreditCard,
  Download,
  FileCheck2,
  Languages,
  Mail,
  Mic,
  Plus,
  RefreshCw,
  Send,
  ShieldAlert,
  ShoppingBag,
  Snowflake,
  Square,
  Trash2,
  Users,
  Volume2,
} from "lucide-react";
import { api, API_BASE } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { formatINR, playBase64Audio } from "@/lib/platform";
import type { SarvamLanguage, UserProfile } from "@/types/api";

type ToolSubTab = "cooloff" | "splitwise" | "subs" | "statement" | "chillar" | "clone" | "vault" | "bots";

interface Props {
  user: UserProfile;
  onRefreshWorkspace: () => void;
}

const SAMPLE_BANK_CSV = `Date,Narration,Debit
2026-12-27,UPI/DR/892193/ZOMATO/HDFC,395
2026-12-27,UPI/DR/672811/BLINKIT/ICICI,268
2026-12-26,UPI/DR/991100/UBERINDIA/SBI,215
2026-12-25,UPI/DR/442211/MYSTERY-MERCHANT,890`;

export default function MoneyToolsPanel({ user, onRefreshWorkspace }: Props) {
  const { t } = useI18n();
  const [subTab, setSubTab] = useState<ToolSubTab>("cooloff");
  const [statusBanner, setStatusBanner] = useState<string | null>(null);

  // F1: 24-Hour "Pause & Cool-Off" Vault
  const [cooloffData, setCooloffData] = useState<Record<string, unknown> | null>(null);
  const [coItemName, setCoItemName] = useState("");
  const [coMerchant, setCoMerchant] = useState("Myntra");
  const [coAmount, setCoAmount] = useState("");
  const [coReason, setCoReason] = useState("");
  const [coWakeMode, setCoWakeMode] = useState<"24h" | "10am" | "48h">("10am");
  const [coBusy, setCoBusy] = useState(false);
  const [coSpeakingId, setCoSpeakingId] = useState<string | null>(null);
  const [coVoiceReply, setCoVoiceReply] = useState<Record<string, string>>({});

  // F2: Splitwise
  const [swMode, setSwMode] = useState<"live" | "sandbox">("sandbox");
  const [swKeyConfigured, setSwKeyConfigured] = useState(false);
  const [swApiKeyInput, setSwApiKeyInput] = useState("");
  const [groups, setGroups] = useState<Array<Record<string, unknown>>>([]);
  const [swBusy, setSwBusy] = useState(false);
  const [newExpDesc, setNewExpDesc] = useState("");
  const [newExpAmt, setNewExpAmt] = useState("");
  const [newExpPayer, setNewExpPayer] = useState("You");

  // F3: Subscriptions
  const [subAudit, setSubAudit] = useState<Record<string, unknown> | null>(null);
  const [newSubName, setNewSubName] = useState("");
  const [newSubAmt, setNewSubAmt] = useState("");
  const [newSubCat, setNewSubCat] = useState("entertainment");

  // F4: Email Annotated Statement & Bank CSV
  const [recipientEmail, setRecipientEmail] = useState(user.email || "");
  const [statementResult, setStatementResult] = useState<Record<string, unknown> | null>(null);
  const [statementBusy, setStatementBusy] = useState(false);
  const [showHtmlPreview, setShowHtmlPreview] = useState(false);
  const [bankCsv, setBankCsv] = useState(SAMPLE_BANK_CSV);
  const [csvAuditResult, setCsvAuditResult] = useState<Record<string, unknown> | null>(null);

  // F5: Chillar & Sale Shield
  const [chillar, setChillar] = useState<Record<string, unknown> | null>(null);
  const [saleName, setSaleName] = useState("Diwali / Big Billion Shield");
  const [saleCap, setSaleCap] = useState("5000");
  const [saleMerchant, setSaleMerchant] = useState("Flipkart");
  const [saleAmt, setSaleAmt] = useState("1450");

  // F6: Consent Voice Cloning
  const [cloneStatus, setCloneStatus] = useState<Record<string, unknown> | null>(null);
  const [cloneName, setCloneName] = useState("My Kanjoos Voice");
  const [cloneGender, setCloneGender] = useState("male");
  const [cloneConsent, setCloneConsent] = useState(false);
  const [cloneSample, setCloneSample] = useState<Blob | null>(null);
  const [cloneRecording, setCloneRecording] = useState(false);
  const [cloneTestText, setCloneTestText] = useState("Was that really necessary? Save ₹200 for your Goa jar!");
  const [cloneBusy, setCloneBusy] = useState(false);
  const mrRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  // F7: Bilingual Warranty & Tax Vault
  const [vaultDocs, setVaultDocs] = useState<Array<Record<string, unknown>>>([]);
  const [languages, setLanguages] = useState<SarvamLanguage[]>([]);
  const [vaultTargetLang, setVaultTargetLang] = useState("en-IN");
  const [vaultTitle, setVaultTitle] = useState("");
  const [vaultMerchant, setVaultMerchant] = useState("");
  const [vaultAmount, setVaultAmount] = useState("");
  const [vaultType, setVaultType] = useState("warranty");
  const [vaultExpiry, setVaultExpiry] = useState("2027-12-27");
  const [vaultText, setVaultText] = useState("");
  const [translatingId, setTranslatingId] = useState<string | null>(null);

  // F8: WhatsApp & Telegram Bot Simulator
  const [botChannel, setBotChannel] = useState<"whatsapp" | "telegram">("whatsapp");
  const [botInput, setBotInput] = useState("Auto 140, Chai 25, Blinkit 230 milk and chips");
  const [botHistory, setBotHistory] = useState<Array<{ channel: string; user: string; reply: string }>>([]);
  const [botBusy, setBotBusy] = useState(false);

  function notify(msg: string) {
    setStatusBanner(msg);
    setTimeout(() => setStatusBanner(null), 5000);
  }

  async function loadCoolOff() {
    setCooloffData(await api.listCoolOff());
  }

  async function loadSplitwise() {
    const r = await api.listSplitwiseGroups();
    setSwMode(r.splitwise_mode);
    setSwKeyConfigured(r.splitwise_key_configured);
    setGroups(r.groups);
  }

  async function loadSubs() {
    setSubAudit(await api.auditSubscriptions());
  }

  async function loadChillar() {
    const c = await api.getChillarStatus();
    setChillar(c);
    const shield = c.sale_shield as Record<string, unknown> | undefined;
    if (shield?.name) setSaleName(String(shield.name));
    if (shield?.cap_inr) setSaleCap(String(shield.cap_inr));
  }

  async function loadClone() {
    setCloneStatus(await api.voiceCloneStatus());
  }

  async function loadVault() {
    const [v, l] = await Promise.all([api.listVaultDocs(), api.languages()]);
    setVaultDocs(v.documents);
    setLanguages(l.languages);
  }

  useEffect(() => {
    loadCoolOff().catch(() => {});
    loadSplitwise().catch(() => {});
    loadSubs().catch(() => {});
    loadChillar().catch(() => {});
    loadClone().catch(() => {});
    loadVault().catch(() => {});
  }, []);

  const SUBTABS: Array<{ id: ToolSubTab; label: string; icon: typeof Users }> = [
    { id: "cooloff", label: t("tool_cooloff"), icon: Snowflake },
    { id: "splitwise", label: t("tool_splitwise"), icon: Users },
    { id: "subs", label: t("tool_subscriptions"), icon: CreditCard },
    { id: "statement", label: t("tool_email_statement"), icon: Mail },
    { id: "chillar", label: t("tool_chillar_shield"), icon: Coins },
    { id: "clone", label: t("tool_voice_clone"), icon: Mic },
    { id: "vault", label: t("tool_vault"), icon: FileCheck2 },
    { id: "bots", label: t("tool_bots"), icon: Bot },
  ];

  // ── Handlers ───────────────────────────────────────────────────────────────

  async function handleParkCoolOff() {
    const amt = Number(coAmount);
    if (!coItemName.trim() || !amt || amt <= 0) return;
    setCoBusy(true);
    try {
      const res = await api.parkCoolOff({
        item_name: coItemName.trim(),
        merchant: coMerchant.trim() || "Online Store",
        amount: amt,
        reason: coReason.trim(),
        cooloff_hours: coWakeMode === "48h" ? 48 : 24,
        next_10am_ist: coWakeMode === "10am",
      });
      setCooloffData(res.summary as Record<string, unknown>);
      const risk = res.risk_analysis as Record<string, unknown> | undefined;
      notify(
        `🧊 Parked "${coItemName.trim()}" (${formatINR(amt)})! ${String(risk?.explanation || "Check back at 10 AM tomorrow!")}`
      );
      setCoItemName("");
      setCoAmount("");
      setCoReason("");
    } catch (e) {
      notify(`Cool-Off error: ${(e as Error).message}`);
    } finally {
      setCoBusy(false);
    }
  }

  async function handleCoolOffVoice(itemId: string) {
    setCoSpeakingId(itemId);
    try {
      const res = await api.coolOffCheckinVoice(itemId);
      setCoVoiceReply((prev) => ({ ...prev, [itemId]: res.message }));
      if (res.audio?.audio_base64) {
        await playBase64Audio(res.audio.audio_base64, res.audio.mime_type);
      }
    } catch (e) {
      notify(`Voice check-in error: ${(e as Error).message}`);
    } finally {
      setCoSpeakingId(null);
    }
  }

  async function handleResolveCoolOff(itemId: string, decision: "resisted" | "bought") {
    const res = await api.resolveCoolOff(itemId, decision);
    setCooloffData(res.summary as Record<string, unknown>);
    notify(String(res.message || "Cool-Off item updated!"));
    onRefreshWorkspace();
  }

  async function handleSyncSplitwise() {
    setSwBusy(true);
    try {
      const res = await api.syncSplitwise(swMode);
      notify(
        `Synced ${res.imported_count} Splitwise expense(s) (${res.mode} mode) — your personal share ${formatINR(
          Number(res.total_personal_share_synced_inr || 0)
        )} added to budget!`
      );
      await loadSplitwise();
      onRefreshWorkspace();
    } catch (e) {
      notify(`Splitwise sync error: ${(e as Error).message}`);
    } finally {
      setSwBusy(false);
    }
  }

  async function handleSaveSplitwiseConfig(nextMode: "live" | "sandbox") {
    await api.updateSplitwiseConfig(nextMode, swApiKeyInput || undefined);
    setSwMode(nextMode);
    if (swApiKeyInput) setSwKeyConfigured(true);
    setSwApiKeyInput("");
    notify(`Splitwise mode set to ${nextMode.toUpperCase()}`);
  }

  async function handleAddGroupExpense(groupId: string, memberNames: string[]) {
    const amt = Number(newExpAmt);
    if (!newExpDesc.trim() || !amt || amt <= 0) return;
    await api.addGroupExpense(groupId, {
      description: newExpDesc.trim(),
      amount: amt,
      paid_by_member: newExpPayer || memberNames[0] || "You",
      split_between: memberNames,
      sync_my_share_to_budget: true,
    });
    setNewExpDesc("");
    setNewExpAmt("");
    notify("Shared expense added & your personal share synced to Daily Safe-to-Spend!");
    await loadSplitwise();
    onRefreshWorkspace();
  }

  async function handleAddSub() {
    const amt = Number(newSubAmt);
    if (!newSubName.trim() || !amt) return;
    setSubAudit(
      await api.addSubscription({
        name: newSubName.trim(),
        amount: amt,
        category: newSubCat,
        billing_day: 12,
        logged_uses_this_month: 0,
      })
    );
    setNewSubName("");
    setNewSubAmt("");
    notify("Subscription added to ROI Assassin!");
  }

  async function handleSendStatement() {
    setStatementBusy(true);
    try {
      const res = await api.emailStatement(recipientEmail, true);
      setStatementResult(res);
      notify(
        res.delivery_mode === "smtp_sent"
          ? `✅ Purpose-annotated spending statement emailed to ${res.recipient_email}!`
          : `📧 Purpose-annotated report ready for ${res.recipient_email} (configure SMTP_* in .env for live email dispatch — preview & CSV ready below!)`
      );
    } catch (e) {
      notify(`Statement generation failed: ${(e as Error).message}`);
    } finally {
      setStatementBusy(false);
    }
  }

  function downloadCsvFile() {
    if (!statementResult?.csv_content) return;
    const blob = new Blob([String(statementResult.csv_content)], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `kanjoos-purpose-annotated-statement.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleAuditCsv() {
    const res = await api.auditBankCsv(bankCsv);
    setCsvAuditResult(res);
  }

  async function toggleCloneRecord() {
    if (cloneRecording) {
      mrRef.current?.stop();
      setCloneRecording(false);
      return;
    }
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const mr = new MediaRecorder(stream);
    chunksRef.current = [];
    mr.ondataavailable = (ev) => ev.data.size > 0 && chunksRef.current.push(ev.data);
    mr.onstop = () => {
      stream.getTracks().forEach((tr) => tr.stop());
      setCloneSample(new Blob(chunksRef.current, { type: mr.mimeType || "audio/wav" }));
    };
    mrRef.current = mr;
    mr.start();
    setCloneRecording(true);
  }

  async function handleCreateClone() {
    if (!cloneConsent) {
      notify("Please confirm explicit speaker consent first.");
      return;
    }
    if (!cloneSample) {
      notify("Record or upload a 5–20 second clear voice sample first.");
      return;
    }
    setCloneBusy(true);
    try {
      await api.createVoiceClone(cloneSample, cloneName, cloneConsent, cloneGender, user.preferred_language);
      await loadClone();
      notify(`🎙️ Cloned voice "${cloneName}" created via Sarvam Voice Cloning!`);
    } catch (e) {
      notify(`Voice cloning error: ${(e as Error).message}`);
    } finally {
      setCloneBusy(false);
    }
  }

  async function handleSpeakClone() {
    setCloneBusy(true);
    try {
      const res = await api.speakClonedVoice(cloneTestText, user.preferred_language);
      await playBase64Audio(res.audio_base64, res.mime_type);
    } catch (e) {
      notify(`Cloned voice playback error: ${(e as Error).message}`);
    } finally {
      setCloneBusy(false);
    }
  }

  async function handleAddVault() {
    if (!vaultTitle.trim()) return;
    await api.createVaultDoc({
      title: vaultTitle.trim(),
      doc_type: vaultType,
      merchant: vaultMerchant.trim() || "Merchant",
      amount: Number(vaultAmount) || 0,
      warranty_expiry_date: vaultType === "warranty" ? vaultExpiry : null,
      source_language: user.preferred_language,
      extracted_text: vaultText.trim() || `${vaultTitle.trim()} — ₹${vaultAmount || 0}`,
    });
    setVaultTitle("");
    setVaultMerchant("");
    setVaultAmount("");
    setVaultText("");
    await loadVault();
    notify("Document saved to Bilingual Warranty & Tax Vault!");
  }

  async function handleTranslateVault(docId: string) {
    setTranslatingId(docId);
    try {
      await api.translateVaultDoc(docId, vaultTargetLang);
      await loadVault();
      notify(`Translated receipt to ${vaultTargetLang} via Sarvam Translate!`);
    } finally {
      setTranslatingId(null);
    }
  }

  async function handleBotSim() {
    if (!botInput.trim()) return;
    setBotBusy(true);
    try {
      const res = await api.simulateBot(botChannel, botInput.trim());
      setBotHistory((prev) => [
        { channel: botChannel, user: botInput.trim(), reply: String(res.bot_reply || "") },
        ...prev,
      ]);
      setBotInput("");
      onRefreshWorkspace();
    } finally {
      setBotBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      {/* Horizontal Sub-Navigation Pills */}
      <div className="flex flex-wrap gap-2">
        {SUBTABS.map((item) => {
          const Icon = item.icon;
          const active = subTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setSubTab(item.id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl text-xs font-extrabold transition cursor-pointer ${
                active
                  ? "bg-[#122620] text-white shadow-sm"
                  : "bg-white border border-[#EAE2D6] text-[#6B655E] hover:text-[#122620]"
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {item.label}
            </button>
          );
        })}
      </div>

      {statusBanner && (
        <div className="rounded-2xl bg-emerald-900 text-white px-4 py-2.5 text-xs font-bold">{statusBanner}</div>
      )}

      {/* ── F1: 24-HOUR "PAUSE & COOL-OFF" VAULT (ANTI-IMPULSE CART BLOCKER) ── */}
      {subTab === "cooloff" && (
        <div className="space-y-4">
          <div className="rounded-3xl bg-[#122620] text-white p-5 grid sm:grid-cols-3 gap-4">
            <div>
              <p className="text-[11px] uppercase text-emerald-200 font-bold">Parked in Cool-Off Vault</p>
              <p className="text-2xl font-extrabold tabular-nums">
                {formatINR(Number(cooloffData?.active_parked_inr || 0))}
              </p>
            </div>
            <div>
              <p className="text-[11px] uppercase text-amber-200 font-bold">Resisted &amp; Dropped into Jars</p>
              <p className="text-2xl font-extrabold tabular-nums text-amber-300">
                {formatINR(Number(cooloffData?.total_resisted_inr || 0))}
              </p>
            </div>
            <div>
              <p className="text-[11px] uppercase text-sky-200 font-bold">Ready for 10 AM Check-In</p>
              <p className="text-2xl font-extrabold tabular-nums text-sky-300">
                {String(cooloffData?.ready_count || 0)} item(s)
              </p>
            </div>
          </div>

          {/* Park a Temptation Card */}
          <div className="rounded-3xl bg-white border border-[#EAE2D6] p-5 space-y-3">
            <div>
              <h3 className="text-base font-extrabold text-[#122620] flex items-center gap-2">
                <Snowflake className="w-4 h-4 text-[#0F766E]" /> {t("tool_cooloff")}
              </h3>
              <p className="text-xs text-[#6B655E]">
                Tempted by a midnight Myntra, Amazon, Flipkart, or Instamart buy? Park it here — Sarvam Prism scores regret risk, and tomorrow at 10 AM Bulbul checks in so you can drop the saved rupees straight into your Goal Jar!
              </p>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {[
                { name: "Puma RS-X Sneakers", merchant: "Myntra", amount: "2499", reason: "Midnight sneaker reel" },
                { name: "Wireless Gaming Mouse", merchant: "Amazon", amount: "1899", reason: "Lightning deal" },
                { name: "Midnight Gelato + Brownies", merchant: "Swiggy Instamart", amount: "460", reason: "11:45 PM craving" },
              ].map((ex) => (
                <button
                  key={ex.name}
                  type="button"
                  onClick={() => {
                    setCoItemName(ex.name);
                    setCoMerchant(ex.merchant);
                    setCoAmount(ex.amount);
                    setCoReason(ex.reason);
                  }}
                  className="text-[11px] px-2.5 py-1 rounded-full bg-[#FAF7F2] hover:bg-amber-50 border border-[#EAE2D6] font-semibold cursor-pointer"
                >
                  Try: {ex.merchant} ₹{ex.amount} ({ex.name})
                </button>
              ))}
            </div>

            <div className="grid sm:grid-cols-4 gap-2">
              <input
                value={coItemName}
                onChange={(e) => setCoItemName(e.target.value)}
                placeholder="What do you want to buy? (e.g. Sneakers)"
                className="sm:col-span-2 rounded-xl border border-[#EAE2D6] bg-[#FAF7F2] px-3 py-2 text-xs"
              />
              <input
                value={coMerchant}
                onChange={(e) => setCoMerchant(e.target.value)}
                placeholder="Myntra / Amazon / Flipkart"
                className="rounded-xl border border-[#EAE2D6] bg-[#FAF7F2] px-3 py-2 text-xs"
              />
              <input
                type="number"
                value={coAmount}
                onChange={(e) => setCoAmount(e.target.value)}
                placeholder="₹ Amount"
                className="rounded-xl border border-[#EAE2D6] bg-[#FAF7F2] px-3 py-2 text-xs"
              />
              <input
                value={coReason}
                onChange={(e) => setCoReason(e.target.value)}
                placeholder="Why right now? (e.g. Midnight Instagram ad)"
                className="sm:col-span-2 rounded-xl border border-[#EAE2D6] bg-[#FAF7F2] px-3 py-2 text-xs"
              />
              <select
                value={coWakeMode}
                onChange={(e) => setCoWakeMode(e.target.value as "24h" | "10am" | "48h")}
                className="rounded-xl border border-[#EAE2D6] bg-[#FAF7F2] px-3 py-2 text-xs font-bold"
              >
                <option value="10am">Wake Tomorrow 10:00 AM IST</option>
                <option value="24h">Freeze for 24 Hours</option>
                <option value="48h">Deep Freeze (48 Hours)</option>
              </select>
              <button
                onClick={handleParkCoolOff}
                disabled={coBusy || !coItemName.trim() || !coAmount}
                className="rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white px-4 py-2 text-xs font-extrabold disabled:opacity-40 cursor-pointer"
              >
                {coBusy ? "Scoring with Prism..." : "🧊 Park & Cool Off"}
              </button>
            </div>
          </div>

          {/* Parked & Ready-for-Check-In Items */}
          <div className="grid md:grid-cols-2 gap-3">
            {((cooloffData?.items as Array<Record<string, unknown>>) || []).map((item) => {
              const id = String(item.id);
              const disp = String(item.display_status || item.status);
              const isReady = disp === "ready_check_in";
              const isCooling = item.status === "cooling";
              const riskLabel = String(item.regret_risk_label || "high");
              const riskPct = Math.round(Number(item.impulse_regret_score || 0) * 100);
              return (
                <div
                  key={id}
                  className={`rounded-3xl p-4 space-y-3 border ${
                    isReady
                      ? "bg-amber-50/70 border-amber-300 shadow-sm"
                      : item.status === "resisted"
                      ? "bg-emerald-50/60 border-emerald-200"
                      : "bg-white border-[#EAE2D6]"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full inline-flex items-center gap-1 ${
                            isReady
                              ? "bg-amber-200 text-amber-950"
                              : item.status === "resisted"
                              ? "bg-emerald-200 text-emerald-950"
                              : "bg-sky-100 text-sky-900"
                          }`}
                        >
                          <Clock className="w-3 h-3" /> {String(item.countdown_label)}
                        </span>
                        <span
                          className={`text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full ${
                            riskLabel === "high"
                              ? "bg-rose-100 text-rose-800"
                              : riskLabel === "medium"
                              ? "bg-amber-100 text-amber-800"
                              : "bg-emerald-100 text-emerald-800"
                          }`}
                        >
                          {riskPct}% Regret ({String(item.prism_model)})
                        </span>
                      </div>
                      <h4 className="font-extrabold text-sm text-[#122620] mt-1.5">{String(item.item_name)}</h4>
                      <p className="text-xs text-[#6B655E]">
                        {String(item.merchant)}
                        {item.reason ? ` · ${String(item.reason)}` : ""}
                      </p>
                    </div>
                    <span className="text-lg font-extrabold tabular-nums text-[#122620]">
                      {formatINR(Number(item.amount || 0))}
                    </span>
                  </div>

                  {coVoiceReply[id] && (
                    <p className="text-xs bg-white/90 border border-[#EAE2D6] rounded-xl p-2.5 italic text-[#1C1917]">
                      &ldquo;{coVoiceReply[id]}&rdquo;
                    </p>
                  )}

                  {isCooling && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      <button
                        onClick={() => handleCoolOffVoice(id)}
                        disabled={coSpeakingId === id}
                        className="inline-flex items-center gap-1 rounded-xl bg-[#122620] text-white px-3 py-1.5 text-[11px] font-bold cursor-pointer"
                      >
                        <Volume2 className="w-3.5 h-3.5" />{" "}
                        {coSpeakingId === id ? "Speaking..." : "10 AM Voice Check-In"}
                      </button>
                      <button
                        onClick={() => handleResolveCoolOff(id, "resisted")}
                        className="rounded-xl bg-[#0F766E] hover:bg-emerald-800 text-white px-3 py-1.5 text-[11px] font-extrabold cursor-pointer"
                      >
                        🎉 Skip — Drop {formatINR(Number(item.amount || 0))} to Jar (+50 XP)
                      </button>
                      <button
                        onClick={() => handleResolveCoolOff(id, "bought")}
                        className="inline-flex items-center gap-1 rounded-xl bg-white border border-[#EAE2D6] px-2.5 py-1.5 text-[11px] font-bold text-[#6B655E] hover:text-[#122620] cursor-pointer"
                      >
                        <ShoppingBag className="w-3 h-3" /> Still Buy
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ── F2: SPLITWISE & FLATMATES SETTLEMENT ── */}
      {subTab === "splitwise" && (
        <div className="space-y-4">
          <div className="rounded-3xl bg-white border border-[#EAE2D6] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-extrabold text-[#122620]">{t("tool_splitwise")}</h3>
                <p className="text-xs text-[#6B655E]">
                  Connect live Splitwise API v3.0 (or realistic Sandbox) to pull shared expenses, sync ONLY your personal share to Daily Safe-to-Spend, and settle in minimal UPI transfers.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => handleSaveSplitwiseConfig(swMode === "sandbox" ? "live" : "sandbox")}
                  className={`px-3 py-1.5 rounded-xl text-xs font-extrabold cursor-pointer ${
                    swMode === "live" ? "bg-emerald-100 text-emerald-900" : "bg-amber-100 text-amber-900"
                  }`}
                >
                  Mode: {swMode === "live" ? "Live Splitwise API" : "Sandbox Demo"}
                </button>
                <button
                  onClick={handleSyncSplitwise}
                  disabled={swBusy}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F766E] hover:bg-emerald-800 text-white px-3.5 py-2 text-xs font-extrabold cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${swBusy ? "animate-spin" : ""}`} /> Sync Splitwise → Budget
                </button>
              </div>
            </div>

            {swMode === "live" && (
              <div className="flex flex-wrap gap-2 items-center bg-[#FAF7F2] p-3 rounded-2xl border border-[#EAE2D6]">
                <input
                  type="password"
                  value={swApiKeyInput}
                  onChange={(e) => setSwApiKeyInput(e.target.value)}
                  placeholder={swKeyConfigured ? "Splitwise API Key saved (enter new key to update)" : "Paste Splitwise Personal API Key"}
                  className="flex-1 min-w-[220px] rounded-xl bg-white border border-[#EAE2D6] px-3 py-1.5 text-xs"
                />
                <button
                  onClick={() => handleSaveSplitwiseConfig("live")}
                  className="rounded-xl bg-[#122620] text-white px-3 py-1.5 text-xs font-bold cursor-pointer"
                >
                  Save Key
                </button>
              </div>
            )}
          </div>

          {groups.map((g) => {
            const members = (g.members as Array<{ id: string; name: string; upi_id?: string }>) || [];
            const settlement = (g.settlement as Record<string, unknown>) || {};
            const transfers = (settlement.minimal_transfers as Array<Record<string, unknown>>) || [];
            const netBalances = (settlement.net_balances as Record<string, number>) || {};
            const exps = (g.expenses as Array<Record<string, unknown>>) || [];
            return (
              <div key={String(g.id)} className="rounded-3xl bg-white border border-[#EAE2D6] p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="font-extrabold text-sm text-[#122620]">{String(g.name)}</h4>
                    <p className="text-xs text-[#6B655E]">
                      Total Group Spend: <strong className="tabular-nums">{formatINR(Number(settlement.total_group_spend || 0))}</strong> ·{" "}
                      {members.map((m) => m.name).join(", ")}
                    </p>
                  </div>
                  <span className="text-xs font-extrabold px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-800">
                    {transfers.length} Minimal UPI Transfer(s)
                  </span>
                </div>

                {/* Member Net Balances */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {Object.entries(netBalances).map(([name, bal]) => (
                    <div key={name} className="rounded-2xl bg-[#FAF7F2] border border-[#EAE2D6] p-3">
                      <p className="text-xs font-bold text-[#122620]">{name}</p>
                      <p className={`text-sm font-extrabold tabular-nums ${bal >= 0 ? "text-emerald-700" : "text-rose-700"}`}>
                        {bal >= 0 ? `+${formatINR(bal)}` : formatINR(bal)}
                      </p>
                      <p className="text-[10px] text-[#6B655E]">{bal >= 0 ? "Gets back" : "Owes"}</p>
                    </div>
                  ))}
                </div>

                {/* Minimal Transfers + 1-Tap UPI Pay */}
                {transfers.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs font-extrabold uppercase tracking-wider text-[#6B655E]">Settle Up (Optimal Transfers)</p>
                    {transfers.map((tr, idx) => (
                      <div
                        key={idx}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-emerald-50/70 border border-emerald-200 px-3.5 py-2.5"
                      >
                        <span className="text-xs font-bold text-[#122620]">
                          <strong>{String(tr.from)}</strong> pays <strong>{String(tr.to)}</strong>{" "}
                          <span className="text-emerald-800 font-extrabold">{formatINR(Number(tr.amount_inr || 0))}</span>
                        </span>
                        <a
                          href={String(tr.upi_link)}
                          className="rounded-xl bg-[#122620] text-white px-3 py-1 text-[11px] font-bold hover:bg-emerald-900"
                        >
                          Pay via UPI ↗
                        </a>
                      </div>
                    ))}
                  </div>
                )}

                {/* Quick Add Shared Expense */}
                <div className="flex flex-wrap gap-2 pt-2 border-t border-[#EAE2D6]">
                  <input
                    value={newExpDesc}
                    onChange={(e) => setNewExpDesc(e.target.value)}
                    placeholder="Shared bill (e.g. BESCOM Electricity / WiFi)"
                    className="flex-1 min-w-[160px] rounded-xl border border-[#EAE2D6] bg-[#FAF7F2] px-3 py-1.5 text-xs"
                  />
                  <input
                    type="number"
                    value={newExpAmt}
                    onChange={(e) => setNewExpAmt(e.target.value)}
                    placeholder="₹ Amount"
                    className="w-24 rounded-xl border border-[#EAE2D6] bg-[#FAF7F2] px-3 py-1.5 text-xs"
                  />
                  <select
                    value={newExpPayer}
                    onChange={(e) => setNewExpPayer(e.target.value)}
                    className="rounded-xl border border-[#EAE2D6] bg-[#FAF7F2] px-2.5 py-1.5 text-xs font-semibold"
                  >
                    {members.map((m) => (
                      <option key={m.name} value={m.name}>
                        Paid by {m.name}
                      </option>
                    ))}
                  </select>
                  <button
                    onClick={() =>
                      handleAddGroupExpense(
                        String(g.id),
                        members.map((m) => m.name)
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-xl bg-[#EA580C] text-white px-3 py-1.5 text-xs font-bold cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Split
                  </button>
                </div>

                {/* Recent Group Expenses */}
                {exps.length > 0 && (
                  <div className="text-xs text-[#6B655E] space-y-1">
                    {exps.slice(-4).map((e) => (
                      <div key={String(e.id)} className="flex justify-between">
                        <span>
                          {String(e.description)} <em className="text-[11px]">(paid by {String(e.paid_by)})</em>
                        </span>
                        <span className="font-bold tabular-nums text-[#122620]">{formatINR(Number(e.amount || 0))}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* ── F3: SUBSCRIPTION & AUTO-PAY ASSASSIN ── */}
      {subTab === "subs" && subAudit && (
        <div className="space-y-4">
          <div className="rounded-3xl bg-[#122620] text-white p-5 grid sm:grid-cols-3 gap-4">
            <div>
              <p className="text-[11px] uppercase text-emerald-200 font-bold">Monthly Auto-Pay Total</p>
              <p className="text-2xl font-extrabold tabular-nums">{formatINR(Number(subAudit.monthly_total_inr || 0))}</p>
            </div>
            <div>
              <p className="text-[11px] uppercase text-amber-200 font-bold">Kill / Review Annual Savings</p>
              <p className="text-2xl font-extrabold tabular-nums text-amber-300">
                {formatINR(Number(subAudit.potential_annual_savings_inr || 0))}/yr
              </p>
            </div>
            <div>
              <p className="text-[11px] uppercase text-rose-200 font-bold">Zombie Subscriptions</p>
              <p className="text-2xl font-extrabold tabular-nums text-rose-300">
                {String(subAudit.kill_candidates_count || 0)} Kill · {String(subAudit.review_candidates_count || 0)} Review
              </p>
            </div>
          </div>

          <div className="rounded-3xl bg-white border border-[#EAE2D6] p-5 space-y-3">
            <div className="flex flex-wrap gap-2">
              <input
                value={newSubName}
                onChange={(e) => setNewSubName(e.target.value)}
                placeholder="Subscription name (e.g. Hotstar / Spotify / Gym)"
                className="flex-1 min-w-[180px] rounded-xl border border-[#EAE2D6] bg-[#FAF7F2] px-3 py-2 text-xs"
              />
              <input
                type="number"
                value={newSubAmt}
                onChange={(e) => setNewSubAmt(e.target.value)}
                placeholder="₹/month"
                className="w-28 rounded-xl border border-[#EAE2D6] bg-[#FAF7F2] px-3 py-2 text-xs"
              />
              <select
                value={newSubCat}
                onChange={(e) => setNewSubCat(e.target.value)}
                className="rounded-xl border border-[#EAE2D6] bg-[#FAF7F2] px-3 py-2 text-xs font-semibold"
              >
                <option value="entertainment">Entertainment / OTT</option>
                <option value="food_delivery">Food Delivery Pass</option>
                <option value="health">Gym / Fitness</option>
                <option value="bills">Utility / Rent</option>
              </select>
              <button
                onClick={handleAddSub}
                className="rounded-xl bg-[#122620] text-white px-4 py-2 text-xs font-bold cursor-pointer"
              >
                + Track
              </button>
            </div>

            <div className="space-y-2.5 pt-2">
              {((subAudit.subscriptions as Array<Record<string, unknown>>) || []).map((s) => {
                const verdict = String(s.verdict || "review");
                const badge =
                  verdict === "kill"
                    ? "bg-rose-100 text-rose-800"
                    : verdict === "review"
                    ? "bg-amber-100 text-amber-800"
                    : "bg-emerald-100 text-emerald-800";
                return (
                  <div
                    key={String(s.id)}
                    className="rounded-2xl border border-[#EAE2D6] bg-[#FAF7F2] p-3.5 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-extrabold text-sm text-[#122620]">{String(s.name)}</span>
                        <span className={`text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full ${badge}`}>
                          {verdict}
                        </span>
                        <span className="text-[11px] text-[#6B655E]">
                          Renews in {String(s.days_until_renewal)}d · Status: {String(s.status)}
                        </span>
                      </div>
                      <p className="text-xs text-[#6B655E]">{String(s.roi_reason)}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-extrabold text-sm tabular-nums text-[#122620]">
                        {formatINR(Number(s.monthly_cost_inr || 0))}/mo
                      </span>
                      <button
                        onClick={async () => setSubAudit(await api.logSubscriptionUse(String(s.id), 40))}
                        className="rounded-xl bg-white border border-[#EAE2D6] px-2.5 py-1 text-[11px] font-bold cursor-pointer"
                      >
                        +1 Use ({String(s.logged_uses_this_month)})
                      </button>
                      {s.status === "active" ? (
                        <button
                          onClick={async () => {
                            setSubAudit(await api.updateSubscriptionStatus(String(s.id), "paused"));
                            notify(`Paused ${String(s.name)} (+25 Kanjoos XP!)`);
                          }}
                          className="rounded-xl bg-rose-600 text-white px-2.5 py-1 text-[11px] font-bold cursor-pointer"
                        >
                          Pause / Kill
                        </button>
                      ) : (
                        <button
                          onClick={async () => setSubAudit(await api.updateSubscriptionStatus(String(s.id), "active"))}
                          className="rounded-xl bg-emerald-700 text-white px-2.5 py-1 text-[11px] font-bold cursor-pointer"
                        >
                          Reactivate
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ── F4: PURPOSE-ANNOTATED STATEMENT EMAILER & BANK CSV AUDIT ── */}
      {subTab === "statement" && (
        <div className="space-y-4">
          <div className="rounded-3xl bg-white border border-[#EAE2D6] p-5 space-y-4">
            <div>
              <h3 className="text-base font-extrabold text-[#122620]">{t("tool_email_statement")}</h3>
              <p className="text-xs text-[#6B655E]">
                Bank statements only show cryptic UPI IDs like <code>UPI/DR/892193/ZOMATO</code> without explaining WHY you spent it. Email yourself a clean, purpose-annotated HTML + CSV statement with every human description, line-item split, and a 60s Sarvam spoken Money Roast!
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <input
                type="email"
                value={recipientEmail}
                onChange={(e) => setRecipientEmail(e.target.value)}
                placeholder="your.email@gmail.com"
                className="flex-1 min-w-[220px] rounded-xl border border-[#EAE2D6] bg-[#FAF7F2] px-3.5 py-2 text-sm"
              />
              <button
                onClick={handleSendStatement}
                disabled={statementBusy}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#122620] hover:bg-emerald-950 text-white px-4 py-2 text-xs font-extrabold cursor-pointer"
              >
                <Mail className="w-4 h-4" /> {statementBusy ? "Generating..." : "Email Annotated Statement + Roast"}
              </button>
            </div>

            {statementResult && (
              <div className="rounded-2xl bg-[#FAF7F2] border border-[#EAE2D6] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-emerald-800">
                    {String(statementResult.subject || "Monthly Annotated Statement")} ·{" "}
                    {String(statementResult.delivery_mode)}
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {Boolean((statementResult.audio_roast as Record<string, unknown>)?.audio_base64) && (
                      <button
                        onClick={() => {
                          const a = statementResult.audio_roast as { audio_base64: string; mime_type: string };
                          playBase64Audio(a.audio_base64, a.mime_type);
                        }}
                        className="inline-flex items-center gap-1 rounded-xl bg-[#EA580C] text-white px-3 py-1.5 text-xs font-bold cursor-pointer"
                      >
                        <Volume2 className="w-3.5 h-3.5" /> Play 60s Spoken Roast
                      </button>
                    )}
                    <button
                      onClick={downloadCsvFile}
                      className="inline-flex items-center gap-1 rounded-xl bg-white border border-[#EAE2D6] px-3 py-1.5 text-xs font-bold cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" /> Download Annotated CSV
                    </button>
                    <button
                      onClick={() => setShowHtmlPreview((v) => !v)}
                      className="rounded-xl bg-white border border-[#EAE2D6] px-3 py-1.5 text-xs font-bold cursor-pointer"
                    >
                      {showHtmlPreview ? "Hide Email Preview" : "Preview Email HTML"}
                    </button>
                  </div>
                </div>
                <p className="text-xs text-[#1C1917] italic">&ldquo;{String(statementResult.roast_script || "")}&rdquo;</p>
                {showHtmlPreview && (
                  <iframe
                    title="Annotated Statement Preview"
                    srcDoc={String(statementResult.html_preview || "")}
                    className="w-full h-96 rounded-xl border border-[#EAE2D6] bg-white"
                  />
                )}
              </div>
            )}
          </div>

          {/* Bank CSV Cross-Reference Audit */}
          <div className="rounded-3xl bg-white border border-[#EAE2D6] p-5 space-y-3">
            <h4 className="text-sm font-extrabold text-[#122620]">Bank CSV Forensic Cross-Reference</h4>
            <p className="text-xs text-[#6B655E]">
              Paste your bank&rsquo;s raw CSV statement rows to enrich cryptic UPI narrations with your Kanjoos-e-Azam human purpose notes and spot unannotated transactions.
            </p>
            <textarea
              rows={4}
              value={bankCsv}
              onChange={(e) => setBankCsv(e.target.value)}
              className="w-full rounded-2xl border border-[#EAE2D6] bg-[#FAF7F2] p-3 font-mono text-xs"
            />
            <button
              onClick={handleAuditCsv}
              className="rounded-xl bg-[#0F766E] text-white px-4 py-2 text-xs font-extrabold cursor-pointer"
            >
              Match Bank Rows With My Descriptions
            </button>

            {csvAuditResult && (
              <div className="space-y-2 pt-2">
                <p className="text-xs font-extrabold text-[#122620]">
                  Matched: {String(csvAuditResult.matched_with_purpose_count)} · Unannotated Bank Rows:{" "}
                  {String(csvAuditResult.unannotated_bank_rows_count)}
                </p>
                {((csvAuditResult.matched_rows as Array<Record<string, unknown>>) || []).map((r, i) => (
                  <div key={i} className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs">
                    <div className="flex justify-between font-bold">
                      <span>{String(r.bank_narration)}</span>
                      <span>{formatINR(Number(r.amount || 0))}</span>
                    </div>
                    <p className="text-emerald-900 mt-0.5">
                      📝 Purpose: <strong>{String(r.annotated_purpose)}</strong> ({String(r.category)} · {String(r.intent_tier)})
                    </p>
                  </div>
                ))}
                {((csvAuditResult.unannotated_rows as Array<Record<string, unknown>>) || []).map((r, i) => (
                  <div key={i} className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-xs flex justify-between">
                    <span>⚠️ Unannotated: {String(r.bank_narration)}</span>
                    <strong>{formatINR(Number(r.amount || 0))}</strong>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── F5: CHILLAR AUTO-SWEEP & FESTIVAL SALE SHIELD ── */}
      {subTab === "chillar" && chillar && (
        <div className="grid md:grid-cols-2 gap-4">
          <div className="rounded-3xl bg-white border border-[#EAE2D6] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-extrabold text-[#122620]">Chillar Round-Up Auto-Sweep</h3>
                <p className="text-xs text-[#6B655E]">Round every expense up & sweep spare change into your Goal Jar.</p>
              </div>
              <button
                onClick={async () =>
                  setChillar(await api.updateChillarSettings({ chillar_enabled: !Boolean(chillar.chillar_enabled) }))
                }
                className={`px-3 py-1.5 rounded-xl text-xs font-extrabold cursor-pointer ${
                  chillar.chillar_enabled ? "bg-emerald-700 text-white" : "bg-[#FAF7F2] border border-[#EAE2D6]"
                }`}
              >
                {chillar.chillar_enabled ? "Active ✓" : "Enable"}
              </button>
            </div>
            <div className="rounded-2xl bg-[#122620] text-white p-4">
              <p className="text-[11px] uppercase text-emerald-200 font-bold">Total Chillar Swept</p>
              <p className="text-3xl font-extrabold tabular-nums text-amber-300">
                {formatINR(Number(chillar.chillar_total_swept || 0))}
              </p>
            </div>
            <div className="flex gap-2">
              {[10, 50, 100].map((tier) => (
                <button
                  key={tier}
                  onClick={async () => setChillar(await api.updateChillarSettings({ chillar_round_to: tier }))}
                  className={`flex-1 rounded-xl py-2 text-xs font-extrabold cursor-pointer ${
                    Number(chillar.chillar_round_to) === tier
                      ? "bg-[#0F766E] text-white"
                      : "bg-[#FAF7F2] border border-[#EAE2D6]"
                  }`}
                >
                  Round to ₹{tier}
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-3xl bg-white border border-[#EAE2D6] p-5 space-y-4">
            {(() => {
              const shield = (chillar.sale_shield as Record<string, unknown>) || {};
              return (
                <>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <ShieldAlert className="w-5 h-5 text-[#EA580C]" />
                      <h3 className="text-base font-extrabold text-[#122620]">Festival / Sale Shield</h3>
                    </div>
                    <button
                      onClick={async () =>
                        setChillar(
                          await api.updateChillarSettings({
                            sale_shield_active: !Boolean(shield.active),
                            sale_shield_name: saleName,
                            sale_shield_cap: Number(saleCap) || 5000,
                          })
                        )
                      }
                      className={`px-3 py-1.5 rounded-xl text-xs font-extrabold cursor-pointer ${
                        shield.active ? "bg-[#EA580C] text-white" : "bg-[#FAF7F2] border border-[#EAE2D6]"
                      }`}
                    >
                      {shield.active ? "Shield ON" : "Activate Shield"}
                    </button>
                  </div>

                  <div className="flex gap-2">
                    <input
                      value={saleName}
                      onChange={(e) => setSaleName(e.target.value)}
                      className="flex-1 rounded-xl border border-[#EAE2D6] bg-[#FAF7F2] px-3 py-1.5 text-xs"
                    />
                    <input
                      type="number"
                      value={saleCap}
                      onChange={(e) => setSaleCap(e.target.value)}
                      className="w-24 rounded-xl border border-[#EAE2D6] bg-[#FAF7F2] px-3 py-1.5 text-xs"
                    />
                    <button
                      onClick={async () =>
                        setChillar(
                          await api.updateChillarSettings({
                            sale_shield_name: saleName,
                            sale_shield_cap: Number(saleCap) || 5000,
                          })
                        )
                      }
                      className="rounded-xl bg-[#122620] text-white px-3 py-1.5 text-xs font-bold cursor-pointer"
                    >
                      Save
                    </button>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex justify-between text-xs font-bold">
                      <span>{String(shield.name || saleName)}</span>
                      <span className="tabular-nums">
                        {formatINR(Number(shield.spent_inr || 0))} / {formatINR(Number(shield.cap_inr || 5000))} (
                        {String(shield.pct_used || 0)}%)
                      </span>
                    </div>
                    <div className="h-2.5 rounded-full bg-[#FAF7F2] border border-[#EAE2D6] overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          shield.status === "breached"
                            ? "bg-rose-600"
                            : shield.status === "warning"
                            ? "bg-amber-500"
                            : "bg-emerald-600"
                        }`}
                        style={{ width: `${Math.min(100, Number(shield.pct_used || 0))}%` }}
                      />
                    </div>
                  </div>

                  <div className="flex gap-2 pt-2 border-t border-[#EAE2D6]">
                    <input
                      value={saleMerchant}
                      onChange={(e) => setSaleMerchant(e.target.value)}
                      placeholder="Amazon / Flipkart / Myntra"
                      className="flex-1 rounded-xl border border-[#EAE2D6] bg-[#FAF7F2] px-3 py-1.5 text-xs"
                    />
                    <input
                      type="number"
                      value={saleAmt}
                      onChange={(e) => setSaleAmt(e.target.value)}
                      placeholder="₹"
                      className="w-24 rounded-xl border border-[#EAE2D6] bg-[#FAF7F2] px-3 py-1.5 text-xs"
                    />
                    <button
                      onClick={async () => {
                        const r = await api.logSaleSpend(saleMerchant, Number(saleAmt) || 0);
                        notify(
                          `Sale spend logged! Chillar swept: ${formatINR(Number(r.chillar_swept_inr || 0))}`
                        );
                        await loadChillar();
                        onRefreshWorkspace();
                      }}
                      className="rounded-xl bg-[#EA580C] text-white px-3 py-1.5 text-xs font-bold cursor-pointer"
                    >
                      Log Sale Buy
                    </button>
                  </div>
                </>
              );
            })()}
          </div>
        </div>
      )}

      {/* ── F6: CONSENT-BASED VOICE CLONING ── */}
      {subTab === "clone" && (
        <div className="rounded-3xl bg-white border border-[#EAE2D6] p-5 space-y-4">
          <div>
            <h3 className="text-base font-extrabold text-[#122620]">{t("tool_voice_clone")}</h3>
            <p className="text-xs text-[#6B655E]">
              Record 10 seconds of your own (or a consenting family member&rsquo;s) voice via Sarvam <code>voice_cloning</code> so impulse nudges speak in a familiar voice!
            </p>
          </div>

          <label className="flex items-start gap-2.5 rounded-2xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-950 cursor-pointer">
            <input
              type="checkbox"
              checked={cloneConsent}
              onChange={(e) => setCloneConsent(e.target.checked)}
              className="mt-0.5"
            />
            <span>
              <strong>Explicit Consent Required:</strong> I confirm this voice belongs to me or someone who gave direct verbal & written consent for personal finance reminders inside Kanjoos-e-Azam.
            </span>
          </label>

          <div className="flex flex-wrap gap-2 items-center">
            <input
              value={cloneName}
              onChange={(e) => setCloneName(e.target.value)}
              placeholder="Voice label (e.g. Future Me / Amma)"
              className="flex-1 min-w-[180px] rounded-xl border border-[#EAE2D6] bg-[#FAF7F2] px-3 py-2 text-xs"
            />
            <select
              value={cloneGender}
              onChange={(e) => setCloneGender(e.target.value)}
              className="rounded-xl border border-[#EAE2D6] bg-[#FAF7F2] px-3 py-2 text-xs font-semibold"
            >
              <option value="male">Male</option>
              <option value="female">Female</option>
            </select>
            <button
              onClick={toggleCloneRecord}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold cursor-pointer ${
                cloneRecording ? "bg-rose-600 text-white" : "bg-[#EA580C] text-white"
              }`}
            >
              {cloneRecording ? <Square className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
              {cloneRecording ? "Stop Sample" : cloneSample ? "Re-record Sample" : "Record 10s Sample"}
            </button>
            <button
              onClick={handleCreateClone}
              disabled={cloneBusy || !cloneConsent || !cloneSample}
              className="rounded-xl bg-[#122620] text-white px-4 py-2 text-xs font-extrabold disabled:opacity-40 cursor-pointer"
            >
              {cloneBusy ? "Cloning..." : "Create Cloned Voice"}
            </button>
          </div>

          {Boolean(cloneStatus?.has_cloned_voice) && (
            <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold text-emerald-900 inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" /> Active Cloned Voice: {String(cloneStatus?.cloned_voice_name)}
                </span>
                <button
                  onClick={async () => {
                    await api.deleteVoiceClone();
                    await loadClone();
                    notify("Cloned voice removed.");
                  }}
                  className="inline-flex items-center gap-1 text-xs font-bold text-rose-700 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Remove
                </button>
              </div>
              <div className="flex gap-2">
                <input
                  value={cloneTestText}
                  onChange={(e) => setCloneTestText(e.target.value)}
                  className="flex-1 rounded-xl border border-emerald-200 bg-white px-3 py-2 text-xs"
                />
                <button
                  onClick={handleSpeakClone}
                  disabled={cloneBusy}
                  className="inline-flex items-center gap-1 rounded-xl bg-[#0F766E] text-white px-4 py-2 text-xs font-extrabold cursor-pointer"
                >
                  <Volume2 className="w-3.5 h-3.5" /> Speak Nudge
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── F7: BILINGUAL WARRANTY & TAX VAULT ── */}
      {subTab === "vault" && (
        <div className="space-y-4">
          <div className="rounded-3xl bg-white border border-[#EAE2D6] p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-extrabold text-[#122620]">{t("tool_vault")}</h3>
                <p className="text-xs text-[#6B655E]">
                  Store warranties, 80D medical bills & HRA rent receipts and translate them cleanly into English or any of the 22 Indian languages via Sarvam Translate.
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <Languages className="w-4 h-4 text-[#0F766E]" />
                <select
                  value={vaultTargetLang}
                  onChange={(e) => setVaultTargetLang(e.target.value)}
                  className="rounded-xl border border-[#EAE2D6] bg-[#FAF7F2] px-2.5 py-1.5 text-xs font-bold"
                >
                  {languages.map((l) => (
                    <option key={l.code} value={l.code}>
                      Translate to {l.name} ({l.native})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid sm:grid-cols-4 gap-2">
              <input
                value={vaultTitle}
                onChange={(e) => setVaultTitle(e.target.value)}
                placeholder="Document title (e.g. AC Warranty / 80D Bill)"
                className="sm:col-span-2 rounded-xl border border-[#EAE2D6] bg-[#FAF7F2] px-3 py-2 text-xs"
              />
              <select
                value={vaultType}
                onChange={(e) => setVaultType(e.target.value)}
                className="rounded-xl border border-[#EAE2D6] bg-[#FAF7F2] px-3 py-2 text-xs font-semibold"
              >
                <option value="warranty">Warranty</option>
                <option value="medical_80d">Medical (80D Tax)</option>
                <option value="rent_hra">Rent Receipt (HRA)</option>
                <option value="invoice">Invoice</option>
              </select>
              <input
                type="number"
                value={vaultAmount}
                onChange={(e) => setVaultAmount(e.target.value)}
                placeholder="₹ Amount"
                className="rounded-xl border border-[#EAE2D6] bg-[#FAF7F2] px-3 py-2 text-xs"
              />
              <input
                value={vaultMerchant}
                onChange={(e) => setVaultMerchant(e.target.value)}
                placeholder="Merchant / Hospital / Landlord"
                className="rounded-xl border border-[#EAE2D6] bg-[#FAF7F2] px-3 py-2 text-xs"
              />
              <input
                type="date"
                value={vaultExpiry}
                onChange={(e) => setVaultExpiry(e.target.value)}
                className="rounded-xl border border-[#EAE2D6] bg-[#FAF7F2] px-3 py-2 text-xs"
              />
              <input
                value={vaultText}
                onChange={(e) => setVaultText(e.target.value)}
                placeholder="Bill text (Hindi, Tamil, Kannada, Bengali, English...)"
                className="sm:col-span-2 rounded-xl border border-[#EAE2D6] bg-[#FAF7F2] px-3 py-2 text-xs"
              />
            </div>
            <button
              onClick={handleAddVault}
              className="rounded-xl bg-[#122620] text-white px-4 py-2 text-xs font-extrabold cursor-pointer"
            >
              + Save to Vault
            </button>
          </div>

          <div className="grid md:grid-cols-2 gap-3">
            {vaultDocs.map((d) => (
              <div key={String(d.id)} className="rounded-3xl bg-white border border-[#EAE2D6] p-4 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800">
                      {String(d.doc_type).replace("_", " ")}
                    </span>
                    <h4 className="font-extrabold text-sm mt-1">{String(d.title)}</h4>
                    <p className="text-xs text-[#6B655E]">
                      {String(d.merchant)} · <strong>{formatINR(Number(d.amount || 0))}</strong>
                      {d.warranty_days_remaining !== null && d.warranty_days_remaining !== undefined
                        ? ` · ${String(d.warranty_days_remaining)}d warranty left`
                        : ""}
                    </p>
                  </div>
                  <button
                    onClick={() => handleTranslateVault(String(d.id))}
                    disabled={translatingId === String(d.id)}
                    className="rounded-xl bg-[#0F766E] text-white px-3 py-1.5 text-[11px] font-bold cursor-pointer"
                  >
                    {translatingId === String(d.id) ? "Translating..." : `Translate → ${vaultTargetLang}`}
                  </button>
                </div>
                <p className="text-xs bg-[#FAF7F2] rounded-xl p-2.5 text-[#1C1917]">{String(d.extracted_text || "")}</p>
                {Boolean(d.translated_text) && (
                  <p className="text-xs bg-emerald-50 border border-emerald-200 rounded-xl p-2.5 text-emerald-950">
                    <strong>Translated ({String(d.translated_language)}):</strong> {String(d.translated_text)}
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── F8: WHATSAPP & TELEGRAM QUICK-LOG BOT BRIDGE ── */}
      {subTab === "bots" && (
        <div className="rounded-3xl bg-white border border-[#EAE2D6] p-5 space-y-4">
          <div>
            <h3 className="text-base font-extrabold text-[#122620]">{t("tool_bots")}</h3>
            <p className="text-xs text-[#6B655E]">
              Forward expenses or voice messages over WhatsApp or Telegram without opening the app. Live webhook endpoints are active below — test them instantly with the interactive simulator!
            </p>
          </div>
          <div className="grid sm:grid-cols-2 gap-2 text-[11px] font-mono">
            <div className="rounded-xl bg-[#FAF7F2] border border-[#EAE2D6] p-2.5">
              <strong className="font-sans text-[#122620]">WhatsApp Webhook:</strong>
              <div className="truncate text-[#0F766E]">{API_BASE}/api/bot/whatsapp/webhook</div>
            </div>
            <div className="rounded-xl bg-[#FAF7F2] border border-[#EAE2D6] p-2.5">
              <strong className="font-sans text-[#122620]">Telegram Webhook:</strong>
              <div className="truncate text-[#0F766E]">{API_BASE}/api/bot/telegram/webhook</div>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <select
              value={botChannel}
              onChange={(e) => setBotChannel(e.target.value as "whatsapp" | "telegram")}
              className="rounded-xl border border-[#EAE2D6] bg-[#FAF7F2] px-3 py-2 text-xs font-extrabold"
            >
              <option value="whatsapp">WhatsApp</option>
              <option value="telegram">Telegram</option>
            </select>
            <input
              value={botInput}
              onChange={(e) => setBotInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleBotSim()}
              placeholder="Send a chat message (in any of 22 Indian languages)..."
              className="flex-1 min-w-[200px] rounded-xl border border-[#EAE2D6] bg-[#FAF7F2] px-3.5 py-2 text-xs"
            />
            <button
              onClick={handleBotSim}
              disabled={botBusy}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#122620] text-white px-4 py-2 text-xs font-extrabold cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" /> {botBusy ? "Logging..." : "Simulate Bot Message"}
            </button>
          </div>

          <div className="space-y-2">
            {botHistory.map((h, i) => (
              <div key={i} className="rounded-2xl bg-[#FAF7F2] border border-[#EAE2D6] p-3 text-xs space-y-1">
                <p className="font-bold text-[#122620]">
                  [{h.channel.toUpperCase()}] You: <span className="font-normal">{h.user}</span>
                </p>
                <p className="text-emerald-900 font-semibold">{h.reply}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
