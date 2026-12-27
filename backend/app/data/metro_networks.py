"""Accurate bundled Metro Network Graphs & landmark catalogs for Bengaluru, Delhi NCR, Mumbai, and Hyderabad.

Supports dynamic city resolution via GPS (lat, lng) or landmark inference,
plus Dijkstra shortest-path routing with interchange penalties and official fare slabs.
"""

from __future__ import annotations

import math

CITY_CENTERS: dict[str, dict] = {
    "Bengaluru": {"lat": 12.9716, "lng": 77.5946, "has_metro": True, "auto_base": 36.0, "auto_per_km": 18.0, "auto_min_km": 2.0, "metro_name": "Namma Metro", "bus_name": "BMTC AC/Volvo Bus"},
    "Delhi NCR": {"lat": 28.6139, "lng": 77.2090, "has_metro": True, "auto_base": 30.0, "auto_per_km": 11.0, "auto_min_km": 1.5, "metro_name": "Delhi Metro (DMRC)", "bus_name": "DTC / Cluster AC Bus"},
    "Mumbai": {"lat": 19.0760, "lng": 72.8777, "has_metro": True, "auto_base": 26.0, "auto_per_km": 17.14, "auto_min_km": 1.5, "metro_name": "Mumbai Metro & Local", "bus_name": "BEST AC Bus"},
    "Hyderabad": {"lat": 17.3850, "lng": 78.4867, "has_metro": True, "auto_base": 30.0, "auto_per_km": 15.0, "auto_min_km": 1.5, "metro_name": "Hyderabad Metro (HMRL)", "bus_name": "TSRTC Metro Express Bus"},
    "Pune": {"lat": 18.5204, "lng": 73.8567, "has_metro": False, "auto_base": 25.0, "auto_per_km": 17.0, "auto_min_km": 1.5, "metro_name": None, "bus_name": "PMPML AC Bus"},
    "Chennai": {"lat": 13.0827, "lng": 80.2707, "has_metro": False, "auto_base": 35.0, "auto_per_km": 18.0, "auto_min_km": 1.8, "metro_name": None, "bus_name": "MTC Bus"},
    "Kolkata": {"lat": 22.5726, "lng": 88.3639, "has_metro": False, "auto_base": 30.0, "auto_per_km": 15.0, "auto_min_km": 2.0, "metro_name": None, "bus_name": "WBTC AC Bus"},
    "Jaipur": {"lat": 26.9124, "lng": 75.7873, "has_metro": False, "auto_base": 30.0, "auto_per_km": 14.0, "auto_min_km": 1.5, "metro_name": None, "bus_name": "JCTSL Low-Floor Bus"},
}

CITY_ALIASES: dict[str, str] = {
    "bengaluru": "Bengaluru",
    "bangalore": "Bengaluru",
    "blr": "Bengaluru",
    "delhi": "Delhi NCR",
    "new delhi": "Delhi NCR",
    "delhi ncr": "Delhi NCR",
    "ncr": "Delhi NCR",
    "noida": "Delhi NCR",
    "gurugram": "Delhi NCR",
    "gurgaon": "Delhi NCR",
    "mumbai": "Mumbai",
    "bombay": "Mumbai",
    "bom": "Mumbai",
    "hyderabad": "Hyderabad",
    "hyd": "Hyderabad",
    "secunderabad": "Hyderabad",
    "pune": "Pune",
    "chennai": "Chennai",
    "kolkata": "Kolkata",
    "jaipur": "Jaipur",
}

