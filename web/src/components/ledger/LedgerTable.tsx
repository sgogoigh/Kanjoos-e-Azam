"use client";

import { Undo2 } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { formatINR, TIER_LABEL, timeOf } from "@/lib/format";
import type { QueuedEntry } from "@/lib/offlineQueue";
import type { Expense } from "@/types/api";

interface Props {
  title: string;
  meta: string;
  rows: Expense[];
  queued?: QueuedEntry[];
  newIds?: Set<string>;
  undoId?: string | null;
  onUndo?: (id: string) => void;
  footer?: { label: string; note?: string; amount: number };
  headingLevel?: 2 | 3;
  lang?: string;
}

function tierSplit(e: Expense) {
  const sums: Record<string, number> = {};
  for (const li of e.line_items || []) sums[li.item_tier] = (sums[li.item_tier] || 0) + li.price;
  return Object.entries(sums);
}

/** A ruled ledger sheet: time, entry, bucket, and the money column behind a double rule. */
export default function LedgerTable({ title, meta, rows, queued = [], newIds, undoId, onUndo, footer, headingLevel = 2, lang }: Props) {
  const { t } = useI18n();
  const H = headingLevel === 2 ? "h2" : "h3";
  return (
    <section className="sheet">
      <div className="sheet-head">
        <H>{title}</H>
        <span className="num">{meta}</span>
      </div>
      <table className="ledger">
        <thead>
          <tr>
            <th scope="col" className="hide-narrow">
              Time
            </th>
            <th scope="col">Entry</th>
            <th scope="col" className="hide-narrow">
              Bucket
            </th>
            <th scope="col" className="amt">
              Amount
            </th>
          </tr>
        </thead>
        <tbody>
          {queued.map((q) => (
            <tr key={q.id}>
              <td className="t hide-narrow num">{timeOf(q.queuedAt)}</td>
              <td>
                <span className="what" lang={lang}>
                  {q.text}
                </span>
                <span className="note">Waiting to sync</span>
              </td>
              <td className="b hide-narrow">Waiting to sync</td>
              <td className="amt num">…</td>
            </tr>
          ))}
          {rows.map((e) => {
            const isNew = newIds?.has(e.id);
            const amount = e.user_share_amount || e.amount;
            const credit = amount < 0;
            const split = tierSplit(e);
            const bucket = split.length > 1 ? `Split in ${split.length}` : TIER_LABEL[e.intent_tier] || e.intent_tier;
            const note = [e.description && e.description !== e.merchant ? e.description : "", e.source_modality === "voice" ? "by voice" : ""]
              .filter(Boolean)
              .join(", ");
            return (
              <tr key={e.id} className={isNew ? "new" : undefined}>
                <td className="t hide-narrow num">{timeOf(e.occurred_at)}</td>
                <td>
                  <span className="what">{e.merchant || e.description}</span>
                  {note && <span className="note">{note}</span>}
                  <span className="note show-narrow">
                    {timeOf(e.occurred_at)}, {bucket}
                  </span>
                  {split.length > 1 && (
                    <span className="split-line num">
                      {split.map(([tier, sum]) => (
                        <span key={tier}>
                          {TIER_LABEL[tier] || tier} {formatINR(sum)}
                        </span>
                      ))}
                    </span>
                  )}
                  {undoId === e.id && onUndo && (
                    <span className="show-narrow">
                      <button type="button" className="linkbtn" onClick={() => onUndo(e.id)}>
                        <Undo2 aria-hidden="true" size={14} strokeWidth={1.75} /> {t("btn_undo", "Undo")}
                      </button>
                    </span>
                  )}
                </td>
                <td className="b hide-narrow">
                  {bucket}
                  {undoId === e.id && onUndo && (
                    <span className="block mt-1">
                      <button type="button" className="linkbtn" onClick={() => onUndo(e.id)}>
                        <Undo2 aria-hidden="true" size={14} strokeWidth={1.75} /> {t("btn_undo", "Undo")}
                      </button>
                    </span>
                  )}
                </td>
                <td className={`amt num ${credit ? "credit" : ""}`}>
                  {credit ? "+" : ""}
                  {formatINR(Math.abs(amount))}
                </td>
              </tr>
            );
          })}
        </tbody>
        {footer && (
          <tfoot>
            <tr>
              <td className="hide-narrow" />
              <td>{footer.label}</td>
              <td className="b hide-narrow num">{footer.note}</td>
              <td className="amt num">{formatINR(footer.amount)}</td>
            </tr>
          </tfoot>
        )}
      </table>
    </section>
  );
}

export function LedgerSkeleton({ title }: { title: string }) {
  return (
    <section className="sheet" aria-busy="true" aria-label="Loading your ledger">
      <div className="sheet-head">
        <h2>{title}</h2>
      </div>
      <table className="ledger">
        <tbody>
          {[0, 1, 2].map((i) => (
            <tr key={i} className="skeleton">
              <td className="t hide-narrow">
                <span className="skeleton-line w-10" />
              </td>
              <td>
                <span className="skeleton-line w-40" />
              </td>
              <td className="b hide-narrow">
                <span className="skeleton-line w-14" />
              </td>
              <td className="amt">
                <span className="skeleton-line ml-auto w-12" />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
