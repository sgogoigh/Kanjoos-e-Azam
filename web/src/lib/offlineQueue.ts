/**
 * Typed entries made while offline wait here and are sent when the connection returns.
 * Voice clips are not queued (they need the network to transcribe).
 */
export interface QueuedEntry {
  id: string;
  text: string;
  modality: "manual" | "sms";
  queuedAt: string;
}

const KEY = "kanjoos_offline_queue_v1";

export function listQueued(): QueuedEntry[] {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || "[]");
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

function save(list: QueuedEntry[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {}
}

export function enqueue(text: string, modality: "manual" | "sms"): QueuedEntry {
  const entry = { id: `q_${Date.now().toString(36)}`, text, modality, queuedAt: new Date().toISOString() };
  save([...listQueued(), entry]);
  return entry;
}

export function isOffline(): boolean {
  return typeof navigator !== "undefined" && navigator.onLine === false;
}

/** Send every queued entry; entries that fail stay queued. Returns how many were sent. */
export async function flushQueue(send: (e: QueuedEntry) => Promise<unknown>): Promise<number> {
  const pending = listQueued();
  let sent = 0;
  const left: QueuedEntry[] = [];
  for (const e of pending) {
    try {
      await send(e);
      sent++;
    } catch {
      left.push(e);
    }
  }
  save(left);
  return sent;
}
