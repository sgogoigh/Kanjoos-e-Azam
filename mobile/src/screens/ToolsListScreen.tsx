import React from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { useI18n } from "../lib/i18n";
import type { ToolId } from "../lib/routes";
import { useMobileTheme } from "../lib/theme";
import { SPACE, typeFor } from "../theme/tokens";

/** Name and one specific line for every tool, in list order. */
export function useToolRows(): Array<{ id: ToolId; name: string; detail: string }> {
  const { t } = useI18n();
  return [
    { id: "cooloff", name: t("tool_cooloff"), detail: "Park a buy until 10 AM tomorrow." },
    { id: "food", name: t("nav_food"), detail: "Compare a craving across delivery apps." },
    { id: "commute", name: t("nav_commute"), detail: "Fare and minutes, side by side." },
    { id: "coach", name: t("nav_coach"), detail: "Ask about today's limit, by voice or text." },
    { id: "splitwise", name: t("tool_splitwise"), detail: "Add only your share, settle by UPI." },
    { id: "subs", name: t("tool_subscriptions"), detail: "Monthly auto-pays and how often you use them." },
    { id: "statement", name: t("tool_email_statement"), detail: "Email yourself every spend with its purpose." },
    { id: "chillar", name: t("tool_chillar_shield"), detail: "Round up spends and cap sale buys." },
    { id: "reminders", name: t("tool_reminders", "Daily alerts"), detail: "8:30 AM briefing and 9:30 PM review." },
    { id: "vault", name: t("tool_vault"), detail: "Warranty and tax bills, translated." },
    { id: "clone", name: t("tool_voice_clone"), detail: "Record a sample to hear nudges in your voice." },
    { id: "bots", name: t("tool_bots"), detail: "Try logging from a chat message." },
  ];
}

export default function ToolsListScreen({ onOpen }: { onOpen: (tool: ToolId) => void }) {
  const { t, languageCode } = useI18n();
  const { tokens } = useMobileTheme();
  const type = typeFor(languageCode);
  const rows = useToolRows();

  return (
    <ScrollView style={{ flex: 1, backgroundColor: tokens.paper }} contentContainerStyle={styles.container}>
      <Text accessibilityRole="header" style={[type.title, styles.heading, { color: tokens.ink1 }]}>
        {t("nav_tools")}
      </Text>
      <View style={[styles.sheet, { backgroundColor: tokens.sheet, borderColor: tokens.rule }]}>
        {rows.map((row, index) => (
          <Pressable
            key={row.id}
            accessibilityRole="button"
            onPress={() => onOpen(row.id)}
            style={({ pressed }) => [
              styles.row,
              { borderColor: tokens.rule, borderTopWidth: index === 0 ? 0 : StyleSheet.hairlineWidth },
              pressed && { backgroundColor: tokens.deep },
            ]}
          >
            <View style={styles.text}>
              <Text style={[type.body, { color: tokens.ink1 }]}>{row.name}</Text>
              <Text style={[type.caption, { color: tokens.ink3 }]}>{row.detail}</Text>
            </View>
            <Feather name="chevron-right" size={20} color={tokens.ink3} />
          </Pressable>
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { paddingVertical: SPACE[4], gap: SPACE[3] },
  heading: { paddingHorizontal: SPACE[4] },
  sheet: { borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth },
  row: { minHeight: 56, flexDirection: "row", alignItems: "center", gap: SPACE[3], paddingHorizontal: SPACE[4], paddingVertical: SPACE[3] },
  text: { flex: 1 },
});
