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

/** Idempotency id ([A-Za-z0-9-], <= 64 chars) sent as client_request_id; reused for every retry of one entry. */
export function newOfflineRequestId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

let flushing = false;

export async function enqueueOfflineExpense(
  text: string,
  source_modality: "voice" | "sms" | "manual" = "manual",
  id: string = newOfflineRequestId()
): Promise<OfflineQueuedExpense[]> {
  const current = await listOfflineQueue();
  if (current.some((q) => q.id === id)) return current;
  const next: OfflineQueuedExpense[] = [
    ...current,
    {
      id,
      text,
      source_modality,
      queued_at: new Date().toISOString(),
    },
  ];
  await AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(next));
  return next;
}

export async function flushOfflineQueue(): Promise<{ synced: number; remaining: number }> {
  if (flushing) {
    // A flush is already running; never run two at once (they would replay the same items).
    return { synced: 0, remaining: (await listOfflineQueue()).length };
  }
  flushing = true;
  try {
    const current = await listOfflineQueue();
    if (current.length === 0) return { synced: 0, remaining: 0 };

    const failed: OfflineQueuedExpense[] = [];
    const processed = new Set<string>();
    let synced = 0;

    for (const item of current) {
      processed.add(item.id);
      try {
        // Same id on every retry: the server skips entries it already saved.
        await mobileApi.parseText(item.text, item.source_modality, true, item.id);
        synced += 1;
      } catch {
        failed.push(item);
      }
    }

    // Re-read so items enqueued while this flush ran are kept, not overwritten.
    const latest = await listOfflineQueue();
    const next = [...failed, ...latest.filter((q) => !processed.has(q.id))];
    await AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(next));
    return { synced, remaining: next.length };
  } finally {
    flushing = false;
  }
}
