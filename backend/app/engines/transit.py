"""Dynamic City Detection & 4-Metro + Public Transit Commute Trade-Off Analyzer.

Dynamically identifies the user's current city (GPS coordinates, explicit city, or
landmark inference), evaluates whether Metro or Public Transport is viable for the
queried origin->destination, runs Dijkstra shortest-path across bundled Bengaluru,
Delhi NCR, Mumbai, and Hyderabad metro networks, and computes personalized
time-vs-money trade-offs honoring the user's `transit_preference`.
"""

from __future__ import annotations

import heapq
import math
from typing import Any

from app.data.metro_networks import CITY_CENTERS, METRO_NETWORKS, haversine_km, normalize_city


def detect_city_dynamic(
    *,
    lat: float | None = None,
    lng: float | None = None,
    explicit_city: str | None = None,
    query_hint: str | None = None,
    fallback_city: str = "Bengaluru",
) -> dict[str, Any]:
    """Dynamically determine the active city from GPS, query landmarks, or explicit selection."""
    # 1. Explicit city if provided
    if explicit_city:
        norm = normalize_city(explicit_city) or fallback_city
        info = CITY_CENTERS.get(norm, {"has_metro": False, "metro_name": None, "bus_name": "City Public Bus"})
        return {
            "city": norm,
            "source": "explicit",
            "has_metro": bool(info.get("has_metro")),
            "metro_name": info.get("metro_name"),
            "bus_name": info.get("bus_name"),
            "supported_metro_cities": list(METRO_NETWORKS.keys()),
        }

    # 2. Infer from landmarks mentioned in origin/destination query (e.g. "Hauz Khas to Rajiv Chowk")
    if query_hint:
        low_hint = query_hint.lower()
        scores: dict[str, int] = {}
        for city_name, net in METRO_NETWORKS.items():
            score = 0
            for st in net["stations"].values():
                for alias in [st["name"].lower(), *st["aliases"]]:
                    if len(alias) >= 3 and alias in low_hint:
                        score += 2
            for lm in net.get("landmarks", {}):
                if lm in low_hint:
                    score += 2
            if score > 0:
                scores[city_name] = score
        if scores:
            best_city = max(scores, key=lambda k: scores[k])
            info = CITY_CENTERS[best_city]
            return {
                "city": best_city,
                "source": "landmark_inference",
                "has_metro": True,
                "metro_name": info["metro_name"],
                "bus_name": info["bus_name"],
                "supported_metro_cities": list(METRO_NETWORKS.keys()),
            }

    # 3. GPS coordinates -> nearest Indian city center within 75km
    if lat is not None and lng is not None:
        nearest_city = None
        nearest_dist = float("inf")
        for city_name, info in CITY_CENTERS.items():
            d = haversine_km(lat, lng, info["lat"], info["lng"])
            if d < nearest_dist:
                nearest_dist = d
                nearest_city = city_name
        if nearest_city and nearest_dist <= 75.0:
            info = CITY_CENTERS[nearest_city]
            return {
                "city": nearest_city,
                "source": "geolocation",
                "distance_to_center_km": round(nearest_dist, 1),
                "has_metro": bool(info.get("has_metro")),
                "metro_name": info.get("metro_name"),
                "bus_name": info.get("bus_name"),
                "supported_metro_cities": list(METRO_NETWORKS.keys()),
            }
        return {
            "city": "Other Indian City",
            "source": "geolocation_other",
            "has_metro": False,
            "metro_name": None,
            "bus_name": "City Bus / Shared Auto",
            "supported_metro_cities": list(METRO_NETWORKS.keys()),
        }

    # 4. Fallback to user's saved profile city
    norm = normalize_city(fallback_city) or "Bengaluru"
    info = CITY_CENTERS.get(norm, {"has_metro": False, "metro_name": None, "bus_name": "City Public Bus"})
    return {
        "city": norm,
        "source": "profile_default",
        "has_metro": bool(info.get("has_metro")),
        "metro_name": info.get("metro_name"),
        "bus_name": info.get("bus_name"),
        "supported_metro_cities": list(METRO_NETWORKS.keys()),
    }


