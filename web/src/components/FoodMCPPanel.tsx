"use client";

import { useState } from "react";
import { ChefHat, Search, Sparkles, Star, Volume2 } from "lucide-react";
import { api, API_BASE } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { formatINR, playBase64Audio, playStreamingTTS } from "@/lib/platform";
import type { UserProfile } from "@/types/api";

interface Props {
  user: UserProfile;
  onClaimed: () => void;
}

const CRAVINGS = ["Chicken Biryani", "Paneer Butter Masala", "Masala Dosa", "Paneer Tikka Roll", "Momos", "Pav Bhaji", "Cold Coffee"];

export default function FoodMCPPanel({ user, onClaimed }: Props) {
  const { t } = useI18n();
  const [craving, setCraving] = useState("Chicken Biryani");
  const [minRating, setMinRating] = useState(4.1);
  const [result, setResult] = useState<Record<string, unknown> | null>(null);
  const [loading, setLoading] = useState(false);
  const [speakingRecipe, setSpeakingRecipe] = useState(false);
  const [claimedMsg, setClaimedMsg] = useState<string | null>(null);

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

  const swapSave = Number(result?.delivery_swap_savings_inr || 0);

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0 max-w-2xl">
          <p className="ledger-kicker">Everyday savings · landed-cost swaps &amp; 15-min recipes</p>
          <h2 className="font-editorial font-light text-[30px] sm:text-[36px] leading-tight tracking-[-0.02em] mt-1.5">{t("nav_food", "Dining & Recipes")}</h2>
          <p className="text-[13.5px] text-ink-2 mt-1">
            Compare true landed cost across restaurants (4.1★+ floor) or cook an easy 15-minute version with live voice guidance.
          </p>
        </div>
        <span className="pill font-mono-num text-xs">CITY · {user.city.toUpperCase()}</span>
      </header>

      {/* Craving search */}
      <section className="ledger-sheet px-[22px] py-5 space-y-3.5">
        <h3 className="font-editorial text-xl">{t("food_title")}</h3>
        <div className="flex flex-wrap gap-2">
          <input
            value={craving}
            onChange={(e) => setCraving(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && runSearch()}
            placeholder="e.g. Chicken Biryani, Paneer Butter Masala, Momos, Cold Coffee"
            aria-label={t("food_title")}
            className="flex-1 min-w-[200px] ledger-input px-4 py-2.5 text-sm"
          />
          <select
            value={minRating}
            onChange={(e) => setMinRating(Number(e.target.value))}
            aria-label="Minimum rating"
            className="ledger-input px-3 py-2.5 text-[13px] font-mono-num"
          >
            <option value={4.0}>Min 4.0★</option>
            <option value={4.1}>Min 4.1★</option>
            <option value={4.3}>Min 4.3★</option>
          </select>
          <button onClick={() => runSearch()} disabled={loading} className="btn btn-voice h-[46px] rounded-xl px-5">
            <Search className="w-4 h-4" /> {loading ? "Searching…" : t("food_find_swap")}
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
              data-active={craving === c}
              className="chip"
            >
              {c}
            </button>
          ))}
        </div>
      </section>

      {claimedMsg && (
        <p role="status" className="notice notice-ok">
          🎉 {claimedMsg}
        </p>
      )}

      {loading && !result && (
        <div className="grid md:grid-cols-2 gap-4" aria-busy="true">
          <div className="skeleton h-72 rounded-[18px]" />
          <div className="skeleton h-72 rounded-[18px]" />
        </div>
      )}

      {!loading && !result && (
        <div className="empty-state">
          <span className="font-editorial text-lg text-ink-2">Bhook lagi hai?</span>
          Pick a craving above to compare the landed cost with a 15-minute home version.
        </div>
      )}

      {result && (
        <div className="grid md:grid-cols-2 gap-4">
          {/* Smartest delivery swap */}
          <article className="ledger-sheet px-[22px] py-5 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <span className="ledger-kicker">Smartest delivery swap · {String(result.data_source_mode)}</span>
              {swapSave > 0 && <span className="save-chip">save {formatINR(swapSave)}</span>}
            </div>

            {bestDeal ? (
              <>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h4 className="font-editorial text-[22px]">{String(bestDeal.dish)}</h4>
                    <span className="tag tag-want inline-flex items-center gap-1">
                      <Star className="w-3 h-3 fill-brass text-brass" /> {String(bestDeal.rating)}
                    </span>
                  </div>
                  <p className="text-[13px] text-ink-3">
                    {String(bestDeal.restaurant)} · <span className="uppercase">{String(bestDeal.platform)}</span> ·{" "}
                    <span className="font-mono-num">{String(bestDeal.eta_mins)} min</span>
                  </p>
                </div>

                <dl className="ledger-well p-3.5 space-y-1.5 text-[13px]">
                  <div className="flex justify-between">
                    <dt>Base dish price</dt>
                    <dd className="font-mono-num">{formatINR(Number(bestDeal.base_price))}</dd>
                  </div>
                  <div className="flex justify-between text-ink-3">
                    <dt>Delivery + packaging + platform + GST</dt>
                    <dd className="font-mono-num text-verm-ink">+{formatINR(Number(bestDeal.convenience_tax))}</dd>
                  </div>
                  {Number(bestDeal.coupon_discount) > 0 && (
                    <div className="flex justify-between text-jade-ink">
                      <dt>Coupon discount</dt>
                      <dd className="font-mono-num">−{formatINR(Number(bestDeal.coupon_discount))}</dd>
                    </div>
                  )}
                  <div className="flex justify-between pt-2 border-t border-line text-sm text-ink">
                    <dt className="font-medium">True landed total</dt>
                    <dd className="font-mono-num font-medium">{formatINR(Number(bestDeal.landed_cost_inr))}</dd>
                  </div>
                </dl>

                {expensiveDeal && (
                  <p className="text-[13px] text-ink-3">
                    Compared with {String(expensiveDeal.restaurant)} (<span className="font-mono-num">{formatINR(Number(expensiveDeal.landed_cost_inr))}</span> landed incl.{" "}
                    <span className="font-mono-num">{formatINR(Number(expensiveDeal.convenience_tax))}</span> hidden fees).
                  </p>
                )}

                {swapSave > 0 && (
                  <button onClick={() => claim(swapSave, `Swapped to ${bestDeal.restaurant}`)} className="btn btn-jade w-full h-11 rounded-xl">
                    I picked the smarter deal: claim <span className="font-mono-num">{formatINR(swapSave)}</span>
                  </button>
                )}
              </>
            ) : (
              <div className="empty-state">No restaurants met your rating or dietary filter. Try the home recipe.</div>
            )}
          </article>

          {/* Cook it instead (dusk panel) */}
          {recipe && (
            <article className="dusk-panel rounded-[18px] px-[22px] py-5 space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="hero-kicker inline-flex items-center gap-1.5">
                  <ChefHat className="w-4 h-4" /> {t("food_cook_instead")} · {recipe.prep_mins + recipe.cook_mins} min
                </span>
                <span className="rounded-full bg-jade/20 text-jade font-mono-num text-xs px-2.5 py-1">save {formatINR(recipe.savings_vs_delivery_inr)}</span>
              </div>

              <div>
                <h4 className="font-editorial text-[22px]">{recipe.title}</h4>
                <p className="text-[13px] text-hero-ink-2">
                  Home cost <b className="font-mono-num text-hero-ink">{formatINR(recipe.estimated_home_cost_inr)}</b> · {recipe.difficulty} ·{" "}
                  <span className="text-hero-ink-3">via {String(result.recipe_model_used)}</span>
                </p>
              </div>

              <div className="rounded-[14px] glass-soft p-3.5 space-y-1.5">
                <p className="hero-kicker">Ingredients</p>
                <ul className="text-[13px] space-y-0.5 text-hero-ink">
                  {recipe.ingredients.map((ing, i) => (
                    <li key={i}>• {ing}</li>
                  ))}
                </ul>
              </div>

              <ol className="text-[13px] space-y-1.5 text-hero-ink-2 list-decimal pl-4 marker:font-mono-num marker:text-hero-accent">
                {recipe.steps.map((st, i) => (
                  <li key={i}>{st}</li>
                ))}
              </ol>

              <div className="flex gap-2 pt-1">
                <button onClick={() => speakRecipeSteps(recipe)} disabled={speakingRecipe} className="btn flex-1 h-11 rounded-xl glass-soft text-hero-ink">
                  <Volume2 className="w-4 h-4" /> {speakingRecipe ? "Speaking…" : t("food_cook_voice")}
                </button>
                <button
                  onClick={() => claim(recipe.savings_vs_delivery_inr, `Cooked ${recipe.title} instead of ordering`)}
                  className="btn btn-cream flex-1 h-11 rounded-xl"
                >
                  <Sparkles className="w-4 h-4" /> Claim <span className="font-mono-num">{formatINR(recipe.savings_vs_delivery_inr)}</span>
                </button>
              </div>
            </article>
          )}
        </div>
      )}
    </div>
  );
}
