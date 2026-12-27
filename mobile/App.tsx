import React, { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, SafeAreaView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import * as Linking from "expo-linking";
import * as Notifications from "expo-notifications";
import { initApiConfig, mobileApi, setToken } from "./src/lib/api";
import { I18nProvider, useI18n } from "./src/lib/i18n";
import { MobileThemeProvider, useMobileTheme } from "./src/lib/theme";
import AuthOnboardingScreen from "./src/screens/AuthOnboardingScreen";
import BucketsScreen from "./src/screens/BucketsScreen";
import CoachScreen from "./src/screens/CoachScreen";
import DashboardScreen from "./src/screens/DashboardScreen";
import FoodMCPScreen from "./src/screens/FoodMCPScreen";
import ToolsScreen from "./src/screens/ToolsScreen";
import TransitScreen from "./src/screens/TransitScreen";
import { COLORS } from "./src/theme/colors";
import type { DashboardSummary, Expense, UserProfile } from "./src/types/api";

type TabId = "home" | "buckets" | "food" | "commute" | "coach" | "toolkit";

export default function App() {
  const [user, setUser] = useState<UserProfile | null>(null);
  return (
    <MobileThemeProvider>
      <I18nProvider languageCode={user?.preferred_language || "en-IN"}>
        <KanjoosMobileRoot user={user} setUser={setUser} />
      </I18nProvider>
    </MobileThemeProvider>
  );
}

function KanjoosMobileRoot({
  user,
  setUser,
}: {
  user: UserProfile | null;
  setUser: (u: UserProfile | null) => void;
}) {
  const { t } = useI18n();
  const { mode, colors } = useMobileTheme();
  const [booting, setBooting] = useState(true);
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

    // Handle tap on 8:30 AM Morning Briefing or 9:30 PM Hisab-Kitab push notification
    const notifSub = Notifications.addNotificationResponseReceivedListener((response) => {
      const target = response.notification.request.content.data?.targetTab as TabId | undefined;
      if (target) setTab(target);
    });

    return () => {
      sub.remove();
      notifSub.remove();
    };
  }, [loadWorkspace, setUser]);

  if (booting) {
    return (
      <SafeAreaView style={styles.center}>
        <StatusBar style="dark" />
        <ActivityIndicator size="large" color={COLORS.pine} />
        <Text style={styles.bootText}>Loading {t("app_name")}...</Text>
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

  const TABS: Array<{ id: TabId; label: string; emoji: string }> = [
    { id: "home", label: t("nav_home", "Overview").split(" ")[0], emoji: "🏛️" },
    { id: "buckets", label: t("nav_buckets", "Ledger").split(" ")[0], emoji: "🧾" },
    { id: "toolkit", label: t("nav_goals", "Goals").split(" ")[0], emoji: "🎯" },
    { id: "food", label: t("nav_food", "Dining").split(" ")[0], emoji: "🍛" },
    { id: "commute", label: t("nav_commute", "Transit").split(" ")[0], emoji: "🚇" },
    { id: "coach", label: t("nav_coach", "Munim").split(" ")[0], emoji: "🎙️" },
  ];

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: colors.canvas }]}>
      <StatusBar style={mode === "dark" ? "light" : "dark"} />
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
        {tab === "toolkit" && <ToolsScreen user={user} onRefreshWorkspace={loadWorkspace} />}
      </View>

      <View style={[styles.tabBar, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        {TABS.map((item) => {
          const active = tab === item.id;
          return (
            <TouchableOpacity
              key={item.id}
              onPress={() => setTab(item.id)}
              style={[styles.tabItem, active && { backgroundColor: colors.canvas }]}
            >
              <Text style={styles.tabEmoji}>{item.emoji}</Text>
              <Text numberOfLines={1} style={[styles.tabLabel, { color: active ? colors.saffron : colors.muted }]}>
                {item.label}
              </Text>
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
    paddingHorizontal: 4,
  },
  tabItem: { flex: 1, alignItems: "center", paddingVertical: 4, borderRadius: 12 },
  tabItemActive: { backgroundColor: COLORS.canvas },
  tabEmoji: { fontSize: 16 },
  tabLabel: { fontSize: 9, fontWeight: "700", color: COLORS.muted, marginTop: 2 },
  tabLabelActive: { color: COLORS.saffron, fontWeight: "800" },
});
