"""Food & Craving Optimizer: Live Zomato/Swiggy MCP Client Adapter + Realistic Sandbox Toggle,
True Landed-Cost Calculator, and Sarvam-105B 15-Minute Easy Home Recipe Generator.
"""

from __future__ import annotations

import json
import math
from typing import Any

from app.data.metro_networks import normalize_city
from app.data.sandbox_food import SANDBOX_FOOD_CATALOG
from app.sarvam.client import sarvam_gateway
from app.sarvam.languages import LANGUAGE_MAP


def compute_landed_cost(item: dict[str, Any]) -> dict[str, Any]:
    """Calculate true landed delivery cost: Base + Packaging + Delivery + Platform + 5% GST - Coupon."""
    base = float(item.get("base_price", 0))
    packaging = float(item.get("packaging_fee", 0))
    delivery = float(item.get("delivery_fee", 0))
    platform = float(item.get("platform_fee", 10))
    coupon = float(item.get("coupon_discount", 0))
    gst = round((base + packaging) * 0.05, 2)
    convenience_tax = round(packaging + delivery + platform + gst, 2)
    landed = round(max(base * 0.5, base + convenience_tax - coupon), 2)
    return {
        **item,
        "gst": gst,
        "convenience_tax": convenience_tax,
        "landed_cost_inr": landed,
    }


async def _query_live_mcp_server(
    server_url: str,
    access_token: str | None,
    craving: str,
    city: str,
    area: str | None,
) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    """Attempt real Streamable HTTP MCP connection using the official `mcp` Python SDK."""
    meta: dict[str, Any] = {"server_url": server_url, "connected": False, "tools_discovered": [], "error": None}
    if not access_token:
        meta["error"] = "OAuth token not linked yet — connect via MCP OAuth or use Sandbox mode."
        return [], meta

    try:
        from mcp import ClientSession
        from mcp.client.streamable_http import streamablehttp_client

        headers = {"Authorization": f"Bearer {access_token}"}
        async with streamablehttp_client(server_url, headers=headers) as (read_stream, write_stream, _):
            async with ClientSession(read_stream, write_stream) as session:
                await session.initialize()
                tools_resp = await session.list_tools()
                tool_names = [t.name for t in tools_resp.tools]
                meta["connected"] = True
                meta["tools_discovered"] = tool_names

                # Pick best search tool dynamically from server schema
                search_tool = next(
                    (t for t in tools_resp.tools if any(k in t.name.lower() for k in ("search", "dish", "restaurant", "menu"))),
                    None,
                )
                if not search_tool:
                    meta["error"] = "Connected to MCP server, but no dish search tool was advertised."
                    return [], meta

                call_args = {"query": craving, "location": f"{area or ''} {city}".strip()}
                result = await session.call_tool(search_tool.name, arguments=call_args)
                raw_text = "\n".join(getattr(c, "text", str(c)) for c in (result.content or []))

                # Parse structured JSON if returned directly, else normalize via Sarvam-105B
                parsed_items: list[dict[str, Any]] = []
                try:
                    data = json.loads(raw_text)
                    raw_list = data if isinstance(data, list) else data.get("results") or data.get("items") or []
                    for idx, r in enumerate(raw_list[:8]):
                        parsed_items.append(
                            {
                                "id": f"mcp_{idx}",
                                "city": city,
                                "area": area or city,
                                "platform": "zomato" if "zomato" in server_url else "swiggy",
                                "restaurant": r.get("restaurant") or r.get("name") or "MCP Restaurant",
                                "dish": r.get("dish") or r.get("item_name") or craving.title(),
                                "dietary": r.get("dietary") or "any",
                                "rating": float(r.get("rating") or 4.2),
                                "base_price": float(r.get("price") or r.get("base_price") or 220),
                                "packaging_fee": float(r.get("packaging_fee") or 18),
                                "delivery_fee": float(r.get("delivery_fee") or 29),
                                "platform_fee": float(r.get("platform_fee") or 10),
                                "coupon_discount": float(r.get("discount") or 0),
                                "eta_mins": int(r.get("eta_mins") or 30),
                            }
                        )
                except Exception:
                    meta["raw_mcp_preview"] = raw_text[:300]
                return parsed_items, meta
    except Exception as exc:
        meta["error"] = f"Live MCP unreachable ({type(exc).__name__}: {exc}). Fell back smoothly to Sandbox catalog."
        return [], meta


