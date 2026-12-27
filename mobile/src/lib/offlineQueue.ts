import AsyncStorage from "@react-native-async-storage/async-storage";
import { mobileApi } from "./api";

const QUEUE_KEY = "kanjoos_offline_expense_queue_v1";

export interface OfflineQueuedExpense {
  id: string;
  text: string;
  source_modality: "voice" | "sms" | "manual";
  queued_at: string;
}

export async function listOfflineQueue(): Promise<OfflineQueuedExpense[]> {
  try {
    const raw = await AsyncStorage.getItem(QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as OfflineQueuedExpense[]) : [];
  } catch {
    return [];
  }
}

export async function enqueueOfflineExpense(
  text: string,
  source_modality: "voice" | "sms" | "manual" = "manual"
): Promise<OfflineQueuedExpense[]> {
  const current = await listOfflineQueue();
  const next: OfflineQueuedExpense[] = [
    ...current,
    {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      text,
      source_modality,
      queued_at: new Date().toISOString(),
    },
  ];
  await AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(next));
  return next;
}

export async function flushOfflineQueue(): Promise<{ synced: number; remaining: number }> {
  const current = await listOfflineQueue();
  if (current.length === 0) return { synced: 0, remaining: 0 };

  const failed: OfflineQueuedExpense[] = [];
  let synced = 0;

  for (const item of current) {
    try {
      await mobileApi.parseText(item.text, item.source_modality, true);
      synced += 1;
    } catch {
      failed.push(item);
    }
  }

  await AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(failed));
  return { synced, remaining: failed.length };
}
