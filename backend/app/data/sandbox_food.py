"""Realistic Indian City Food & Quick-Commerce Sandbox Catalogs (MCP fallback & demo mode).

Uses identical structured fields as Zomato MCP & Swiggy Builders Club MCP so switching
between Live MCP and Sandbox is completely transparent to the ranking & recipe engines.
"""

from __future__ import annotations

SANDBOX_FOOD_CATALOG: list[dict] = [
    # ── Bengaluru ────────────────────────────────────────────────────────────
    {
        "id": "blr_biryani_1", "city": "Bengaluru", "area": "Indiranagar", "platform": "zomato",
        "restaurant": "Meghana Foods", "dish": "Boneless Chicken Biryani", "tags": ["biryani", "chicken", "non_veg"],
        "dietary": "non_veg", "rating": 4.5, "base_price": 345, "packaging_fee": 30, "delivery_fee": 45,
        "platform_fee": 10, "coupon_discount": 0, "eta_mins": 34,
    },
    {
        "id": "blr_biryani_2", "city": "Bengaluru", "area": "Indiranagar", "platform": "swiggy",
        "restaurant": "Nagarjuna Chimney Express", "dish": "Hyderabadi Chicken Dum Biryani", "tags": ["biryani", "chicken", "non_veg"],
        "dietary": "non_veg", "rating": 4.3, "base_price": 219, "packaging_fee": 15, "delivery_fee": 25,
        "platform_fee": 10, "coupon_discount": 50, "eta_mins": 29,
    },
    {
        "id": "blr_biryani_3", "city": "Bengaluru", "area": "Koramangala", "platform": "zomato",
        "restaurant": "Ambur Star Kitchen", "dish": "Ambur Chicken Biryani Mini", "tags": ["biryani", "chicken", "non_veg"],
        "dietary": "non_veg", "rating": 4.2, "base_price": 175, "packaging_fee": 12, "delivery_fee": 19,
        "platform_fee": 10, "coupon_discount": 30, "eta_mins": 25,
    },
    {
        "id": "blr_biryani_low_rating", "city": "Bengaluru", "area": "Koramangala", "platform": "zomato",
        "restaurant": "Late Night Cheap Biryani", "dish": "Budget Chicken Biryani", "tags": ["biryani", "chicken", "non_veg"],
        "dietary": "non_veg", "rating": 3.4, "base_price": 110, "packaging_fee": 10, "delivery_fee": 15,
        "platform_fee": 10, "coupon_discount": 0, "eta_mins": 35,
    },
    {
        "id": "blr_paneer_1", "city": "Bengaluru", "area": "Indiranagar", "platform": "zomato",
        "restaurant": "Punjab Grill Express", "dish": "Paneer Butter Masala + 2 Naan", "tags": ["paneer", "north indian", "veg", "dinner"],
        "dietary": "veg", "rating": 4.4, "base_price": 325, "packaging_fee": 28, "delivery_fee": 42,
        "platform_fee": 10, "coupon_discount": 0, "eta_mins": 32,
    },
    {
        "id": "blr_paneer_2", "city": "Bengaluru", "area": "Indiranagar", "platform": "swiggy",
        "restaurant": "Roti Ghar Home Kitchen", "dish": "Paneer Butter Masala + 2 Butter Roti", "tags": ["paneer", "north indian", "veg", "dinner"],
        "dietary": "veg", "rating": 4.3, "base_price": 195, "packaging_fee": 15, "delivery_fee": 20,
        "platform_fee": 10, "coupon_discount": 40, "eta_mins": 26,
    },
    {
        "id": "blr_dosa_1", "city": "Bengaluru", "area": "Indiranagar", "platform": "zomato",
        "restaurant": "Rameshwaram Cafe", "dish": "Ghee Podi Masala Dosa", "tags": ["dosa", "south indian", "breakfast", "veg"],
        "dietary": "veg", "rating": 4.6, "base_price": 185, "packaging_fee": 25, "delivery_fee": 40,
        "platform_fee": 10, "coupon_discount": 0, "eta_mins": 30,
    },
    {
        "id": "blr_dosa_2", "city": "Bengaluru", "area": "Indiranagar", "platform": "swiggy",
        "restaurant": "Udupi Upahar Darshini", "dish": "Crispy Masala Dosa + Filter Coffee", "tags": ["dosa", "south indian", "breakfast", "veg"],
        "dietary": "veg", "rating": 4.4, "base_price": 105, "packaging_fee": 10, "delivery_fee": 15,
        "platform_fee": 10, "coupon_discount": 20, "eta_mins": 22,
    },
    {
        "id": "blr_roll_1", "city": "Bengaluru", "area": "Koramangala", "platform": "zomato",
        "restaurant": "Faasos Signature Wraps", "dish": "Paneer Tikka Roll", "tags": ["roll", "wrap", "paneer", "veg", "snack"],
        "dietary": "veg", "rating": 4.2, "base_price": 239, "packaging_fee": 24, "delivery_fee": 35,
        "platform_fee": 10, "coupon_discount": 20, "eta_mins": 28,
    },
    {
        "id": "blr_roll_2", "city": "Bengaluru", "area": "Koramangala", "platform": "swiggy",
        "restaurant": "Kolkata Kathi Corner", "dish": "Double Paneer Kathi Roll", "tags": ["roll", "wrap", "paneer", "veg", "snack"],
        "dietary": "veg", "rating": 4.3, "base_price": 135, "packaging_fee": 10, "delivery_fee": 19,
        "platform_fee": 10, "coupon_discount": 25, "eta_mins": 24,
    },
    # ── Delhi NCR ────────────────────────────────────────────────────────────
    {
        "id": "del_momos_1", "city": "Delhi NCR", "area": "Hauz Khas", "platform": "zomato",
        "restaurant": "Wow! Momo Gourmet", "dish": "Steamed Paneer Momos (8 pc)", "tags": ["momos", "snack", "veg"],
        "dietary": "veg", "rating": 4.2, "base_price": 249, "packaging_fee": 25, "delivery_fee": 39,
        "platform_fee": 10, "coupon_discount": 0, "eta_mins": 30,
    },
    {
        "id": "del_momos_2", "city": "Delhi NCR", "area": "Hauz Khas", "platform": "swiggy",
        "restaurant": "Yashwant Place Tibetan Kitchen", "dish": "Hot Paneer Momos + Red Chutney (8 pc)", "tags": ["momos", "snack", "veg"],
        "dietary": "veg", "rating": 4.4, "base_price": 129, "packaging_fee": 10, "delivery_fee": 19,
        "platform_fee": 10, "coupon_discount": 20, "eta_mins": 24,
    },
    {
        "id": "del_biryani_1", "city": "Delhi NCR", "area": "Connaught Place", "platform": "zomato",
        "restaurant": "Biryani Blues Royal", "dish": "Hyderabadi Chicken Biryani", "tags": ["biryani", "chicken", "non_veg"],
        "dietary": "non_veg", "rating": 4.4, "base_price": 349, "packaging_fee": 30, "delivery_fee": 40,
        "platform_fee": 10, "coupon_discount": 20, "eta_mins": 33,
    },
    {
        "id": "del_biryani_2", "city": "Delhi NCR", "area": "Connaught Place", "platform": "swiggy",
        "restaurant": "Al-Jawahar Express", "dish": "Old Delhi Chicken Biryani Half", "tags": ["biryani", "chicken", "non_veg"],
        "dietary": "non_veg", "rating": 4.3, "base_price": 190, "packaging_fee": 15, "delivery_fee": 20,
        "platform_fee": 10, "coupon_discount": 35, "eta_mins": 27,
    },
    {
        "id": "del_paneer_1", "city": "Delhi NCR", "area": "Saket", "platform": "swiggy",
        "restaurant": "Bikkgane & Tandoor Co.", "dish": "Shahi Paneer + 2 Garlic Naan", "tags": ["paneer", "north indian", "veg"],
        "dietary": "veg", "rating": 4.3, "base_price": 215, "packaging_fee": 15, "delivery_fee": 20,
        "platform_fee": 10, "coupon_discount": 45, "eta_mins": 28,
    },
    # ── Mumbai ───────────────────────────────────────────────────────────────
    {
        "id": "bom_pav_1", "city": "Mumbai", "area": "Andheri", "platform": "zomato",
        "restaurant": "Social Express", "dish": "Butter Pav Bhaji + Masala Pav", "tags": ["pav bhaji", "street food", "veg", "snack"],
        "dietary": "veg", "rating": 4.3, "base_price": 275, "packaging_fee": 25, "delivery_fee": 42,
        "platform_fee": 10, "coupon_discount": 0, "eta_mins": 32,
    },
    {
        "id": "bom_pav_2", "city": "Mumbai", "area": "Andheri", "platform": "swiggy",
        "restaurant": "Amar Juice Centre", "dish": "Classic Butter Pav Bhaji", "tags": ["pav bhaji", "street food", "veg", "snack"],
        "dietary": "veg", "rating": 4.5, "base_price": 165, "packaging_fee": 12, "delivery_fee": 19,
        "platform_fee": 10, "coupon_discount": 25, "eta_mins": 23,
    },
    {
        "id": "bom_biryani_1", "city": "Mumbai", "area": "BKC", "platform": "swiggy",
        "restaurant": "Jaffer Bhai's Delhi Darbar", "dish": "Chicken Dum Biryani", "tags": ["biryani", "chicken", "non_veg"],
        "dietary": "non_veg", "rating": 4.4, "base_price": 240, "packaging_fee": 18, "delivery_fee": 25,
        "platform_fee": 10, "coupon_discount": 40, "eta_mins": 28,
    },
    # ── Hyderabad ────────────────────────────────────────────────────────────
    {
        "id": "hyd_biryani_1", "city": "Hyderabad", "area": "HITEC City", "platform": "zomato",
        "restaurant": "Paradise Gourmet", "dish": "Royal Nizami Chicken Biryani", "tags": ["biryani", "chicken", "non_veg"],
        "dietary": "non_veg", "rating": 4.2, "base_price": 330, "packaging_fee": 30, "delivery_fee": 40,
        "platform_fee": 10, "coupon_discount": 0, "eta_mins": 31,
    },
    {
        "id": "hyd_biryani_2", "city": "Hyderabad", "area": "HITEC City", "platform": "swiggy",
        "restaurant": "Shah Ghouse Express", "dish": "Single Chicken Dum Biryani", "tags": ["biryani", "chicken", "non_veg"],
        "dietary": "non_veg", "rating": 4.5, "base_price": 210, "packaging_fee": 15, "delivery_fee": 20,
        "platform_fee": 10, "coupon_discount": 35, "eta_mins": 24,
    },
    {
        "id": "hyd_paneer_1", "city": "Hyderabad", "area": "Ameerpet", "platform": "swiggy",
        "restaurant": "Chutneys Tiffin & Curry", "dish": "Paneer Butter Masala Meal", "tags": ["paneer", "veg", "dinner"],
        "dietary": "veg", "rating": 4.4, "base_price": 185, "packaging_fee": 12, "delivery_fee": 19,
        "platform_fee": 10, "coupon_discount": 30, "eta_mins": 23,
    },
    # ── Universal Favorites (Burger / Pizza / Coffee) ────────────────────────
    {
        "id": "uni_burger_1", "city": "Any", "area": "Nearby", "platform": "zomato",
        "restaurant": "Louis Gourmet Burger", "dish": "Crispy Cheese Burger Meal", "tags": ["burger", "fast food", "veg", "snack"],
        "dietary": "veg", "rating": 4.3, "base_price": 329, "packaging_fee": 30, "delivery_fee": 45,
        "platform_fee": 10, "coupon_discount": 0, "eta_mins": 31,
    },
    {
        "id": "uni_burger_2", "city": "Any", "area": "Nearby", "platform": "swiggy",
        "restaurant": "Wat-a-Burger Local", "dish": "Aloo Achari Cheese Burger + Fries", "tags": ["burger", "fast food", "veg", "snack"],
        "dietary": "veg", "rating": 4.2, "base_price": 159, "packaging_fee": 12, "delivery_fee": 19,
        "platform_fee": 10, "coupon_discount": 30, "eta_mins": 24,
    },
    {
        "id": "uni_coffee_1", "city": "Any", "area": "Nearby", "platform": "zomato",
        "restaurant": "Third Wave Roasters", "dish": "Iced Hazelnut Cold Coffee", "tags": ["coffee", "cold coffee", "drink", "veg"],
        "dietary": "veg", "rating": 4.5, "base_price": 265, "packaging_fee": 25, "delivery_fee": 40,
        "platform_fee": 10, "coupon_discount": 0, "eta_mins": 28,
    },
    {
        "id": "uni_coffee_2", "city": "Any", "area": "Nearby", "platform": "swiggy",
        "restaurant": "Local Filter Brew Bar", "dish": "Strong Iced Filter Cold Coffee", "tags": ["coffee", "cold coffee", "drink", "veg"],
        "dietary": "veg", "rating": 4.3, "base_price": 115, "packaging_fee": 10, "delivery_fee": 15,
        "platform_fee": 10, "coupon_discount": 20, "eta_mins": 21,
    },
]