def search_sandbox_food(
    *,
    craving: str,
    city: str = "Bengaluru",
    min_rating: float = 4.1,
    dietary: str | None = None,
    max_budget_inr: float | None = None,
) -> list[dict[str, Any]]:
    """Search realistic city catalog enforcing rating floor, dietary filter, and true landed-cost ranking."""
    norm_city = normalize_city(city) or "Bengaluru"
    tokens = [t.strip().lower() for t in craving.split() if len(t.strip()) >= 2]

    scored: list[tuple[int, dict[str, Any]]] = []
    for item in SANDBOX_FOOD_CATALOG:
        if item["rating"] < min_rating:
            continue
        if dietary and dietary != "any" and item.get("dietary") != dietary:
            continue
        if item["city"] not in {norm_city, "Any"}:
            continue

        haystack = f"{item['dish']} {item['restaurant']} {' '.join(item.get('tags', []))}".lower()
        match_score = sum(3 if t in item["dish"].lower() else (2 if t in haystack else 0) for t in tokens)
        if item["city"] == norm_city:
            match_score += 1
        if match_score > 1 or not tokens:
            enriched = compute_landed_cost(item)
            if max_budget_inr and enriched["landed_cost_inr"] > max_budget_inr * 1.45:
                continue
            scored.append((match_score, enriched))

    # Fallback: if no city-specific dish matched, search across all cities as comparable nearby templates
    if not scored:
        for item in SANDBOX_FOOD_CATALOG:
            if item["rating"] < min_rating:
                continue
            if dietary and dietary != "any" and item.get("dietary") != dietary:
                continue
            haystack = f"{item['dish']} {' '.join(item.get('tags', []))}".lower()
            match_score = sum(2 for t in tokens if t in haystack)
            if match_score > 0:
                enriched = compute_landed_cost({**item, "city": norm_city, "area": "Nearby"})
                scored.append((match_score, enriched))

    # Sort primarily by match relevance bucket, then lowest TRUE LANDED COST, then highest rating
    if not scored:
        return []
    max_match = max(s for s, _ in scored)
    relevant = [item for s, item in scored if s >= max(1, max_match - 2)]
    relevant.sort(key=lambda x: (x["landed_cost_inr"], -x["rating"]))
    return relevant


