"use client";

import { useEffect, useState } from "react";
import { ChefHat, ExternalLink, Plug, Search, Sparkles, Star, Volume2 } from "lucide-react";
import { api, API_BASE } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { formatINR, playBase64Audio, playStreamingTTS } from "@/lib/platform";
import type { MCPConnectionInfo, UserProfile } from "@/types/api";

interface Props {
  user: UserProfile;
  onClaimed: () => void;
}

const CRAVINGS = ["Chicken Biryani", "Paneer Butter Masala", "Masala Dosa", "Paneer Tikka Roll", "Momos", "Pav Bhaji", "Cold Coffee"];

export default function FoodMCPPanel({ user, onClaimed }: Props) {
  const { t } = useI18n();
  const [craving, setCraving] = useState("Chicken Biryani");
  const [minRating, setMinRating] = useState(4.1);
  const [connections, setConnections] = useState<MCPConnectionInfo[]>([]);
  const [result, setResult] = useState<Record<string, unknown> | null>(null);
  const [loading, setLoading] = useState(false);
  const [speakingRecipe, setSpeakingRecipe] = useState(false);
  const [oauthNotice, setOauthNotice] = useState<string | null>(null);
  const [claimedMsg, setClaimedMsg] = useState<string | null>(null);

  useEffect(() => {
    api.listMCP().then((r) => setConnections(r.connections)).catch(() => {});
  }, []);

  async function runSearch(overrideCraving?: string) {
    const q = (overrideCraving ?? craving).trim();
    if (!q) return;
    setLoading(true);
    setClaimedMsg(null);
    try {
      const res = await api.optimizeFood({
        craving: q,
        city: user.city,
        min_rating: minRating,
        include_recipe: true,
      });
      setResult(res);
    } finally {
      setLoading(false);
    }
  }

  async function toggleProviderMode(conn: MCPConnectionInfo) {
    const nextMode = conn.mode === "sandbox" ? "live_mcp" : "sandbox";
    await api.updateMCP(conn.provider, nextMode);
    const refreshed = await api.listMCP();
    setConnections(refreshed.connections);
  }

  async function connectOAuth(provider: string) {
    const res = await api.startMCPOAuth(provider);
    setOauthNotice(`${provider.toUpperCase()} MCP OAuth URL ready (${res.callback_uri}). ${res.note}`);
    window.open(res.authorize_url, "_blank", "noopener,noreferrer");
  }

  async function speakRecipeSteps(recipe: { title: string; steps: string[] }) {
    setSpeakingRecipe(true);
    try {
      const script = `${recipe.title}. ` + recipe.steps.map((s, i) => `Step ${i + 1}: ${s}`).join(" ");
      try {
        await playStreamingTTS(API_BASE, script, user.preferred_language, user.persona);
      } catch {
        const audio = await api.tts(script, user.preferred_language, user.persona);
        await playBase64Audio(audio.audio_base64, audio.mime_type);
      }
    } finally {
      setSpeakingRecipe(false);
    }
  }

  async function claim(amount: number, reason: string) {
    if (amount <= 0) return;
    const res = await api.claimSavings(amount, reason);
    setClaimedMsg(`Added ${formatINR(res.claimed_inr)} to ${res.goal_jar.title}! (+30 Kanjoos XP)`);
    onClaimed();
  }

  const bestDeal = result?.best_value_deal as Record<string, unknown> | null | undefined;
  const expensiveDeal = result?.typical_expensive_option as Record<string, unknown> | null | undefined;
  const recipe = result?.easy_recipe as {
    title: string;
    prep_mins: number;
    cook_mins: number;
    difficulty: string;
    estimated_home_cost_inr: number;
    savings_vs_delivery_inr: number;
    ingredients: string[];
    steps: string[];
  } | null | undefined;

  return (
    <div className="space-y-5">
      {/* MCP Connection Control Strip */}
      <div className="rounded-3xl bg-white border border-[#EAE2D6] p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Plug className="w-4 h-4 text-[#3730A3]" />
            <h3 className="text-sm font-extrabold">Zomato & Swiggy MCP Adapters (Live OAuth + Toggleable Sandbox)</h3>
          </div>
          <span className="text-[11px] font-semibold text-[#6B655E]">City: {user.city}</span>
        </div>

        <div className="grid sm:grid-cols-3 gap-2.5">
          {connections.map((c) => (
            <div key={c.provider} className="rounded-2xl border border-[#EAE2D6] bg-[#FAF7F2] p-3 flex flex-col justify-between gap-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold uppercase tracking-wide">{c.provider} MCP</span>
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                    c.mode === "live_mcp" ? "bg-emerald-100 text-emerald-800" : "bg-indigo-100 text-indigo-800"
                  }`}
                >
                  {c.mode === "live_mcp" ? "Live MCP" : "Sandbox"}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => toggleProviderMode(c)}
                  className="flex-1 rounded-xl bg-white border border-[#EAE2D6] px-2.5 py-1.5 text-[11px] font-bold hover:border-[#3730A3] cursor-pointer"
                >
                  Switch to {c.mode === "sandbox" ? "Live MCP" : "Sandbox"}
                </button>
                <button
                  onClick={() => connectOAuth(c.provider)}
                  title="Connect live provider OAuth"
                  className="rounded-xl bg-[#3730A3] text-white px-2.5 py-1.5 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  OAuth <ExternalLink className="w-3 h-3" />
                </button>
              </div>
            </div>
          ))}
        </div>

        {oauthNotice && <p className="text-xs text-indigo-800 bg-indigo-50 border border-indigo-200 rounded-xl px-3 py-2">{oauthNotice}</p>}
      </div>

      {/* Craving Search Box */}
      <div className="rounded-3xl bg-white border border-[#EAE2D6] p-5 space-y-3">
        <h3 className="text-base font-extrabold">{t("food_title")}</h3>
        <div className="flex flex-wrap gap-2">
          <input
            value={craving}
            onChange={(e) => setCraving(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && runSearch()}
            placeholder="e.g. Chicken Biryani, Paneer Butter Masala, Momos, Cold Coffee"
            className="flex-1 min-w-[200px] rounded-2xl border border-[#EAE2D6] bg-[#FAF7F2] px-4 py-2.5 text-sm font-medium"
          />
          <select
            value={minRating}
            onChange={(e) => setMinRating(Number(e.target.value))}
            className="rounded-2xl border border-[#EAE2D6] bg-[#FAF7F2] px-3 py-2.5 text-xs font-bold"
          >
            <option value={4.0}>Min 4.0★</option>
            <option value={4.1}>Min 4.1★</option>
            <option value={4.3}>Min 4.3★</option>
          </select>
          <button
            onClick={() => runSearch()}
            disabled={loading}
            className="rounded-2xl bg-[#EA580C] hover:bg-[#C2410C] text-white px-5 py-2.5 text-sm font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Search className="w-4 h-4" /> {loading ? "..." : t("food_find_swap")}
          </button>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {CRAVINGS.map((c) => (
            <button
              key={c}
              onClick={() => {
                setCraving(c);
                runSearch(c);
              }}
              className="text-xs px-3 py-1 rounded-full bg-[#FAF7F2] hover:bg-orange-50 border border-[#EAE2D6] font-semibold cursor-pointer"
            >
              {c}
            </button>
          ))}
        </div>
      </div>

      {claimedMsg && (
        <div className="rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 px-4 py-3 text-sm font-bold">
          🎉 {claimedMsg}
        </div>
      )}

      {/* Results: Smartest Delivery Deal vs. 15-Min Easy Home Recipe */}
      {result && (
        <div className="grid md:grid-cols-2 gap-4">
          {/* Card 1: Best True Landed Cost Delivery Deal */}
          <div className="rounded-3xl bg-white border border-[#EAE2D6] p-5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold uppercase tracking-wider text-[#0F766E]">
                Smartest Delivery Swap ({String(result.data_source_mode)})
              </span>
              {Number(result.delivery_swap_savings_inr || 0) > 0 && (
                <span className="text-xs font-extrabold bg-emerald-100 text-emerald-800 px-2.5 py-0.5 rounded-full">
                  Save {formatINR(Number(result.delivery_swap_savings_inr))}
                </span>
              )}
            </div>

            {bestDeal ? (
              <>
                <div>
                  <div className="flex items-center gap-2">
                    <h4 className="text-lg font-extrabold">{String(bestDeal.dish)}</h4>
                    <span className="inline-flex items-center gap-0.5 text-xs font-bold bg-amber-100 text-amber-900 px-2 py-0.5 rounded-full">
                      <Star className="w-3 h-3 fill-amber-500 text-amber-500" /> {String(bestDeal.rating)}
                    </span>
                  </div>
                  <p className="text-xs text-[#6B655E]">
                    {String(bestDeal.restaurant)} · <span className="uppercase font-bold">{String(bestDeal.platform)}</span> · {String(bestDeal.eta_mins)} mins
                  </p>
                </div>

                <div className="rounded-2xl bg-[#FAF7F2] p-3.5 space-y-1 text-xs">
                  <div className="flex justify-between">
                    <span>Base Dish Price</span>
                    <span className="font-bold tabular-nums">{formatINR(Number(bestDeal.base_price))}</span>
                  </div>
                  <div className="flex justify-between text-[#6B655E]">
                    <span>Delivery + Packaging + Platform + GST</span>
                    <span className="tabular-nums">+{formatINR(Number(bestDeal.convenience_tax))}</span>
                  </div>
                  {Number(bestDeal.coupon_discount) > 0 && (
                    <div className="flex justify-between text-emerald-700 font-semibold">
                      <span>Coupon Discount</span>
                      <span className="tabular-nums">-{formatINR(Number(bestDeal.coupon_discount))}</span>
                    </div>
                  )}
                  <div className="flex justify-between pt-1.5 border-t border-[#EAE2D6] text-sm font-extrabold text-[#122620]">
                    <span>True Landed Total</span>
                    <span className="tabular-nums">{formatINR(Number(bestDeal.landed_cost_inr))}</span>
                  </div>
                </div>

                {expensiveDeal && (
                  <p className="text-xs text-[#6B655E]">
                    Compared vs. {String(expensiveDeal.restaurant)} ({formatINR(Number(expensiveDeal.landed_cost_inr))} landed incl.{" "}
                    {formatINR(Number(expensiveDeal.convenience_tax))} hidden fees).
                  </p>
                )}

                {Number(result.delivery_swap_savings_inr || 0) > 0 && (
                  <button
                    onClick={() => claim(Number(result.delivery_swap_savings_inr), `Swapped to ${bestDeal.restaurant}`)}
                    className="w-full rounded-2xl bg-[#0F766E] hover:bg-emerald-800 text-white py-2.5 text-xs font-extrabold cursor-pointer"
                  >
                    I Picked the Smarter Deal — Claim {formatINR(Number(result.delivery_swap_savings_inr))}!
                  </button>
                )}
              </>
            ) : (
              <p className="text-sm text-[#6B655E]">No restaurants met your rating/dietary filter — check the home recipe!</p>
            )}
          </div>

          {/* Card 2: 15-Min Easy Home Recipe */}
          {recipe && (
            <div className="rounded-3xl bg-[#122620] text-white p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-amber-300 text-xs font-extrabold uppercase tracking-wider">
                  <ChefHat className="w-4 h-4" /> Cook It Instead ({recipe.prep_mins + recipe.cook_mins} min)
                </div>
                <span className="text-xs font-extrabold bg-emerald-500/20 text-emerald-300 px-2.5 py-0.5 rounded-full">
                  Save {formatINR(recipe.savings_vs_delivery_inr)}
                </span>
              </div>

              <div>
                <h4 className="text-lg font-extrabold">{recipe.title}</h4>
                <p className="text-xs text-emerald-100/75">
                  Home cost: <strong className="text-white">{formatINR(recipe.estimated_home_cost_inr)}</strong> · {recipe.difficulty} ·{" "}
                  <span className="opacity-75">via {String(result.recipe_model_used)}</span>
                </p>
              </div>

              <div className="rounded-2xl bg-white/10 p-3 space-y-1.5">
                <p className="text-[11px] font-bold uppercase text-amber-300">Ingredients</p>
                <ul className="text-xs space-y-0.5 text-emerald-50">
                  {recipe.ingredients.map((ing, i) => (
                    <li key={i}>• {ing}</li>
                  ))}
                </ul>
              </div>

              <ol className="text-xs space-y-1.5 text-emerald-100 list-decimal pl-4">
                {recipe.steps.map((s, i) => (
                  <li key={i}>{s}</li>
                ))}
              </ol>

              <div className="flex gap-2 pt-1">
                <button
                  onClick={() => speakRecipeSteps(recipe)}
                  disabled={speakingRecipe}
                  className="flex-1 rounded-2xl bg-white/15 hover:bg-white/25 text-white py-2.5 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Volume2 className="w-4 h-4" /> {speakingRecipe ? "Speaking..." : "Cook With Me (Voice)"}
                </button>
                <button
                  onClick={() => claim(recipe.savings_vs_delivery_inr, `Cooked ${recipe.title} instead of ordering`)}
                  className="flex-1 rounded-2xl bg-[#EA580C] hover:bg-[#C2410C] text-white py-2.5 text-xs font-extrabold inline-flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" /> Claim {formatINR(recipe.savings_vs_delivery_inr)}
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
