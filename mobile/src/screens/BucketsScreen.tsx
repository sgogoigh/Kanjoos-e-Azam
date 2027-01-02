import React, { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import LedgerRow from "../components/LedgerRow";
import Segmented from "../components/Segmented";
import SplitItemsModal from "../components/SplitItemsModal";
import { Button, Heading, Link, Page, Sheet, Txt, ui, useUi } from "../components/ui";
import { mobileApi } from "../lib/api";
import { CATEGORY_LABELS, formatINR } from "../lib/format";
import { useI18n } from "../lib/i18n";
import { CATEGORY_ICONS } from "../lib/icons";
import { SPACE } from "../theme/tokens";
import type { Expense, UdhaarEntry } from "../types/api";

interface Props {
  expenses: Expense[];
  onRefresh: () => Promise<void>;
}

type Filter = "all" | Expense["intent_tier"];
const TIERS = ["need", "want", "impulse"] as const;
const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

export default function BucketsScreen({ expenses, onRefresh }: Props) {
  const { t } = useI18n();
  const { tokens } = useUi();
  const [filter, setFilter] = useState<Filter>("all");
  const [udhaar, setUdhaar] = useState<UdhaarEntry[]>([]);
  const [splitting, setSplitting] = useState<Expense | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);

  useEffect(() => {
    mobileApi.listUdhaar().then(setUdhaar).catch(() => {});
  }, [expenses]);

  const pendingTriage = expenses.filter((e) => e.triage_status === "pending");
  const next = pendingTriage[0];
  const visible = filter === "all" ? expenses : expenses.filter((e) => e.intent_tier === filter);

  const now = new Date();
  const month = expenses.filter((e) => {
    const at = new Date(e.occurred_at);
    return at.getMonth() === now.getMonth() && at.getFullYear() === now.getFullYear();
  });
  const monthTotal = month.reduce((sum, e) => sum + e.user_share_amount, 0);
  const seriesColor = { need: tokens.ink2, want: tokens.want, impulse: tokens.accent };

  async function shift(id: string, tier: "need" | "want" | "impulse") {
    Haptics.selectionAsync().catch(() => {});
    await mobileApi.shiftExpense(id, { intent_tier: tier });
    await onRefresh();
  }

  async function triage(id: string, status: "worth_it" | "regret") {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    await mobileApi.shiftExpense(id, { triage_status: status, intent_tier: status === "regret" ? "impulse" : undefined });
    await onRefresh();
  }

  const category = (id: string) => CATEGORY_LABELS[id] || id;
  const tierOptions = TIERS.map((tier) => ({ id: tier, label: t(`filter_${tier}`) }));

  return (
    <Page>
      <Heading variant="title">Where {MONTHS[now.getMonth()]} went</Heading>

      <Sheet flush>
        {TIERS.map((tier) => {
          const rows = month.filter((e) => e.intent_tier === tier);
          const sum = rows.reduce((acc, e) => acc + e.user_share_amount, 0);
          return (
            <LedgerRow
              key={tier}
              title={t(`filter_${tier}`)}
              meta={rows.length === 1 ? "1 entry" : `${rows.length} entries`}
              amount={formatINR(sum)}
            >
              <View style={[styles.track, { backgroundColor: tokens.raised }]}>
                <View
                  style={{
                    height: "100%",
                    width: `${monthTotal > 0 ? (sum / monthTotal) * 100 : 0}%`,
                    backgroundColor: seriesColor[tier],
                  }}
                />
              </View>
            </LedgerRow>
          );
        })}
        <LedgerRow head title="Total" amount={formatINR(monthTotal)} />
      </Sheet>

      {next && (
        <>
          <Heading>
            {t("nightly_triage")}, {pendingTriage.length} to sort
          </Heading>
          <Sheet flush>
            <LedgerRow title={next.merchant} meta={next.description || category(next.category)} amount={formatINR(next.user_share_amount)} />
            <View style={styles.actions}>
              <Button label={t("btn_worth_it")} onPress={() => triage(next.id, "worth_it")} style={ui.flex} />
              <Button label={t("btn_impulse_regret")} onPress={() => triage(next.id, "regret")} style={ui.flex} />
              <Link label={t("btn_split_bill")} onPress={() => setSplitting(next)} />
            </View>
          </Sheet>
        </>
      )}

      <View style={ui.inset}>
        <Segmented<Filter>
          options={[{ id: "all", label: t("filter_all") }, ...tierOptions]}
          value={filter}
          onChange={setFilter}
        />
      </View>

      <Sheet flush>
        {visible.map((exp) => {
          const open = openId === exp.id;
          const icon = CATEGORY_ICONS[exp.category];
          const fee = exp.convenience_fee_total > 0 ? `, ${formatINR(exp.convenience_fee_total)} fee` : "";
          return (
            <LedgerRow
              key={exp.id}
              title={exp.merchant}
              meta={`${t(`filter_${exp.intent_tier}`)}${fee}`}
              amount={formatINR(exp.user_share_amount)}
              expanded={open}
              onPress={() => setOpenId(open ? null : exp.id)}
            >
              {open && (
                <View style={styles.detail}>
                  <View style={ui.row}>
                    {icon ? <Feather name={icon} size={16} color={tokens.ink2} /> : <Txt tone="ink2">₹</Txt>}
                    <Txt variant="caption" tone="ink2">{category(exp.category)}</Txt>
                  </View>
                  {exp.line_items.map((li, i) => (
                    <Txt key={i} variant="caption" tone="ink2">
                      {li.item_name}, {formatINR(li.price)}, {li.item_tier}
                    </Txt>
                  ))}
                  <Segmented options={tierOptions} value={exp.intent_tier} onChange={(tier) => shift(exp.id, tier)} />
                  <Link label={t("btn_split_bill")} onPress={() => setSplitting(exp)} />
                </View>
              )}
            </LedgerRow>
          );
        })}
        {visible.length === 0 && (
          <Txt tone="ink2" style={styles.none}>
            No entries here yet.
          </Txt>
        )}
      </Sheet>

      {udhaar.length > 0 && (
        <Sheet flush>
          <LedgerRow head title={t("dost_udhaar")} amount="Owed" />
          {udhaar.map((u) => (
            <LedgerRow
              key={u.id}
              title={u.friend_name}
              meta={u.status === "pending" ? undefined : "Settled"}
              amount={formatINR(u.amount_owed)}
            >
              {u.status === "pending" && (
                <Link
                  label="Settle"
                  onPress={async () => {
                    await mobileApi.settleUdhaar(u.id);
                    setUdhaar(await mobileApi.listUdhaar());
                    await onRefresh();
                  }}
                />
              )}
            </LedgerRow>
          ))}
        </Sheet>
      )}
      <SplitItemsModal expense={splitting} onClose={() => setSplitting(null)} onSaved={onRefresh} />
    </Page>
  );
}

const styles = StyleSheet.create({
  track: { height: 6, marginTop: SPACE[2] },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: SPACE[2], padding: SPACE[4] },
  detail: { gap: SPACE[2], paddingTop: SPACE[2] },
  none: { padding: SPACE[4] },
});
