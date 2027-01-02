/**
 * Four destinations (docs/ANTI_SLOP_REDESIGN_PLAN.md section 5). Old tab ids from the 11-panel
 * layout redirect to their new home so stored state and deep links (#goals, ?tab=commute) survive.
 */
export type Destination = "ledger" | "buckets" | "tools" | "settings";
export type ToolId = "cooloff" | "splits" | "statements" | "subscriptions" | "dining" | "commute" | "coach";

export interface Route {
  dest: Destination;
  tool?: ToolId;
}

export const DESTINATIONS: Destination[] = ["ledger", "buckets", "tools", "settings"];
export const TOOL_IDS: ToolId[] = ["cooloff", "splits", "statements", "subscriptions", "dining", "commute", "coach"];

const LEGACY: Record<string, Route> = {
  overview: { dest: "ledger" },
  home: { dest: "ledger" },
  transactions: { dest: "buckets" },
  goals: { dest: "tools", tool: "cooloff" },
  toolkit: { dest: "tools", tool: "cooloff" },
  splits: { dest: "tools", tool: "splits" },
  statements: { dest: "tools", tool: "statements" },
  subscriptions: { dest: "tools", tool: "subscriptions" },
  dining: { dest: "tools", tool: "dining" },
  food: { dest: "tools", tool: "dining" },
  commute: { dest: "tools", tool: "commute" },
  coach: { dest: "tools", tool: "coach" },
  preferences: { dest: "settings" },
};

/** Resolve "ledger", "tools/commute", or any old tab id to a route. Unknown input goes to Ledger. */
export function resolveRoute(raw: string | null | undefined): Route {
  const id = (raw || "").replace(/^[#/?]+/, "").replace(/^tab=/, "").trim().toLowerCase();
  if (!id) return { dest: "ledger" };
  const [head, sub] = id.split("/");
  if ((DESTINATIONS as string[]).includes(head)) {
    const tool = (TOOL_IDS as string[]).includes(sub || "") ? (sub as ToolId) : undefined;
    return head === "tools" && tool ? { dest: "tools", tool } : { dest: head as Destination };
  }
  if ((TOOL_IDS as string[]).includes(head)) return { dest: "tools", tool: head as ToolId };
  return LEGACY[head] || { dest: "ledger" };
}

export function routeToHash(route: Route): string {
  return route.dest === "tools" && route.tool ? `#tools/${route.tool}` : `#${route.dest}`;
}