def _resolve_place_in_city(place: str, city: str) -> dict[str, Any] | None:
    net = METRO_NETWORKS.get(city)
    if not net:
        return None
    q = place.strip().lower()
    # Exact / substring match on station names & aliases
    for sid, st in net["stations"].items():
        if q == sid or q == st["name"].lower() or q in st["aliases"]:
            return {"name": st["name"], "lat": st["lat"], "lng": st["lng"], "station_id": sid, "exact_station": True}
    for sid, st in net["stations"].items():
        if any(a in q or q in a for a in [st["name"].lower(), *st["aliases"]] if len(a) >= 3):
            return {"name": st["name"], "lat": st["lat"], "lng": st["lng"], "station_id": sid, "exact_station": True}
    # Check non-station city landmarks (e.g., Koramangala, Bellandur, Bandra West, Kondapur)
    for lm_name, coords in net.get("landmarks", {}).items():
        if lm_name in q or q in lm_name:
            return {"name": lm_name.title(), "lat": coords["lat"], "lng": coords["lng"], "station_id": None, "exact_station": False}
    return None


def _nearest_station(lat: float, lng: float, city: str) -> tuple[str, float]:
    net = METRO_NETWORKS[city]
    best_sid = ""
    best_d = float("inf")
    for sid, st in net["stations"].items():
        d = haversine_km(lat, lng, st["lat"], st["lng"])
        if d < best_d:
            best_d = d
            best_sid = sid
    return best_sid, best_d


def _dijkstra_metro_route(city: str, start_sid: str, end_sid: str) -> dict[str, Any] | None:
    """Compute optimal metro itinerary minimizing travel time + interchange penalty."""
    net = METRO_NETWORKS[city]
    stations = net["stations"]
    if start_sid == end_sid:
        return {
            "station_ids": [start_sid],
            "station_names": [stations[start_sid]["name"]],
            "lines_used": stations[start_sid]["lines"][:1],
            "interchanges": [],
            "rail_distance_km": 0.0,
            "rail_time_mins": 0,
            "fare_inr": 10.0,
        }

    # Build adjacency graph keyed by (station_id, line_name)
    adj: dict[tuple[str, str], list[tuple[tuple[str, str], float, float]]] = {}
    for line_name, seq in net["lines"].items():
        for i in range(len(seq) - 1):
            a, b = seq[i], seq[i + 1]
            sa, sb = stations[a], stations[b]
            seg_km = max(0.8, haversine_km(sa["lat"], sa["lng"], sb["lat"], sb["lng"]) * 1.12)
            # Avg metro commercial speed ~34 km/h + 0.6 min dwell
            seg_mins = max(2.0, (seg_km / 34.0) * 60.0 + 0.6)
            adj.setdefault((a, line_name), []).append(((b, line_name), seg_mins, seg_km))
            adj.setdefault((b, line_name), []).append(((a, line_name), seg_mins, seg_km))

    # Add interchange edges (6-minute transfer penalty)
    for sid, st in stations.items():
        if len(st["lines"]) > 1:
            for l1 in st["lines"]:
                for l2 in st["lines"]:
                    if l1 != l2:
                        adj.setdefault((sid, l1), []).append(((sid, l2), 6.0, 0.0))

    pq: list[tuple[float, float, str, str, list[tuple[str, str]]]] = []
    for start_line in stations[start_sid]["lines"]:
        heapq.heappush(pq, (0.0, 0.0, start_sid, start_line, [(start_sid, start_line)]))

    best_cost: dict[tuple[str, str], float] = {}
    while pq:
        cost_mins, dist_km, sid, line, path = heapq.heappop(pq)
        state = (sid, line)
        if state in best_cost and best_cost[state] <= cost_mins:
            continue
        best_cost[state] = cost_mins

        if sid == end_sid:
            station_ids: list[str] = []
            lines_used: list[str] = []
            interchanges: list[dict[str, str]] = []
            prev_line = None
            for p_sid, p_line in path:
                if not station_ids or station_ids[-1] != p_sid:
                    station_ids.append(p_sid)
                if not lines_used or lines_used[-1] != p_line:
                    if prev_line is not None:
                        interchanges.append({"station": stations[p_sid]["name"], "from_line": prev_line, "to_line": p_line})
                    lines_used.append(p_line)
                    prev_line = p_line

            # Official fare slab lookup
            fare = 60.0
            for max_km, slab_fare in net["fare_slabs"]:
                if dist_km <= max_km:
                    fare = float(slab_fare)
                    break

            return {
                "station_ids": station_ids,
                "station_names": [stations[s]["name"] for s in station_ids],
                "lines_used": lines_used,
                "interchanges": interchanges,
                "stops_count": max(1, len(station_ids) - 1),
                "rail_distance_km": round(dist_km, 2),
                "rail_time_mins": int(round(cost_mins)) + 4,  # +4 min average train wait
                "fare_inr": fare,
            }

        for (nxt_sid, nxt_line), edge_mins, edge_km in adj.get(state, []):
            nxt_cost = cost_mins + edge_mins
            if (nxt_sid, nxt_line) not in best_cost or nxt_cost < best_cost[(nxt_sid, nxt_line)]:
                heapq.heappush(pq, (nxt_cost, dist_km + edge_km, nxt_sid, nxt_line, path + [(nxt_sid, nxt_line)]))

    return None


