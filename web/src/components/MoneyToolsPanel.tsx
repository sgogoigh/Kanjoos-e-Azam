"use client";

import { useEffect, useState } from "react";
import {
  Check,
  Clock,
  Coins,
  CreditCard,
  Download,
  FileCheck2,
  Languages,
  Mail,
  PiggyBank,
  Plus,
  RefreshCw,
  ShieldAlert,
  ShoppingBag,
  Snowflake,
  Users,
  Volume2,
} from "lucide-react";
import { api } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { formatINR, playBase64Audio } from "@/lib/platform";
import type { GoalJar, SarvamLanguage, UdhaarEntry, UserProfile } from "@/types/api";

export type MoneyDomainSection = "goals" | "splits" | "statements" | "subscriptions";

interface Props {
  section: MoneyDomainSection;
  user: UserProfile;
  goalJars?: GoalJar[];
  onRefreshWorkspace: () => void;
}

const SAMPLE_BANK_CSV = `Date,Narration,Debit
2026-12-27,UPI/DR/892193/ZOMATO/HDFC,395
2026-12-27,UPI/DR/672811/BLINKIT/ICICI,268
2026-12-26,UPI/DR/991100/UBERINDIA/SBI,215
2026-12-25,UPI/DR/442211/MYSTERY-MERCHANT,890`;

