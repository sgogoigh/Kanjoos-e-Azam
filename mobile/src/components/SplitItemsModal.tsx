import React, { useEffect, useState } from "react";
import {
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import * as Haptics from "expo-haptics";
import { mobileApi } from "../lib/api";
import { formatINR } from "../lib/format";
import { useI18n } from "../lib/i18n";
import { COLORS } from "../theme/colors";
import type { Expense, LineItem } from "../types/api";

interface Props {
  expense: Expense | null;
  onClose: () => void;
  onSaved: () => Promise<void>;
}

const TIERS: Array<{ id: LineItem["item_tier"]; label: string; bg: string; fg: string }> = [
  { id: "need", label: "Need", bg: COLORS.emeraldSoft, fg: COLORS.emerald },
  { id: "want", label: "Want", bg: COLORS.amberSoft, fg: "#B45309" },
  { id: "impulse", label: "Impulse", bg: COLORS.roseSoft, fg: COLORS.rose },
  { id: "fee", label: "Fee", bg: "#EDE9FE", fg: "#6D28D9" },
];

export default function SplitItemsModal({ expense, onClose, onSaved }: Props) {
  const { t } = useI18n();
  const [items, setItems] = useState<LineItem[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!expense) return;
    if (expense.line_items && expense.line_items.length > 0) {
      setItems(expense.line_items.map((li) => ({ ...li })));
    } else {
      const half = Math.round(expense.amount / 2);
      setItems([
        { item_name: "Essential items (milk / staples)", quantity: 1, price: half, item_tier: "need" },
        { item_name: "Impulse / snacks", quantity: 1, price: Math.max(0, expense.amount - half), item_tier: "impulse" },
      ]);
    }
  }, [expense]);

  if (!expense) return null;

  const totals = items.reduce(
    (acc, it) => {
      acc[it.item_tier] = (acc[it.item_tier] || 0) + (Number(it.price) || 0);
      return acc;
    },
    { need: 0, want: 0, impulse: 0, fee: 0 } as Record<LineItem["item_tier"], number>
  );

  function updateRow(idx: number, patch: Partial<LineItem>) {
    setItems((prev) => prev.map((it, i) => (i === idx ? { ...it, ...patch } : it)));
  }

  function addRow() {
    Haptics.selectionAsync().catch(() => {});
    setItems((prev) => [...prev, { item_name: "", quantity: 1, price: 0, item_tier: "want" }]);
  }

  function removeRow(idx: number) {
    setItems((prev) => prev.filter((_, i) => i !== idx));
  }

  async function save() {
    if (!expense) return;
    const clean = items
      .filter((i) => i.item_name.trim().length > 0 && Number(i.price) >= 0)
      .map((i) => ({ ...i, item_name: i.item_name.trim(), price: Number(i.price) || 0 }));
    if (clean.length === 0) return;

    setSaving(true);
    try {
      await mobileApi.splitLineItems(expense.id, clean);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      await onSaved();
      onClose();
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal visible={Boolean(expense)} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={styles.headerRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>✂️ {t("btn_split_bill")}: {expense.merchant}</Text>
              <Text style={styles.sub}>
                Total Bill: {formatINR(expense.amount)} · Shift mixed Blinkit/Zepto/dining items across buckets
              </Text>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Text style={styles.closeText}>✕</Text>
            </TouchableOpacity>
          </View>

          {/* Live Bucket Totals Strip */}
          <View style={styles.totalsRow}>
            {TIERS.map((tier) => (
              <View key={tier.id} style={[styles.totalChip, { backgroundColor: tier.bg }]}>
                <Text style={[styles.totalLabel, { color: tier.fg }]}>{tier.label}</Text>
                <Text style={[styles.totalVal, { color: tier.fg }]}>{formatINR(totals[tier.id] || 0)}</Text>
              </View>
            ))}
          </View>

          <ScrollView style={styles.list} contentContainerStyle={{ gap: 10 }}>
            {items.map((item, idx) => (
              <View key={idx} style={styles.itemCard}>
                <View style={styles.itemTopRow}>
                  <TextInput
                    value={item.item_name}
                    onChangeText={(v) => updateRow(idx, { item_name: v })}
                    placeholder="Item name (e.g. Milk / Doritos / Fee)"
                    style={styles.nameInput}
                  />
                  <TextInput
                    value={String(item.price)}
                    onChangeText={(v) => updateRow(idx, { price: Number(v.replace(/[^0-9.]/g, "")) || 0 })}
                    keyboardType="numeric"
                    placeholder="₹"
                    style={styles.priceInput}
                  />
                  <TouchableOpacity onPress={() => removeRow(idx)} style={styles.delBtn}>
                    <Text style={{ color: COLORS.rose, fontWeight: "800" }}>🗑</Text>
                  </TouchableOpacity>
                </View>

                <View style={styles.tierRow}>
                  {TIERS.map((tier) => {
                    const active = item.item_tier === tier.id;
                    return (
                      <TouchableOpacity
                        key={tier.id}
                        onPress={() => {
                          Haptics.selectionAsync().catch(() => {});
                          updateRow(idx, { item_tier: tier.id });
                        }}
                        style={[
                          styles.tierPill,
                          active ? { backgroundColor: tier.fg, borderColor: tier.fg } : null,
                        ]}
                      >
                        <Text style={[styles.tierText, active ? { color: "#fff" } : { color: COLORS.muted }]}>
                          {tier.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            ))}

            <TouchableOpacity onPress={addRow} style={styles.addBtn}>
              <Text style={styles.addBtnText}>+ Add Line Item</Text>
            </TouchableOpacity>
          </ScrollView>

          <View style={styles.footerRow}>
            <TouchableOpacity onPress={onClose} style={styles.cancelBtn}>
              <Text style={styles.cancelText}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={save} disabled={saving} style={styles.saveBtn}>
              <Text style={styles.saveText}>{saving ? "Saving..." : "Save Split Buckets"}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "rgba(18,38,32,0.55)", justifyContent: "flex-end" },
  sheet: {
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    padding: 18,
    maxHeight: "85%",
    gap: 12,
  },
  headerRow: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  title: { fontSize: 16, fontWeight: "800", color: COLORS.pine },
  sub: { fontSize: 12, color: COLORS.muted, marginTop: 2 },
  closeBtn: { padding: 6, backgroundColor: COLORS.canvas, borderRadius: 10 },
  closeText: { fontSize: 14, fontWeight: "800", color: COLORS.muted },
  totalsRow: { flexDirection: "row", gap: 6 },
  totalChip: { flex: 1, borderRadius: 12, padding: 8, alignItems: "center" },
  totalLabel: { fontSize: 10, fontWeight: "800" },
  totalVal: { fontSize: 12, fontWeight: "800", marginTop: 2 },
  list: { maxHeight: 340 },
  itemCard: {
    backgroundColor: COLORS.canvas,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 16,
    padding: 10,
    gap: 8,
  },
  itemTopRow: { flexDirection: "row", gap: 6, alignItems: "center" },
  nameInput: {
    flex: 1,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
    fontSize: 12,
  },
  priceInput: {
    width: 72,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 7,
    fontSize: 12,
    fontWeight: "800",
    textAlign: "right",
  },
  delBtn: { padding: 6 },
  tierRow: { flexDirection: "row", gap: 6 },
  tierPill: {
    flex: 1,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
    borderRadius: 8,
    paddingVertical: 5,
    alignItems: "center",
  },
  tierText: { fontSize: 11, fontWeight: "800" },
  addBtn: {
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: COLORS.emerald,
    borderRadius: 14,
    paddingVertical: 10,
    alignItems: "center",
  },
  addBtnText: { color: COLORS.emerald, fontWeight: "800", fontSize: 12 },
  footerRow: { flexDirection: "row", gap: 10, paddingTop: 4 },
  cancelBtn: {
    flex: 1,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 14,
    paddingVertical: 12,
    alignItems: "center",
  },
  cancelText: { color: COLORS.muted, fontWeight: "800", fontSize: 13 },
  saveBtn: {
    flex: 2,
    backgroundColor: COLORS.pine,
    borderRadius: 14,
    paddingVertical: 12,
    alignItems: "center",
  },
  saveText: { color: "#fff", fontWeight: "800", fontSize: 13 },
});
