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
  need: "bg-emerald-50 text-emerald-800 border-emerald-200",
  want: "bg-amber-50 text-amber-800 border-amber-200",
  impulse: "bg-rose-50 text-rose-800 border-rose-200",
  fee: "bg-violet-50 text-violet-800 border-violet-200",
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
        <div className="rounded-3xl bg-[#122620] text-white p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs uppercase tracking-wider text-amber-300 font-bold">{t("nightly_triage")}</p>
              <h3 className="text-base font-extrabold">Was today&rsquo;s spend worth it? ({pendingTriage.length} left)</h3>
            </div>
            <span className="text-xs bg-white/10 px-2.5 py-1 rounded-full font-semibold">+10 XP / review</span>
          </div>

          {(() => {
            const top = pendingTriage[0];
            return (
              <div className="rounded-2xl bg-white text-[#1C1917] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-extrabold text-base">{top.merchant}</span>
                    <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full border ${TIER_STYLES[top.intent_tier]}`}>
                      {top.intent_tier}
                    </span>
                  </div>
                  <p className="text-xs text-[#6B655E] mt-0.5">{top.description || CATEGORY_LABELS[top.category]}</p>
                  <p className="text-lg font-extrabold tabular-nums mt-1">
                    {formatINR(top.user_share_amount)}
                    {top.convenience_fee_total > 0 && (
                      <span className="text-xs font-semibold text-violet-700 ml-2">
                        incl. {formatINR(top.convenience_fee_total)} fees
                      </span>
                    )}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => handleTriage(top.id, "regret")}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 px-3.5 py-2 text-xs font-bold cursor-pointer"
                  >
                    <ThumbsDown className="w-3.5 h-3.5" /> {t("btn_impulse_regret")}
                  </button>
                  <button
                    onClick={() => openSplitter(top)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#FAF7F2] hover:bg-amber-50 text-[#1C1917] border border-[#EAE2D6] px-3 py-2 text-xs font-bold cursor-pointer"
                  >
                    <Scissors className="w-3.5 h-3.5" /> {t("btn_split_bill")}
                  </button>
                  <button
                    onClick={() => handleTriage(top.id, "worth_it")}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F766E] hover:bg-emerald-800 text-white px-3.5 py-2 text-xs font-bold cursor-pointer"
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
      <div className="rounded-3xl bg-white border border-[#EAE2D6] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Layers className="w-5 h-5 text-[#0F766E]" />
            <h3 className="text-base font-extrabold">{t("segregated_buckets")}</h3>
          </div>
          <div className="flex gap-1.5">
            {[
              { id: "all", label: t("filter_all") },
              { id: "need", label: t("filter_need") },
              { id: "want", label: t("filter_want") },
              { id: "impulse", label: t("filter_impulse") },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setFilterTier(tab.id)}
                className={`px-3 py-1 rounded-full text-xs font-bold cursor-pointer ${
                  filterTier === tab.id ? "bg-[#122620] text-white" : "bg-[#FAF7F2] text-[#6B655E]"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="divide-y divide-[#EAE2D6]">
          {filtered.map((exp) => (
            <div key={exp.id} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-bold text-sm">{exp.merchant}</span>
                  <span className="text-[11px] bg-[#FAF7F2] border border-[#EAE2D6] px-2 py-0.5 rounded-full text-[#6B655E] font-semibold">
                    {CATEGORY_LABELS[exp.category] || exp.category}
                  </span>
                  {exp.convenience_fee_total > 0 && (
                    <span className="text-[11px] bg-violet-50 text-violet-800 border border-violet-200 px-2 py-0.5 rounded-full font-semibold">
                      +{formatINR(exp.convenience_fee_total)} fee
                    </span>
                  )}
                  {exp.is_split && (
                    <span className="text-[11px] bg-blue-50 text-blue-800 px-2 py-0.5 rounded-full font-semibold">
                      Split of {formatINR(exp.amount)}
                    </span>
                  )}
                </div>
                {exp.description && <p className="text-xs text-[#6B655E]">{exp.description}</p>}
                {exp.line_items.length > 0 && (
                  <div className="flex flex-wrap gap-1 pt-1">
                    {exp.line_items.map((li, idx) => (
                      <span
                        key={idx}
                        className={`text-[10px] px-2 py-0.5 rounded-full border font-semibold ${TIER_STYLES[li.item_tier]}`}
                      >
                        {li.item_name} ({formatINR(li.price)})
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2 self-end sm:self-center">
                <span className="font-extrabold text-sm tabular-nums mr-1">{formatINR(exp.user_share_amount)}</span>
                {(["need", "want", "impulse"] as const).map((tier) => (
                  <button
                    key={tier}
                    onClick={() => handleShiftTier(exp.id, tier)}
                    className={`px-2 py-1 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                      exp.intent_tier === tier ? TIER_STYLES[tier] : "bg-white border-[#EAE2D6] text-[#6B655E] hover:text-[#1C1917]"
                    }`}
                  >
                    {tier}
                  </button>
                ))}
                <button
                  onClick={() => openSplitter(exp)}
                  title="Split line items across buckets"
                  className="p-1.5 rounded-lg border border-[#EAE2D6] hover:bg-[#FAF7F2] text-[#6B655E] cursor-pointer"
                >
                  <Scissors className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={async () => {
                    await api.deleteExpense(exp.id);
                    onRefresh();
                  }}
                  title="Delete expense"
                  className="p-1.5 rounded-lg border border-[#EAE2D6] hover:bg-rose-50 text-rose-600 cursor-pointer"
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
        <div className="rounded-3xl bg-white border border-[#EAE2D6] p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Users className="w-5 h-5 text-blue-700" />
            <h3 className="text-sm font-extrabold">Dost Udhaar (Friend Splits Ledger)</h3>
          </div>
          {udhaar.length === 0 ? (
            <p className="text-xs text-[#6B655E]">No friend splits yet. Try saying &ldquo;Paid 2400 for 4 friends, Rahul Priya Amit owe me&rdquo;.</p>
          ) : (
            <div className="space-y-2">
              {udhaar.map((u) => (
                <div key={u.id} className="flex items-center justify-between rounded-2xl bg-[#FAF7F2] px-3.5 py-2.5">
                  <div>
                    <p className="text-sm font-bold">{u.friend_name}</p>
                    <p className="text-xs text-[#6B655E] tabular-nums">{formatINR(u.amount_owed)}</p>
                  </div>
                  {u.status === "pending" ? (
                    <button
                      onClick={() => handleSettleUdhaar(u.id)}
                      className="rounded-xl bg-[#0F766E] text-white px-3 py-1.5 text-xs font-bold cursor-pointer"
                    >
                      Mark Settled
                    </button>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700">
                      <Check className="w-3.5 h-3.5" /> Settled
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-3xl bg-white border border-[#EAE2D6] p-5 space-y-3">
          <div className="flex items-center gap-2">
            <ShoppingBasket className="w-5 h-5 text-[#EA580C]" />
            <h3 className="text-sm font-extrabold">Weekly Bulk List (Beat ₹40 Quick-Comm Fees)</h3>
          </div>
          <div className="flex gap-2">
            <input
              value={newBulkName}
              onChange={(e) => setNewBulkName(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleAddBulk()}
              placeholder="Add staple (e.g. Milk 5L, Eggs tray, Atta)..."
              className="flex-1 rounded-xl border border-[#EAE2D6] bg-[#FAF7F2] px-3 py-2 text-xs"
            />
            <button onClick={handleAddBulk} className="rounded-xl bg-[#122620] text-white px-3.5 py-2 text-xs font-bold cursor-pointer">
              Add
            </button>
          </div>
          <div className="space-y-1.5">
            {bulkItems.map((b) => (
              <div key={b.id} className="flex items-center justify-between text-xs rounded-xl bg-[#FAF7F2] px-3 py-2">
                <span className="font-semibold">{b.item_name}</span>
                <span className="text-[#6B655E]">from {b.added_from_merchant}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Mixed-Bill Line-Item Splitter Modal */}
      {splittingExpense && (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-3xl bg-white border border-[#EAE2D6] p-5 space-y-4 shadow-xl">
            <div>
              <h3 className="text-base font-extrabold">Split {splittingExpense.merchant} Across Buckets</h3>
              <p className="text-xs text-[#6B655E]">Move essential groceries to Need while isolating snacks into Impulse and fees into Convenience Tax.</p>
            </div>
            <div className="space-y-2 max-h-72 overflow-y-auto">
              {draftItems.map((li, idx) => (
                <div key={idx} className="flex items-center gap-2 rounded-2xl bg-[#FAF7F2] p-2.5">
                  <input
                    value={li.item_name}
                    onChange={(e) => {
                      const next = [...draftItems];
                      next[idx] = { ...li, item_name: e.target.value };
                      setDraftItems(next);
                    }}
                    className="flex-1 bg-white rounded-lg border border-[#EAE2D6] px-2 py-1 text-xs font-semibold"
                  />
                  <input
                    type="number"
                    value={li.price}
                    onChange={(e) => {
                      const next = [...draftItems];
                      next[idx] = { ...li, price: Number(e.target.value) };
                      setDraftItems(next);
                    }}
                    className="w-20 bg-white rounded-lg border border-[#EAE2D6] px-2 py-1 text-xs font-bold tabular-nums"
                  />
                  <select
                    value={li.item_tier}
                    onChange={(e) => {
                      const next = [...draftItems];
                      next[idx] = { ...li, item_tier: e.target.value as LineItem["item_tier"] };
                      setDraftItems(next);
                    }}
                    className="bg-white rounded-lg border border-[#EAE2D6] px-2 py-1 text-xs font-bold"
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
              className="text-xs font-bold text-[#0F766E] cursor-pointer"
            >
              + Add Line Item
            </button>
            <div className="flex justify-end gap-2">
              <button onClick={() => setSplittingExpense(null)} className="px-4 py-2 text-xs font-bold text-[#6B655E] cursor-pointer">
                Cancel
              </button>
              <button
                onClick={saveSplit}
                disabled={saving}
                className="px-4 py-2 rounded-xl bg-[#122620] text-white text-xs font-bold cursor-pointer"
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
