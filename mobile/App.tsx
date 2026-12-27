import React, { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, SafeAreaView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import * as Linking from "expo-linking";
import { initApiConfig, mobileApi, setToken } from "./src/lib/api";
import AuthOnboardingScreen from "./src/screens/AuthOnboardingScreen";
import BucketsScreen from "./src/screens/BucketsScreen";
import CoachScreen from "./src/screens/CoachScreen";
import DashboardScreen from "./src/screens/DashboardScreen";
import FoodMCPScreen from "./src/screens/FoodMCPScreen";
import TransitScreen from "./src/screens/TransitScreen";
import { COLORS } from "./src/theme/colors";
import type { DashboardSummary, Expense, UserProfile } from "./src/types/api";

type TabId = "home" | "buckets" | "food" | "commute" | "coach";

const TABS: Array<{ id: TabId; label: string; emoji: string }> = [
  { id: "home", label: "Home", emoji: "🏠" },
  { id: "buckets", label: "Buckets", emoji: "🗂️" },
  { id: "food", label: "Food", emoji: "🍛" },
  { id: "commute", label: "Metro", emoji: "🚇" },
  { id: "coach", label: "Coach", emoji: "🎙️" },
];

export default function App() {
  const [booting, setBooting] = useState(true);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [tab, setTab] = useState<TabId>("home");
  const [dashboard, setDashboard] = useState<DashboardSummary | null>(null);
  const [expenses, setExpenses] = useState<Expense[]>([]);

  const loadWorkspace = useCallback(async () => {
    const [dash, exps] = await Promise.all([mobileApi.getDashboard(), mobileApi.listExpenses()]);
    setDashboard(dash);
    setExpenses(exps);
  }, []);

  useEffect(() => {
    initApiConfig()
      .then(async ({ token }) => {
        if (!token) return;
        const me = await mobileApi.getMe();
        setUser(me);
        await loadWorkspace();
      })
      .catch(() => {
        setToken(null);
      })
      .finally(() => setBooting(false));

    // Handle Google OAuth deep-link callback: kanjoos://auth/callback?token=...
    const sub = Linking.addEventListener("url", async ({ url }) => {
      const match = url.match(/[?&]token=([^&]+)/);
      if (match) {
        await setToken(decodeURIComponent(match[1]));
        const me = await mobileApi.getMe();
        setUser(me);
        await loadWorkspace();
      }
    });
    return () => sub.remove();
  }, [loadWorkspace]);

  if (booting) {
    return (
      <SafeAreaView style={styles.center}>
        <StatusBar style="dark" />
        <ActivityIndicator size="large" color={COLORS.pine} />
        <Text style={styles.bootText}>Loading Kanjoos-e-Azam...</Text>
      </SafeAreaView>
    );
  }

  if (!user || !user.onboarding_completed || showOnboarding) {
    return (
      <SafeAreaView style={styles.root}>
        <StatusBar style="dark" />
        <AuthOnboardingScreen
          user={user}
          onAuthenticated={(u) => {
            setUser(u);
            loadWorkspace().catch(() => {});
          }}
          onComplete={async (u) => {
            setUser(u);
            setShowOnboarding(false);
            await loadWorkspace();
          }}
        />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.root}>
      <StatusBar style="dark" />
      <View style={styles.body}>
        {tab === "home" && (
          <DashboardScreen
            user={user}
            dashboard={dashboard}
            onRefresh={loadWorkspace}
            onOpenSettings={() => setShowOnboarding(true)}
          />
        )}
        {tab === "buckets" && <BucketsScreen expenses={expenses} onRefresh={loadWorkspace} />}
        {tab === "food" && <FoodMCPScreen user={user} onClaimed={loadWorkspace} />}
        {tab === "commute" && (
          <TransitScreen user={user} onUserUpdated={setUser} onClaimed={loadWorkspace} />
        )}
        {tab === "coach" && <CoachScreen user={user} />}
      </View>

      <View style={styles.tabBar}>
        {TABS.map((t) => {
          const active = tab === t.id;
          return (
            <TouchableOpacity key={t.id} onPress={() => setTab(t.id)} style={[styles.tabItem, active && styles.tabItemActive]}>
              <Text style={styles.tabEmoji}>{t.emoji}</Text>
              <Text style={[styles.tabLabel, active && styles.tabLabelActive]}>{t.label}</Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.canvas },
  center: { flex: 1, backgroundColor: COLORS.canvas, alignItems: "center", justifyContent: "center", gap: 10 },
  bootText: { fontWeight: "800", color: COLORS.pine, fontSize: 14 },
  body: { flex: 1 },
  tabBar: {
    flexDirection: "row",
    backgroundColor: COLORS.surface,
    borderTopWidth: 1,
    borderColor: COLORS.border,
    paddingVertical: 8,
    paddingHorizontal: 6,
  },
  tabItem: { flex: 1, alignItems: "center", paddingVertical: 4, borderRadius: 12 },
  tabItemActive: { backgroundColor: COLORS.canvas },
  tabEmoji: { fontSize: 18 },
  tabLabel: { fontSize: 10, fontWeight: "700", color: COLORS.muted, marginTop: 2 },
  tabLabelActive: { color: COLORS.saffron, fontWeight: "800" },
});
