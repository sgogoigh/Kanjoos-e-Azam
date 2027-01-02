"use client";

import { useEffect, useRef, useState } from "react";
import { Scissors, Trash2 } from "lucide-react";
import EmptySheet from "@/components/ui/EmptySheet";
import Segmented from "@/components/ui/Segmented";
import { api } from "@/lib/api";
import { dayKey, formatINR, monthName, plural, TIER_LABEL } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { CATEGORY_LABELS } from "@/lib/platform";
import type { Expense, LineItem, UdhaarEntry } from "@/types/api";

interface Props {
  expenses: Expense[];
  onRefresh: () => void;
}

type Tier = "need" | "want" | "impulse";
type Filter = "all" | Tier;

const BUCKETS = [
  { key: "need", seg: "seg-need" },
  { key: "want", seg: "seg-want" },
  { key: "impulse", seg: "seg-imp" },
  { key: "fee", seg: "seg-fee" },
] as const;

const TIERS = ["need", "want", "impulse"] as const;
const ITEM_TIERS = ["need", "want", "impulse", "fee"] as const;

const shareOf = (e: Expense) => e.user_share_amount || e.amount;

/** One entry's share, divided across buckets. The parts always add up to the share. */
function bucketParts(e: Expense): Record<LineItem["item_tier"], number> {
  const parts = { need: 0, want: 0, impulse: 0, fee: 0 };
  const share = shareOf(e);
  const items = e.line_items || [];
  const itemTotal = items.reduce((a, li) => a + li.price, 0);
  const hasFeeLine = items.some((li) => li.item_tier === "fee");
  const fee = hasFeeLine ? 0 : Math.min(e.convenience_fee_total || 0, Math.max(0, share));
  parts.fee = fee;
  if (itemTotal > 0) {
    for (const li of items) parts[li.item_tier] += ((share - fee) * li.price) / itemTotal;
  } else {
    parts[e.intent_tier] += share - fee;
  }
  return parts;
}

function TierPick<T extends LineItem["item_tier"]>({
  options,
  value,
  onPick,
  label,
}: {
  options: readonly T[];
  value: string;
  onPick: (tier: T) => void;
  label: string;
}) {
  return (
    <span className="pick" role="group" aria-label={label}>
      {options.map((tier) => (
        <button
          key={tier}
          type="button"
          className={`min-h-11 ${tier === "impulse" ? "imp" : ""}`}
          aria-pressed={value === tier}
          onClick={() => onPick(tier)}
        >
          {TIER_LABEL[tier]}
        </button>
      ))}
    </span>
  );
}