# Station format: {station_id: {"name": str, "lat": float, "lng": float, "lines": [str], "aliases": [str]}}
# Line sequences define bidirectional rail edges with travel minutes between consecutive stations.
METRO_NETWORKS: dict[str, dict] = {
    "Bengaluru": {
        "fare_slabs": [(2, 10), (4, 20), (6, 30), (10, 40), (15, 50), (22, 60), (999, 70)],
        "stations": {
            "whitefield": {"name": "Whitefield (Kadugodi)", "lat": 12.9956, "lng": 77.7579, "lines": ["Purple Line"], "aliases": ["whitefield", "kadugodi", "itpl"]},
            "hoodi": {"name": "Hoodi", "lat": 12.9896, "lng": 77.7114, "lines": ["Purple Line"], "aliases": ["hoodi", "graphite india"]},
            "kr_puram": {"name": "KR Pura", "lat": 13.0001, "lng": 77.6776, "lines": ["Purple Line"], "aliases": ["kr puram", "kr pura", "tin factory"]},
            "baiyappanahalli": {"name": "Baiyappanahalli", "lat": 12.9907, "lng": 77.6524, "lines": ["Purple Line"], "aliases": ["baiyappanahalli", "byp", "old madras road"]},
            "indiranagar": {"name": "Indiranagar", "lat": 12.9784, "lng": 77.6408, "lines": ["Purple Line"], "aliases": ["indiranagar", "100 feet road", "cmh road", "domlur"]},
            "trinity": {"name": "Trinity", "lat": 12.9730, "lng": 77.6170, "lines": ["Purple Line"], "aliases": ["trinity", "ulsoor"]},
            "mg_road": {"name": "MG Road", "lat": 12.9756, "lng": 77.6066, "lines": ["Purple Line"], "aliases": ["mg road", "church street", "brigade road"]},
            "cubbon_park": {"name": "Cubbon Park", "lat": 12.9809, "lng": 77.5975, "lines": ["Purple Line"], "aliases": ["cubbon park", "vidhana soudha"]},
            "majestic": {"name": "Nadaprabhu Kempegowda (Majestic)", "lat": 12.9757, "lng": 77.5728, "lines": ["Purple Line", "Green Line"], "aliases": ["majestic", "ksr railway station", "kempegowda"]},
            "vijayanagar": {"name": "Vijayanagar", "lat": 12.9707, "lng": 77.5374, "lines": ["Purple Line"], "aliases": ["vijayanagar"]},
            "mysuru_road": {"name": "Mysuru Road", "lat": 12.9467, "lng": 77.5301, "lines": ["Purple Line"], "aliases": ["mysuru road", "mysore road"]},
            "yeshwanthpur": {"name": "Yeshwanthpur", "lat": 13.0232, "lng": 77.5499, "lines": ["Green Line"], "aliases": ["yeshwanthpur", "orion mall"]},
            "mantri_square": {"name": "Mantri Square Sampige Road", "lat": 12.9905, "lng": 77.5707, "lines": ["Green Line"], "aliases": ["malleshwaram", "mantri square"]},
            "lalbagh": {"name": "Lalbagh", "lat": 12.9464, "lng": 77.5801, "lines": ["Green Line"], "aliases": ["lalbagh", "basavanagudi"]},
            "jayanagar": {"name": "Jayanagar", "lat": 12.9295, "lng": 77.5802, "lines": ["Green Line"], "aliases": ["jayanagar"]},
            "rv_road": {"name": "Rashtreeya Vidyalaya Road", "lat": 12.9214, "lng": 77.5801, "lines": ["Green Line", "Yellow Line"], "aliases": ["rv road", "jp nagar"]},
            "yelachenahalli": {"name": "Yelachenahalli", "lat": 12.8960, "lng": 77.5701, "lines": ["Green Line"], "aliases": ["yelachenahalli", "kanakapura road"]},
            "jayadeva": {"name": "Jayadeva Hospital", "lat": 12.9166, "lng": 77.5998, "lines": ["Yellow Line"], "aliases": ["jayadeva", "btm layout", "btm"]},
            "silk_board": {"name": "Central Silk Board", "lat": 12.9173, "lng": 77.6229, "lines": ["Yellow Line"], "aliases": ["silk board", "hsr", "hsr layout"]},
            "electronic_city": {"name": "Electronic City", "lat": 12.8458, "lng": 77.6603, "lines": ["Yellow Line"], "aliases": ["electronic city", "ecity", "infosys"]},
        },
        "lines": {
            "Purple Line": ["whitefield", "hoodi", "kr_puram", "baiyappanahalli", "indiranagar", "trinity", "mg_road", "cubbon_park", "majestic", "vijayanagar", "mysuru_road"],
            "Green Line": ["yeshwanthpur", "mantri_square", "majestic", "lalbagh", "jayanagar", "rv_road", "yelachenahalli"],
            "Yellow Line": ["rv_road", "jayadeva", "silk_board", "electronic_city"],
        },
        "landmarks": {
            "koramangala": {"lat": 12.9352, "lng": 77.6245},
            "bellandur": {"lat": 12.9259, "lng": 77.6762},
            "marathahalli": {"lat": 12.9591, "lng": 77.6974},
            "sarjapur": {"lat": 12.9102, "lng": 77.6845},
            "hebbal": {"lat": 13.0358, "lng": 77.5970},
            "airport": {"lat": 13.1986, "lng": 77.7066},
        },
    },
    "Delhi NCR": {
        "fare_slabs": [(2, 10), (5, 20), (12, 30), (21, 40), (32, 50), (999, 60)],
        "stations": {
            "vishwavidyalaya": {"name": "Vishwavidyalaya", "lat": 28.6948, "lng": 77.2149, "lines": ["Yellow Line"], "aliases": ["north campus", "du", "vishwavidyalaya"]},
            "kashmere_gate": {"name": "Kashmere Gate", "lat": 28.6675, "lng": 77.2282, "lines": ["Yellow Line", "Violet Line"], "aliases": ["kashmere gate", "isbt"]},
            "chandni_chowk": {"name": "Chandni Chowk", "lat": 28.6579, "lng": 77.2301, "lines": ["Yellow Line"], "aliases": ["chandni chowk", "old delhi"]},
            "new_delhi": {"name": "New Delhi", "lat": 28.6431, "lng": 77.2219, "lines": ["Yellow Line", "Airport Express"], "aliases": ["new delhi railway station", "ndls"]},
            "rajiv_chowk": {"name": "Rajiv Chowk", "lat": 28.6328, "lng": 77.2197, "lines": ["Yellow Line", "Blue Line"], "aliases": ["rajiv chowk", "connaught place", "cp"]},
            "central_secretariat": {"name": "Central Secretariat", "lat": 28.6147, "lng": 77.2119, "lines": ["Yellow Line", "Violet Line"], "aliases": ["india gate", "central secretariat"]},
            "aiims": {"name": "AIIMS", "lat": 28.5689, "lng": 77.2077, "lines": ["Yellow Line"], "aliases": ["aiims", "south ex"]},
            "hauz_khas": {"name": "Hauz Khas", "lat": 28.5433, "lng": 77.2067, "lines": ["Yellow Line", "Magenta Line"], "aliases": ["hauz khas", "hk", "hkv", "iit delhi"]},
            "saket": {"name": "Saket", "lat": 28.5206, "lng": 77.2014, "lines": ["Yellow Line"], "aliases": ["saket", "select citywalk"]},
            "mg_road_ggn": {"name": "MG Road Gurugram", "lat": 28.4796, "lng": 77.0801, "lines": ["Yellow Line"], "aliases": ["cyber hub", "gurugram", "gurgaon"]},
            "huda_city_centre": {"name": "Millennium City Centre Gurugram", "lat": 28.4593, "lng": 77.0727, "lines": ["Yellow Line"], "aliases": ["huda city centre", "millennium city"]},
            "karol_bagh": {"name": "Karol Bagh", "lat": 28.6440, "lng": 77.1887, "lines": ["Blue Line"], "aliases": ["karol bagh"]},
            "dwarka_sec21": {"name": "Dwarka Sector 21", "lat": 28.5523, "lng": 77.0583, "lines": ["Blue Line", "Airport Express"], "aliases": ["dwarka"]},
            "mandi_house": {"name": "Mandi House", "lat": 28.6259, "lng": 77.2341, "lines": ["Blue Line", "Violet Line"], "aliases": ["mandi house"]},
            "akshardham": {"name": "Akshardham", "lat": 28.6181, "lng": 77.2787, "lines": ["Blue Line"], "aliases": ["akshardham", "mayur vihar"]},
            "botanical_garden": {"name": "Botanical Garden", "lat": 28.5641, "lng": 77.3342, "lines": ["Blue Line", "Magenta Line"], "aliases": ["botanical garden", "noida sector 18", "noida"]},
            "noida_electronic": {"name": "Noida Electronic City", "lat": 28.6288, "lng": 77.3728, "lines": ["Blue Line"], "aliases": ["noida sector 62", "noida electronic city"]},
            "kalkaji_mandir": {"name": "Kalkaji Mandir", "lat": 28.5501, "lng": 77.2584, "lines": ["Magenta Line", "Violet Line"], "aliases": ["nehru place", "kalkaji", "cr park"]},
            "igi_t3": {"name": "IGI Airport Terminal 3", "lat": 28.5562, "lng": 77.0867, "lines": ["Airport Express"], "aliases": ["igi airport", "t3", "delhi airport"]},
            "lajpat_nagar": {"name": "Lajpat Nagar", "lat": 28.5706, "lng": 77.2367, "lines": ["Violet Line"], "aliases": ["lajpat nagar"]},
        },
        "lines": {
            "Yellow Line": ["vishwavidyalaya", "kashmere_gate", "chandni_chowk", "new_delhi", "rajiv_chowk", "central_secretariat", "aiims", "hauz_khas", "saket", "mg_road_ggn", "huda_city_centre"],
            "Blue Line": ["dwarka_sec21", "karol_bagh", "rajiv_chowk", "mandi_house", "akshardham", "botanical_garden", "noida_electronic"],
            "Magenta Line": ["hauz_khas", "kalkaji_mandir", "botanical_garden"],
            "Violet Line": ["kashmere_gate", "mandi_house", "central_secretariat", "lajpat_nagar", "kalkaji_mandir"],
            "Airport Express": ["new_delhi", "igi_t3", "dwarka_sec21"],
        },
        "landmarks": {
            "vasant kunj": {"lat": 28.5293, "lng": 77.1536},
            "greater kailash": {"lat": 28.5485, "lng": 77.2410},
            "khan market": {"lat": 28.6001, "lng": 77.2270},
        },
    },
    "Mumbai": {
        "fare_slabs": [(3, 10), (8, 20), (12, 30), (18, 40), (24, 50), (999, 60)],
        "stations": {
            "versova": {"name": "Versova", "lat": 19.1313, "lng": 72.8213, "lines": ["Line 1 (Blue)"], "aliases": ["versova", "lokhandwala"]},
            "dn_nagar": {"name": "D.N. Nagar", "lat": 19.1241, "lng": 72.8315, "lines": ["Line 1 (Blue)", "Line 2A (Yellow)"], "aliases": ["dn nagar", "andheri west"]},
            "andheri": {"name": "Andheri", "lat": 19.1197, "lng": 72.8464, "lines": ["Line 1 (Blue)"], "aliases": ["andheri", "andheri east"]},
            "weh": {"name": "Western Express Highway", "lat": 19.1157, "lng": 72.8565, "lines": ["Line 1 (Blue)", "Line 7 (Red)"], "aliases": ["weh", "gundavali"]},
            "marol_naka": {"name": "Marol Naka", "lat": 19.1082, "lng": 72.8800, "lines": ["Line 1 (Blue)", "Line 3 (Aqua)"], "aliases": ["marol", "seepz", "midc"]},
            "saki_naka": {"name": "Saki Naka", "lat": 19.1030, "lng": 72.8878, "lines": ["Line 1 (Blue)"], "aliases": ["saki naka", "powai"]},
            "ghatkopar": {"name": "Ghatkopar", "lat": 19.0867, "lng": 72.9081, "lines": ["Line 1 (Blue)"], "aliases": ["ghatkopar"]},
            "dahisar": {"name": "Dahisar East", "lat": 19.2498, "lng": 72.8602, "lines": ["Line 2A (Yellow)", "Line 7 (Red)"], "aliases": ["dahisar", "borivali"]},
            "malad": {"name": "Lower Malad", "lat": 19.1835, "lng": 72.8362, "lines": ["Line 2A (Yellow)"], "aliases": ["malad", "mindspace"]},
            "goregaon": {"name": "Goregaon East", "lat": 19.1653, "lng": 72.8568, "lines": ["Line 7 (Red)"], "aliases": ["goregaon", "nesco"]},
            "aarey": {"name": "Aarey JVLR", "lat": 19.1364, "lng": 72.8788, "lines": ["Line 3 (Aqua)"], "aliases": ["aarey", "jvlr"]},
            "csmia_t2": {"name": "CSMIA T2 Airport", "lat": 19.0974, "lng": 72.8745, "lines": ["Line 3 (Aqua)"], "aliases": ["mumbai airport", "t2"]},
            "bkc": {"name": "Bandra Kurla Complex (BKC)", "lat": 19.0653, "lng": 72.8654, "lines": ["Line 3 (Aqua)"], "aliases": ["bkc", "bandra east"]},
            "dadar": {"name": "Dadar Metro", "lat": 19.0178, "lng": 72.8428, "lines": ["Line 3 (Aqua)"], "aliases": ["dadar", "prabhadevi"]},
            "worli": {"name": "Worli", "lat": 19.0008, "lng": 72.8168, "lines": ["Line 3 (Aqua)"], "aliases": ["worli", "lower parel"]},
            "csmt": {"name": "CSMT / Churchgate", "lat": 18.9398, "lng": 72.8355, "lines": ["Line 3 (Aqua)"], "aliases": ["csmt", "fort", "churchgate", "colaba", "marine drive"]},
        },
        "lines": {
            "Line 1 (Blue)": ["versova", "dn_nagar", "andheri", "weh", "marol_naka", "saki_naka", "ghatkopar"],
            "Line 2A (Yellow)": ["dahisar", "malad", "dn_nagar"],
            "Line 7 (Red)": ["dahisar", "goregaon", "weh"],
            "Line 3 (Aqua)": ["aarey", "marol_naka", "csmia_t2", "bkc", "dadar", "worli", "csmt"],
        },
        "landmarks": {
            "bandra west": {"lat": 19.0596, "lng": 72.8295},
            "juhu": {"lat": 19.1075, "lng": 72.8263},
            "powai": {"lat": 19.1176, "lng": 72.9060},
            "thane": {"lat": 19.2183, "lng": 72.9781},
        },
    },
    "Hyderabad": {
        "fare_slabs": [(2, 10), (4, 15), (6, 25), (8, 30), (10, 35), (14, 40), (18, 45), (22, 50), (999, 60)],
        "stations": {
            "miyapur": {"name": "Miyapur", "lat": 17.4968, "lng": 78.3731, "lines": ["Red Line"], "aliases": ["miyapur"]},
            "kphb": {"name": "KPHB Colony", "lat": 17.4938, "lng": 78.4017, "lines": ["Red Line"], "aliases": ["kphb", "kukatpally"]},
            "ameerpet": {"name": "Ameerpet", "lat": 17.4357, "lng": 78.4446, "lines": ["Red Line", "Blue Line"], "aliases": ["ameerpet", "sr nagar"]},
            "khairatabad": {"name": "Khairatabad", "lat": 17.4106, "lng": 78.4609, "lines": ["Red Line"], "aliases": ["khairatabad", "necklace road"]},
            "mgbs": {"name": "MG Bus Station (MGBS)", "lat": 17.3782, "lng": 78.4801, "lines": ["Red Line", "Green Line"], "aliases": ["mgbs", "koti", "charminar"]},
            "lb_nagar": {"name": "LB Nagar", "lat": 17.3497, "lng": 78.5480, "lines": ["Red Line"], "aliases": ["lb nagar", "dilsukhnagar"]},
            "raidurg": {"name": "Raidurg (Mindspace)", "lat": 17.4422, "lng": 78.3772, "lines": ["Blue Line"], "aliases": ["raidurg", "mindspace", "gachibowli"]},
            "hitec_city": {"name": "HITEC City", "lat": 17.4489, "lng": 78.3832, "lines": ["Blue Line"], "aliases": ["hitec city", "cyber towers", "madhapur"]},
            "durgam_cheruvu": {"name": "Durgam Cheruvu", "lat": 17.4426, "lng": 78.3877, "lines": ["Blue Line"], "aliases": ["durgam cheruvu", "inorbit"]},
            "jubilee_hills": {"name": "Jubilee Hills Check Post", "lat": 17.4287, "lng": 78.4126, "lines": ["Blue Line"], "aliases": ["jubilee hills", "banjara hills"]},
            "begumpet": {"name": "Begumpet", "lat": 17.4375, "lng": 78.4569, "lines": ["Blue Line"], "aliases": ["begumpet"]},
            "parade_ground": {"name": "Parade Ground (JBS)", "lat": 17.4435, "lng": 78.4975, "lines": ["Blue Line", "Green Line"], "aliases": ["secunderabad", "parade ground", "jbs"]},
            "uppal": {"name": "Uppal", "lat": 17.4005, "lng": 78.5602, "lines": ["Blue Line"], "aliases": ["uppal", "habsiguda"]},
            "nagole": {"name": "Nagole", "lat": 17.3908, "lng": 78.5587, "lines": ["Blue Line"], "aliases": ["nagole"]},
            "rtc_x_roads": {"name": "RTC Cross Roads", "lat": 17.4070, "lng": 78.4967, "lines": ["Green Line"], "aliases": ["rtc x roads", "chikkadpally"]},
        },
        "lines": {
            "Red Line": ["miyapur", "kphb", "ameerpet", "khairatabad", "mgbs", "lb_nagar"],
            "Blue Line": ["raidurg", "hitec_city", "durgam_cheruvu", "jubilee_hills", "ameerpet", "begumpet", "parade_ground", "uppal", "nagole"],
            "Green Line": ["parade_ground", "rtc_x_roads", "mgbs"],
        },
        "landmarks": {
            "kondapur": {"lat": 17.4622, "lng": 78.3568},
            "financial district": {"lat": 17.4215, "lng": 78.3422},
            "banjara hills": {"lat": 17.4126, "lng": 78.4390},
        },
    },
}


def haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lng2 - lng1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.atan2(math.sqrt(a), math.sqrt(1 - a))


def normalize_city(name: str | None) -> str | None:
    if not name:
        return None
    key = name.strip().lower()
    if key in CITY_ALIASES:
        return CITY_ALIASES[key]
    for canonical in CITY_CENTERS:
        if canonical.lower() == key:
            return canonical
    return name.strip().title()
