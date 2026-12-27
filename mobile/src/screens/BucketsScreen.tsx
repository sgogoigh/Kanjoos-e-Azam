import React, { useEffect, useState } from "react";
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import * as Haptics from "expo-haptics";
import SplitItemsModal from "../components/SplitItemsModal";
import { mobileApi } from "../lib/api";
import { CATEGORY_LABELS, formatINR } from "../lib/format";
import { useI18n } from "../lib/i18n";
import { COLORS } from "../theme/colors";
import type { Expense, UdhaarEntry } from "../types/api";

interface Props {
  expenses: Expense[];
  onRefresh: () => Promise<void>;
}

export default function BucketsScreen({ expenses, onRefresh }: Props) {
  const { t } = useI18n();
  const [filter, setFilter] = useState<string>("all");
  const [udhaar, setUdhaar] = useState<UdhaarEntry[]>([]);
  const [splitting, setSplitting] = useState<Expense | null>(null);

  useEffect(() => {
    mobileApi.listUdhaar().then(setUdhaar).catch(() => {});
  }, [expenses]);

  const pendingTriage = expenses.filter((e) => e.triage_status === "pending");
  const visible = filter === "all" ? expenses : expenses.filter((e) => e.intent_tier === filter);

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

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.container}>
      {pendingTriage.length > 0 && (
        <View style={styles.triageCard}>
          <Text style={styles.triageBadge}>{t("nightly_triage").toUpperCase()} ({pendingTriage.length})</Text>
          <Text style={styles.triageMerchant}>{pendingTriage[0].merchant} · {formatINR(pendingTriage[0].user_share_amount)}</Text>
          <Text style={styles.triageDesc}>{pendingTriage[0].description || CATEGORY_LABELS[pendingTriage[0].category]}</Text>
          <View style={styles.row}>
            <TouchableOpacity style={styles.regretBtn} onPress={() => triage(pendingTriage[0].id, "regret")}>
              <Text style={styles.regretText}>👎 {t("btn_impulse_regret")}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.splitBtn} onPress={() => setSplitting(pendingTriage[0])}>
              <Text style={styles.splitText}>✂️ {t("btn_split_bill")}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.worthBtn} onPress={() => triage(pendingTriage[0].id, "worth_it")}>
              <Text style={styles.worthText}>👍 {t("btn_worth_it")}</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      <View style={styles.row}>
        {(
          [
            { id: "all", label: t("filter_all") },
            { id: "need", label: t("filter_need") },
            { id: "want", label: t("filter_want") },
            { id: "impulse", label: t("filter_impulse") },
          ] as const
        ).map((tab) => (
          <TouchableOpacity key={tab.id} onPress={() => setFilter(tab.id)} style={[styles.tabPill, filter === tab.id && styles.tabPillActive]}>
            <Text style={[styles.tabText, filter === tab.id && { color: "#fff" }]}>{tab.label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {visible.map((exp) => (
        <View key={exp.id} style={styles.card}>
          <View style={styles.rowBetween}>
            <Text style={styles.merchant}>{exp.merchant}</Text>
            <Text style={styles.amount}>{formatINR(exp.user_share_amount)}</Text>
          </View>
          <Text style={styles.muted}>
            {CATEGORY_LABELS[exp.category] || exp.category}
            {exp.convenience_fee_total > 0 ? ` · +${formatINR(exp.convenience_fee_total)} fee` : ""}
          </Text>
          {exp.line_items.length > 0 && (
            <View style={styles.itemsWrap}>
              {exp.line_items.map((li, i) => (
                <Text key={i} style={styles.itemPill}>
                  {li.item_name} ({formatINR(li.price)} · {li.item_tier})
                </Text>
              ))}
            </View>
          )}
          <View style={styles.row}>
            {(["need", "want", "impulse"] as const).map((tier) => (
              <TouchableOpacity
                key={tier}
                onPress={() => shift(exp.id, tier)}
                style={[styles.shiftChip, exp.intent_tier === tier && styles.shiftChipActive]}
              >
                <Text style={[styles.shiftText, exp.intent_tier === tier && { color: "#fff" }]}>{tier}</Text>
              </TouchableOpacity>
            ))}
            <TouchableOpacity onPress={() => setSplitting(exp)} style={styles.splitChip}>
              <Text style={styles.splitChipText}>✂️ {t("btn_split_bill")}</Text>
            </TouchableOpacity>
          </View>
        </View>
      ))}

      {udhaar.length > 0 && (
        <View style={styles.card}>
          <Text style={styles.merchant}>{t("dost_udhaar")}</Text>
          {udhaar.map((u) => (
            <View key={u.id} style={styles.rowBetween}>
              <Text style={styles.muted}>
                {u.friend_name}: <Text style={{ fontWeight: "800", color: COLORS.text }}>{formatINR(u.amount_owed)}</Text>
              </Text>
              {u.status === "pending" ? (
                <TouchableOpacity
                  style={styles.settleBtn}
                  onPress={async () => {
                    await mobileApi.settleUdhaar(u.id);
                    setUdhaar(await mobileApi.listUdhaar());
                    await onRefresh();
                  }}
                >
                  <Text style={styles.worthText}>Settle</Text>
                </TouchableOpacity>
              ) : (
                <Text style={{ color: COLORS.emerald, fontWeight: "800", fontSize: 12 }}>✓ Settled</Text>
              )}
            </View>
          ))}
        </View>
      )}
      <SplitItemsModal expense={splitting} onClose={() => setSplitting(null)} onSaved={onRefresh} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.canvas },
  container: { padding: 16, gap: 12, paddingBottom: 30 },
  triageCard: { backgroundColor: COLORS.pine, borderRadius: 22, padding: 16, gap: 8 },
  triageBadge: { color: "#FBBF24", fontSize: 10, fontWeight: "800", letterSpacing: 1 },
  triageMerchant: { color: "#fff", fontSize: 18, fontWeight: "800" },
  triageDesc: { color: "#D1FAE5", fontSize: 12 },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  regretBtn: { flex: 1, backgroundColor: COLORS.roseSoft, paddingVertical: 10, borderRadius: 12, alignItems: "center" },
  regretText: { color: COLORS.rose, fontWeight: "800", fontSize: 12 },
  worthBtn: { flex: 1, backgroundColor: COLORS.emerald, paddingVertical: 10, borderRadius: 12, alignItems: "center" },
  worthText: { color: "#fff", fontWeight: "800", fontSize: 12 },
  splitBtn: { backgroundColor: "#FEF3C7", paddingVertical: 10, paddingHorizontal: 10, borderRadius: 12, alignItems: "center" },
  splitText: { color: "#92400E", fontWeight: "800", fontSize: 12 },
  splitChip: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8, backgroundColor: "#FEF3C7", borderWidth: 1, borderColor: "#FCD34D" },
  splitChipText: { fontSize: 11, fontWeight: "800", color: "#92400E" },
  tabPill: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 99, backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border },
  tabPillActive: { backgroundColor: COLORS.pine, borderColor: COLORS.pine },
  tabText: { fontSize: 11, fontWeight: "800", color: COLORS.muted },
  card: { backgroundColor: COLORS.surface, borderRadius: 20, borderWidth: 1, borderColor: COLORS.border, padding: 14, gap: 8 },
  merchant: { fontSize: 14, fontWeight: "800", color: COLORS.text },
  amount: { fontSize: 15, fontWeight: "800", color: COLORS.pine },
  muted: { fontSize: 12, color: COLORS.muted },
  itemsWrap: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  itemPill: { fontSize: 10, backgroundColor: COLORS.canvas, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, color: COLORS.text, overflow: "hidden" },
  shiftChip: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8, borderWidth: 1, borderColor: COLORS.border },
  shiftChipActive: { backgroundColor: COLORS.emerald, borderColor: COLORS.emerald },
  shiftText: { fontSize: 11, fontWeight: "700", color: COLORS.muted },
  settleBtn: { backgroundColor: COLORS.emerald, paddingHorizontal: 12, paddingVertical: 5, borderRadius: 8 },
});