def _last_mile_leg(dist_km: float) -> dict[str, Any]:
    road_km = dist_km * 1.25
    if road_km <= 0.25:
        return {"mode": "walk", "distance_km": round(road_km, 2), "mins": 3, "fare_inr": 0.0}
    if road_km <= 1.2:
        return {"mode": "walk", "distance_km": round(road_km, 2), "mins": max(4, int(round((road_km / 4.8) * 60))), "fare_inr": 0.0}
    # Shared e-rickshaw / feeder auto for >1.2 km
    feeder_fare = round(max(25.0, min(70.0, 20.0 + road_km * 12.0)), 0)
    feeder_mins = max(6, int(round((road_km / 18.0) * 60)) + 3)
    return {"mode": "feeder_auto", "distance_km": round(road_km, 2), "mins": feeder_mins, "fare_inr": feeder_fare}


def analyze_commute_tradeoff(
    *,
    origin: str,
    destination: str,
    city: str | None = None,
    lat: float | None = None,
    lng: float | None = None,
    actual_auto_fare: float | None = None,
    prefer_public_transit: bool = True,
    transit_preference: str = "smart_tradeoff",
    max_extra_transit_mins: int = 15,
    min_transit_savings_inr: float = 60.0,
    time_value_per_hour: float = 250.0,
    user_default_city: str = "Bengaluru",
) -> dict[str, Any]:
    """Analyze Auto/Cab vs. Metro / Public Transport dynamically for the detected city."""
    if origin.strip().lower() == destination.strip().lower():
        return {
            "city": city or user_default_city,
            "origin": origin,
            "destination": destination,
            "verdict": "same_location",
            "headline": "Origin and destination are the same — just walk and save 100%!",
            "public_transit_available": False,
            "money_saved_inr": 0.0,
            "extra_mins": 0,
        }

    detected = detect_city_dynamic(
        lat=lat,
        lng=lng,
        explicit_city=city,
        query_hint=f"{origin} {destination}",
        fallback_city=user_default_city,
    )
    active_city = detected["city"]
    city_info = CITY_CENTERS.get(active_city, {"has_metro": False, "auto_base": 30.0, "auto_per_km": 16.0, "auto_min_km": 1.5, "bus_name": "City Bus"})

    # ── Case 1: Metro-equipped city with matched landmarks/stations ──────────
    if active_city in METRO_NETWORKS:
        orig_place = _resolve_place_in_city(origin, active_city)
        dest_place = _resolve_place_in_city(destination, active_city)
    else:
        orig_place = None
        dest_place = None

    if orig_place and dest_place:
        straight_km = haversine_km(orig_place["lat"], orig_place["lng"], dest_place["lat"], dest_place["lng"])
        road_km = max(1.2, round(straight_km * 1.32, 2))
        # Urban peak traffic speed ~17.5 km/h + 4 min pickup wait
        auto_mins = max(8, int(round((road_km / 17.5) * 60)) + 4)
        est_auto_fare = round(
            city_info["auto_base"] + max(0.0, road_km - city_info["auto_min_km"]) * city_info["auto_per_km"],
            0,
        )
        # Typical Ola/Uber/Rapido auto surge + booking markup (~1.18x)
        est_auto_fare = round(max(45.0, est_auto_fare * 1.18), 0)
        auto_fare = float(actual_auto_fare) if actual_auto_fare else est_auto_fare

        start_sid, first_dist = (orig_place["station_id"], 0.15) if orig_place["station_id"] else _nearest_station(orig_place["lat"], orig_place["lng"], active_city)
        end_sid, last_dist = (dest_place["station_id"], 0.15) if dest_place["station_id"] else _nearest_station(dest_place["lat"], dest_place["lng"], active_city)

        metro_viable = (first_dist <= 4.5 and last_dist <= 4.5 and start_sid != end_sid)
        if metro_viable:
            rail = _dijkstra_metro_route(active_city, start_sid, end_sid)
            if rail:
                first_leg = _last_mile_leg(first_dist)
                last_leg = _last_mile_leg(last_dist)
                metro_total_fare = round(rail["fare_inr"] + first_leg["fare_inr"] + last_leg["fare_inr"], 0)
                metro_total_mins = rail["rail_time_mins"] + first_leg["mins"] + last_leg["mins"]

                money_saved = round(auto_fare - metro_total_fare, 2)
                extra_mins = metro_total_mins - auto_mins
                implied_hourly = (
                    round((money_saved / (extra_mins / 60.0)), 0)
                    if extra_mins > 0 and money_saved > 0
                    else (9999.0 if money_saved > 0 else 0.0)
                )

                verdict, reason = _evaluate_verdict(
                    money_saved=money_saved,
                    extra_mins=extra_mins,
                    implied_hourly=implied_hourly,
                    prefer_public_transit=prefer_public_transit,
                    transit_preference=transit_preference,
                    max_extra_transit_mins=max_extra_transit_mins,
                    min_transit_savings_inr=min_transit_savings_inr,
                    time_value_per_hour=time_value_per_hour,
                    transit_label=f"{city_info['metro_name']} ({' -> '.join(rail['lines_used'])})",
                )

                return {
                    "city": active_city,
                    "city_detection_source": detected["source"],
                    "origin": orig_place["name"],
                    "destination": dest_place["name"],
                    "public_transit_available": True,
                    "transit_type": "metro",
                    "road_distance_km": road_km,
                    "auto_option": {"mode": "Auto / Cab", "fare_inr": auto_fare, "duration_mins": auto_mins},
                    "transit_option": {
                        "mode": city_info["metro_name"],
                        "lines_used": rail["lines_used"],
                        "boarding_station": rail["station_names"][0],
                        "alighting_station": rail["station_names"][-1],
                        "stops_count": rail["stops_count"],
                        "interchanges": rail["interchanges"],
                        "first_mile": first_leg,
                        "last_mile": last_leg,
                        "metro_ticket_inr": rail["fare_inr"],
                        "fare_inr": metro_total_fare,
                        "duration_mins": metro_total_mins,
                    },
                    "money_saved_inr": max(0.0, money_saved),
                    "extra_mins": extra_mins,
                    "implied_hourly_savings_inr": implied_hourly,
                    "verdict": verdict,
                    "headline": reason,
                    "monthly_commute_savings_20_trips": round(max(0.0, money_saved) * 20, 0),
                }

    # ── Case 2: Non-metro city OR corridor outside metro coverage -> Dynamic Public Bus / Shared Transit ──
    # Estimate realistic urban hop (~7.5 km default if unknown coordinates, or actual distance if matched)
    if orig_place and dest_place:
        road_km = max(1.5, round(haversine_km(orig_place["lat"], orig_place["lng"], dest_place["lat"], dest_place["lng"]) * 1.32, 2))
    else:
        road_km = round(max(3.5, min(14.0, (actual_auto_fare - city_info["auto_base"]) / city_info["auto_per_km"] + 1.5)), 1) if actual_auto_fare and actual_auto_fare > city_info["auto_base"] else 7.5

    auto_fare = float(actual_auto_fare) if actual_auto_fare else round(max(60.0, (city_info["auto_base"] + max(0.0, road_km - 1.5) * city_info["auto_per_km"]) * 1.15), 0)
    auto_mins = max(10, int(round((road_km / 18.0) * 60)) + 4)

    bus_fare = round(min(45.0, max(15.0, 10.0 + math.ceil(road_km / 3.0) * 5.0)), 0)
    bus_mins = auto_mins + max(10, int(round(road_km * 1.4)))  # waiting + stops
    bus_name = city_info.get("bus_name") or "City AC Bus / Shared Auto"

    money_saved = round(auto_fare - bus_fare, 2)
    extra_mins = bus_mins - auto_mins
    implied_hourly = round((money_saved / (extra_mins / 60.0)), 0) if extra_mins > 0 and money_saved > 0 else 0.0

    if transit_preference == "metro_only":
        verdict = "auto_wins"
        reason = (
            f"No direct metro connects {origin} to {destination} in {active_city}, and your preference is set to Metro Only. "
            f"Auto/Cab (₹{int(auto_fare)}, ~{auto_mins} min) makes sense here (or {bus_name} at ₹{int(bus_fare)} if you want to save ₹{int(money_saved)})."
        )
    else:
        verdict, reason = _evaluate_verdict(
            money_saved=money_saved,
            extra_mins=extra_mins,
            implied_hourly=implied_hourly,
            prefer_public_transit=prefer_public_transit,
            transit_preference=transit_preference,
            max_extra_transit_mins=max_extra_transit_mins,
            min_transit_savings_inr=min_transit_savings_inr,
            time_value_per_hour=time_value_per_hour,
            transit_label=bus_name,
        )

    return {
        "city": active_city,
        "city_detection_source": detected["source"],
        "origin": origin,
        "destination": destination,
        "public_transit_available": True,
        "transit_type": "public_bus",
        "metro_direct_available": False,
        "road_distance_km": road_km,
        "auto_option": {"mode": "Auto / Cab", "fare_inr": auto_fare, "duration_mins": auto_mins},
        "transit_option": {
            "mode": bus_name,
            "lines_used": [bus_name],
            "fare_inr": bus_fare,
            "duration_mins": bus_mins,
            "note": f"No direct metro station within walking distance in {active_city}; evaluated {bus_name} instead.",
        },
        "money_saved_inr": max(0.0, money_saved),
        "extra_mins": extra_mins,
        "implied_hourly_savings_inr": implied_hourly,
        "verdict": verdict,
        "headline": reason,
        "monthly_commute_savings_20_trips": round(max(0.0, money_saved) * 20, 0),
    }