export default function MoneyToolsPanel({ section, user, goalJars = [], onRefreshWorkspace }: Props) {
  const { t } = useI18n();
  const [goalsSub, setGoalsSub] = useState<"cooloff" | "chillar">("cooloff");
  const [splitsSub, setSplitsSub] = useState<"splitwise" | "udhaar">("splitwise");
  const [stmtSub, setStmtSub] = useState<"email" | "csv" | "vault">("email");
  const [statusBanner, setStatusBanner] = useState<string | null>(null);

  // New Goal Jar creator
  const [newJarTitle, setNewJarTitle] = useState("");
  const [newJarTarget, setNewJarTarget] = useState("");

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

  // F2: Splitwise + Dost Udhaar
  const [swMode, setSwMode] = useState<"live" | "sandbox">("sandbox");
  const [groups, setGroups] = useState<Array<Record<string, unknown>>>([]);
  const [udhaar, setUdhaar] = useState<UdhaarEntry[]>([]);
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

  function notify(msg: string) {
    setStatusBanner(msg);
    setTimeout(() => setStatusBanner(null), 5000);
  }

  async function loadCoolOff() {
    setCooloffData(await api.listCoolOff());
  }

  async function loadSplitwise() {
    const [r, u] = await Promise.all([api.listSplitwiseGroups(), api.listUdhaar()]);
    setSwMode(r.splitwise_mode);
    setGroups(r.groups);
    setUdhaar(u);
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

  async function loadVault() {
    const [v, l] = await Promise.all([api.listVaultDocs(), api.languages()]);
    setVaultDocs(v.documents);
    setLanguages(l.languages);
  }

  useEffect(() => {
    if (section === "goals") {
      loadCoolOff().catch(() => {});
      loadChillar().catch(() => {});
    } else if (section === "splits") {
      loadSplitwise().catch(() => {});
    } else if (section === "statements") {
      loadVault().catch(() => {});
    } else if (section === "subscriptions") {
      loadSubs().catch(() => {});
    }
  }, [section]);

  // ── Action Handlers ────────────────────────────────────────────────────────

  async function handleCreateGoal() {
    const target = Number(newJarTarget);
    if (!newJarTitle.trim() || !target || target <= 0) return;
    await api.createGoal(newJarTitle.trim(), target);
    setNewJarTitle("");
    setNewJarTarget("");
    notify(`Created savings jar "${newJarTitle.trim()}" (${formatINR(target)}).`);
    onRefreshWorkspace();
  }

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
      notify(`Parked "${coItemName.trim()}" (${formatINR(amt)}) — ${String(risk?.explanation || "Wake tomorrow 10 AM!")}`);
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
    notify(String(res.message || "Cool-Off updated."));
    onRefreshWorkspace();
  }

  async function handleSyncSplitwise() {
    setSwBusy(true);
    try {
      const res = await api.syncSplitwise(swMode);
      notify(
        `Synced ${res.imported_count} Splitwise expense(s) (${res.mode}) — personal share ${formatINR(
          Number(res.total_personal_share_synced_inr || 0)
        )} added to Safe-to-Spend.`
      );
      await loadSplitwise();
      onRefreshWorkspace();
    } catch (e) {
      notify(`Splitwise sync error: ${(e as Error).message}`);
    } finally {
      setSwBusy(false);
    }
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
    notify("Shared expense added & your personal share synced to Daily Safe-to-Spend.");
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
    notify("Recurring subscription added to ROI audit.");
  }

  async function handleSendStatement() {
    setStatementBusy(true);
    try {
      const res = await api.emailStatement(recipientEmail, true);
      setStatementResult(res);
      notify(
        res.delivery_mode === "smtp_sent"
          ? `Purpose-annotated spending statement emailed to ${res.recipient_email}.`
          : `Annotated statement prepared for ${res.recipient_email} (preview & CSV ready below; set SMTP_* in .env for email dispatch).`
      );
    } catch (e) {
      notify(`Statement error: ${(e as Error).message}`);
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
    a.download = "kanjoos-purpose-annotated-statement.csv";
    a.click();
    URL.revokeObjectURL(url);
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
    notify("Receipt saved to Warranty & Tax Vault.");
  }

  return (
    <div className="space-y-6">
      {statusBanner && (
        <div className="ledger-sheet px-4 py-3 border-l-[3px] border-l-[var(--accent-jade)] text-xs font-semibold">
          {statusBanner}
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════════════ */}
      {/* SECTION 1: GOALS & 24H COOL-OFF VAULT                                  */}
      {/* ═══════════════════════════════════════════════════════════════════════ */}
      {section === "goals" && (
        <div className="space-y-6">
          <div className="ledger-rule-top py-4 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="ledger-kicker">MY MONEY · WEALTH JARS &amp; ANTI-IMPULSE SHIELD</p>
              <h2 className="font-editorial text-2xl sm:text-3xl font-semibold mt-1">{t("nav_goals")}</h2>
              <p className="text-xs text-[var(--text-muted)] mt-1">
                Protect your savings targets with Goal Jars, the 24-Hour Cool-Off Vault, Chillar round-ups, and Festival Sale Caps.
              </p>
            </div>
          </div>

          {/* Goal Jars Strip + Inline Add Jar */}
          <section className="ledger-sheet p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <PiggyBank className="w-4 h-4 text-[var(--accent-jade)]" />
                <h3 className="font-editorial text-lg font-semibold">{t("goal_jars")}</h3>
              </div>
              <div className="flex flex-wrap gap-2">
                <input
                  value={newJarTitle}
                  onChange={(e) => setNewJarTitle(e.target.value)}
                  placeholder="New goal (e.g. Ladakh Trip)"
                  className="ledger-input px-3 py-1.5 text-xs w-44"
                />
                <input
                  type="number"
                  value={newJarTarget}
                  onChange={(e) => setNewJarTarget(e.target.value)}
                  placeholder="Target ₹"
                  className="ledger-input px-3 py-1.5 font-mono-num text-xs w-28"
                />
                <button
                  onClick={handleCreateGoal}
                  className="inline-flex items-center gap-1 rounded-lg bg-[var(--text-primary)] text-[var(--bg-surface)] px-3 py-1.5 text-xs font-bold cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Jar
                </button>
              </div>
            </div>

            <div className="grid md:grid-cols-2 gap-4">
              {goalJars.map((jar) => (
                <div key={jar.id} className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-4 space-y-2.5">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="font-bold text-sm">{jar.title}</span>
                    <span className="font-mono-num text-xs font-bold text-[var(--accent-jade)]">{jar.progress_pct}%</span>
                  </div>
                  <div className="h-1.5 bg-[var(--border-subtle)] rounded-full overflow-hidden">
                    <div className="h-full bg-[var(--accent-jade)]" style={{ width: `${Math.min(100, jar.progress_pct)}%` }} />
                  </div>
                  <div className="flex justify-between font-mono-num text-[11px] text-[var(--text-muted)]">
                    <span>Saved: <strong className="text-[var(--text-primary)]">{formatINR(jar.current_saved)}</strong></span>
                    <span>Target: {formatINR(jar.target_amount)}</span>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Architectural Underlined Sub-Tabs */}
          <div className="flex border-b border-[var(--border-subtle)] gap-2">
            <button data-active={goalsSub === "cooloff"} onClick={() => setGoalsSub("cooloff")} className="editorial-tab">
              24h Cool-Off Vault ({String(cooloffData?.ready_count || 0)} ready)
            </button>
            <button data-active={goalsSub === "chillar"} onClick={() => setGoalsSub("chillar")} className="editorial-tab">
              Chillar Sweep &amp; Sale Shield
            </button>
          </div>

          {goalsSub === "cooloff" && (
            <div className="space-y-4">
              <div className="ledger-masthead text-white p-5 grid sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-white/10">
                <div className="pb-3 sm:pb-0 sm:pr-5">
                  <p className="ledger-kicker !text-emerald-200/80">FROZEN IN VAULT</p>
                  <p className="font-mono-num text-2xl font-bold mt-1">{formatINR(Number(cooloffData?.active_parked_inr || 0))}</p>
                </div>
                <div className="py-3 sm:py-0 sm:px-5">
                  <p className="ledger-kicker !text-amber-200/90">RESISTED → GOAL JARS</p>
                  <p className="font-mono-num text-2xl font-bold text-[#E5AF56] mt-1">
                    {formatINR(Number(cooloffData?.total_resisted_inr || 0))}
                  </p>
                </div>
                <div className="pt-3 sm:pt-0 sm:pl-5">
                  <p className="ledger-kicker !text-sky-200/80">10 AM CHECK-INS READY</p>
                  <p className="font-mono-num text-2xl font-bold mt-1">{String(cooloffData?.ready_count || 0)}</p>
                </div>
              </div>

              <div className="ledger-sheet p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-editorial text-lg font-semibold flex items-center gap-2">
                    <Snowflake className="w-4 h-4 text-[var(--accent-jade)]" /> Park an Impulse Temptation
                  </h3>
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      { name: "Puma RS-X Sneakers", merchant: "Myntra", amount: "2499", reason: "Midnight reel ad" },
                      { name: "Wireless Gaming Mouse", merchant: "Amazon", amount: "1899", reason: "Lightning deal" },
                      { name: "Midnight Gelato Box", merchant: "Swiggy Instamart", amount: "460", reason: "11:45 PM craving" },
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
                        className="font-mono-num text-[11px] px-2.5 py-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-inset)] hover:border-[var(--accent-vermilion)] cursor-pointer"
                      >
                        {ex.merchant} ₹{ex.amount}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid sm:grid-cols-4 gap-2">
                  <input
                    value={coItemName}
                    onChange={(e) => setCoItemName(e.target.value)}
                    placeholder="Item tempted to buy (e.g. Sneakers)"
                    className="sm:col-span-2 ledger-input px-3 py-2 text-xs"
                  />
                  <input value={coMerchant} onChange={(e) => setCoMerchant(e.target.value)} placeholder="Store" className="ledger-input px-3 py-2 text-xs" />
                  <input type="number" value={coAmount} onChange={(e) => setCoAmount(e.target.value)} placeholder="₹ Amount" className="ledger-input px-3 py-2 font-mono-num text-xs" />
                  <input
                    value={coReason}
                    onChange={(e) => setCoReason(e.target.value)}
                    placeholder="Trigger note (e.g. Midnight Instagram ad)"
                    className="sm:col-span-2 ledger-input px-3 py-2 text-xs"
                  />
                  <select
                    value={coWakeMode}
                    onChange={(e) => setCoWakeMode(e.target.value as "24h" | "10am" | "48h")}
                    className="ledger-input px-3 py-2 text-xs font-semibold"
                  >
                    <option value="10am">Wake Tomorrow 10:00 AM IST</option>
                    <option value="24h">Freeze for 24 Hours</option>
                    <option value="48h">Deep Freeze (48 Hours)</option>
                  </select>
                  <button
                    onClick={handleParkCoolOff}
                    disabled={coBusy || !coItemName.trim() || !coAmount}
                    className="rounded-lg bg-[var(--accent-vermilion)] text-white px-4 py-2 text-xs font-bold disabled:opacity-40 cursor-pointer"
                  >
                    {coBusy ? "Scoring (Prism)..." : "Park & Cool Off"}
                  </button>
                </div>
              </div>

              <div className="grid md:grid-cols-2 gap-3">
                {((cooloffData?.items as Array<Record<string, unknown>>) || []).map((item) => {
                  const id = String(item.id);
                  const isReady = String(item.display_status) === "ready_check_in";
                  const isCooling = item.status === "cooling";
                  const riskPct = Math.round(Number(item.impulse_regret_score || 0) * 100);
                  return (
                    <div
                      key={id}
                      className={`ledger-sheet p-4 space-y-3 border-l-[3px] ${
                        isReady
                          ? "border-l-[var(--accent-brass)]"
                          : item.status === "resisted"
                          ? "border-l-[var(--accent-jade)]"
                          : "border-l-[var(--accent-vermilion)]"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex flex-wrap gap-1.5 font-mono-num text-[10px]">
                            <span className="px-2 py-0.5 rounded bg-[var(--bg-inset)] border border-[var(--border-subtle)] inline-flex items-center gap-1 font-semibold">
                              <Clock className="w-3 h-3" /> {String(item.countdown_label)}
                            </span>
                            <span className="px-2 py-0.5 rounded bg-[var(--accent-vermilion-soft)] text-[var(--accent-vermilion)] font-bold">
                              {riskPct}% REGRET · {String(item.prism_model)}
                            </span>
                          </div>
                          <h4 className="font-bold text-sm mt-2">{String(item.item_name)}</h4>
                          <p className="text-xs text-[var(--text-muted)]">
                            {String(item.merchant)}
                            {item.reason ? ` · ${String(item.reason)}` : ""}
                          </p>
                        </div>
                        <span className="font-mono-num text-base font-bold">{formatINR(Number(item.amount || 0))}</span>
                      </div>

                      {coVoiceReply[id] && (
                        <p className="text-xs bg-[var(--bg-inset)] border border-[var(--border-subtle)] rounded-lg p-2.5 italic">
                          &ldquo;{coVoiceReply[id]}&rdquo;
                        </p>
                      )}

                      {isCooling && (
                        <div className="flex flex-wrap gap-2 pt-1">
                          <button
                            onClick={() => handleCoolOffVoice(id)}
                            disabled={coSpeakingId === id}
                            className="inline-flex items-center gap-1 rounded-lg bg-[var(--text-primary)] text-[var(--bg-surface)] px-3 py-1.5 text-[11px] font-bold cursor-pointer"
                          >
                            <Volume2 className="w-3.5 h-3.5" /> {coSpeakingId === id ? "..." : "10 AM Voice"}
                          </button>
                          <button
                            onClick={() => handleResolveCoolOff(id, "resisted")}
                            className="rounded-lg bg-[var(--accent-jade)] text-white px-3 py-1.5 text-[11px] font-bold cursor-pointer"
                          >
                            Skip → Drop {formatINR(Number(item.amount || 0))} (+50 XP)
                          </button>
                          <button
                            onClick={() => handleResolveCoolOff(id, "bought")}
                            className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] px-2.5 py-1.5 text-[11px] font-semibold cursor-pointer"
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

          {goalsSub === "chillar" && chillar && (
            <div className="grid md:grid-cols-2 gap-4">
              <div className="ledger-sheet p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Coins className="w-4 h-4 text-[var(--accent-brass)]" />
                    <h3 className="font-editorial text-lg font-semibold">Chillar Auto-Sweep</h3>
                  </div>
                  <button
                    onClick={async () =>
                      setChillar(await api.updateChillarSettings({ chillar_enabled: !Boolean(chillar.chillar_enabled) }))
                    }
                    className={`px-3 py-1 rounded text-xs font-mono-num font-bold cursor-pointer ${
                      chillar.chillar_enabled ? "bg-[var(--accent-jade)] text-white" : "border border-[var(--border-subtle)]"
                    }`}
                  >
                    {chillar.chillar_enabled ? "ACTIVE" : "ENABLE"}
                  </button>
                </div>
                <div className="ledger-masthead text-white p-4">
                  <p className="ledger-kicker !text-emerald-200">TOTAL CHILLAR SWEPT</p>
                  <p className="font-mono-num text-3xl font-bold text-[#E5AF56] mt-1">
                    {formatINR(Number(chillar.chillar_total_swept || 0))}
                  </p>
                </div>
                <div className="flex gap-2">
                  {[10, 50, 100].map((tier) => (
                    <button
                      key={tier}
                      onClick={async () => setChillar(await api.updateChillarSettings({ chillar_round_to: tier }))}
                      className={`flex-1 rounded-lg py-2 font-mono-num text-xs font-bold border cursor-pointer ${
                        Number(chillar.chillar_round_to) === tier
                          ? "bg-[var(--accent-jade)] text-white border-[var(--accent-jade)]"
                          : "border-[var(--border-subtle)] bg-[var(--bg-inset)]"
                      }`}
                    >
                      Round ₹{tier}
                    </button>
                  ))}
                </div>
              </div>

              <div className="ledger-sheet p-5 space-y-4">
                {(() => {
                  const shield = (chillar.sale_shield as Record<string, unknown>) || {};
                  return (
                    <>
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <ShieldAlert className="w-4 h-4 text-[var(--accent-vermilion)]" />
                          <h3 className="font-editorial text-lg font-semibold">Festival / Sale Shield</h3>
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
                          className={`px-3 py-1 rounded text-xs font-mono-num font-bold cursor-pointer ${
                            shield.active ? "bg-[var(--accent-vermilion)] text-white" : "border border-[var(--border-subtle)]"
                          }`}
                        >
                          {shield.active ? "SHIELD ON" : "ACTIVATE"}
                        </button>
                      </div>
                      <div className="flex gap-2">
                        <input value={saleName} onChange={(e) => setSaleName(e.target.value)} className="flex-1 ledger-input px-3 py-1.5 text-xs" />
                        <input type="number" value={saleCap} onChange={(e) => setSaleCap(e.target.value)} className="w-24 ledger-input px-3 py-1.5 font-mono-num text-xs" />
                        <button
                          onClick={async () =>
                            setChillar(await api.updateChillarSettings({ sale_shield_name: saleName, sale_shield_cap: Number(saleCap) || 5000 }))
                          }
                          className="rounded-lg bg-[var(--text-primary)] text-[var(--bg-surface)] px-3 py-1.5 text-xs font-bold cursor-pointer"
                        >
                          Save
                        </button>
                      </div>
                      <div className="space-y-1.5">
                        <div className="flex justify-between font-mono-num text-xs">
                          <span>{String(shield.name || saleName)}</span>
                          <strong>
                            {formatINR(Number(shield.spent_inr || 0))} / {formatINR(Number(shield.cap_inr || 5000))} ({String(shield.pct_used || 0)}%)
                          </strong>
                        </div>
                        <div className="h-2 bg-[var(--bg-inset)] rounded-full overflow-hidden">
                          <div
                            className={`h-full ${
                              shield.status === "breached" ? "bg-rose-600" : shield.status === "warning" ? "bg-amber-500" : "bg-[var(--accent-jade)]"
                            }`}
                            style={{ width: `${Math.min(100, Number(shield.pct_used || 0))}%` }}
                          />
                        </div>
                      </div>
                      <div className="flex gap-2 pt-2 border-t border-[var(--border-subtle)]">
                        <input value={saleMerchant} onChange={(e) => setSaleMerchant(e.target.value)} className="flex-1 ledger-input px-3 py-1.5 text-xs" />
                        <input type="number" value={saleAmt} onChange={(e) => setSaleAmt(e.target.value)} className="w-24 ledger-input px-3 py-1.5 font-mono-num text-xs" />
                        <button
                          onClick={async () => {
                            const r = await api.logSaleSpend(saleMerchant, Number(saleAmt) || 0);
                            notify(`Sale buy logged. Chillar swept: ${formatINR(Number(r.chillar_swept_inr || 0))}`);
                            await loadChillar();
                            onRefreshWorkspace();
                          }}
                          className="rounded-lg bg-[var(--accent-vermilion)] text-white px-3 py-1.5 text-xs font-bold cursor-pointer"
                        >
                          Log Buy
                        </button>
                      </div>
                    </>
                  );
                })()}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════════════ */}
      {/* SECTION 2: SPLITS & FRIENDS (SPLITWISE GROUPS + DOST UDHAAR)           */}
      {/* ═══════════════════════════════════════════════════════════════════════ */}
      {section === "splits" && (
        <div className="space-y-6">
          <div className="ledger-rule-top py-4 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="ledger-kicker">MY MONEY · SHARED FLATMATES &amp; UDHAAR LEDGER</p>
              <h2 className="font-editorial text-2xl sm:text-3xl font-semibold mt-1">{t("nav_splits")}</h2>
              <p className="text-xs text-[var(--text-muted)] mt-1">
                Sync ONLY your personal share from Splitwise into your daily budget and settle flatmate debts in minimal UPI transfers.
              </p>
            </div>
            <button
              onClick={handleSyncSplitwise}
              disabled={swBusy}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-jade)] text-white px-4 py-2 text-xs font-bold cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${swBusy ? "animate-spin" : ""}`} /> Sync Splitwise ({swMode.toUpperCase()})
            </button>
          </div>

          <div className="flex border-b border-[var(--border-subtle)] gap-2">
            <button data-active={splitsSub === "splitwise"} onClick={() => setSplitsSub("splitwise")} className="editorial-tab">
              Flatmates &amp; Splitwise ({groups.length})
            </button>
            <button data-active={splitsSub === "udhaar"} onClick={() => setSplitsSub("udhaar")} className="editorial-tab">
              {t("dost_udhaar")} ({udhaar.filter((u) => u.status === "pending").length} open)
            </button>
          </div>

          {splitsSub === "splitwise" &&
            groups.map((g) => {
              const members = (g.members as Array<{ id: string; name: string }>) || [];
              const settlement = (g.settlement as Record<string, unknown>) || {};
              const transfers = (settlement.minimal_transfers as Array<Record<string, unknown>>) || [];
              const netBalances = (settlement.net_balances as Record<string, number>) || {};
              const exps = (g.expenses as Array<Record<string, unknown>>) || [];
              return (
                <section key={String(g.id)} className="ledger-sheet p-5 space-y-4">
                  <div className="flex flex-wrap items-baseline justify-between gap-2 pb-3 border-b border-[var(--border-subtle)]">
                    <div>
                      <h3 className="font-editorial text-xl font-semibold flex items-center gap-2">
                        <Users className="w-4 h-4 text-[var(--accent-jade)]" /> {String(g.name)}
                      </h3>
                      <p className="text-xs text-[var(--text-muted)] mt-0.5">{members.map((m) => m.name).join(" · ")}</p>
                    </div>
                    <div className="text-right">
                      <span className="ledger-kicker block">TOTAL GROUP LEDGER</span>
                      <span className="font-mono-num text-lg font-bold">{formatINR(Number(settlement.total_group_spend || 0))}</span>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 divide-x divide-[var(--border-subtle)] border border-[var(--border-subtle)] rounded-lg overflow-hidden">
                    {Object.entries(netBalances).map(([name, bal]) => (
                      <div key={name} className="p-3 bg-[var(--bg-inset)]">
                        <p className="text-xs font-bold">{name}</p>
                        <p className={`font-mono-num text-sm font-bold mt-0.5 ${bal >= 0 ? "text-[var(--accent-jade)]" : "text-[var(--accent-vermilion)]"}`}>
                          {bal >= 0 ? `+${formatINR(bal)}` : formatINR(bal)}
                        </p>
                        <p className="text-[10px] text-[var(--text-muted)]">{bal >= 0 ? "Gets back" : "Owes"}</p>
                      </div>
                    ))}
                  </div>

                  {transfers.length > 0 && (
                    <div className="space-y-2">
                      <p className="ledger-kicker">MINIMAL SETTLEMENT TRANSFERS ({transfers.length})</p>
                      {transfers.map((tr, i) => (
                        <div key={i} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border-l-[3px] border-l-[var(--accent-jade)] bg-[var(--accent-jade-soft)] px-3.5 py-2.5">
                          <span className="text-xs font-semibold">
                            <strong>{String(tr.from)}</strong> pays <strong>{String(tr.to)}</strong>{" "}
                            <span className="font-mono-num font-bold text-[var(--accent-jade)]">{formatINR(Number(tr.amount_inr || 0))}</span>
                          </span>
                          <a href={String(tr.upi_link)} className="rounded bg-[var(--text-primary)] text-[var(--bg-surface)] px-3 py-1 font-mono-num text-[11px] font-bold">
                            UPI PAY ↗
                          </a>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="flex flex-wrap gap-2 pt-2 border-t border-[var(--border-subtle)]">
                    <input value={newExpDesc} onChange={(e) => setNewExpDesc(e.target.value)} placeholder="Add shared bill (Electricity / Maid / Groceries)" className="flex-1 min-w-[160px] ledger-input px-3 py-1.5 text-xs" />
                    <input type="number" value={newExpAmt} onChange={(e) => setNewExpAmt(e.target.value)} placeholder="₹" className="w-24 ledger-input px-3 py-1.5 font-mono-num text-xs" />
                    <select value={newExpPayer} onChange={(e) => setNewExpPayer(e.target.value)} className="ledger-input px-2.5 py-1.5 text-xs font-semibold">
                      {members.map((m) => (
                        <option key={m.name} value={m.name}>
                          Paid by {m.name}
                        </option>
                      ))}
                    </select>
                    <button
                      onClick={() => handleAddGroupExpense(String(g.id), members.map((m) => m.name))}
                      className="rounded-lg bg-[var(--accent-vermilion)] text-white px-3.5 py-1.5 text-xs font-bold cursor-pointer"
                    >
                      + Add Split
                    </button>
                  </div>

                  {exps.length > 0 && (
                    <div className="divide-y divide-[var(--border-subtle)] text-xs pt-1">
                      {exps.slice(-5).map((e) => (
                        <div key={String(e.id)} className="py-2 flex justify-between">
                          <span>
                            {String(e.description)} <span className="text-[var(--text-muted)]">({String(e.paid_by)})</span>
                          </span>
                          <span className="font-mono-num font-bold">{formatINR(Number(e.amount || 0))}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              );
            })}

          {splitsSub === "udhaar" && (
            <section className="ledger-sheet divide-y divide-[var(--border-subtle)]">
              {udhaar.length === 0 ? (
                <p className="p-6 text-xs text-[var(--text-muted)]">No friend Udhaar entries yet. Log a group dinner like &ldquo;Paid 2400 for 4 friends, Rahul Priya owe me&rdquo;!</p>
              ) : (
                udhaar.map((u) => (
                  <div key={u.id} className="p-4 flex items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-bold">{u.friend_name}</p>
                      <p className="font-mono-num text-xs text-[var(--text-muted)]">
                        {u.status === "pending" ? "OWES YOU" : "SETTLED"}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-mono-num text-base font-bold">{formatINR(u.amount_owed)}</span>
                      {u.status === "pending" ? (
                        <button
                          onClick={async () => {
                            await api.settleUdhaar(u.id);
                            await loadSplitwise();
                            onRefreshWorkspace();
                          }}
                          className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent-jade)] text-white px-3 py-1.5 text-xs font-bold cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" /> Mark Settled
                        </button>
                      ) : (
                        <span className="font-mono-num text-xs text-[var(--accent-jade)] font-bold">✓ CLEARED</span>
                      )}
                    </div>
                  </div>
                ))
              )}
            </section>
          )}
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════════════ */}
      {/* SECTION 3: STATEMENTS & BILINGUAL WARRANTY / TAX VAULT                 */}
      {/* ═══════════════════════════════════════════════════════════════════════ */}
      {section === "statements" && (
        <div className="space-y-6">
          <div className="ledger-rule-top py-4">
            <p className="ledger-kicker">MY MONEY · ANNOTATED REPORTS, BANK AUDIT &amp; TAX VAULT</p>
            <h2 className="font-editorial text-2xl sm:text-3xl font-semibold mt-1">{t("nav_statements")}</h2>
            <p className="text-xs text-[var(--text-muted)] mt-1">
              Bank statements only show cryptic UPI IDs — email yourself a purpose-annotated ledger with descriptions, cross-match CSV rows, or store translated warranty/80D/HRA receipts.
            </p>
          </div>

          <div className="flex flex-wrap border-b border-[var(--border-subtle)] gap-2">
            <button data-active={stmtSub === "email"} onClick={() => setStmtSub("email")} className="editorial-tab">
              Email Annotated Statement
            </button>
            <button data-active={stmtSub === "csv"} onClick={() => setStmtSub("csv")} className="editorial-tab">
              Bank CSV Purpose Match
            </button>
            <button data-active={stmtSub === "vault"} onClick={() => setStmtSub("vault")} className="editorial-tab">
              Warranty &amp; Tax Vault ({vaultDocs.length})
            </button>
          </div>

          {stmtSub === "email" && (
            <section className="ledger-sheet p-5 space-y-4">
              <div className="flex flex-wrap gap-2">
                <input
                  type="email"
                  value={recipientEmail}
                  onChange={(e) => setRecipientEmail(e.target.value)}
                  placeholder="your.email@gmail.com"
                  className="flex-1 min-w-[220px] ledger-input px-3.5 py-2.5 text-sm"
                />
                <button
                  onClick={handleSendStatement}
                  disabled={statementBusy}
                  className="inline-flex items-center gap-2 rounded-lg bg-[var(--text-primary)] text-[var(--bg-surface)] px-4 py-2.5 text-xs font-bold cursor-pointer"
                >
                  <Mail className="w-4 h-4" /> {statementBusy ? "Compiling..." : "Email Annotated Statement + 60s Roast"}
                </button>
              </div>

              {statementResult && (
                <div className="rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono-num text-xs font-bold text-[var(--accent-jade)]">
                      {String(statementResult.delivery_mode).toUpperCase()} · {String(statementResult.recipient_email)}
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {Boolean((statementResult.audio_roast as Record<string, unknown>)?.audio_base64) && (
                        <button
                          onClick={() => {
                            const a = statementResult.audio_roast as { audio_base64: string; mime_type: string };
                            playBase64Audio(a.audio_base64, a.mime_type);
                          }}
                          className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent-vermilion)] text-white px-3 py-1.5 text-xs font-bold cursor-pointer"
                        >
                          <Volume2 className="w-3.5 h-3.5" /> Play 60s Spoken Roast
                        </button>
                      )}
                      <button onClick={downloadCsvFile} className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-bold cursor-pointer">
                        <Download className="w-3.5 h-3.5" /> Download CSV
                      </button>
                      <button onClick={() => setShowHtmlPreview((v) => !v)} className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-bold cursor-pointer">
                        {showHtmlPreview ? "Hide HTML" : "Preview Email"}
                      </button>
                    </div>
                  </div>
                  <p className="text-xs italic text-[var(--text-secondary)]">&ldquo;{String(statementResult.roast_script || "")}&rdquo;</p>
                  {showHtmlPreview && (
                    <iframe title="Statement Preview" sandbox="" srcDoc={String(statementResult.html_preview || "")} className="w-full h-96 rounded-lg border border-[var(--border-subtle)] bg-white" />
                  )}
                </div>
              )}
            </section>
          )}

          {stmtSub === "csv" && (
            <section className="ledger-sheet p-5 space-y-4">
              <textarea rows={5} value={bankCsv} onChange={(e) => setBankCsv(e.target.value)} className="w-full ledger-input p-3 font-mono-num text-xs" />
              <button onClick={async () => setCsvAuditResult(await api.auditBankCsv(bankCsv))} className="rounded-lg bg-[var(--accent-jade)] text-white px-4 py-2 text-xs font-bold cursor-pointer">
                Match Bank Rows With Kanjoos Descriptions
              </button>
              {csvAuditResult && (
                <div className="space-y-2 pt-2">
                  <p className="font-mono-num text-xs font-bold">
                    MATCHED: {String(csvAuditResult.matched_with_purpose_count)} · UNANNOTATED: {String(csvAuditResult.unannotated_bank_rows_count)}
                  </p>
                  {((csvAuditResult.matched_rows as Array<Record<string, unknown>>) || []).map((r, i) => (
                    <div key={i} className="rounded-lg border-l-[3px] border-l-[var(--accent-jade)] bg-[var(--accent-jade-soft)] px-3.5 py-2.5 text-xs">
                      <div className="flex justify-between font-mono-num font-bold">
                        <span>{String(r.bank_narration)}</span>
                        <span>{formatINR(Number(r.amount || 0))}</span>
                      </div>
                      <p className="mt-1">Purpose: <strong>{String(r.annotated_purpose)}</strong> ({String(r.category)})</p>
                    </div>
                  ))}
                  {((csvAuditResult.unannotated_rows as Array<Record<string, unknown>>) || []).map((r, i) => (
                    <div key={i} className="rounded-lg border-l-[3px] border-l-[var(--accent-brass)] bg-[var(--accent-brass-soft)] px-3.5 py-2.5 text-xs flex justify-between font-mono-num">
                      <span>Unannotated: {String(r.bank_narration)}</span>
                      <strong>{formatINR(Number(r.amount || 0))}</strong>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {stmtSub === "vault" && (
            <div className="space-y-4">
              <section className="ledger-sheet p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-editorial text-lg font-semibold flex items-center gap-2">
                    <FileCheck2 className="w-4 h-4 text-[var(--accent-jade)]" /> Add Receipt / Warranty / Tax Bill
                  </h3>
                  <div className="flex items-center gap-1.5">
                    <Languages className="w-4 h-4 text-[var(--accent-jade)]" />
                    <select value={vaultTargetLang} onChange={(e) => setVaultTargetLang(e.target.value)} className="ledger-input px-2.5 py-1.5 text-xs font-bold">
                      {languages.map((l) => (
                        <option key={l.code} value={l.code}>
                          Translate to {l.name} ({l.native})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="grid sm:grid-cols-4 gap-2">
                  <input value={vaultTitle} onChange={(e) => setVaultTitle(e.target.value)} placeholder="Title (e.g. Laptop Warranty / 80D Bill)" className="sm:col-span-2 ledger-input px-3 py-2 text-xs" />
                  <select value={vaultType} onChange={(e) => setVaultType(e.target.value)} className="ledger-input px-3 py-2 text-xs font-semibold">
                    <option value="warranty">Warranty</option>
                    <option value="medical_80d">Medical (80D)</option>
                    <option value="rent_hra">Rent (HRA)</option>
                    <option value="invoice">Invoice</option>
                  </select>
                  <input type="number" value={vaultAmount} onChange={(e) => setVaultAmount(e.target.value)} placeholder="₹ Amount" className="ledger-input px-3 py-2 font-mono-num text-xs" />
                  <input value={vaultMerchant} onChange={(e) => setVaultMerchant(e.target.value)} placeholder="Merchant / Hospital" className="ledger-input px-3 py-2 text-xs" />
                  <input type="date" value={vaultExpiry} onChange={(e) => setVaultExpiry(e.target.value)} className="ledger-input px-3 py-2 font-mono-num text-xs" />
                  <input value={vaultText} onChange={(e) => setVaultText(e.target.value)} placeholder="Receipt text in any Indian language" className="sm:col-span-2 ledger-input px-3 py-2 text-xs" />
                </div>
                <button onClick={handleAddVault} className="rounded-lg bg-[var(--text-primary)] text-[var(--bg-surface)] px-4 py-2 text-xs font-bold cursor-pointer">
                  + Store in Vault
                </button>
              </section>

              <div className="grid md:grid-cols-2 gap-3">
                {vaultDocs.map((d) => (
                  <div key={String(d.id)} className="ledger-sheet p-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="font-mono-num text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-[var(--accent-jade-soft)] text-[var(--accent-jade)]">
                          {String(d.doc_type).replace("_", " ")}
                        </span>
                        <h4 className="font-bold text-sm mt-1.5">{String(d.title)}</h4>
                        <p className="font-mono-num text-xs text-[var(--text-muted)]">
                          {String(d.merchant)} · {formatINR(Number(d.amount || 0))}
                          {d.warranty_days_remaining !== null && d.warranty_days_remaining !== undefined
                            ? ` · ${String(d.warranty_days_remaining)}d left`
                            : ""}
                        </p>
                      </div>
                      <button
                        onClick={async () => {
                          setTranslatingId(String(d.id));
                          try {
                            await api.translateVaultDoc(String(d.id), vaultTargetLang);
                            await loadVault();
                            notify(`Translated via Sarvam to ${vaultTargetLang}.`);
                          } finally {
                            setTranslatingId(null);
                          }
                        }}
                        disabled={translatingId === String(d.id)}
                        className="rounded-lg bg-[var(--accent-jade)] text-white px-3 py-1.5 font-mono-num text-[11px] font-bold cursor-pointer"
                      >
                        {translatingId === String(d.id) ? "..." : `→ ${vaultTargetLang}`}
                      </button>
                    </div>
                    <p className="text-xs bg-[var(--bg-inset)] rounded-lg p-2.5">{String(d.extracted_text || "")}</p>
                    {Boolean(d.translated_text) && (
                      <p className="text-xs bg-[var(--accent-jade-soft)] rounded-lg p-2.5">
                        <strong>{String(d.translated_language)}:</strong> {String(d.translated_text)}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════════════ */}
      {/* SECTION 4: SUBSCRIPTIONS & SILENT AUTO-PAY ASSASSIN                    */}
      {/* ═══════════════════════════════════════════════════════════════════════ */}
      {section === "subscriptions" && (
        <div className="space-y-6">
          <div className="ledger-rule-top py-4">
            <p className="ledger-kicker">MY MONEY · RECURRING UPI AUTOPAY ROI AUDIT</p>
            <h2 className="font-editorial text-2xl sm:text-3xl font-semibold mt-1">{t("nav_subscriptions")}</h2>
            <p className="text-xs text-[var(--text-muted)] mt-1">
              Spot unused OTT, gym, and delivery passes silently draining UPI AutoPay mandates every month.
            </p>
          </div>

          {subAudit && (
            <>
              <div className="ledger-masthead text-white p-5 grid sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-white/10">
                <div className="pb-3 sm:pb-0 sm:pr-5">
                  <p className="ledger-kicker !text-emerald-200/80">MONTHLY AUTOPAY TOTAL</p>
                  <p className="font-mono-num text-2xl font-bold mt-1">{formatINR(Number(subAudit.monthly_total_inr || 0))}</p>
                </div>
                <div className="py-3 sm:py-0 sm:px-5">
                  <p className="ledger-kicker !text-amber-200/90">POTENTIAL ANNUAL SAVINGS</p>
                  <p className="font-mono-num text-2xl font-bold text-[#E5AF56] mt-1">
                    {formatINR(Number(subAudit.potential_annual_savings_inr || 0))}/yr
                  </p>
                </div>
                <div className="pt-3 sm:pt-0 sm:pl-5">
                  <p className="ledger-kicker !text-rose-200/90">ZOMBIE MANDATES</p>
                  <p className="font-mono-num text-2xl font-bold text-rose-300 mt-1">
                    {String(subAudit.kill_candidates_count || 0)} Kill · {String(subAudit.review_candidates_count || 0)} Review
                  </p>
                </div>
              </div>

              <section className="ledger-sheet p-5 space-y-4">
                <div className="flex flex-wrap gap-2">
                  <input value={newSubName} onChange={(e) => setNewSubName(e.target.value)} placeholder="Add recurring subscription (Hotstar / Spotify / Gym)" className="flex-1 min-w-[180px] ledger-input px-3 py-2 text-xs" />
                  <input type="number" value={newSubAmt} onChange={(e) => setNewSubAmt(e.target.value)} placeholder="₹/mo" className="w-28 ledger-input px-3 py-2 font-mono-num text-xs" />
                  <select value={newSubCat} onChange={(e) => setNewSubCat(e.target.value)} className="ledger-input px-3 py-2 text-xs font-semibold">
                    <option value="entertainment">OTT / Entertainment</option>
                    <option value="food_delivery">Delivery Pass</option>
                    <option value="health">Gym / Fitness</option>
                    <option value="bills">Utility / Rent</option>
                  </select>
                  <button onClick={handleAddSub} className="inline-flex items-center gap-1 rounded-lg bg-[var(--text-primary)] text-[var(--bg-surface)] px-4 py-2 text-xs font-bold cursor-pointer">
                    <CreditCard className="w-3.5 h-3.5" /> Track
                  </button>
                </div>

                <div className="divide-y divide-[var(--border-subtle)]">
                  {((subAudit.subscriptions as Array<Record<string, unknown>>) || []).map((s) => {
                    const verdict = String(s.verdict || "review");
                    const rail =
                      verdict === "kill"
                        ? "border-l-[var(--accent-vermilion)]"
                        : verdict === "review"
                        ? "border-l-[var(--accent-brass)]"
                        : "border-l-[var(--accent-jade)]";
                    return (
                      <div key={String(s.id)} className={`py-3.5 pl-3.5 border-l-[3px] ${rail} flex flex-wrap items-center justify-between gap-3`}>
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-bold text-sm">{String(s.name)}</span>
                            <span className="font-mono-num text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-[var(--bg-inset)] border border-[var(--border-subtle)]">
                              {verdict}
                            </span>
                            <span className="font-mono-num text-[11px] text-[var(--text-muted)]">
                              Renews in {String(s.days_until_renewal)}d · {String(s.status)}
                            </span>
                          </div>
                          <p className="text-xs text-[var(--text-muted)]">{String(s.roi_reason)}</p>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono-num font-bold text-sm">{formatINR(Number(s.monthly_cost_inr || 0))}/mo</span>
                          <button
                            onClick={async () => setSubAudit(await api.logSubscriptionUse(String(s.id), 40))}
                            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2.5 py-1 font-mono-num text-[11px] font-bold cursor-pointer"
                          >
                            +1 ({String(s.logged_uses_this_month)})
                          </button>
                          {s.status === "active" ? (
                            <button
                              onClick={async () => {
                                setSubAudit(await api.updateSubscriptionStatus(String(s.id), "paused"));
                                notify(`Paused ${String(s.name)} (+25 Kanjoos XP).`);
                              }}
                              className="rounded-lg bg-[var(--accent-vermilion)] text-white px-2.5 py-1 text-[11px] font-bold cursor-pointer"
                            >
                              Pause / Kill
                            </button>
                          ) : (
                            <button
                              onClick={async () => setSubAudit(await api.updateSubscriptionStatus(String(s.id), "active"))}
                              className="rounded-lg bg-[var(--accent-jade)] text-white px-2.5 py-1 text-[11px] font-bold cursor-pointer"
                            >
                              Reactivate
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            </>
          )}
        </div>
      )}
    </div>
  );
}