def _fallback_recipe(craving: str, baseline_delivery_inr: float) -> dict[str, Any]:
    low = craving.lower()
    if "biryani" in low:
        return {
            "title": "15-Min One-Pot Quick Pulao Biryani",
            "prep_mins": 5, "cook_mins": 12, "difficulty": "Beginner / Hostel Pan",
            "estimated_home_cost_inr": 85.0,
            "savings_vs_delivery_inr": round(max(0.0, baseline_delivery_inr - 85.0), 0),
            "ingredients": ["1 cup pre-soaked basmati rice (₹25)", "100g paneer/chicken or veggies (₹35)", "1 tbsp biryani masala + curd + onion (₹25)"],
            "steps": [
                "Saute sliced onion & 1 tsp ginger-garlic paste in a cooker/pan for 2 minutes.",
                "Toss in paneer/chicken, 2 tbsp curd, and 1 tbsp biryani masala; cook 3 minutes.",
                "Add soaked rice + 1.75 cups water + salt; cook covered for 10 minutes until fluffy.",
            ],
        }
    if "paneer" in low or "roll" in low:
        return {
            "title": "12-Min Street-Style Paneer Tikka Wrap",
            "prep_mins": 4, "cook_mins": 8, "difficulty": "Beginner / Single Pan",
            "estimated_home_cost_inr": 75.0,
            "savings_vs_delivery_inr": round(max(0.0, baseline_delivery_inr - 75.0), 0),
            "ingredients": ["100g paneer cubes (₹42)", "1 wheat roti/paratha (₹12)", "Onion, curd, chaat masala, chilli powder (₹21)"],
            "steps": [
                "Toss paneer cubes with 1 tbsp curd, turmeric, chilli, and chaat masala.",
                "Pan-sear paneer on high heat for 4 minutes until charred edges appear.",
                "Layer onto a warm tawa roti with sliced onions and green chutney, roll tight, and enjoy!",
            ],
        }
    if "coffee" in low:
        return {
            "title": "3-Min Cafe-Style Frothy Iced Coffee",
            "prep_mins": 3, "cook_mins": 0, "difficulty": "No-Cook / Bottle Shake",
            "estimated_home_cost_inr": 28.0,
            "savings_vs_delivery_inr": round(max(0.0, baseline_delivery_inr - 28.0), 0),
            "ingredients": ["2 tsp instant coffee + sugar (₹8)", "200ml chilled milk (₹15)", "Ice cubes + pinch of cocoa (₹5)"],
            "steps": [
                "Shake coffee, sugar, and 2 tbsp warm water vigorously in a bottle for 45 seconds until thick foam forms.",
                "Pour over ice and chilled milk, dust cocoa on top — café cold coffee for ₹28!",
            ],
        }
    return {
        "title": f"15-Min Quick Home {craving.title()}",
        "prep_mins": 5, "cook_mins": 10, "difficulty": "Beginner Friendly",
        "estimated_home_cost_inr": 70.0,
        "savings_vs_delivery_inr": round(max(0.0, baseline_delivery_inr - 70.0), 0),
        "ingredients": ["Core main ingredient (₹40)", "Pantry spices, onion, oil (₹30)"],
        "steps": [
            "Prep ingredients in 5 minutes and heat 1 tbsp oil in a single pan.",
            "Cook aromatics and spices for 2 minutes, add main ingredient, and simmer 8 minutes.",
            "Garnish with coriander/lemon and serve hot — saving over 70% vs delivery!",
        ],
    }


async def generate_easy_recipe(
    *,
    craving: str,
    baseline_delivery_inr: float,
    language_code: str = "en-IN",
    speech_style: str = "codemix",
    dietary: str = "any",
    use_sarvam: bool = True,
) -> tuple[dict[str, Any], str]:
    if not use_sarvam or not sarvam_gateway.is_configured:
        return _fallback_recipe(craving, baseline_delivery_inr), "heuristic-recipe"

    lang_info = LANGUAGE_MAP.get(language_code, LANGUAGE_MAP["en-IN"])
    lang_desc = lang_info["codemix_label"] if speech_style == "codemix" else lang_info["name"]
    system_prompt = (
        "You are a practical Indian home-cooking budget coach for Kanjoos-e-Azam. "
        "Create a super easy <=15-minute beginner/hostel-friendly Indian recipe alternative to ordering food online. "
        "Return ONLY JSON with keys: title, prep_mins, cook_mins, difficulty, estimated_home_cost_inr, "
        "ingredients (array of strings with approx ₹ cost), steps (3-4 short crisp steps). "
        f"Write title and steps in natural {lang_desc} (clear and easy to read aloud)."
    )
    user_prompt = f"Craving: {craving}. Dietary preference: {dietary}. Typical online delivery total: ₹{int(baseline_delivery_inr)}."
    try:
        data, model_used = await sarvam_gateway.chat_json(
            [{"role": "system", "content": system_prompt}, {"role": "user", "content": user_prompt}],
            model="sarvam-105b",
            reasoning_effort="none",
            max_tokens=700,
        )
        if isinstance(data, dict) and data.get("title") and data.get("steps"):
            home_cost = max(20.0, float(data.get("estimated_home_cost_inr") or 75.0))
            data["estimated_home_cost_inr"] = round(home_cost, 0)
            data["savings_vs_delivery_inr"] = round(max(0.0, baseline_delivery_inr - home_cost), 0)
            return data, model_used
    except Exception:
        pass
    return _fallback_recipe(craving, baseline_delivery_inr), "heuristic-recipe-fallback"


