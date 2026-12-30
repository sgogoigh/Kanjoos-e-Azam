"use client";

import { useEffect, useState } from "react";
import { Check, Layers, Scissors, ShoppingBasket, ThumbsDown, ThumbsUp, Trash2, Users } from "lucide-react";
import { api } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { CATEGORY_LABELS, formatINR } from "@/lib/platform";
import type { Expense, LineItem, UdhaarEntry } from "@/types/api";

interface Props {
  expenses: Expense[];
  onRefresh: () => void;
}

const TIER_STYLES: Record<string, string> = {
  need: "bg-jade-soft text-jade-ink border-jade/30",
  want: "bg-brass-soft text-brass-ink border-brass/40",
  impulse: "bg-verm-soft text-verm-ink border-verm/30",
  fee: "bg-indigo-soft text-indigo-ink border-indigo/30",
};

export default function BucketsAndTriage({ expenses, onRefresh }: Props) {
  const { t } = useI18n();
  const [filterTier, setFilterTier] = useState<string>("all");
  const [splittingExpense, setSplittingExpense] = useState<Expense | null>(null);
  const [draftItems, setDraftItems] = useState<LineItem[]>([]);
  const [udhaar, setUdhaar] = useState<UdhaarEntry[]>([]);
  const [bulkItems, setBulkItems] = useState<Array<{ id: string; item_name: string; estimated_price: number; added_from_merchant: string }>>([]);
  const [newBulkName, setNewBulkName] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api.listUdhaar().then(setUdhaar).catch(() => {});
    api.listBulkItems().then(setBulkItems).catch(() => {});
  }, [expenses]);

  const pendingTriage = expenses.filter((e) => e.triage_status === "pending");
  const filtered = filterTier === "all" ? expenses : expenses.filter((e) => e.intent_tier === filterTier);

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

  return (
    <div className="space-y-6">
      {/* Nightly 60-Second Swipe Triage Deck */}
      {pendingTriage.length > 0 && (
        <div className="ledger-masthead px-6 py-5 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <p className="hero-kicker">{t("nightly_triage")}</p>
              <h3 className="font-editorial text-xl mt-0.5">
                Was today&rsquo;s spend worth it? ({pendingTriage.length} pending)
              </h3>
            </div>
            <span className="font-mono-num text-xs bg-hero-ink/10 px-2.5 py-1 rounded">+10 XP / REVIEW</span>
          </div>

          {(() => {
            const top = pendingTriage[0];
            return (
              <div className="rounded-[14px] bg-sheet-solid text-ink border border-line p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-base">{top.merchant}</span>
                    <span className={`text-xs font-medium px-2 py-0.5 rounded-full border ${TIER_STYLES[top.intent_tier]}`}>
                      {top.intent_tier}
                    </span>
                  </div>
                  <p className="text-xs text-ink-3 mt-0.5">{top.description || CATEGORY_LABELS[top.category]}</p>
                  <p className="text-lg font-mono-num mt-1">
                    {formatINR(top.user_share_amount)}
                    {top.convenience_fee_total > 0 && (
                      <span className="text-xs font-medium text-indigo-ink ml-2">
                        incl. {formatINR(top.convenience_fee_total)} fees
                      </span>
                    )}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => handleTriage(top.id, "regret")}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-verm-soft hover:bg-verm-soft text-verm-ink border border-verm/30 px-3.5 py-2 text-xs font-medium cursor-pointer"
                  >
                    <ThumbsDown className="w-3.5 h-3.5" /> {t("btn_impulse_regret")}
                  </button>
                  <button
                    onClick={() => openSplitter(top)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-well hover:bg-brass-soft text-ink border border-line px-3 py-2 text-xs font-medium cursor-pointer"
                  >
                    <Scissors className="w-3.5 h-3.5" /> {t("btn_split_bill")}
                  </button>
                  <button
                    onClick={() => handleTriage(top.id, "worth_it")}
                    className="btn btn-jade h-10 px-4"
                  >
                    <ThumbsUp className="w-3.5 h-3.5" /> {t("btn_worth_it")}
                  </button>
                </div>
              </div>
            );
          })()}
        </div>
      )}

      {/* Bucket Segregation Filter & Shift Board */}
      <div className="ledger-sheet p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-line">
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-jade-ink" />
            <h3 className="font-editorial text-xl">{t("segregated_buckets")}</h3>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {[
              { id: "all", label: t("filter_all") },
              { id: "need", label: t("filter_need") },
              { id: "want", label: t("filter_want") },
              { id: "impulse", label: t("filter_impulse") },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setFilterTier(tab.id)}
                data-active={filterTier === tab.id}
                className="chip"
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="divide-y divide-line">
          {filtered.map((exp) => (
            <div key={exp.id} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium text-sm">{exp.merchant}</span>
                  <span className="text-xs bg-well border border-line px-2 py-0.5 rounded-full text-ink-3 font-medium">
                    {CATEGORY_LABELS[exp.category] || exp.category}
                  </span>
                  {exp.convenience_fee_total > 0 && (
                    <span className="tag tag-fee">
                      +{formatINR(exp.convenience_fee_total)} fee
                    </span>
                  )}
                  {exp.is_split && (
                    <span className="text-xs bg-indigo-soft text-indigo-ink px-2 py-0.5 rounded-full font-medium">
                      Split of {formatINR(exp.amount)}
                    </span>
                  )}
                </div>
                {exp.description && <p className="text-xs text-ink-3">{exp.description}</p>}
                {exp.line_items.length > 0 && (
                  <div className="flex flex-wrap gap-1 pt-1">
                    {exp.line_items.map((li, idx) => (
                      <span
                        key={idx}
                        className={`text-xs px-2 py-0.5 rounded-full border font-medium ${TIER_STYLES[li.item_tier]}`}
                      >
                        {li.item_name} ({formatINR(li.price)})
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2 self-end sm:self-center">
                <span className="font-medium text-sm font-mono-num mr-1">{formatINR(exp.user_share_amount)}</span>
                {(["need", "want", "impulse"] as const).map((tier) => (
                  <button
                    key={tier}
                    onClick={() => handleShiftTier(exp.id, tier)}
                    className={`px-2 py-1 rounded-lg text-xs font-medium border transition cursor-pointer ${
                      exp.intent_tier === tier ? TIER_STYLES[tier] : "bg-well border-line text-ink-3 hover:text-ink"
                    }`}
                  >
                    {tier}
                  </button>
                ))}
                <button
                  onClick={() => openSplitter(exp)}
                  title="Split line items across buckets"
                  className="p-1.5 rounded-lg border border-line hover:bg-well text-ink-3 cursor-pointer"
                >
                  <Scissors className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={async () => {
                    await api.deleteExpense(exp.id);
                    onRefresh();
                  }}
                  title="Delete expense"
                  className="p-1.5 rounded-lg border border-line hover:bg-verm-soft text-verm-ink cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Bottom 2-Column: Dost Udhaar + Weekly Bulk Grocery List */}
      <div className="grid md:grid-cols-2 gap-4">
        <div className="ledger-sheet px-[22px] py-5 space-y-3">
          <div className="flex items-center gap-2">
            <Users className="w-5 h-5 text-indigo-ink" />
            <h3 className="text-sm font-medium">Dost Udhaar (Friend Splits Ledger)</h3>
          </div>
          {udhaar.length === 0 ? (
            <p className="text-xs text-ink-3">No friend splits yet. Try saying &ldquo;Paid 2400 for 4 friends, Rahul Priya Amit owe me&rdquo;.</p>
          ) : (
            <div className="space-y-2">
              {udhaar.map((u) => (
                <div key={u.id} className="ledger-well flex items-center justify-between px-3.5 py-2.5">
                  <div>
                    <p className="text-sm font-medium">{u.friend_name}</p>
                    <p className="text-xs text-ink-3 font-mono-num">{formatINR(u.amount_owed)}</p>
                  </div>
                  {u.status === "pending" ? (
                    <button
                      onClick={() => handleSettleUdhaar(u.id)}
                      className="btn btn-jade h-10 px-4"
                    >
                      Mark Settled
                    </button>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-jade-ink">
                      <Check className="w-3.5 h-3.5" /> Settled
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="ledger-sheet px-[22px] py-5 space-y-3">
          <div className="flex items-center gap-2">
            <ShoppingBasket className="w-5 h-5 text-verm-ink" />
            <h3 className="text-sm font-medium">Weekly Bulk List (Beat ₹40 Quick-Comm Fees)</h3>
          </div>
          <div className="flex gap-2">
            <input
              value={newBulkName}
              onChange={(e) => setNewBulkName(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleAddBulk()}
              placeholder="Add staple (e.g. Milk 5L, Eggs tray, Atta)..."
              className="ledger-input flex-1 px-3 py-2 text-[13px]"
            />
            <button onClick={handleAddBulk} className="btn btn-ink h-10 px-4">
              Add
            </button>
          </div>
          <div className="space-y-1.5">
            {bulkItems.map((b) => (
              <div key={b.id} className="flex items-center justify-between text-xs rounded-xl bg-well px-3 py-2">
                <span className="font-medium">{b.item_name}</span>
                <span className="text-ink-3">from {b.added_from_merchant}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Mixed-Bill Line-Item Splitter Modal */}
      {splittingExpense && (
        <div className="fixed inset-0 z-50 bg-night/70 backdrop-blur-sm flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-lg rounded-[22px] border border-line bg-sheet-solid px-[22px] py-5 space-y-4 shadow-xl fade-up">
            <div>
              <p className="ledger-kicker">Line-item splitter</p>
              <h3 className="font-editorial text-[22px] leading-snug mt-1">Split {splittingExpense.merchant} across buckets</h3>
              <p className="text-[13px] text-ink-3 mt-1">Move essential groceries to Need while isolating snacks into Impulse and fees into Convenience Tax.</p>
            </div>
            <div className="space-y-2 max-h-72 overflow-y-auto">
              {draftItems.map((li, idx) => (
                <div key={idx} className="ledger-well flex items-center gap-2 p-2.5">
                  <input
                    value={li.item_name}
                    onChange={(e) => {
                      const next = [...draftItems];
                      next[idx] = { ...li, item_name: e.target.value };
                      setDraftItems(next);
                    }}
                    className="ledger-input flex-1 px-2 py-1 text-[13px]"
                  />
                  <input
                    type="number"
                    value={li.price}
                    onChange={(e) => {
                      const next = [...draftItems];
                      next[idx] = { ...li, price: Number(e.target.value) };
                      setDraftItems(next);
                    }}
                    className="ledger-input w-20 px-2 py-1 text-[13px] font-mono-num"
                  />
                  <select
                    value={li.item_tier}
                    onChange={(e) => {
                      const next = [...draftItems];
                      next[idx] = { ...li, item_tier: e.target.value as LineItem["item_tier"] };
                      setDraftItems(next);
                    }}
                    className="ledger-input px-2 py-1 text-[13px]"
                  >
                    <option value="need">Need</option>
                    <option value="want">Want</option>
                    <option value="impulse">Impulse</option>
                    <option value="fee">Fee</option>
                  </select>
                </div>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setDraftItems([...draftItems, { item_name: "Item", quantity: 1, price: 50, item_tier: "want" }])}
              className="text-xs font-medium text-jade-ink cursor-pointer"
            >
              + Add Line Item
            </button>
            <div className="flex justify-end gap-2">
              <button onClick={() => setSplittingExpense(null)} className="btn btn-ghost h-10 px-4">
                Cancel
              </button>
              <button
                onClick={saveSplit}
                disabled={saving}
                className="btn btn-ink h-10 px-4"
              >
                {saving ? "Saving..." : "Save Bucket Split"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
