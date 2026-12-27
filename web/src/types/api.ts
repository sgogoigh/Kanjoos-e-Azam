export interface UserProfile {
  id: string;
  email: string;
  name: string;
  avatar_url?: string | null;
  preferred_language: string;
  speech_style: "codemix" | "native";
  persona: "strict_parent" | "witty_friend" | "calm_ca";
  city: string;
  detected_lat?: number | null;
  detected_lng?: number | null;
  prefer_public_transit: boolean;
  transit_preference: "always_suggest" | "smart_tradeoff" | "metro_only" | "comfort_first";
  max_extra_transit_mins: number;
  min_transit_savings_inr: number;
  monthly_income: number;
  fixed_bills_total: number;
  monthly_savings_target: number;
  time_value_per_hour: number;
  dietary_preference: "veg" | "non_veg" | "egg" | "any";
  streak_days: number;
  kanjoos_xp: number;
  kanjoos_rank: string;
  total_claimed_savings: number;
  onboarding_completed: boolean;
}

export interface LineItem {
  id?: string;
  item_name: string;
  quantity: number;
  price: number;
  item_tier: "need" | "want" | "impulse" | "fee";
}

export interface Expense {
  id: string;
  merchant: string;
  description: string;
  amount: number;
  user_share_amount: number;
  category: string;
  intent_tier: "need" | "want" | "impulse";
  impulse_score: number;
  prism_confidence: number;
  source_modality: string;
  convenience_fee_total: number;
  is_split: boolean;
  triage_status: string;
  occurred_at: string;
  line_items: LineItem[];
}

export interface Nudge {
  id: string;
  expense_id?: string | null;
  nudge_type: string;
  title: string;
  message: string;
  message_localized?: string | null;
  potential_savings_inr: number;
  status: string;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface GoalJar {
  id: string;
  title: string;
  icon: string;
  target_amount: number;
  current_saved: number;
  progress_pct: number;
  target_date?: string | null;
}

export interface BudgetSnapshot {
  as_of_date: string;
  days_in_month: number;
  days_remaining_inclusive: number;
  monthly_discretionary: number;
  spent_month_total: number;
  remaining_month_budget: number;
  daily_limit: number;
  spent_today: number;
  left_today: number;
  pct_used_today: number;
  status: "safe" | "caution" | "over" | "tight";
  projected_tomorrow_limit: number;
  convenience_tax_month: number;
  impulse_spend_month: number;
  tier_breakdown: Record<string, number>;
  category_breakdown: Record<string, number>;
  rank: {
    current_rank: string;
    next_rank: string | null;
    xp: number;
    xp_to_next: number;
    progress_pct: number;
  };
}

export interface DashboardSummary {
  budget: BudgetSnapshot;
  streak_days: number;
  total_claimed_savings: number;
  pending_udhaar_total: number;
  pending_triage_count: number;
  recent_expenses: Expense[];
  pending_nudges: Nudge[];
  goal_jars: GoalJar[];
  bulk_grocery_count: number;
}

export interface SarvamLanguage {
  code: string;
  name: string;
  native: string;
  tts: boolean;
  mayura: boolean;
  codemix_label: string;
  example_expense?: string;
}

export interface PersonaOption {
  id: "strict_parent" | "witty_friend" | "calm_ca";
  label: string;
  tagline: string;
  sample_en: string;
  sample_hi: string;
  samples?: Record<string, string>;
}

export interface UdhaarEntry {
  id: string;
  friend_name: string;
  amount_owed: number;
  status: "pending" | "settled";
  created_at: string;
}

export interface MCPConnectionInfo {
  provider: "zomato" | "swiggy" | "instamart";
  mode: "live_mcp" | "sandbox";
  server_url: string;
  oauth_connected: boolean;
  has_token: boolean;
}
