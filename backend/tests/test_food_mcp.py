"""Unit & edge-case tests for Zomato/Swiggy MCP Food Optimizer, Landed Cost, and Recipes."""

from __future__ import annotations

import pytest
from app.engines.food_mcp import compute_landed_cost, optimize_food_craving, search_sandbox_food


def test_landed_cost_catches_deceptive_low_base_high_fee_dish():
    deceptive = compute_landed_cost(
        {"base_price": 170, "packaging_fee": 35, "delivery_fee": 65, "platform_fee": 15, "coupon_discount": 0}
    )
    honest = compute_landed_cost(
        {"base_price": 200, "packaging_fee": 10, "delivery_fee": 15, "platform_fee": 10, "coupon_discount": 40}
    )
    assert deceptive["landed_cost_inr"] > honest["landed_cost_inr"]
    assert deceptive["convenience_tax"] > 100.0


def test_rating_floor_excludes_cheap_low_rated_biryani():
    results = search_sandbox_food(craving="Chicken Biryani", city="Bengaluru", min_rating=4.1)
    assert len(results) >= 2
    assert all(r["rating"] >= 4.1 for r in results)
    assert not any("Late Night Cheap Biryani" in r["restaurant"] for r in results)
    # Ordered by lowest true landed cost
    landed_costs = [r["landed_cost_inr"] for r in results]
    assert landed_costs == sorted(landed_costs)


def test_dietary_veg_filter_excludes_non_veg():
    results = search_sandbox_food(craving="Paneer", city="Bengaluru", dietary="veg")
    assert len(results) >= 2
    assert all(r["dietary"] == "veg" for r in results)


@pytest.mark.asyncio
async def test_live_mcp_without_oauth_token_falls_back_gracefully_to_sandbox():
    res = await optimize_food_craving(
        craving="Chicken Biryani",
        city="Bengaluru",
        mcp_connections={"zomato": {"mode": "live_mcp", "server_url": "https://mcp-server.zomato.com/mcp", "access_token": None}},
        force_mode="live_mcp",
        include_recipe=True,
        use_sarvam=False,
    )
    assert res["data_source_mode"] == "sandbox"
    assert "zomato" in res["mcp_diagnostics"]
    assert res["mcp_diagnostics"]["zomato"]["connected"] is False
    assert res["best_value_deal"] is not None
    assert res["delivery_swap_savings_inr"] > 0
    assert res["easy_recipe"] is not None
    assert res["easy_recipe"]["savings_vs_delivery_inr"] > 0
    # Cross-platform comparison present
    assert "zomato" in res["platform_comparison"] and "swiggy" in res["platform_comparison"]
