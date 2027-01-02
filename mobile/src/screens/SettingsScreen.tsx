import React from "react";
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import Segmented from "../components/Segmented";
import { mobileApi } from "../lib/api";
import { useI18n } from "../lib/i18n";
import { MobileThemePreference, useMobileTheme } from "../lib/theme";
import { SPACE, typeFor } from "../theme/tokens";
import type { UserProfile } from "../types/api";

interface Props {
  user: UserProfile;
  /** Opens the onboarding and preferences flow. */
  onOpenPreferences: () => void;
  onRefreshWorkspace: () => Promise<void>;
  onSignOut: () => void;
}

const THEMES: Array<{ id: MobileThemePreference; label: string }> = [
  { id: "light", label: "Light" },
  { id: "dark", label: "Dark" },
  { id: "system", label: "System" },
];

export default function SettingsScreen({ user, onOpenPreferences, onRefreshWorkspace, onSignOut }: Props) {
  const { t, languageCode } = useI18n();
  const { tokens, preference, setMode } = useMobileTheme();
  const type = typeFor(languageCode);

  const sheet = [styles.sheet, { backgroundColor: tokens.sheet, borderColor: tokens.rule }];
  const heading = [type.sub, styles.heading, { color: tokens.ink1 }];

  function link(label: string, onPress: () => void, color = tokens.accent) {
    return (
      <Pressable accessibilityRole="button" onPress={onPress} style={styles.link}>
        <Text style={[type.body, { color }]}>{label}</Text>
      </Pressable>
    );
  }

  async function reset(scope: "preferences" | "expenses", title: string, message: string) {
    await mobileApi.resetAccount(scope);
    await onRefreshWorkspace();
    Alert.alert(title, message);
  }

  return (
    <ScrollView style={{ flex: 1, backgroundColor: tokens.paper }} contentContainerStyle={styles.container}>
      <Text accessibilityRole="header" style={[type.title, styles.heading, { color: tokens.ink1 }]}>
        {t("nav_settings")}
      </Text>

      <Text accessibilityRole="header" style={heading}>Language and city</Text>
      <View style={sheet}>
        <Text style={[type.body, { color: tokens.ink2 }]}>
          {user.preferred_language}, {user.city}
        </Text>
        {link("Change language, city and travel", onOpenPreferences)}
      </View>

      <Text accessibilityRole="header" style={heading}>Theme</Text>
      <View style={sheet}>
        <Segmented options={THEMES} value={preference} onChange={setMode} />
      </View>

      <Text accessibilityRole="header" style={heading}>Account</Text>
      <View style={sheet}>
        <Text style={[type.body, { color: tokens.ink1 }]}>{user.name}</Text>
        <Text style={[type.caption, { color: tokens.ink3 }]}>{user.email}</Text>
        {link("Reset preferences, keep expenses", () => {
          reset("preferences", "Preferences reset", "Language, city, travel and round-up defaults are back. Expenses are unchanged.");
        })}
        {link(
          "Clear expenses and ledger",
          () => {
            reset("expenses", "Ledger cleared", "Expenses and nudges are cleared. Preferences and goals are unchanged.");
          },
          tokens.spent
        )}
        {link(t("btn_sign_out"), onSignOut)}
      </View>

      <Text accessibilityRole="header" style={heading}>About</Text>
      <View style={sheet}>
        <Text style={[type.body, { color: tokens.ink2 }]}>
          Speech is heard by Sarvam Saaras and spoken by Sarvam Bulbul. Sarvam 105B reads each spend, Sarvam Vision
          reads bills and Sarvam Mayura translates.
        </Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { paddingVertical: SPACE[4], gap: SPACE[3] },
  heading: { paddingHorizontal: SPACE[4] },
  sheet: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: SPACE[4],
    paddingVertical: SPACE[3],
    gap: SPACE[1],
  },
  link: { minHeight: 44, justifyContent: "center" },
});
