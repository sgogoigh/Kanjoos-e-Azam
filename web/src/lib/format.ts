/** Money, time and date formatting for the ledger. Indian grouping: ₹1,23,456. */
const INR = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });

export function formatINR(amount: number): string {
  const n = Number.isFinite(amount) ? amount : 0;
  return `${n < 0 ? "-" : ""}₹${INR.format(Math.round(Math.abs(n)))}`;
}

export function timeOf(iso: string): string {
  try {
    return new Intl.DateTimeFormat("en-IN", { hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(iso));
  } catch {
    return "";
  }
}

/** Local calendar day (YYYY-MM-DD) of an ISO timestamp, in the viewer's time zone. */
export function dayKey(iso: string | Date): string {
  const d = typeof iso === "string" ? new Date(iso) : iso;
  if (Number.isNaN(d.getTime())) return "";
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/** "Friday, 17 January" in the user's language where the browser supports it. */
export function dateHeading(d: Date, lang = "en-IN"): string {
  try {
    return new Intl.DateTimeFormat(lang, { weekday: "long", day: "numeric", month: "long" }).format(d);
  } catch {
    return new Intl.DateTimeFormat("en-IN", { weekday: "long", day: "numeric", month: "long" }).format(d);
  }
}

export function monthName(d: Date, lang = "en-IN"): string {
  try {
    return new Intl.DateTimeFormat(lang, { month: "long" }).format(d);
  } catch {
    return new Intl.DateTimeFormat("en-IN", { month: "long" }).format(d);
  }
}

export function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

export const TIER_LABEL: Record<string, string> = { need: "Need", want: "Want", impulse: "Impulse", fee: "Fees" };
