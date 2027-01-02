import React, { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, BackHandler, Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { useFonts } from "expo-font";
import { StatusBar } from "expo-status-bar";
import * as Linking from "expo-linking";
import * as Notifications from "expo-notifications";
import { initApiConfig, mobileApi, setToken } from "./src/lib/api";
import { I18nProvider, useI18n } from "./src/lib/i18n";
import { Route, routeForTarget, TabId, ToolId } from "./src/lib/routes";
import { MobileThemeProvider, useMobileTheme } from "./src/lib/theme";
import AuthOnboardingScreen from "./src/screens/AuthOnboardingScreen";
import BucketsScreen from "./src/screens/BucketsScreen";
import CoachScreen from "./src/screens/CoachScreen";
import DashboardScreen from "./src/screens/DashboardScreen";
import FoodMCPScreen from "./src/screens/FoodMCPScreen";
import SettingsScreen from "./src/screens/SettingsScreen";
import ToolsListScreen, { useToolRows } from "./src/screens/ToolsListScreen";
import ToolsScreen from "./src/screens/ToolsScreen";
import TransitScreen from "./src/screens/TransitScreen";
import { FONT_FAMILY, mediumFor, SPACE, typeFor } from "./src/theme/tokens";
import type { DashboardSummary, Expense, UserProfile } from "./src/types/api";

const FONTS = {
  "BricolageGrotesque-Regular": require("./assets/fonts/BricolageGrotesque-Regular.ttf"),
  "BricolageGrotesque-Medium": require("./assets/fonts/BricolageGrotesque-Medium.ttf"),
  "NotoSans-Regular": require("./assets/fonts/NotoSans-Regular.ttf"),
  "NotoSans-Medium": require("./assets/fonts/NotoSans-Medium.ttf"),
  "NotoSansDevanagari-Regular": require("./assets/fonts/NotoSansDevanagari-Regular.ttf"),
  "NotoSansDevanagari-Medium": require("./assets/fonts/NotoSansDevanagari-Medium.ttf"),
};

export default function App() {
  const [user, setUser] = useState<UserProfile | null>(null);
  return (
    <SafeAreaProvider>
      <MobileThemeProvider>
        <I18nProvider languageCode={user?.preferred_language || "en-IN"}>
          <KanjoosMobileRoot user={user} setUser={setUser} />
        </I18nProvider>
      </MobileThemeProvider>
    </SafeAreaProvider>
  );
}

function KanjoosMobileRoot({
  user,
  setUser,
}: {
  user: UserProfile | null;
  setUser: (u: UserProfile | null) => void;
}) {
  const { t, languageCode } = useI18n();
  const { mode, tokens } = useMobileTheme();
  const toolRows = useToolRows();
  // System fonts until the bundled files are ready; loading state changes re-render every screen.
  const [fontsLoaded] = useFonts(FONTS);
  if (fontsLoaded) {
    Object.assign(FONT_FAMILY, {
      display: "BricolageGrotesque-Regular",
      displayMedium: "BricolageGrotesque-Medium",
      body: "NotoSans-Regular",
      bodyMedium: "NotoSans-Medium",
      devanagari: "NotoSansDevanagari-Regular",
      devanagariMedium: "NotoSansDevanagari-Medium",
    });
  }
  const [booting, setBooting] = useState(true);
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [route, setRoute] = useState<Route>({ tab: "ledger", tool: null });
  const [dashboard, setDashboard] = useState<DashboardSummary | null>(null);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const { tab, tool } = route;
  const type = typeFor(languageCode);
  const statusStyle = mode === "dark" ? "light" : "dark";

  const openTab = (next: TabId) => setRoute({ tab: next, tool: null });
  const openTool = (next: ToolId) => setRoute({ tab: "tools", tool: next });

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

    // Handle tap on the 8:30 AM briefing, 9:30 PM review or cool-off notification
    const notifSub = Notifications.addNotificationResponseReceivedListener((response) => {
      const data = response.notification.request.content.data;
      const target = routeForTarget(data?.targetTab, data?.tool);
      if (target) setRoute(target);
    });

    return () => {
      sub.remove();
      notifSub.remove();
    };
  }, [loadWorkspace, setUser]);

  // Android back button closes an open tool before it leaves the app.
  useEffect(() => {
    if (!tool) return;
    const back = BackHandler.addEventListener("hardwareBackPress", () => {
      setRoute({ tab: "tools", tool: null });
      return true;
    });
    return () => back.remove();
  }, [tool]);

  async function signOut() {
    await setToken(null);
    setUser(null);
    setDashboard(null);
    setExpenses([]);
    setRoute({ tab: "ledger", tool: null });
  }

  if (booting) {
    return (
      <SafeAreaView style={[styles.center, { backgroundColor: tokens.paper }]}>
        <StatusBar style={statusStyle} />
        <ActivityIndicator size="large" color={tokens.accent} />
        <Text style={[type.body, { color: tokens.ink2 }]}>Loading {t("app_name")}...</Text>
      </SafeAreaView>
    );
  }

  if (!user || !user.onboarding_completed || showOnboarding) {
    return (
      <SafeAreaView style={[styles.root, { backgroundColor: tokens.paper }]}>
        <StatusBar style={statusStyle} />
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

  const TABS: Array<{ id: TabId; label: string; icon: React.ComponentProps<typeof Feather>["name"] }> = [
    { id: "ledger", label: t("nav_ledger"), icon: "book-open" },
    { id: "buckets", label: t("nav_buckets_short"), icon: "layers" },
    { id: "tools", label: t("nav_tools"), icon: "tool" },
    { id: "settings", label: t("nav_settings"), icon: "settings" },
  ];

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: tokens.paper }]}>
      <StatusBar style={statusStyle} />
      <View style={styles.body}>
        {tab === "ledger" && (
          <DashboardScreen
            user={user}
            dashboard={dashboard}
            expenses={expenses}
            onRefresh={loadWorkspace}
          />
        )}
        {tab === "buckets" && <BucketsScreen expenses={expenses} onRefresh={loadWorkspace} />}
        {tab === "settings" && (
          <SettingsScreen
            user={user}
            onOpenPreferences={() => setShowOnboarding(true)}
            onRefreshWorkspace={loadWorkspace}
            onSignOut={signOut}
          />
        )}
        {tab === "tools" && !tool && <ToolsListScreen onOpen={openTool} />}
        {tab === "tools" && tool && (
          <>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Back to ${t("nav_tools")}`}
              onPress={() => openTab("tools")}
              style={[styles.backRow, { backgroundColor: tokens.sheet, borderColor: tokens.rule }]}
            >
              <Feather name="chevron-left" size={20} color={tokens.accent} />
              <Text numberOfLines={1} style={[type.body, styles.backText, { color: tokens.ink1 }]}>
                {toolRows.find((row) => row.id === tool)?.name}
              </Text>
            </Pressable>
            <View style={styles.body}>
              {tool === "food" ? (
                <FoodMCPScreen user={user} onClaimed={loadWorkspace} />
              ) : tool === "commute" ? (
                <TransitScreen user={user} onUserUpdated={setUser} onClaimed={loadWorkspace} />
              ) : tool === "coach" ? (
                <CoachScreen user={user} />
              ) : (
                <ToolsScreen key={tool} tool={tool} user={user} onRefreshWorkspace={loadWorkspace} />
              )}
            </View>
          </>
        )}
      </View>

      <View
        accessibilityRole="tablist"
        style={[styles.tabBar, { backgroundColor: tokens.sheet, borderColor: tokens.rule }]}
      >
        {TABS.map((item) => {
          const active = tab === item.id;
          const color = active ? tokens.accent : tokens.ink3;
          return (
            <Pressable
              key={item.id}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              onPress={() => openTab(item.id)}
              style={styles.tabItem}
            >
              <Feather name={item.icon} size={20} color={color} />
              <Text numberOfLines={1} style={[type.meta, active && mediumFor(languageCode), { color }]}>
                {item.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: SPACE[3] },
  body: { flex: 1 },
  backRow: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    gap: SPACE[2],
    paddingHorizontal: SPACE[3],
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  backText: { flex: 1 },
  tabBar: { flexDirection: "row", borderTopWidth: StyleSheet.hairlineWidth, paddingHorizontal: SPACE[1] },
  tabItem: { flex: 1, minHeight: 56, alignItems: "center", justifyContent: "center", gap: SPACE[1] },
});
