/** The four destinations, the tools inside Tools, and how notification targets map onto them. */
export type TabId = "ledger" | "buckets" | "tools" | "settings";

export const TOOL_IDS = [
  "cooloff",
  "reminders",
  "splitwise",
  "subs",
  "statement",
  "chillar",
  "clone",
  "vault",
  "bots",
  "food",
  "commute",
  "coach",
] as const;

export type ToolId = (typeof TOOL_IDS)[number];

export interface Route {
  tab: TabId;
  tool: ToolId | null;
}

/** Targets stored in notifications scheduled before the four-tab layout. */
const OLD_TARGETS: Record<string, Route> = {
  home: { tab: "ledger", tool: null },
  coach: { tab: "tools", tool: "coach" },
  toolkit: { tab: "tools", tool: "cooloff" },
  food: { tab: "tools", tool: "food" },
  commute: { tab: "tools", tool: "commute" },
};

/** Route for a notification payload (old or new ids). Returns null for anything unknown. */
export function routeForTarget(targetTab: unknown, tool?: unknown): Route | null {
  if (typeof targetTab !== "string") return null;
  if (Object.prototype.hasOwnProperty.call(OLD_TARGETS, targetTab)) return OLD_TARGETS[targetTab];
  if (targetTab === "ledger" || targetTab === "buckets" || targetTab === "settings") {
    return { tab: targetTab, tool: null };
  }
  if (targetTab === "tools") {
    return { tab: "tools", tool: TOOL_IDS.find((id) => id === tool) ?? null };
  }
  return null;
}
