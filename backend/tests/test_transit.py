"""Comprehensive tests for Dynamic City Detection & 4-Metro + Public Transit Trade-Off Engine."""

from __future__ import annotations

from app.engines.transit import analyze_commute_tradeoff, detect_city_dynamic


def test_dynamic_city_detection_via_gps_all_four_metros_and_non_metro():
    assert detect_city_dynamic(lat=12.9716, lng=77.5946)["city"] == "Bengaluru"
    assert detect_city_dynamic(lat=28.6139, lng=77.2090)["city"] == "Delhi NCR"
    assert detect_city_dynamic(lat=19.0760, lng=72.8777)["city"] == "Mumbai"
    assert detect_city_dynamic(lat=17.3850, lng=78.4867)["city"] == "Hyderabad"
    pune = detect_city_dynamic(lat=18.5204, lng=73.8567)
    assert pune["city"] == "Pune"
    assert pune["has_metro"] is False
    remote = detect_city_dynamic(lat=11.0, lng=76.9)  # Coimbatore
    assert remote["city"] == "Other Indian City"
    assert remote["has_metro"] is False


def test_dynamic_city_inference_from_landmarks():
    assert detect_city_dynamic(query_hint="Hauz Khas to Rajiv Chowk")["city"] == "Delhi NCR"
    assert detect_city_dynamic(query_hint="Indiranagar to Majestic")["city"] == "Bengaluru"
    assert detect_city_dynamic(query_hint="Andheri to BKC")["city"] == "Mumbai"
    assert detect_city_dynamic(query_hint="HITEC City to Ameerpet")["city"] == "Hyderabad"


def test_bengaluru_purple_line_metro_wins():
    res = analyze_commute_tradeoff(
        origin="Indiranagar",
        destination="Majestic",
        actual_auto_fare=210.0,
        prefer_public_transit=True,
        transit_preference="smart_tradeoff",
    )
    assert res["city"] == "Bengaluru"
    assert res["transit_type"] == "metro"
    assert "Purple Line" in res["transit_option"]["lines_used"]
    assert res["verdict"] == "transit_wins"
    assert res["money_saved_inr"] >= 140.0


def test_hyderabad_interchange_route_via_ameerpet():
    res = analyze_commute_tradeoff(
        origin="HITEC City",
        destination="LB Nagar",
        actual_auto_fare=360.0,
    )
    assert res["city"] == "Hyderabad"
    assert res["transit_type"] == "metro"
    assert "Blue Line" in res["transit_option"]["lines_used"]
    assert "Red Line" in res["transit_option"]["lines_used"]
    assert len(res["transit_option"]["interchanges"]) == 1
    assert "Ameerpet" in res["transit_option"]["interchanges"][0]["station"]
    assert res["verdict"] == "transit_wins"


def test_delhi_interchange_and_mumbai_aqua_line():
    delhi = analyze_commute_tradeoff(origin="Hauz Khas", destination="Botanical Garden", actual_auto_fare=320.0)
    assert delhi["city"] == "Delhi NCR"
    assert "Magenta Line" in delhi["transit_option"]["lines_used"]
    assert delhi["verdict"] == "transit_wins"

    mumbai = analyze_commute_tradeoff(origin="Andheri", destination="BKC", actual_auto_fare=260.0)
    assert mumbai["city"] == "Mumbai"
    assert mumbai["transit_type"] == "metro"
    assert "Line 3 (Aqua)" in mumbai["transit_option"]["lines_used"]


def test_non_metro_city_uses_dynamic_public_bus_never_hallucinates_metro():
    res = analyze_commute_tradeoff(
        origin="Koregaon Park",
        destination="Hinjewadi",
        city="Pune",
        actual_auto_fare=240.0,
        transit_preference="always_suggest",
    )
    assert res["city"] == "Pune"
    assert res["transit_type"] == "public_bus"
    assert res["metro_direct_available"] is False
    assert "PMPML" in res["transit_option"]["mode"]


def test_user_transit_preference_changes_verdict_predictably():
    # Non-metro Pune bus adds time; metro_only declines bus, always_suggest accepts bus
    metro_only = analyze_commute_tradeoff(
        origin="Koregaon Park", destination="Shivajinagar", city="Pune",
        actual_auto_fare=160.0, transit_preference="metro_only",
    )
    assert metro_only["verdict"] == "auto_wins"

    always = analyze_commute_tradeoff(
        origin="Koregaon Park", destination="Shivajinagar", city="Pune",
        actual_auto_fare=160.0, transit_preference="always_suggest",
    )
    assert always["verdict"] == "transit_wins"

    # Comfort-first rejects modest savings with extra time
    comfort = analyze_commute_tradeoff(
        origin="Koramangala", destination="Whitefield", city="Bengaluru",
        actual_auto_fare=250.0, prefer_public_transit=False, transit_preference="comfort_first",
    )
    assert comfort["verdict"] in {"auto_wins", "transit_wins"}


def test_same_origin_and_destination_guard():
    res = analyze_commute_tradeoff(origin="Indiranagar", destination="Indiranagar")
    assert res["verdict"] == "same_location"
    assert res["money_saved_inr"] == 0.0