export default function BucketsAndTriage({ expenses, onRefresh }: Props) {
  const { t, languageCode } = useI18n();
  const [filterTier, setFilterTier] = useState<Filter>("all");
  const [splittingExpense, setSplittingExpense] = useState<Expense | null>(null);
  const [draftItems, setDraftItems] = useState<LineItem[]>([]);
  const [udhaar, setUdhaar] = useState<UdhaarEntry[]>([]);
  const [bulkItems, setBulkItems] = useState<Array<{ id: string; item_name: string; estimated_price: number; added_from_merchant: string }>>([]);
  const [newBulkName, setNewBulkName] = useState("");
  const [saving, setSaving] = useState(false);
  const splitRef = useRef<HTMLElement>(null);

  useEffect(() => {
    api.listUdhaar().then(setUdhaar).catch(() => {});
    api.listBulkItems().then(setBulkItems).catch(() => {});
  }, [expenses]);

  // The splitter sits in the rail, so bring it into view when an entry is opened.
  useEffect(() => {
    if (splittingExpense) splitRef.current?.focus();
  }, [splittingExpense]);

  const pendingTriage = expenses.filter((e) => e.triage_status === "pending");
  const filtered = filterTier === "all" ? expenses : expenses.filter((e) => e.intent_tier === filterTier);

  // The page covers the month of the newest entry, so the first days of a month are not blank.
  const days = expenses.map((e) => dayKey(e.occurred_at)).filter(Boolean).sort();
  const lastDay = days[days.length - 1] || dayKey(new Date());
  const month = lastDay.slice(0, 7);
  const monthRows = expenses.filter((e) => dayKey(e.occurred_at).startsWith(month));
  const firstDay = days.find((d) => d.startsWith(month)) || lastDay;
  const monthDate = new Date(`${lastDay}T12:00:00`);
  const heading = t("where_month_went", "Where {month} went");
  const headingLang = heading === "Where {month} went" ? "en-IN" : languageCode;
  const monthLabel = monthName(monthDate, headingLang);
  const range =
    firstDay === lastDay
      ? `${Number(lastDay.slice(8))} ${monthLabel}`
      : `${Number(firstDay.slice(8))} to ${Number(lastDay.slice(8))} ${monthLabel}`;

  const monthParts = monthRows.map((e) => ({ e, parts: bucketParts(e) }));
  const total = monthRows.reduce((a, e) => a + shareOf(e), 0);
  const bucketRows = BUCKETS.map((b) => {
    const inBucket = monthParts.filter((m) => m.parts[b.key] > 0);
    const amount = inBucket.reduce((a, m) => a + m.parts[b.key], 0);
    const names = [...new Set(inBucket.map((m) => m.e.merchant).filter(Boolean))].slice(0, 3).join(", ");
    return {
      ...b,
      label: b.key === "fee" ? t("convenience_tax") : TIER_LABEL[b.key],
      amount,
      count: inBucket.length,
      names,
      pct: total > 0 ? Math.min(100, Math.max(0, (amount / total) * 100)) : 0,
    };
  }).filter((b) => filterTier === "all" || b.key === filterTier);
  const shownTotal = filterTier === "all" ? total : bucketRows.reduce((a, b) => a + b.amount, 0);
  const shownCount = filterTier === "all" ? monthRows.length : bucketRows.reduce((a, b) => a + b.count, 0);

  const filters: Array<{ value: Filter; label: string }> = [
    { value: "all", label: t("filter_all") },
    { value: "need", label: t("filter_need") },
    { value: "want", label: t("filter_want") },
    { value: "impulse", label: t("filter_impulse") },
  ];

  async function handleShiftTier(id: string, tier: "need" | "want" | "impulse") {
    await api.shiftExpense(id, { intent_tier: tier });
    onRefresh();
  }

  async function handleTriage(id: string, status: "worth_it" | "regret") {
    await api.shiftExpense(id, {
      triage_status: status,
      intent_tier: status === "regret" ? "impulse" : undefined,
    });
    onRefresh();
  }

  function openSplitter(exp: Expense) {
    setSplittingExpense(exp);
    if (exp.line_items.length > 0) {
      setDraftItems(exp.line_items.map((li) => ({ ...li })));
    } else {
      const half = Math.round(exp.amount / 2);
      setDraftItems([
        { item_name: "Essential items", quantity: 1, price: half, item_tier: "need" },
        { item_name: "Snacks / Impulse items", quantity: 1, price: exp.amount - half, item_tier: "impulse" },
      ]);
    }
  }

  function editItem(idx: number, patch: Partial<LineItem>) {
    setDraftItems(draftItems.map((li, i) => (i === idx ? { ...li, ...patch } : li)));
  }

  async function saveSplit() {
    if (!splittingExpense) return;
    setSaving(true);
    try {
      await api.splitLineItems(splittingExpense.id, draftItems);
      setSplittingExpense(null);
      onRefresh();
    } finally {
      setSaving(false);
    }
  }

  async function handleSettleUdhaar(id: string) {
    await api.settleUdhaar(id);
    const updated = await api.listUdhaar();
    setUdhaar(updated);
    onRefresh();
  }

  async function handleAddBulk() {
    if (!newBulkName.trim()) return;
    await api.addBulkItem(newBulkName.trim(), 0, "Weekly Plan");
    setNewBulkName("");
    setBulkItems(await api.listBulkItems());
  }

  const dayLabel = (iso: string) => {
    const k = dayKey(iso);
    return k ? `${Number(k.slice(8))} ${monthName(new Date(`${k}T12:00:00`), headingLang).slice(0, 3)}` : "";
  };

  return (
    <div className="page">
      <div className="min-w-0 stack">
        <div className="head mb-0">
          <h1>{heading.replace("{month}", monthLabel)}</h1>
          {monthRows.length > 0 && <p className="num">{range}</p>}
        </div>

        <div>
          <Segmented options={filters} value={filterTier} onChange={setFilterTier} label={t("filter_buckets", "Filter buckets")} />
        </div>

        <section className="sheet">
          <div className="sheet-head">
            <h2>{t("segregated_buckets")}</h2>
            <span className="num">{plural(shownCount, "entry", "entries")}</span>
          </div>
          {monthRows.length === 0 ? (
            <p className="empty-inline">Nothing logged yet. Entries appear here by bucket.</p>
          ) : (
            <table className="ledger">
              <thead>
                <tr>
                  <th scope="col">Bucket</th>
                  <th scope="col" className="hide-narrow">
                    Share
                  </th>
                  <th scope="col">Entries</th>
                  <th scope="col" className="amt">
                    Amount
                  </th>
                </tr>
              </thead>
              <tbody>
                {bucketRows.map((b) => (
                  <tr key={b.key}>
                    <td>
                      <span className="what">{b.label}</span>
                      {b.names && <span className="note">{b.names}</span>}
                    </td>
                    <td className="hide-narrow w-40">
                      <svg className="share" viewBox="0 0 100 8" preserveAspectRatio="none" role="img" aria-label={`${Math.round(b.pct)} percent`}>
                        <rect className="seg-track" width="100" height="8" />
                        <rect className={b.seg} width={b.pct} height="8" />
                      </svg>
                    </td>
                    <td className="num">{b.count}</td>
                    <td className="amt num">{formatINR(b.amount)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td>Total</td>
                  <td className="hide-narrow" />
                  <td className="num">{shownCount}</td>
                  <td className="amt num">{formatINR(shownTotal)}</td>
                </tr>
              </tfoot>
            </table>
          )}
        </section>

        {pendingTriage.length > 0 && (
          <section className="sheet">
            <div className="sheet-head">
              <h2>{t("nightly_triage")}</h2>
              <span className="num">{plural(pendingTriage.length, "entry", "entries")} to sort</span>
            </div>
            <table className="ledger">
              <thead>
                <tr>
                  <th scope="col">Was it worth it?</th>
                  <th scope="col" className="amt">
                    Amount
                  </th>
                </tr>
              </thead>
              <tbody>
                {pendingTriage.map((e) => (
                  <tr key={e.id}>
                    <td>
                      <span className="what">{e.merchant}</span>
                      <span className="note">{e.description || CATEGORY_LABELS[e.category] || e.category}</span>
                      {e.convenience_fee_total > 0 && <span className="note num">Includes {formatINR(e.convenience_fee_total)} in fees</span>}
                      <span className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-2">
                        <TierPick options={TIERS} value={e.intent_tier} onPick={(tier) => handleShiftTier(e.id, tier)} label={`Bucket for ${e.merchant}`} />
                        <button type="button" className="linkbtn min-h-11" onClick={() => handleTriage(e.id, "worth_it")}>
                          {t("btn_worth_it")}
                        </button>
                        <button type="button" className="linkbtn muted min-h-11" onClick={() => handleTriage(e.id, "regret")}>
                          {t("btn_impulse_regret")}
                        </button>
                        <button type="button" className="linkbtn muted min-h-11" onClick={() => openSplitter(e)}>
                          {t("btn_split_bill")}
                        </button>
                      </span>
                    </td>
                    <td className="amt num">{formatINR(shareOf(e))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}

        {expenses.length > 0 && (
          <section className="sheet">
            <div className="sheet-head">
              <h2>{t("entries_title", "Entries")}</h2>
              <span className="num">{plural(filtered.length, "entry", "entries")}</span>
            </div>
            {filtered.length === 0 ? (
              <p className="empty-inline">No entries in this bucket.</p>
            ) : (
              <table className="ledger">
                <thead>
                  <tr>
                    <th scope="col" className="hide-narrow">
                      Date
                    </th>
                    <th scope="col">Entry</th>
                    <th scope="col" className="amt">
                      Amount
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((e) => (
                    <tr key={e.id}>
                      <td className="t hide-narrow num">{dayLabel(e.occurred_at)}</td>
                      <td>
                        <span className="what">{e.merchant}</span>
                        <span className="note">
                          {[CATEGORY_LABELS[e.category] || e.category, e.description].filter(Boolean).join(", ")}
                        </span>
                        {(e.convenience_fee_total > 0 || e.is_split) && (
                          <span className="note num">
                            {[
                              e.convenience_fee_total > 0 ? `Includes ${formatINR(e.convenience_fee_total)} in fees` : "",
                              e.is_split ? `Your share of ${formatINR(e.amount)}` : "",
                            ]
                              .filter(Boolean)
                              .join(". ")}
                          </span>
                        )}
                        {e.line_items.length > 0 && (
                          <span className="split-line num">
                            {e.line_items.map((li, idx) => (
                              <span key={idx}>
                                {li.item_name} {formatINR(li.price)}, {TIER_LABEL[li.item_tier]}
                              </span>
                            ))}
                          </span>
                        )}
                        <span className="flex flex-wrap items-center gap-2 mt-2">
                          <TierPick options={TIERS} value={e.intent_tier} onPick={(tier) => handleShiftTier(e.id, tier)} label={`Bucket for ${e.merchant}`} />
                          <button type="button" className="quiet" aria-label={`Split ${e.merchant} across buckets`} onClick={() => openSplitter(e)}>
                            <Scissors aria-hidden="true" size={16} strokeWidth={1.75} />
                          </button>
                          <button
                            type="button"
                            className="quiet"
                            aria-label={`Delete ${e.merchant}`}
                            onClick={async () => {
                              await api.deleteExpense(e.id);
                              onRefresh();
                            }}
                          >
                            <Trash2 aria-hidden="true" size={16} strokeWidth={1.75} />
                          </button>
                        </span>
                      </td>
                      <td className="amt num">{formatINR(shareOf(e))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        )}

        <section className="sheet">
          <div className="sheet-head">
            <h2>Weekly bulk list</h2>
            <span className="num">{plural(bulkItems.length, "item", "items")}</span>
          </div>
          <div className="sheet-body">
            <p className="meta mb-2">Buy staples once a week to avoid small quick delivery fees.</p>
            <div className="flex flex-wrap items-end gap-2">
              <label className="field-label flex-1 min-w-48">
                Add a staple
                <input
                  className="input"
                  value={newBulkName}
                  onChange={(e) => setNewBulkName(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && handleAddBulk()}
                  placeholder="Milk 5 L, eggs tray, atta"
                />
              </label>
              <button type="button" className="quiet" onClick={handleAddBulk}>
                Add
              </button>
            </div>
          </div>
          {bulkItems.length > 0 && (
            <table className="ledger">
              <thead>
                <tr>
                  <th scope="col">Item</th>
                  <th scope="col">Added from</th>
                </tr>
              </thead>
              <tbody>
                {bulkItems.map((b) => (
                  <tr key={b.id}>
                    <td>{b.item_name}</td>
                    <td>{b.added_from_merchant}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      </div>

      <aside className="rail" aria-label={t("rail_split_udhaar", "Split a bill and udhaar")}>
        <section className="sheet" ref={splitRef} tabIndex={-1} aria-label={t("btn_split_bill")}>
          <div className="sheet-head">
            <h2>{t("split_a_bill", "Split a bill")}</h2>
            {splittingExpense && <span>{splittingExpense.merchant}</span>}
          </div>
          {!splittingExpense ? (
            <div className="sheet-body">
              {expenses.length === 0 ? (
                <p className="label">Log an entry first, then split it across buckets here.</p>
              ) : (
                <label className="field-label">
                  Choose an entry
                  <span className="select-wrap w-full">
                    <select
                      className="select"
                      value=""
                      onChange={(e) => {
                        const exp = expenses.find((x) => x.id === e.target.value);
                        if (exp) openSplitter(exp);
                      }}
                    >
                      <option value="">Select</option>
                      {expenses.map((e) => (
                        <option key={e.id} value={e.id}>
                          {e.merchant}, {formatINR(e.amount)}
                        </option>
                      ))}
                    </select>
                  </span>
                </label>
              )}
            </div>
          ) : (
            <>
              <table className="ledger">
                <tbody>
                  {draftItems.map((li, idx) => (
                    <tr key={idx}>
                      <td>
                        <input className="input" aria-label={`Item ${idx + 1} name`} value={li.item_name} onChange={(e) => editItem(idx, { item_name: e.target.value })} />
                        <span className="block mt-2">
                          <TierPick options={ITEM_TIERS} value={li.item_tier} onPick={(tier) => editItem(idx, { item_tier: tier })} label={`Bucket for item ${idx + 1}`} />
                        </span>
                        {li.item_tier === "fee" && <span className="note">Counted as fees</span>}
                      </td>
                      <td className="amt">
                        <input
                          className="input num text-right"
                          type="number"
                          aria-label={`Item ${idx + 1} price in rupees`}
                          value={li.price}
                          onChange={(e) => editItem(idx, { price: Number(e.target.value) })}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <td>Bill total</td>
                    <td className="amt num">{formatINR(draftItems.reduce((a, li) => a + li.price, 0))}</td>
                  </tr>
                </tfoot>
              </table>
              <div className="sheet-body flex flex-wrap items-center gap-4">
                <button type="button" className="btn-primary" onClick={saveSplit} disabled={saving}>
                  {saving ? "Saving" : "Save split"}
                </button>
                <button
                  type="button"
                  className="linkbtn min-h-11"
                  onClick={() => setDraftItems([...draftItems, { item_name: "Item", quantity: 1, price: 50, item_tier: "want" }])}
                >
                  Add item
                </button>
                <button type="button" className="linkbtn muted min-h-11" onClick={() => setSplittingExpense(null)}>
                  Cancel
                </button>
              </div>
            </>
          )}
        </section>

        {udhaar.length === 0 ? (
          <EmptySheet>
            <h2 className="section-title">{t("dost_udhaar")}</h2>
            <p>No udhaar yet. When a friend owes you for a shared bill, it shows here.</p>
            <a className="linkbtn min-h-11" href="#ledger">
              Log a shared bill
            </a>
          </EmptySheet>
        ) : (
          <section className="sheet">
            <div className="sheet-head">
              <h2>{t("dost_udhaar")}</h2>
            </div>
            <table className="ledger">
              <tbody>
                {udhaar.map((u) => (
                  <tr key={u.id}>
                    <td>
                      <span className="what">{u.friend_name}</span>
                      {u.status === "pending" ? (
                        <span className="block">
                          <button type="button" className="linkbtn min-h-11" onClick={() => handleSettleUdhaar(u.id)}>
                            Mark settled
                          </button>
                        </span>
                      ) : (
                        <span className="note">Settled</span>
                      )}
                    </td>
                    <td className="amt num">{formatINR(u.amount_owed)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}
      </aside>
    </div>
  );
}
