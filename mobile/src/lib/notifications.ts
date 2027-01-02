import { Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Notifications from "expo-notifications";

const PREFS_KEY = "kanjoos_daily_reminders_v1";

export interface DailyReminderState {
  enabled: boolean;
  morningEnabled: boolean; // 8:30 AM Spoken Briefing
  nightlyEnabled: boolean; // 9:30 PM Hisab-Kitab Triage
}

const DEFAULT_STATE: DailyReminderState = {
  enabled: false,
  morningEnabled: true,
  nightlyEnabled: true,
};

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

export async function getDailyReminderState(): Promise<DailyReminderState> {
  try {
    const raw = await AsyncStorage.getItem(PREFS_KEY);
    if (raw) return { ...DEFAULT_STATE, ...(JSON.parse(raw) as Partial<DailyReminderState>) };
  } catch {}
  return DEFAULT_STATE;
}

export async function scheduleDailyKanjoosReminders(
  opts: Partial<DailyReminderState> & { morningTitle?: string; nightlyTitle?: string } = {}
): Promise<DailyReminderState> {
  const prev = await getDailyReminderState();
  const next: DailyReminderState = {
    enabled: opts.enabled ?? true,
    morningEnabled: opts.morningEnabled ?? prev.morningEnabled,
    nightlyEnabled: opts.nightlyEnabled ?? prev.nightlyEnabled,
  };

  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync("kanjoos-daily", {
      name: "Kanjoos Daily Reminders",
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 200, 100, 200],
    });
  }

  await Notifications.cancelAllScheduledNotificationsAsync();

  if (next.enabled) {
    const perm = await Notifications.requestPermissionsAsync();
    if (!perm.granted) {
      throw new Error("Notification permission was not granted on this device.");
    }

    if (next.morningEnabled) {
      await Notifications.scheduleNotificationAsync({
        content: {
          title: opts.morningTitle || "🌅 8:30 AM Munim-ji Spoken Briefing",
          body: "Tap to hear your 15-second Daily Safe-to-Spend limit & smart saving targets!",
          data: { targetTab: "tools", tool: "coach", action: "morning_briefing" },
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DAILY,
          hour: 8,
          minute: 30,
        },
      });
    }

    if (next.nightlyEnabled) {
      await Notifications.scheduleNotificationAsync({
        content: {
          title: opts.nightlyTitle || "🧾 9:30 PM Nightly Hisab-Kitab Triage",
          body: "60-second check: mark today's spends Worth It vs Impulse & earn +10 XP!",
          data: { targetTab: "buckets", action: "nightly_triage" },
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DAILY,
          hour: 21,
          minute: 30,
        },
      });
    }
  }

  await AsyncStorage.setItem(PREFS_KEY, JSON.stringify(next));
  return next;
}

export async function triggerTestBriefingNotification(): Promise<void> {
  const perm = await Notifications.requestPermissionsAsync();
  if (!perm.granted) {
    throw new Error("Allow notifications to preview the daily reminder.");
  }
  await Notifications.scheduleNotificationAsync({
    content: {
      title: "🌅 Kanjoos-e-Azam Preview Alert",
      body: "8:30 AM Spoken Briefing & 9:30 PM Hisab-Kitab reminders are active on this device!",
      data: { targetTab: "tools", tool: "coach" },
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
      seconds: 2,
    },
  });
}

export async function scheduleCoolOffCheckinNotification(
  itemName: string,
  merchant: string,
  amountInr: number,
  unlockIso: string
): Promise<boolean> {
  try {
    const perm = await Notifications.requestPermissionsAsync();
    if (!perm.granted) return false;
    const unlockMs = Date.parse(unlockIso);
    const delaySec = Math.max(60, Math.round((unlockMs - Date.now()) / 1000));
    await Notifications.scheduleNotificationAsync({
      content: {
        title: `🧊 24h Cool-Off Ready: ${itemName}`,
        body: `Still want ${itemName} (₹${Math.round(amountInr)}) on ${merchant}? Skip it to drop ₹${Math.round(amountInr)} straight into your Goal Jar!`,
        data: { targetTab: "tools", tool: "cooloff", action: "cooloff_checkin" },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
        seconds: delaySec,
      },
    });
    return true;
  } catch {
    return false;
  }
}