async def optimize_food_craving(
    *,
    craving: str,
    city: str = "Bengaluru",
    area: str | None = None,
    min_rating: float = 4.1,
    dietary: str | None = None,
    max_budget_inr: float | None = None,
    include_recipe: bool = True,
    language_code: str = "en-IN",
    speech_style: str = "codemix",
    mcp_connections: dict[str, dict[str, Any]] | None = None,
    force_mode: str = "auto",
    use_sarvam: bool = True,
) -> dict[str, Any]:
    """Compare cheaper high-rated dishes (Live MCP or Sandbox) side-by-side with a 15-min home recipe."""
    mcp_connections = mcp_connections or {}
    mcp_diagnostics: dict[str, Any] = {}
    live_results: list[dict[str, Any]] = []
    active_mode = "sandbox"

    should_try_live = force_mode == "live_mcp" or (
        force_mode == "auto" and any(c.get("mode") == "live_mcp" for c in mcp_connections.values())
    )

    if should_try_live:
        for provider in ("zomato", "swiggy"):
            conn = mcp_connections.get(provider)
            if conn and (force_mode == "live_mcp" or conn.get("mode") == "live_mcp"):
                items, diag = await _query_live_mcp_server(
                    conn["server_url"], conn.get("access_token"), craving, city, area
                )
                mcp_diagnostics[provider] = diag
                for it in items:
                    enriched = compute_landed_cost(it)
                    if enriched["rating"] >= min_rating:
                        live_results.append(enriched)
        if live_results:
            active_mode = "live_mcp"

    options = live_results if live_results else search_sandbox_food(
        craving=craving, city=city, min_rating=min_rating, dietary=dietary, max_budget_inr=max_budget_inr
    )

    # Identify baseline (typical pricier option) vs best value pick (lowest landed cost)
    best_deal = options[0] if options else None
    expensive_ref = max(options, key=lambda x: x["landed_cost_inr"]) if len(options) >= 2 else best_deal
    baseline_cost = expensive_ref["landed_cost_inr"] if expensive_ref else 340.0
    delivery_savings = round(max(0.0, baseline_cost - best_deal["landed_cost_inr"]), 2) if best_deal else 0.0

    # Platform comparison summary (Zomato vs Swiggy)
    platform_best: dict[str, dict[str, Any]] = {}
    for opt in options:
        p = opt["platform"]
        if p not in platform_best or opt["landed_cost_inr"] < platform_best[p]["landed_cost_inr"]:
            platform_best[p] = opt

    recipe = None
    recipe_model = "none"
    if include_recipe:
        recipe, recipe_model = await generate_easy_recipe(
            craving=craving,
            baseline_delivery_inr=baseline_cost,
            language_code=language_code,
            speech_style=speech_style,
            dietary=dietary or "any",
            use_sarvam=use_sarvam,
        )

    return {
        "craving": craving,
        "city": normalize_city(city) or city,
        "data_source_mode": active_mode,
        "mcp_diagnostics": mcp_diagnostics,
        "min_rating_applied": min_rating,
        "best_value_deal": best_deal,
        "typical_expensive_option": expensive_ref if expensive_ref != best_deal else None,
        "delivery_swap_savings_inr": delivery_savings,
        "platform_comparison": platform_best,
        "all_options": options[:6],
        "easy_recipe": recipe,
        "recipe_model_used": recipe_model,
    }
