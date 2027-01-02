"use client";

import { Check, Volume2 } from "lucide-react";
import CaptureBar, { type ParsedRow } from "@/components/CaptureBar";
import LedgerTable, { LedgerSkeleton } from "@/components/ledger/LedgerTable";
import EmptySheet from "@/components/ui/EmptySheet";
import { dateHeading, dayKey, formatINR, monthName, plural } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import type { QueuedEntry } from "@/lib/offlineQueue";
import type { DashboardSummary, Expense, Nudge, UserProfile } from "@/types/api";

interface Props {
  user: UserProfile;
  dashboard: DashboardSummary | null;
  expenses: Expense[];
  now: Date;
  queued: QueuedEntry[];
  newIds: Set<string>;
  undoId: string | null;
  onUndo: (id: string) => void;
  onExpenseAdded: (msg?: string, saved?: ParsedRow[]) => void;
  onQueued: () => void;
  playingNudgeId: string | null;
  onPlayNudge: (n: Nudge) => void;
  onClaimNudge: (n: Nudge) => void;
  onDismissNudge: (id: string) => void;
}

const SERIES = [
  { key: "need", label: "Need", seg: "seg-need", sw: "sw-need" },
  { key: "want", label: "Want", seg: "seg-want", sw: "sw-want" },
  { key: "impulse", label: "Impulse", seg: "seg-imp", sw: "sw-imp" },
  { key: "fee", label: "", seg: "seg-fee", sw: "sw-fee" },
] as const;

