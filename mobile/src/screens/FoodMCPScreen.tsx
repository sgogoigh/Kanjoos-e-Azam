import React, { useEffect, useState } from "react";
import { ActivityIndicator, Alert, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import * as Haptics from "expo-haptics";
import * as WebBrowser from "expo-web-browser";
import { mobileApi } from "../lib/api";
import { speakWithSarvamNative } from "../lib/audio";
import { formatINR } from "../lib/format";
import { useI18n } from "../lib/i18n";
import { COLORS } from "../theme/colors";
import type { MCPConnectionInfo, UserProfile } from "../types/api";

interface Props {
  user: UserProfile;
  onClaimed: () => Promise<void>;
}

export default function FoodMCPScreen({ user, onClaimed }: Props) {
  const { t } = useI18n();
  const [craving, setCraving] = useState("Chicken Biryani");
  const [conns, setConns] = useState<MCPConnectionInfo[]>([]);
  const [result, setResult] = useState<Record<string, unknown> | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    mobileApi.listMCP().then((r) => setConns(r.connections)).catch(() => {});
  }, []);

  async function search(q?: string) {
    const query = (q ?? craving).trim();
    if (!query) return;
    setLoading(true);
    try {
      const res = await mobileApi.optimizeFood({ craving: query, city: user.city, min_rating: 4.1, include_recipe: true });
      setResult(res);
    } catch (e) {
      Alert.alert("Food MCP", (e as Error).message);
    } finally {
      setLoading(false);
    }
  }

  async function toggleMCP(c: MCPConnectionInfo) {
    const next = c.mode === "sandbox" ? "live_mcp" : "sandbox";
    await mobileApi.updateMCP(c.provider, next);
    setConns((await mobileApi.listMCP()).connections);
  }

  async function openOAuth(provider: string) {
    const res = await mobileApi.startMCPOAuth(provider);
    await WebBrowser.openBrowserAsync(res.authorize_url);
  }

  const best = result?.best_value_deal as Record<string, unknown> | undefined;
  const recipe = result?.easy_recipe as {
    title: string;
    estimated_home_cost_inr: number;
    savings_vs_delivery_inr: number;
    steps: string[];
  } | undefined;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.container}>
      <View style={styles.card}>
        <Text style={styles.title}>Zomato & Swiggy MCP (Live + Sandbox Toggle)</Text>
        {conns.map((c) => (
          <View key={c.provider} style={styles.rowBetween}>
            <Text style={styles.bold}>{c.provider.toUpperCase()} ({c.mode})</Text>
            <View style={styles.row}>
              <TouchableOpacity style={styles.chipBtn} onPress={() => toggleMCP(c)}>
                <Text style={styles.chipText}>Switch</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.oauthBtn} onPress={() => openOAuth(c.provider)}>
                <Text style={styles.whiteText}>OAuth</Text>
              </TouchableOpacity>
            </View>
          </View>
        ))}
      </View>

      <View style={styles.card}>
        <Text style={styles.title}>{t("food_title")}</Text>
        <View style={styles.row}>
          <TextInput value={craving} onChangeText={setCraving} style={styles.input} placeholder="Biryani, Paneer Roll, Dosa..." />
          <TouchableOpacity style={styles.searchBtn} onPress={() => search()} disabled={loading}>
            {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.whiteText}>{t("food_find_swap")}</Text>}
          </TouchableOpacity>
        </View>
        <View style={styles.row}>
          {["Chicken Biryani", "Paneer Butter Masala", "Masala Dosa", "Momos", "Cold Coffee"].map((item) => (
            <TouchableOpacity
              key={item}
              style={styles.chipBtn}
              onPress={() => {
                setCraving(item);
                search(item);
              }}
            >
              <Text style={styles.chipText}>{item}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {best && (
        <View style={styles.card}>
          <Text style={styles.badge}>SMARTEST DELIVERY DEAL · {String(best.platform).toUpperCase()}</Text>
          <Text style={styles.dish}>{String(best.dish)} ({String(best.rating)}★)</Text>
          <Text style={styles.muted}>{String(best.restaurant)} · Landed: {formatINR(Number(best.landed_cost_inr))} (incl. {formatINR(Number(best.convenience_tax))} fees)</Text>
          {Number(result?.delivery_swap_savings_inr || 0) > 0 && (
            <TouchableOpacity
              style={styles.claimBtn}
              onPress={async () => {
                const saved = Number(result?.delivery_swap_savings_inr);
                await mobileApi.claimSavings(saved, `Swapped to ${best.restaurant}`);
                Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
                Alert.alert("Claimed!", `Saved ${formatINR(saved)} into your Goal Jar!`);
                await onClaimed();
              }}
            >
              <Text style={styles.whiteText}>Claim {formatINR(Number(result?.delivery_swap_savings_inr))} Swap Savings</Text>
            </TouchableOpacity>
          )}
        </View>
      )}

      {recipe && (
        <View style={styles.pineCard}>
          <Text style={styles.amberBadge}>COOK IT INSTEAD · SAVE {formatINR(recipe.savings_vs_delivery_inr)}</Text>
          <Text style={styles.pineTitle}>{recipe.title}</Text>
          <Text style={styles.pineSub}>Home Cost: {formatINR(recipe.estimated_home_cost_inr)}</Text>
          {recipe.steps.map((s, i) => (
            <Text key={i} style={styles.stepText}>{i + 1}. {s}</Text>
          ))}
          <TouchableOpacity
            style={styles.searchBtn}
            onPress={() => speakWithSarvamNative(`${recipe.title}. ${recipe.steps.join(" ")}`, user.preferred_language, user.persona)}
          >
            <Text style={styles.whiteText}>🔊 Cook With Me (Sarvam Voice)</Text>
          </TouchableOpacity>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.canvas },
  container: { padding: 16, gap: 12, paddingBottom: 30 },
  card: { backgroundColor: COLORS.surface, borderRadius: 22, borderWidth: 1, borderColor: COLORS.border, padding: 16, gap: 10 },
  pineCard: { backgroundColor: COLORS.pine, borderRadius: 22, padding: 16, gap: 8 },
  title: { fontSize: 14, fontWeight: "800", color: COLORS.pine },
  bold: { fontSize: 12, fontWeight: "800", color: COLORS.text },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 8, alignItems: "center" },
  rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  input: { flex: 1, minWidth: 160, backgroundColor: COLORS.canvas, borderWidth: 1, borderColor: COLORS.border, borderRadius: 14, padding: 11, fontSize: 13 },
  searchBtn: { backgroundColor: COLORS.saffron, paddingHorizontal: 16, paddingVertical: 11, borderRadius: 14, alignItems: "center" },
  oauthBtn: { backgroundColor: COLORS.indigo, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 10 },
  claimBtn: { backgroundColor: COLORS.emerald, paddingVertical: 12, borderRadius: 14, alignItems: "center" },
  chipBtn: { backgroundColor: COLORS.canvas, borderWidth: 1, borderColor: COLORS.border, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10 },
  chipText: { fontSize: 11, fontWeight: "700", color: COLORS.text },
  whiteText: { color: "#fff", fontSize: 12, fontWeight: "800" },
  badge: { fontSize: 10, fontWeight: "800", color: COLORS.emerald },
  dish: { fontSize: 16, fontWeight: "800", color: COLORS.text },
  muted: { fontSize: 12, color: COLORS.muted },
  amberBadge: { fontSize: 10, fontWeight: "800", color: "#FBBF24" },
  pineTitle: { fontSize: 17, fontWeight: "800", color: "#fff" },
  pineSub: { fontSize: 12, color: "#6EE7B7", fontWeight: "700" },
  stepText: { fontSize: 12, color: "#ECFDF5", lineHeight: 18 },
});
