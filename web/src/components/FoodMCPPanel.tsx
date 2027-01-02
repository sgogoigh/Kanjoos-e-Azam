"use client";

import { useState } from "react";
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
    setClaimedMsg(`Added ${formatINR(res.claimed_inr)} to ${res.goal_jar.title}. You earned 30 XP.`);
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
      <div>
        <h3 className="section-title">{t("nav_food", "Dining & Recipes")}</h3>
        <p className="text-caption text-ink-2">
          Compare the full delivered price across restaurants in {user.city}, or cook a 15-minute version at home.
        </p>
      </div>

      <section className="space-y-3">
        <div className="flex flex-wrap items-end gap-3">
          <label className="field-label min-w-[200px] flex-1">
            {t("food_title")}
            <input
              value={craving}
              onChange={(e) => setCraving(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && runSearch()}
              placeholder="For example, chicken biryani or momos"
              className="input"
            />
          </label>
          <label className="field-label">
            Minimum rating
            <select value={minRating} onChange={(e) => setMinRating(Number(e.target.value))} className="select">
              <option value={4.0}>4.0 rating</option>
              <option value={4.1}>4.1 rating</option>
              <option value={4.3}>4.3 rating</option>
            </select>
          </label>
          <button type="button" onClick={() => runSearch()} disabled={loading} className="btn-primary">
            {loading ? "Searching" : t("food_find_swap")}
          </button>
        </div>
        <div className="seg" role="group" aria-label={t("food_title")}>
          {CRAVINGS.map((c) => (
            <button
              type="button"
              key={c}
              onClick={() => {
                setCraving(c);
                runSearch(c);
              }}
              aria-pressed={craving === c}
              className="min-h-11"
            >
              {c}
            </button>
          ))}
        </div>
      </section>

      {claimedMsg && (
        <p role="status" className="notice">
          {claimedMsg}
        </p>
      )}

      {loading && !result && (
        <p role="status" className="empty-inline">
          Comparing prices.
        </p>
      )}

      {!loading && !result && <p className="empty-inline">Pick a dish above to compare delivery with cooking it at home.</p>}

      {result && (
        <div className="space-y-5">
          <section className="sheet">
            <div className="sheet-head">
              <h3>Delivery</h3>
              {swapSave > 0 && <span className="saved num">Saves {formatINR(swapSave)}</span>}
            </div>

            {bestDeal ? (
              <>
                <table className="ledger">
                  <caption className="sr-only">Delivery options compared, with the full delivered price</caption>
                  <thead>
                    <tr>
                      <th scope="col">Option</th>
                      <th scope="col" className="amt">
                        Total
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>
                        <span className="what">
                          {String(bestDeal.dish)}, {String(bestDeal.restaurant)}
                        </span>
                        <span className="note">
                          <span className="capitalize">{String(bestDeal.platform)}</span>, {String(bestDeal.eta_mins)} min,{" "}
                          {String(bestDeal.rating)} rating
                        </span>
                      </td>
                      <td className="amt">{formatINR(Number(bestDeal.landed_cost_inr))}</td>
                    </tr>
                    {expensiveDeal && (
                      <tr>
                        <td>
                          <span className="what">{String(expensiveDeal.restaurant)}</span>
                          <span className="note">
                            Includes {formatINR(Number(expensiveDeal.convenience_tax))} in delivery and platform fees
                          </span>
                        </td>
                        <td className="amt">{formatINR(Number(expensiveDeal.landed_cost_inr))}</td>
                      </tr>
                    )}
                  </tbody>
                </table>

                <div className="sheet-body space-y-3">
                  <dl className="dl">
                    <dt>Dish price</dt>
                    <dd>{formatINR(Number(bestDeal.base_price))}</dd>
                    <dt>Delivery, packaging, platform fee and GST</dt>
                    <dd>+{formatINR(Number(bestDeal.convenience_tax))}</dd>
                    {Number(bestDeal.coupon_discount) > 0 && (
                      <>
                        <dt>Coupon discount</dt>
                        <dd className="saved">−{formatINR(Number(bestDeal.coupon_discount))}</dd>
                      </>
                    )}
                  </dl>

                  {swapSave > 0 && (
                    <button type="button" onClick={() => claim(swapSave, `Swapped to ${bestDeal.restaurant}`)} className="linkbtn min-h-11">
                      Save {formatINR(swapSave)} with this
                    </button>
                  )}
                </div>
              </>
            ) : (
              <p className="empty-inline">No restaurant met your rating or diet filter. Try the home recipe.</p>
            )}
          </section>

          {recipe && (
            <section className="sheet">
              <div className="sheet-head">
                <h3>
                  {t("food_cook_instead")}, {recipe.prep_mins + recipe.cook_mins} min
                </h3>
                <span className="saved num">Saves {formatINR(recipe.savings_vs_delivery_inr)}</span>
              </div>

              <div className="sheet-body space-y-4">
                <div>
                  <h4 className="text-body font-medium">{recipe.title}</h4>
                  <p className="text-caption text-ink-2">
                    Costs <span className="num">{formatINR(recipe.estimated_home_cost_inr)}</span> at home. {recipe.difficulty}.
                  </p>
                </div>

                <div>
                  <p className="label">Ingredients</p>
                  <ul className="list-disc pl-5 text-caption text-ink-1">
                    {recipe.ingredients.map((ing, i) => (
                      <li key={i}>{ing}</li>
                    ))}
                  </ul>
                </div>

                <div>
                  <p className="label">Steps</p>
                  <ol className="list-decimal space-y-1 pl-5 text-caption text-ink-1">
                    {recipe.steps.map((st, i) => (
                      <li key={i}>{st}</li>
                    ))}
                  </ol>
                </div>

                <div className="flex flex-wrap items-center gap-4">
                  <button type="button" onClick={() => speakRecipeSteps(recipe)} disabled={speakingRecipe} className="quiet">
                    {speakingRecipe ? "Reading aloud" : t("food_cook_voice")}
                  </button>
                  <button
                    type="button"
                    onClick={() => claim(recipe.savings_vs_delivery_inr, `Cooked ${recipe.title} instead of ordering`)}
                    className="linkbtn min-h-11"
                  >
                    Save {formatINR(recipe.savings_vs_delivery_inr)} by cooking this
                  </button>
                </div>
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