def _evaluate_verdict(
    *,
    money_saved: float,
    extra_mins: int,
    implied_hourly: float,
    prefer_public_transit: bool,
    transit_preference: str,
    max_extra_transit_mins: int,
    min_transit_savings_inr: float,
    time_value_per_hour: float,
    transit_label: str,
) -> tuple[str, str]:
    if money_saved <= 10:
        return ("auto_wins", f"Auto/Cab is already nearly the same price as {transit_label}. Stick with Auto!")

    if extra_mins <= 0:
        faster_by = abs(extra_mins)
        return (
            "transit_wins",
            f"{transit_label} wins hands down — save ₹{int(money_saved)} AND reach {faster_by} mins faster!",
        )

    if not prefer_public_transit or transit_preference == "comfort_first":
        if money_saved >= 150 and extra_mins <= 10:
            return (
                "transit_wins",
                f"Even on Comfort-First, {transit_label} saves ₹{int(money_saved)} for just +{extra_mins} mins (₹{int(implied_hourly)}/hr).",
            )
        return (
            "auto_wins",
            f"Auto makes sense under your Comfort-First setting ({transit_label} adds +{extra_mins} mins to save ₹{int(money_saved)}).",
        )

    if transit_preference == "always_suggest":
        if extra_mins <= max_extra_transit_mins + 20:
            return (
                "transit_wins",
                f"Take {transit_label} to save ₹{int(money_saved)} (+{extra_mins} mins · ₹{int(implied_hourly)}/hr saved).",
            )
        return (
            "auto_wins",
            f"{transit_label} adds +{extra_mins} mins detour to save ₹{int(money_saved)} — Auto is smarter today.",
        )

    # Default: smart_tradeoff or metro_only
    if money_saved >= min_transit_savings_inr and extra_mins <= max_extra_transit_mins and implied_hourly >= time_value_per_hour:
        return (
            "transit_wins",
            f"{transit_label} wins! Save ₹{int(money_saved)} for just +{extra_mins} extra mins (worth ₹{int(implied_hourly)}/hr).",
        )
    return (
        "auto_wins",
        f"Auto makes sense today — {transit_label} adds +{extra_mins} mins to save ₹{int(money_saved)} (₹{int(implied_hourly)}/hr vs your ₹{int(time_value_per_hour)}/hr comfort threshold).",
    )