export default function LedgerView(p: Props) {
  const { t } = useI18n();
  const { user, dashboard, now } = p;
  const budget = dashboard?.budget;
  const lang = user.preferred_language;
  const loading = !dashboard;

  // Group entries by calendar day: Today first, then earlier days as their own sheets.
  const all = dashboard?.recent_expenses?.length ? dashboard.recent_expenses : p.expenses;
  const todayKey = dayKey(now);
  const byDay = new Map<string, Expense[]>();
  for (const e of all) {
    const k = dayKey(e.occurred_at);
    if (!k) continue;
    byDay.set(k, [...(byDay.get(k) || []), e]);
  }
  const today = (byDay.get(todayKey) || []).slice().sort((a, b) => b.occurred_at.localeCompare(a.occurred_at));
  const earlier = [...byDay.keys()].filter((k) => k < todayKey).sort().reverse().slice(0, 6);
  const yesterdayKey = dayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1));
  const spentToday = budget ? budget.spent_today : today.reduce((a, e) => a + (e.user_share_amount || e.amount), 0);

  const tiers = budget
    ? {
        need: budget.tier_breakdown?.need || 0,
        want: budget.tier_breakdown?.want || 0,
        impulse: budget.tier_breakdown?.impulse || 0,
        fee: budget.tier_breakdown?.fee || budget.convenience_tax_month || 0,
      }
    : { need: 0, want: 0, impulse: 0, fee: 0 };
  const tierTotal = tiers.need + tiers.want + tiers.impulse + tiers.fee;
  const label = (k: string) => (k === "fee" ? t("convenience_tax") : SERIES.find((s) => s.key === k)?.label || k);
  let x = 0;
  const segs = SERIES.map((s) => {
    const w = tierTotal > 0 ? (tiers[s.key] / tierTotal) * 100 : 0;
    const seg = { ...s, x, w };
    x += w;
    return seg;
  });
  const largest = [...segs].sort((a, b) => b.w - a.w)[0];

  const nudge = dashboard?.pending_nudges?.[0];
  const jar = dashboard?.goal_jars?.[0];
  const pct = budget ? Math.min(100, Math.max(0, budget.pct_used_today)) : 0;

  return (
    <div className="page">
      <div className="min-w-0 stack">
        <div className="head mb-0">
          <h1>{dateHeading(now, lang)}</h1>
          {budget && (
            <p className="num">
              {budget.days_remaining_inclusive} {t("days_left")}
            </p>
          )}
        </div>

        <CaptureBar user={user} onExpenseAdded={p.onExpenseAdded} onQueued={p.onQueued} />

        {loading ? (
          <LedgerSkeleton title={t("today", "Today")} />
        ) : today.length === 0 && p.queued.length === 0 ? (
          <EmptySheet>
            <p>{t("empty_ledger", "Nothing logged today. Hold the button and say what you spent.")}</p>
          </EmptySheet>
        ) : (
          <LedgerTable
            title={t("today", "Today")}
            meta={plural(today.length + p.queued.length, "entry", "entries")}
            rows={today}
            queued={p.queued}
            newIds={p.newIds}
            undoId={p.undoId}
            onUndo={p.onUndo}
            lang={lang}
            footer={{ label: t("spent_today"), note: budget ? `Limit ${formatINR(budget.daily_limit)}` : undefined, amount: spentToday }}
          />
        )}

        {earlier.map((k) => {
          const rows = (byDay.get(k) || []).slice().sort((a, b) => b.occurred_at.localeCompare(a.occurred_at));
          const total = rows.reduce((a, e) => a + (e.user_share_amount || e.amount), 0);
          const d = new Date(`${k}T12:00:00`);
          return (
            <LedgerTable
              key={k}
              headingLevel={2}
              title={k === yesterdayKey ? t("yesterday", "Yesterday") : dateHeading(d, lang)}
              meta={formatINR(total)}
              rows={rows}
              lang={lang}
            />
          );
        })}
      </div>

      <aside className="rail" aria-label={t("daily_safe_to_spend")}>
        <section className="box">
          <h2 className="label font-body">{t("left_today")}</h2>
          <p className={`figure ${budget ? "" : "pending"}`}>{budget ? formatINR(budget.left_today) : "₹..."}</p>
          <div
            className={`meter ${budget?.status === "over" ? "over" : ""}`}
            role="progressbar"
            aria-label={t("spent_today")}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(pct)}
          >
            <i style={{ transform: `scaleX(${pct / 100})` }} />
          </div>
          {budget && (
            <div className="meter-foot num">
              <span>{formatINR(budget.spent_today)} spent</span>
              <span>{formatINR(budget.daily_limit)} limit</span>
            </div>
          )}
          {budget && (
            <p className="meta num mt-3">
              {t("tomorrow_limit")} {formatINR(budget.projected_tomorrow_limit)}
            </p>
          )}
        </section>

        <section aria-label={t("active_nudges")}>
          <h2 className="sr-only">{t("active_nudges")}</h2>
          {nudge ? (
            <div className="nudge">
              <p>
                <strong>{nudge.title}.</strong> {nudge.message_localized || nudge.message}
              </p>
              <div className="nudge-actions">
                {nudge.potential_savings_inr > 0 && (
                  <button type="button" className="linkbtn" title={t("btn_claim_savings")} onClick={() => p.onClaimNudge(nudge)}>
                    <Check aria-hidden="true" size={14} strokeWidth={1.75} />
                    Put {formatINR(Math.max(20, Math.round(nudge.potential_savings_inr)))} in {jar ? jar.title : "savings"}
                  </button>
                )}
                <button type="button" className="linkbtn muted" onClick={() => p.onPlayNudge(nudge)}>
                  <Volume2 aria-hidden="true" size={14} strokeWidth={1.75} />
                  {p.playingNudgeId === nudge.id ? "Playing" : t("btn_play", "Play")}
                </button>
                <button type="button" className="linkbtn muted" onClick={() => p.onDismissNudge(nudge.id)}>
                  {t("btn_worth_it")}
                </button>
              </div>
            </div>
          ) : (
            !loading && <p className="label">Sab theek hai. Nothing to save on today.</p>
          )}
        </section>

        {budget && (
          <section aria-label={t("spend_breakdown")}>
            <h2 className="section-title text-body">
              {monthName(now, lang)} {t("so_far", "so far")}
            </h2>
            <svg className="month-stack" viewBox="0 0 100 10" preserveAspectRatio="none" aria-hidden="true">
              <rect className="seg-track" x="0" y="0" width="100" height="10" />
              {segs.map((s) => (s.w > 0 ? <rect key={s.key} className={s.seg} x={s.x} y="0.5" width={s.w} height="9" /> : null))}
            </svg>
            <ul className="rows">
              {segs.map((s) => (
                <li key={s.key} title={s.key === "impulse" ? t("impulse_spend") : undefined}>
                  <span>
                    <span className={`swatch ${s.sw}`} aria-hidden="true" />
                    {label(s.key)}
                  </span>
                  <span className="num">{formatINR(tiers[s.key])}</span>
                </li>
              ))}
              <li>
                <span>Total</span>
                <span className="num">{formatINR(budget.spent_month_total)}</span>
              </li>
              {(dashboard?.pending_udhaar_total || 0) > 0 && (
                <li>
                  <span>{t("udhaar_owed")}</span>
                  <span className="num saved">{formatINR(dashboard?.pending_udhaar_total || 0)}</span>
                </li>
              )}
            </ul>
            {largest && largest.w > 0 && (
              <p className="meta mt-2">
                {label(largest.key)} is the largest share this month, {Math.round(largest.w)}% of {formatINR(tierTotal)}.
              </p>
            )}
          </section>
        )}
      </aside>
    </div>
  );
}
