import React, { useEffect, useState } from "react";
import { Modal, ScrollView, StyleSheet, View } from "react-native";
import * as Haptics from "expo-haptics";
import { mobileApi } from "../lib/api";
import { formatINR } from "../lib/format";
import { useI18n } from "../lib/i18n";
import { RADIUS, SCRIM, SPACE } from "../theme/tokens";
import type { Expense, LineItem } from "../types/api";
import LedgerRow from "./LedgerRow";
import Segmented from "./Segmented";
import { Button, Field, IconButton, Link, Txt, ui, useUi } from "./ui";

interface Props {
  expense: Expense | null;
  onClose: () => void;
  onSaved: () => Promise<void>;
}

const TIERS: Array<{ id: LineItem["item_tier"]; label: string }> = [
  { id: "need", label: "Need" },
  { id: "want", label: "Want" },
  { id: "impulse", label: "Impulse" },
  { id: "fee", label: "Fee" },
];

export default function SplitItemsModal({ expense, onClose, onSaved }: Props) {
  const { t } = useI18n();
  const { tokens } = useUi();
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
        <View style={[styles.sheet, { backgroundColor: tokens.sheet }]}>
          <View style={ui.between}>
            <View style={ui.flex}>
              <Txt variant="sub">
                {t("btn_split_bill")}: {expense.merchant}
              </Txt>
              <Txt variant="caption" tone="ink3">
                Bill total {formatINR(expense.amount)}. Put each item in a bucket.
              </Txt>
            </View>
            <IconButton name="x" label="Close" onPress={onClose} />
          </View>

          <View>
            {TIERS.map((tier) => (
              <LedgerRow key={tier.id} title={tier.label} amount={formatINR(totals[tier.id] || 0)} />
            ))}
          </View>

          <ScrollView style={styles.list} contentContainerStyle={styles.items} keyboardShouldPersistTaps="handled">
            {items.map((item, idx) => (
              <View key={idx} style={[styles.item, { borderColor: tokens.rule }]}>
                <View style={styles.inputs}>
                  <Field
                    value={item.item_name}
                    onChangeText={(v) => updateRow(idx, { item_name: v })}
                    placeholder="Item name"
                    style={ui.flex}
                  />
                  <Field
                    value={String(item.price)}
                    onChangeText={(v) => updateRow(idx, { price: Number(v.replace(/[^0-9.]/g, "")) || 0 })}
                    keyboardType="numeric"
                    placeholder="₹"
                    style={styles.price}
                  />
                  <IconButton name="trash-2" label={`Remove ${item.item_name || "item"}`} onPress={() => removeRow(idx)} />
                </View>
                <Segmented
                  options={TIERS}
                  value={item.item_tier}
                  onChange={(tier) => {
                    Haptics.selectionAsync().catch(() => {});
                    updateRow(idx, { item_tier: tier });
                  }}
                />
              </View>
            ))}
            <Link label="Add an item" onPress={addRow} />
          </ScrollView>

          <View style={ui.row}>
            <Link label="Cancel" onPress={onClose} />
            <Button primary label="Save split" onPress={save} loading={saving} style={ui.flex} />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: SCRIM, justifyContent: "flex-end" },
  sheet: { borderTopLeftRadius: RADIUS.lg, borderTopRightRadius: RADIUS.lg, padding: SPACE[4], maxHeight: "90%", gap: SPACE[3] },
  list: { flexShrink: 1 },
  items: { gap: SPACE[3] },
  item: { gap: SPACE[2], paddingBottom: SPACE[3], borderBottomWidth: StyleSheet.hairlineWidth },
  inputs: { flexDirection: "row", gap: SPACE[2] },
  price: { width: 80, textAlign: "right" },
});
