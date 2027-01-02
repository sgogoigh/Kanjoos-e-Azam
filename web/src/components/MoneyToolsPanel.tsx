"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import EmptySheet from "@/components/ui/EmptySheet";
import { formatINR, plural } from "@/lib/format";
import { playBase64Audio } from "@/lib/platform";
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
  const [statusFailed, setStatusFailed] = useState(false);

  // New Goal Jar creator
  const [newJarTitle, setNewJarTitle] = useState("");
  const [newJarTarget, setNewJarTarget] = useState("");

  // F1: Cool-off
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

  function notify(msg: string, failed = false) {
    setStatusFailed(failed);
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
    notify(`Added the goal "${newJarTitle.trim()}", target ${formatINR(target)}.`);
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
      notify(`Parked "${coItemName.trim()}", ${formatINR(amt)}. ${String(risk?.explanation || "")}`.trim());
      setCoItemName("");
      setCoAmount("");
      setCoReason("");
    } catch (e) {
      notify(`Could not park this item: ${(e as Error).message}`, true);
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
      notify(`Could not play the check-in: ${(e as Error).message}`, true);
    } finally {
      setCoSpeakingId(null);
    }
  }

  async function handleResolveCoolOff(itemId: string, decision: "resisted" | "bought") {
    const res = await api.resolveCoolOff(itemId, decision);
    setCooloffData(res.summary as Record<string, unknown>);
    notify(String(res.message || "Cool-off updated."));
    onRefreshWorkspace();
  }

  async function handleSyncSplitwise() {
    setSwBusy(true);
    try {
      const res = await api.syncSplitwise(swMode);
      notify(
        `Synced ${plural(Number(res.imported_count || 0), "Splitwise expense", "Splitwise expenses")}. Your share of ${formatINR(
          Number(res.total_personal_share_synced_inr || 0)
        )} now counts in today's spending.`
      );
      await loadSplitwise();
      onRefreshWorkspace();
    } catch (e) {
      notify(`Could not sync Splitwise: ${(e as Error).message}`, true);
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
    notify("Shared bill added. Your share now counts in today's spending.");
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
    notify("Subscription added.");
  }

  async function handleSendStatement() {
    setStatementBusy(true);
    try {
      const res = await api.emailStatement(recipientEmail, true);
      setStatementResult(res);
      notify(
        res.delivery_mode === "smtp_sent"
          ? `Statement emailed to ${res.recipient_email}.`
          : `Statement ready for ${res.recipient_email}. It was not emailed, so download the CSV or preview it below.`
      );
    } catch (e) {
      notify(`Could not prepare the statement: ${(e as Error).message}`, true);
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
      extracted_text: vaultText.trim() || `${vaultTitle.trim()}, ₹${vaultAmount || 0}`,
    });
    setVaultTitle("");
    setVaultMerchant("");
    setVaultAmount("");
    setVaultText("");
    await loadVault();
    notify("Receipt saved.");
  }

  const coItems = (cooloffData?.items as Array<Record<string, unknown>>) || [];
  const waiting = coItems.filter((i) => i.status === "cooling").length;
  const shield = (chillar?.sale_shield as Record<string, unknown> | undefined) || {};
  const shieldPct = Number(shield.pct_used || 0);
  const subs = (subAudit?.subscriptions as Array<Record<string, unknown>>) || [];
  const matched = (csvAuditResult?.matched_rows as Array<Record<string, unknown>>) || [];
  const unmatched = (csvAuditResult?.unannotated_rows as Array<Record<string, unknown>>) || [];

  return (
    <div className="stack">
      <div role="status" aria-live="polite">
        {statusBanner && <p className={statusFailed ? "notice err" : "notice"}>{statusBanner}</p>}
      </div>

      {section === "goals" && (
        <div className="stack">
          <h3 className="sr-only">{t("nav_goals")}</h3>

          <section className="sheet">
            <div className="sheet-head">
              <h3>{t("goal_jars")}</h3>
              <span className="num">{plural(goalJars.length, "goal", "goals")}</span>
            </div>
            {goalJars.length === 0 ? (
              <p className="empty-inline">No goals yet. Add one below.</p>
            ) : (
              <table className="ledger">
                <thead>
                  <tr>
                    <th scope="col">Goal</th>
                    <th scope="col" className="hide-narrow">
                      Target
                    </th>
                    <th scope="col" className="amt">
                      Saved
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {goalJars.map((jar) => (
                    <tr key={jar.id}>
                      <td>
                        <span className="what">{jar.title}</span>
                        <span className="note num">{jar.progress_pct}% saved</span>
                        <span className="note num show-narrow">Target {formatINR(jar.target_amount)}</span>
                        <div className="meter mt-2" aria-hidden="true">
                          <i style={{ transform: `scaleX(${Math.max(0, Math.min(100, jar.progress_pct)) / 100})` }} />
                        </div>
                      </td>
                      <td className="b num hide-narrow">{formatINR(jar.target_amount)}</td>
                      <td className="amt num">{formatINR(jar.current_saved)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            <div className="sheet-body flex flex-wrap items-end gap-3">
              <label className="field-label flex-1 min-w-40">
                Goal name
                <input className="input" value={newJarTitle} onChange={(e) => setNewJarTitle(e.target.value)} placeholder="Ladakh trip" />
              </label>
              <label className="field-label w-32">
                Target (₹)
                <input className="input num" type="number" value={newJarTarget} onChange={(e) => setNewJarTarget(e.target.value)} />
              </label>
              <button type="button" className="quiet" onClick={handleCreateGoal}>
                Add goal
              </button>
            </div>
          </section>

          <div className="seg self-start" role="group" aria-label="Savings view">
            <button type="button" className="min-h-11" aria-pressed={goalsSub === "cooloff"} onClick={() => setGoalsSub("cooloff")}>
              Cool-off, {String(cooloffData?.ready_count || 0)} ready
            </button>
            <button type="button" className="min-h-11" aria-pressed={goalsSub === "chillar"} onClick={() => setGoalsSub("chillar")}>
              Round-ups and sale limit
            </button>
          </div>

          {goalsSub === "cooloff" && (
            <div className="stack">
              <section className="sheet">
                <div className="sheet-head">
                  <h3>Cool-off</h3>
                  <span className="num">
                    {plural(waiting, "item", "items")} waiting, {formatINR(Number(cooloffData?.active_parked_inr || 0))}
                  </span>
                </div>
                {coItems.length === 0 ? (
                  <p className="empty-inline">Nothing waiting. Park something below before you buy it.</p>
                ) : (
                  <table className="ledger">
                    <thead>
                      <tr>
                        <th scope="col">Item</th>
                        <th scope="col" className="amt">
                          Amount
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {coItems.map((item) => {
                        const id = String(item.id);
                        const isReady = String(item.display_status) === "ready_check_in";
                        const isCooling = item.status === "cooling";
                        const riskPct = Math.round(Number(item.impulse_regret_score || 0) * 100);
                        const state = isReady
                          ? "Ready to check in"
                          : item.status === "resisted"
                          ? "Skipped"
                          : item.status === "bought"
                          ? "Bought"
                          : String(item.countdown_label);
                        return (
                          <tr key={id}>
                            <td>
                              <span className="what">{String(item.item_name)}</span>
                              <span className="note">
                                {String(item.merchant)}
                                {item.reason ? `, ${String(item.reason)}` : ""}
                              </span>
                              <span className="note num">
                                {state}. {riskPct}% chance of regret.
                              </span>
                              {coVoiceReply[id] && <span className="note">&ldquo;{coVoiceReply[id]}&rdquo;</span>}
                              {isCooling && (
                                <span className="flex flex-wrap gap-x-4">
                                  <button type="button" className="linkbtn min-h-11" onClick={() => handleResolveCoolOff(id, "resisted")}>
                                    Skip it and save {formatINR(Number(item.amount || 0))}
                                  </button>
                                  <button type="button" className="linkbtn muted min-h-11" onClick={() => handleResolveCoolOff(id, "bought")}>
                                    Buy it anyway
                                  </button>
                                  <button
                                    type="button"
                                    className="linkbtn muted min-h-11"
                                    onClick={() => handleCoolOffVoice(id)}
                                    disabled={coSpeakingId === id}
                                  >
                                    {coSpeakingId === id ? "Playing" : "Hear the check-in"}
                                  </button>
                                </span>
                              )}
                            </td>
                            <td className="amt num">{formatINR(Number(item.amount || 0))}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                    <tfoot>
                      <tr>
                        <td>Skipped and kept so far</td>
                        <td className="amt num">{formatINR(Number(cooloffData?.total_resisted_inr || 0))}</td>
                      </tr>
                    </tfoot>
                  </table>
                )}
              </section>

              <section className="box stack">
                <h3 className="section-title">Park a purchase</h3>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="meta">Examples</span>
                  {[
                    { name: "Puma RS-X Sneakers", merchant: "Myntra", amount: "2499", reason: "Midnight reel ad" },
                    { name: "Wireless Gaming Mouse", merchant: "Amazon", amount: "1899", reason: "Lightning deal" },
                    { name: "Midnight Gelato Box", merchant: "Swiggy Instamart", amount: "460", reason: "11:45 PM craving" },
                  ].map((ex) => (
                    <button
                      key={ex.name}
                      type="button"
                      className="quiet num"
                      onClick={() => {
                        setCoItemName(ex.name);
                        setCoMerchant(ex.merchant);
                        setCoAmount(ex.amount);
                        setCoReason(ex.reason);
                      }}
                    >
                      {ex.merchant} {formatINR(Number(ex.amount))}
                    </button>
                  ))}
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="field-label">
                    Item
                    <input className="input" value={coItemName} onChange={(e) => setCoItemName(e.target.value)} placeholder="Sneakers" />
                  </label>
                  <label className="field-label">
                    Store
                    <input className="input" value={coMerchant} onChange={(e) => setCoMerchant(e.target.value)} />
                  </label>
                  <label className="field-label">
                    Amount (₹)
                    <input className="input num" type="number" value={coAmount} onChange={(e) => setCoAmount(e.target.value)} />
                  </label>
                  <label className="field-label">
                    Wait
                    <select className="select" value={coWakeMode} onChange={(e) => setCoWakeMode(e.target.value as "24h" | "10am" | "48h")}>
                      <option value="10am">Until tomorrow, 10 AM IST</option>
                      <option value="24h">24 hours</option>
                      <option value="48h">48 hours</option>
                    </select>
                  </label>
                  <label className="field-label sm:col-span-2">
                    What set it off
                    <input className="input" value={coReason} onChange={(e) => setCoReason(e.target.value)} placeholder="Midnight Instagram ad" />
                  </label>
                </div>
                <button type="button" className="btn-primary self-start" onClick={handleParkCoolOff} disabled={coBusy || !coItemName.trim() || !coAmount}>
                  {coBusy ? "Checking" : "Park it"}
                </button>
              </section>
            </div>
          )}

          {goalsSub === "chillar" && chillar && (
            <div className="stack">
              <section className="box stack">
                <div>
                  <h3 className="section-title">Chillar round-ups</h3>
                  <p className="label">Saved from round-ups</p>
                  <p className="figure">{formatINR(Number(chillar.chillar_total_swept || 0))}</p>
                  <p className="meta">Round-ups are {chillar.chillar_enabled ? "on" : "off"}.</p>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    className="quiet"
                    aria-pressed={Boolean(chillar.chillar_enabled)}
                    onClick={async () => setChillar(await api.updateChillarSettings({ chillar_enabled: !Boolean(chillar.chillar_enabled) }))}
                  >
                    {chillar.chillar_enabled ? "Turn off round-ups" : "Turn on round-ups"}
                  </button>
                  <div className="seg" role="group" aria-label="Round each spend up to">
                    {[10, 50, 100].map((tier) => (
                      <button
                        key={tier}
                        type="button"
                        className="num min-h-11"
                        aria-pressed={Number(chillar.chillar_round_to) === tier}
                        onClick={async () => setChillar(await api.updateChillarSettings({ chillar_round_to: tier }))}
                      >
                        Round to ₹{tier}
                      </button>
                    ))}
                  </div>
                </div>
              </section>

              <section className="box stack">
                <div>
                  <h3 className="section-title">Sale limit</h3>
                  <div className="flex justify-between gap-3 text-caption">
                    <span className="text-ink-2">{String(shield.name || saleName)}</span>
                    <span className="num">
                      {formatINR(Number(shield.spent_inr || 0))} of {formatINR(Number(shield.cap_inr || 5000))}
                    </span>
                  </div>
                  <div className={`meter mt-2 ${shield.status === "breached" ? "over" : ""}`} aria-hidden="true">
                    <i style={{ transform: `scaleX(${Math.max(0, Math.min(100, shieldPct)) / 100})` }} />
                  </div>
                  <div className="meter-foot num">
                    <span>{String(shield.pct_used || 0)}% used</span>
                    <span>
                      {shield.status === "breached" ? "Over the limit" : shield.status === "warning" ? "Close to the limit" : ""}
                    </span>
                  </div>
                </div>
                <div className="flex flex-wrap items-end gap-3">
                  <label className="field-label flex-1 min-w-40">
                    Sale name
                    <input className="input" value={saleName} onChange={(e) => setSaleName(e.target.value)} />
                  </label>
                  <label className="field-label w-32">
                    Limit (₹)
                    <input className="input num" type="number" value={saleCap} onChange={(e) => setSaleCap(e.target.value)} />
                  </label>
                  <button
                    type="button"
                    className="quiet"
                    onClick={async () =>
                      setChillar(await api.updateChillarSettings({ sale_shield_name: saleName, sale_shield_cap: Number(saleCap) || 5000 }))
                    }
                  >
                    Save
                  </button>
                  <button
                    type="button"
                    className="quiet"
                    aria-pressed={Boolean(shield.active)}
                    onClick={async () =>
                      setChillar(
                        await api.updateChillarSettings({
                          sale_shield_active: !Boolean(shield.active),
                          sale_shield_name: saleName,
                          sale_shield_cap: Number(saleCap) || 5000,
                        })
                      )
                    }
                  >
                    {shield.active ? "Turn off limit" : "Turn on limit"}
                  </button>
                </div>
                <div className="flex flex-wrap items-end gap-3">
                  <label className="field-label flex-1 min-w-40">
                    Store
                    <input className="input" value={saleMerchant} onChange={(e) => setSaleMerchant(e.target.value)} />
                  </label>
                  <label className="field-label w-32">
                    Amount (₹)
                    <input className="input num" type="number" value={saleAmt} onChange={(e) => setSaleAmt(e.target.value)} />
                  </label>
                  <button
                    type="button"
                    className="btn-primary"
                    onClick={async () => {
                      const r = await api.logSaleSpend(saleMerchant, Number(saleAmt) || 0);
                      notify(`Sale purchase logged. Round-up saved: ${formatINR(Number(r.chillar_swept_inr || 0))}.`);
                      await loadChillar();
                      onRefreshWorkspace();
                    }}
                  >
                    Log purchase
                  </button>
                </div>
              </section>
            </div>
          )}
        </div>
      )}

      {section === "splits" && (
        <div className="stack">
          <h3 className="sr-only">{t("nav_splits")}</h3>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="seg" role="group" aria-label="Splits view">
              <button type="button" className="min-h-11" aria-pressed={splitsSub === "splitwise"} onClick={() => setSplitsSub("splitwise")}>
                Splitwise, {plural(groups.length, "group", "groups")}
              </button>
              <button type="button" className="min-h-11" aria-pressed={splitsSub === "udhaar"} onClick={() => setSplitsSub("udhaar")}>
                {t("dost_udhaar")}, {udhaar.filter((u) => u.status === "pending").length} open
              </button>
            </div>
            <button type="button" className="quiet" onClick={handleSyncSplitwise} disabled={swBusy}>
              {swBusy ? "Syncing" : "Sync Splitwise"}
            </button>
          </div>

          {splitsSub === "splitwise" &&
            groups.map((g, groupIndex) => {
              const members = (g.members as Array<{ id: string; name: string }>) || [];
              const settlement = (g.settlement as Record<string, unknown>) || {};
              const transfers = (settlement.minimal_transfers as Array<Record<string, unknown>>) || [];
              const netBalances = (settlement.net_balances as Record<string, number>) || {};
              const exps = (g.expenses as Array<Record<string, unknown>>) || [];
              return (
                <section key={String(g.id)} className="stack">
                  <div>
                    <h3 className="section-title">{String(g.name)}</h3>
                    <p className="meta num">
                      {members.map((m) => m.name).join(", ")}. Group total {formatINR(Number(settlement.total_group_spend || 0))}.
                    </p>
                  </div>

                  <div className="sheet">
                    <table className="ledger">
                      <caption className="sr-only">Balances in {String(g.name)}</caption>
                      <thead>
                        <tr>
                          <th scope="col">Member</th>
                          <th scope="col">Balance</th>
                          <th scope="col" className="amt">
                            Amount
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {Object.entries(netBalances).map(([name, bal]) => (
                          <tr key={name}>
                            <td>{name}</td>
                            <td className="b">{bal >= 0 ? "Gets back" : "Owes"}</td>
                            <td className={`amt num ${bal > 0 ? "saved" : bal < 0 ? "spent" : ""}`}>
                              {bal > 0 ? "+" : ""}
                              {formatINR(bal)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {transfers.length > 0 && (
                    <div className="sheet">
                      <table className="ledger">
                        <caption className="sr-only">Payments that settle {String(g.name)}</caption>
                        <thead>
                          <tr>
                            <th scope="col">To settle up, {plural(transfers.length, "payment", "payments")}</th>
                            <th scope="col" className="amt">
                              Amount
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {transfers.map((tr, i) => (
                            <tr key={i}>
                              <td>
                                <span className="what">
                                  {String(tr.from)} pays {String(tr.to)}
                                </span>
                                <span className="block">
                                  <a href={String(tr.upi_link)} className="linkbtn min-h-11">
                                    Pay by UPI
                                  </a>
                                </span>
                              </td>
                              <td className="amt num">{formatINR(Number(tr.amount_inr || 0))}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}

                  {exps.length > 0 && (
                    <div className="sheet">
                      <table className="ledger">
                        <caption className="sr-only">Recent bills in {String(g.name)}</caption>
                        <thead>
                          <tr>
                            <th scope="col">Recent bill</th>
                            <th scope="col" className="amt">
                              Amount
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {exps.slice(-5).map((e) => (
                            <tr key={String(e.id)}>
                              <td>
                                <span className="what">{String(e.description)}</span>
                                <span className="note">Paid by {String(e.paid_by)}</span>
                              </td>
                              <td className="amt num">{formatINR(Number(e.amount || 0))}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}

                  <div className="flex flex-wrap items-end gap-3">
                    <label className="field-label flex-1 min-w-40">
                      Shared bill
                      <input className="input" value={newExpDesc} onChange={(e) => setNewExpDesc(e.target.value)} placeholder="Electricity" />
                    </label>
                    <label className="field-label w-28">
                      Amount (₹)
                      <input className="input num" type="number" value={newExpAmt} onChange={(e) => setNewExpAmt(e.target.value)} />
                    </label>
                    <label className="field-label w-36">
                      Paid by
                      <select className="select" value={newExpPayer} onChange={(e) => setNewExpPayer(e.target.value)}>
                        {members.map((m) => (
                          <option key={m.name} value={m.name}>
                            {m.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <button
                      type="button"
                      className={groupIndex === 0 ? "btn-primary" : "quiet"}
                      onClick={() => handleAddGroupExpense(String(g.id), members.map((m) => m.name))}
                    >
                      Add bill
                    </button>
                  </div>
                </section>
              );
            })}

          {splitsSub === "udhaar" &&
            (udhaar.length === 0 ? (
              <EmptySheet>
                <p>No udhaar entries yet. Log a group dinner like &ldquo;Paid 2400 for 4 friends, Rahul Priya owe me&rdquo;.</p>
              </EmptySheet>
            ) : (
              <section className="sheet">
                <table className="ledger">
                  <caption className="sr-only">{t("dost_udhaar")}</caption>
                  <thead>
                    <tr>
                      <th scope="col">Friend</th>
                      <th scope="col" className="amt">
                        Amount
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {udhaar.map((u) => (
                      <tr key={u.id}>
                        <td>
                          <span className="what">{u.friend_name}</span>
                          <span className="note">{u.status === "pending" ? "Owes you" : "Settled"}</span>
                          {u.status === "pending" && (
                            <button
                              type="button"
                              className="linkbtn min-h-11"
                              onClick={async () => {
                                await api.settleUdhaar(u.id);
                                await loadSplitwise();
                                onRefreshWorkspace();
                              }}
                            >
                              Mark settled
                            </button>
                          )}
                        </td>
                        <td className="amt num">{formatINR(u.amount_owed)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
            ))}

          {swMode === "sandbox" && <p className="meta">Showing sample Splitwise data.</p>}
        </div>
      )}

      {section === "statements" && (
        <div className="stack">
          <h3 className="sr-only">{t("nav_statements")}</h3>
          <div className="seg self-start" role="group" aria-label="Statements view">
            <button type="button" className="min-h-11" aria-pressed={stmtSub === "email"} onClick={() => setStmtSub("email")}>
              Email statement
            </button>
            <button type="button" className="min-h-11" aria-pressed={stmtSub === "csv"} onClick={() => setStmtSub("csv")}>
              Bank CSV
            </button>
            <button type="button" className="min-h-11" aria-pressed={stmtSub === "vault"} onClick={() => setStmtSub("vault")}>
              Receipts, {vaultDocs.length}
            </button>
          </div>

          {stmtSub === "email" && (
            <section className="stack">
              <p className="label">A statement that says what each UPI payment was for.</p>
              <div className="flex flex-wrap items-end gap-3">
                <label className="field-label flex-1 min-w-56">
                  Email address
                  <input className="input" type="email" value={recipientEmail} onChange={(e) => setRecipientEmail(e.target.value)} />
                </label>
                <button type="button" className="btn-primary" onClick={handleSendStatement} disabled={statementBusy}>
                  {statementBusy ? "Preparing" : "Email statement"}
                </button>
              </div>

              {statementResult && (
                <div className="box stack">
                  <p className="label">
                    {statementResult.delivery_mode === "smtp_sent" ? "Sent to" : "Prepared, not sent, for"}{" "}
                    {String(statementResult.recipient_email)}
                  </p>
                  <p className="text-caption text-ink-2">&ldquo;{String(statementResult.roast_script || "")}&rdquo;</p>
                  <div className="flex flex-wrap gap-3">
                    {Boolean((statementResult.audio_roast as Record<string, unknown>)?.audio_base64) && (
                      <button
                        type="button"
                        className="quiet"
                        onClick={() => {
                          const a = statementResult.audio_roast as { audio_base64: string; mime_type: string };
                          playBase64Audio(a.audio_base64, a.mime_type);
                        }}
                      >
                        Play spoken summary
                      </button>
                    )}
                    <button type="button" className="quiet" onClick={downloadCsvFile}>
                      Download CSV
                    </button>
                    <button type="button" className="quiet" aria-expanded={showHtmlPreview} onClick={() => setShowHtmlPreview((v) => !v)}>
                      {showHtmlPreview ? "Hide email preview" : "Preview email"}
                    </button>
                  </div>
                  {showHtmlPreview && (
                    <iframe
                      title="Statement preview"
                      sandbox=""
                      srcDoc={String(statementResult.html_preview || "")}
                      className="w-full h-96 rounded-lg border border-rule bg-sheet"
                    />
                  )}
                </div>
              )}
            </section>
          )}

          {stmtSub === "csv" && (
            <section className="stack">
              <label className="field-label">
                Bank CSV rows
                <textarea className="textarea num" rows={5} value={bankCsv} onChange={(e) => setBankCsv(e.target.value)} />
              </label>
              <button type="button" className="btn-primary self-start" onClick={async () => setCsvAuditResult(await api.auditBankCsv(bankCsv))}>
                Match bank rows
              </button>
              {csvAuditResult && (
                <div className="sheet">
                  <div className="sheet-head">
                    <h3>Results</h3>
                    <span className="num">
                      {String(csvAuditResult.matched_with_purpose_count)} matched, {String(csvAuditResult.unannotated_bank_rows_count)} without a
                      purpose
                    </span>
                  </div>
                  <table className="ledger">
                    <thead>
                      <tr>
                        <th scope="col">Bank row</th>
                        <th scope="col" className="amt">
                          Amount
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {matched.map((r, i) => (
                        <tr key={`m${i}`}>
                          <td>
                            <span className="what">{String(r.bank_narration)}</span>
                            <span className="note">
                              {String(r.annotated_purpose)} ({String(r.category)})
                            </span>
                          </td>
                          <td className="amt num">{formatINR(Number(r.amount || 0))}</td>
                        </tr>
                      ))}
                      {unmatched.map((r, i) => (
                        <tr key={`u${i}`}>
                          <td>
                            <span className="what">{String(r.bank_narration)}</span>
                            <span className="note">No purpose found</span>
                          </td>
                          <td className="amt num">{formatINR(Number(r.amount || 0))}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}

          {stmtSub === "vault" && (
            <div className="stack">
              <section className="box stack">
                <h3 className="section-title">Add a receipt, warranty or tax bill</h3>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="field-label">
                    Title
                    <input className="input" value={vaultTitle} onChange={(e) => setVaultTitle(e.target.value)} placeholder="Laptop warranty" />
                  </label>
                  <label className="field-label">
                    Type
                    <select className="select" value={vaultType} onChange={(e) => setVaultType(e.target.value)}>
                      <option value="warranty">Warranty</option>
                      <option value="medical_80d">Medical (80D)</option>
                      <option value="rent_hra">Rent (HRA)</option>
                      <option value="invoice">Invoice</option>
                    </select>
                  </label>
                  <label className="field-label">
                    Amount (₹)
                    <input className="input num" type="number" value={vaultAmount} onChange={(e) => setVaultAmount(e.target.value)} />
                  </label>
                  <label className="field-label">
                    Merchant or hospital
                    <input className="input" value={vaultMerchant} onChange={(e) => setVaultMerchant(e.target.value)} />
                  </label>
                  <label className="field-label">
                    Warranty ends
                    <input className="input num" type="date" value={vaultExpiry} onChange={(e) => setVaultExpiry(e.target.value)} />
                  </label>
                  <label className="field-label">
                    Receipt text, in any Indian language
                    <input className="input" value={vaultText} onChange={(e) => setVaultText(e.target.value)} />
                  </label>
                </div>
                <button type="button" className="btn-primary self-start" onClick={handleAddVault}>
                  Save receipt
                </button>
              </section>

              <label className="field-label self-start">
                Translate receipts to
                <select className="select" value={vaultTargetLang} onChange={(e) => setVaultTargetLang(e.target.value)}>
                  {languages.map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.name} ({l.native})
                    </option>
                  ))}
                </select>
              </label>

              {vaultDocs.length === 0 ? (
                <EmptySheet>
                  <p>No receipts saved yet.</p>
                </EmptySheet>
              ) : (
                <section className="sheet">
                  <table className="ledger">
                    <caption className="sr-only">Saved receipts</caption>
                    <thead>
                      <tr>
                        <th scope="col">Receipt</th>
                        <th scope="col" className="amt">
                          Amount
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {vaultDocs.map((d) => (
                        <tr key={String(d.id)}>
                          <td>
                            <span className="what">{String(d.title)}</span>
                            <span className="note">
                              {String(d.doc_type).replace("_", " ")}, {String(d.merchant)}
                              {d.warranty_days_remaining !== null && d.warranty_days_remaining !== undefined
                                ? `, ${plural(Number(d.warranty_days_remaining), "day", "days")} left`
                                : ""}
                            </span>
                            <span className="note">{String(d.extracted_text || "")}</span>
                            {Boolean(d.translated_text) && (
                              <span className="note">
                                {String(d.translated_language)}: {String(d.translated_text)}
                              </span>
                            )}
                            <button
                              type="button"
                              className="linkbtn min-h-11"
                              onClick={async () => {
                                setTranslatingId(String(d.id));
                                try {
                                  await api.translateVaultDoc(String(d.id), vaultTargetLang);
                                  await loadVault();
                                  notify(`Translated to ${languages.find((l) => l.code === vaultTargetLang)?.name || vaultTargetLang}.`);
                                } finally {
                                  setTranslatingId(null);
                                }
                              }}
                              disabled={translatingId === String(d.id)}
                            >
                              {translatingId === String(d.id) ? "Translating" : "Translate"}
                            </button>
                          </td>
                          <td className="amt num">{formatINR(Number(d.amount || 0))}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </section>
              )}
            </div>
          )}
        </div>
      )}

      {section === "subscriptions" && (
        <div className="stack">
          <h3 className="sr-only">{t("nav_subscriptions")}</h3>
          {subAudit && (
            <>
              <dl className="dl">
                <dt>Paid each month</dt>
                <dd>{formatINR(Number(subAudit.monthly_total_inr || 0))}</dd>
                <dt>You could save each year</dt>
                <dd>{formatINR(Number(subAudit.potential_annual_savings_inr || 0))}</dd>
                <dt>Suggested to pause</dt>
                <dd>{String(subAudit.kill_candidates_count || 0)}</dd>
                <dt>Worth a review</dt>
                <dd>{String(subAudit.review_candidates_count || 0)}</dd>
              </dl>

              <section className="sheet">
                {subs.length === 0 ? (
                  <p className="empty-inline">No subscriptions tracked yet. Add one below.</p>
                ) : (
                  <table className="ledger">
                    <caption className="sr-only">Subscriptions</caption>
                    <thead>
                      <tr>
                        <th scope="col">Name</th>
                        <th scope="col" className="hide-narrow">
                          Next renewal
                        </th>
                        <th scope="col" className="amt">
                          Per month
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {subs.map((s) => {
                        const verdict = String(s.verdict || "review");
                        const renews = `Monthly, in ${plural(Number(s.days_until_renewal || 0), "day", "days")}`;
                        return (
                          <tr key={String(s.id)}>
                            <td>
                              <span className="what">{String(s.name)}</span>
                              <span className="note">
                                {verdict === "kill" ? "Suggested to pause" : verdict === "review" ? "Worth a review" : "In use"}
                                {s.status === "active" ? "" : `, ${String(s.status)}`}. {String(s.roi_reason)}
                              </span>
                              <span className="note num show-narrow">{renews}</span>
                              <span className="flex flex-wrap gap-x-4">
                                {s.status === "active" ? (
                                  <button
                                    type="button"
                                    className="linkbtn min-h-11"
                                    onClick={async () => {
                                      setSubAudit(await api.updateSubscriptionStatus(String(s.id), "paused"));
                                      notify(`Paused ${String(s.name)}.`);
                                    }}
                                  >
                                    Pause
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    className="linkbtn min-h-11"
                                    onClick={async () => setSubAudit(await api.updateSubscriptionStatus(String(s.id), "active"))}
                                  >
                                    Reactivate
                                  </button>
                                )}
                                <button
                                  type="button"
                                  className="linkbtn muted min-h-11"
                                  onClick={async () => setSubAudit(await api.logSubscriptionUse(String(s.id), 40))}
                                >
                                  Log a use ({String(s.logged_uses_this_month)} this month)
                                </button>
                              </span>
                            </td>
                            <td className="b num hide-narrow">{renews}</td>
                            <td className="amt num">{formatINR(Number(s.monthly_cost_inr || 0))}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </section>

              <div className="flex flex-wrap items-end gap-3">
                <label className="field-label flex-1 min-w-40">
                  Subscription name
                  <input className="input" value={newSubName} onChange={(e) => setNewSubName(e.target.value)} placeholder="Spotify" />
                </label>
                <label className="field-label w-32">
                  Per month (₹)
                  <input className="input num" type="number" value={newSubAmt} onChange={(e) => setNewSubAmt(e.target.value)} />
                </label>
                <label className="field-label w-48">
                  Category
                  <select className="select" value={newSubCat} onChange={(e) => setNewSubCat(e.target.value)}>
                    <option value="entertainment">OTT and entertainment</option>
                    <option value="food_delivery">Delivery pass</option>
                    <option value="health">Gym and fitness</option>
                    <option value="bills">Utility or rent</option>
                  </select>
                </label>
                <button type="button" className="btn-primary" onClick={handleAddSub}>
                  Add subscription
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
