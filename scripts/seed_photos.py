"""
seed_photos.py — WeGo Platform seed script
===========================================
Lấy ảnh thật cho ~50 địa điểm Việt Nam từ:
  1. Wikimedia Commons API  (chính thức, free, không cần key)
  2. Unsplash API           (fallback, free 50 req/giờ, cần key)

Output: seeds/place_photos.json

Cài đặt:
  pip install requests

Chạy:
  UNSPLASH_KEY=your_key python seed_photos.py
"""

import json
import os
import time
import urllib.parse
from pathlib import Path

import requests

# ─── Config ─────────────────────────────────────────────────────────────────

UNSPLASH_KEY    = os.environ.get("UNSPLASH_ACCESS_KEY", "")
OUTPUT_FILE     = Path("seeds/place_photos.json")
DOWNLOAD_IMAGES = os.environ.get("DOWNLOAD_IMAGES", "false").lower() == "true"
DOWNLOAD_DIR    = Path("seeds/images")

WIKIMEDIA_API   = "https://commons.wikimedia.org/w/api.php"
UNSPLASH_API    = "https://api.unsplash.com/search/photos"

# ─── Danh sách địa điểm ─────────────────────────────────────────────────────

PLACES = [
    # ── Hà Nội ──
    {"name": "Hồ Hoàn Kiếm", "city": "Hà Nội", "googlePlaceId": "ChIJlclXM5WrNTERDqL5tGu_ugE", "lat": 21.0285, "lng": 105.8522, "category": "landmark", "wiki_query": "Hoan Kiem Lake Hanoi", "unsplash_q": "Hoan Kiem Lake Hanoi Vietnam"},
    {"name": "Văn Miếu Quốc Tử Giám", "city": "Hà Nội", "googlePlaceId": "ChIJF_dVMKerNTER7ICPxJvJk3E", "lat": 21.0275, "lng": 105.8357, "category": "landmark", "wiki_query": "Temple of Literature Hanoi", "unsplash_q": "Temple of Literature Hanoi Vietnam"},
    {"name": "Phố Cổ Hà Nội", "city": "Hà Nội", "googlePlaceId": "ChIJD_oNKqyrNTERrb-DKCA_bKI", "lat": 21.0340, "lng": 105.8500, "category": "landmark", "wiki_query": "Hanoi Old Quarter", "unsplash_q": "Hanoi Old Quarter streets Vietnam"},
    {"name": "Lăng Chủ Tịch Hồ Chí Minh", "city": "Hà Nội", "googlePlaceId": "ChIJB7RbxaqrNTERa_HJpBZuDpk", "lat": 21.0369, "lng": 105.8349, "category": "landmark", "wiki_query": "Ho Chi Minh Mausoleum Hanoi", "unsplash_q": "Ho Chi Minh Mausoleum Vietnam"},
    {"name": "Nhà Hát Lớn Hà Nội", "city": "Hà Nội", "googlePlaceId": "ChIJ_3D0NHurNTERIJbRfbcfmPE", "lat": 21.0246, "lng": 105.8574, "category": "landmark", "wiki_query": "Hanoi Opera House", "unsplash_q": "Hanoi Opera House Vietnam"},
    {"name": "Cà Phê Trứng Hà Nội", "city": "Hà Nội", "googlePlaceId": "ChIJseed_egg_coffee_001", "lat": 21.0352, "lng": 105.8499, "category": "cafe", "wiki_query": "Egg coffee Hanoi Cafe Giang", "unsplash_q": "egg coffee Hanoi Vietnamese specialty"},
    # ── TP. Hồ Chí Minh ──
    {"name": "Nhà Thờ Đức Bà Sài Gòn", "city": "TP. Hồ Chí Minh", "googlePlaceId": "ChIJUfAfCOIpdTERplmXMXq_s2o", "lat": 10.7797, "lng": 106.6990, "category": "landmark", "wiki_query": "Notre-Dame Cathedral Basilica of Saigon", "unsplash_q": "Notre Dame Cathedral Saigon Ho Chi Minh City"},
    {"name": "Dinh Độc Lập", "city": "TP. Hồ Chí Minh", "googlePlaceId": "ChIJMbKlCOIpdTER0lk_ZQ4SLSQ", "lat": 10.7769, "lng": 106.6954, "category": "landmark", "wiki_query": "Reunification Palace Ho Chi Minh City", "unsplash_q": "Reunification Palace Saigon Vietnam"},
    {"name": "Chợ Bến Thành", "city": "TP. Hồ Chí Minh", "googlePlaceId": "ChIJUVmGHuIpdTERPEQv1zYg7sM", "lat": 10.7723, "lng": 106.6980, "category": "market", "wiki_query": "Ben Thanh Market Ho Chi Minh City", "unsplash_q": "Ben Thanh Market Saigon Vietnam"},
    {"name": "Bưu Điện Trung Tâm Sài Gòn", "city": "TP. Hồ Chí Minh", "googlePlaceId": "ChIJP3RYBOIpdTERvC1HrPrq89M", "lat": 10.7796, "lng": 106.6993, "category": "landmark", "wiki_query": "Saigon Central Post Office", "unsplash_q": "Saigon Central Post Office Vietnam"},
    {"name": "Phố Bùi Viện", "city": "TP. Hồ Chí Minh", "googlePlaceId": "ChIJzZ1vUuUpdTERfMR8bE_gvpI", "lat": 10.7677, "lng": 106.6924, "category": "landmark", "wiki_query": "", "unsplash_q": "Bui Vien Street Saigon nightlife Vietnam"},
    # ── Đà Nẵng ──
    {"name": "Cầu Rồng Đà Nẵng", "city": "Đà Nẵng", "googlePlaceId": "ChIJm7MgNiYDQjERQb34WFLwk8k", "lat": 16.0613, "lng": 108.2275, "category": "landmark", "wiki_query": "Dragon Bridge Da Nang Vietnam", "unsplash_q": "Dragon Bridge Da Nang Vietnam"},
    {"name": "Bà Nà Hills", "city": "Đà Nẵng", "googlePlaceId": "ChIJByfCCvADQjERv3jJTNuP5r0", "lat": 15.9972, "lng": 107.9882, "category": "tourist_attraction", "wiki_query": "Ba Na Hills Da Nang", "unsplash_q": "Ba Na Hills Golden Bridge Da Nang Vietnam"},
    {"name": "Bãi biển Mỹ Khê", "city": "Đà Nẵng", "googlePlaceId": "ChIJkYAv4hcDQjERfwb0dGJBAbE", "lat": 16.0631, "lng": 108.2475, "category": "beach", "wiki_query": "My Khe Beach Da Nang", "unsplash_q": "My Khe Beach Da Nang Vietnam"},
    {"name": "Ngũ Hành Sơn", "city": "Đà Nẵng", "googlePlaceId": "ChIJz-0GVDcCQjERQpSYk2VXEzE", "lat": 16.0033, "lng": 108.2628, "category": "tourist_attraction", "wiki_query": "Marble Mountains Da Nang Vietnam", "unsplash_q": "Marble Mountains Da Nang Vietnam"},
    # ── Hội An ──
    {"name": "Phố Cổ Hội An", "city": "Hội An", "googlePlaceId": "ChIJ_9H1GX_bQjERQRhHc6VNTIE", "lat": 15.8801, "lng": 108.3380, "category": "landmark", "wiki_query": "Hoi An Ancient Town Vietnam", "unsplash_q": "Hoi An Ancient Town lanterns Vietnam"},
    {"name": "Chùa Cầu Hội An", "city": "Hội An", "googlePlaceId": "ChIJcXkNGH_bQjER0-JAv6m6xQ4", "lat": 15.8773, "lng": 108.3259, "category": "landmark", "wiki_query": "Japanese Covered Bridge Hoi An", "unsplash_q": "Japanese Covered Bridge Hoi An Vietnam"},
    {"name": "Bánh Mì Phượng", "city": "Hội An", "googlePlaceId": "ChIJseed_banh_mi_001", "lat": 15.8795, "lng": 108.3335, "category": "bakery", "wiki_query": "Banh Mi Phuong Hoi An", "unsplash_q": "banh mi Vietnamese sandwich street food"},
    # ── Đà Lạt ──
    {"name": "Hồ Xuân Hương", "city": "Đà Lạt", "googlePlaceId": "ChIJL5aCZGJNSjERGdCT1Ev6rEw", "lat": 11.9384, "lng": 108.4361, "category": "landmark", "wiki_query": "Xuan Huong Lake Da Lat Vietnam", "unsplash_q": "Xuan Huong Lake Da Lat Vietnam"},
    {"name": "Thung Lũng Tình Yêu", "city": "Đà Lạt", "googlePlaceId": "ChIJr5oeaqZOSjERc-OFl7zJVAc", "lat": 11.9672, "lng": 108.4299, "category": "tourist_attraction", "wiki_query": "Valley of Love Da Lat Vietnam", "unsplash_q": "Valley of Love Da Lat Dalat Vietnam"},
    {"name": "Chợ Đà Lạt", "city": "Đà Lạt", "googlePlaceId": "ChIJFZ4-j1ZNSjERf5Y_HSnBpKo", "lat": 11.9423, "lng": 108.4415, "category": "market", "wiki_query": "Da Lat Market Vietnam", "unsplash_q": "Da Lat night market Dalat Vietnam"},
    # ── Nha Trang ──
    {"name": "Vịnh Nha Trang", "city": "Nha Trang", "googlePlaceId": "ChIJSXFOdHzBTTERiGCBHW0Rz54", "lat": 12.2388, "lng": 109.1967, "category": "beach", "wiki_query": "Nha Trang Bay Vietnam", "unsplash_q": "Nha Trang Bay beach Vietnam"},
    {"name": "Tháp Bà Ponagar", "city": "Nha Trang", "googlePlaceId": "ChIJhQ3gzHvBTTERZ_v6YXMK0X4", "lat": 12.2670, "lng": 109.1943, "category": "landmark", "wiki_query": "Po Nagar Towers Nha Trang", "unsplash_q": "Po Nagar Towers Cham Nha Trang Vietnam"},
    # ── Phú Quốc ──
    {"name": "Bãi Sao Phú Quốc", "city": "Phú Quốc", "googlePlaceId": "ChIJ_Qow3u5VRTERXMxk-Z0Jc0c", "lat": 10.0122, "lng": 104.0282, "category": "beach", "wiki_query": "Sao Beach Phu Quoc Vietnam", "unsplash_q": "Sao Beach Phu Quoc island Vietnam"},
    {"name": "Cáp Treo Hòn Thơm", "city": "Phú Quốc", "googlePlaceId": "ChIJjSC_mQFVRTERNS7LuSMJDgM", "lat": 9.9372, "lng": 104.0219, "category": "tourist_attraction", "wiki_query": "Hon Thom Cable Car Phu Quoc", "unsplash_q": "cable car sea cross Phu Quoc Vietnam"},
    # ── Huế ──
    {"name": "Đại Nội Huế", "city": "Huế", "googlePlaceId": "ChIJz93I36UgQjER8SiJaqgR1vU", "lat": 16.4698, "lng": 107.5796, "category": "landmark", "wiki_query": "Hue Imperial City Citadel Vietnam", "unsplash_q": "Hue Imperial Citadel Vietnam"},
    {"name": "Chùa Thiên Mụ", "city": "Huế", "googlePlaceId": "ChIJGXf4bfogQjERNi-W7u62GBY", "lat": 16.4537, "lng": 107.5497, "category": "landmark", "wiki_query": "Thien Mu Pagoda Hue Vietnam", "unsplash_q": "Thien Mu Pagoda Hue Vietnam"},
    {"name": "Lăng Khải Định", "city": "Huế", "googlePlaceId": "ChIJwSCyGHIfQjERMsO71Ydwfj8", "lat": 16.3993, "lng": 107.5966, "category": "landmark", "wiki_query": "Khai Dinh Tomb Hue Vietnam", "unsplash_q": "Khai Dinh Royal Tomb Hue Vietnam"},
    # ── Generic cafes/restaurants ──
    {"name": "The Coffee House", "city": "TP. Hồ Chí Minh", "googlePlaceId": "ChIJseed_tch_001", "lat": 10.7769, "lng": 106.7009, "category": "cafe", "wiki_query": "", "unsplash_q": "cozy cafe interior Vietnam coffee"},
    {"name": "Nhà hàng Phở Thìn", "city": "Hà Nội", "googlePlaceId": "ChIJseed_pho_thin_001", "lat": 21.0170, "lng": 105.8486, "category": "restaurant", "wiki_query": "", "unsplash_q": "pho noodle soup Vietnamese restaurant Hanoi"},
    {"name": "Bún Bò Huế O Xuân", "city": "Huế", "googlePlaceId": "ChIJseed_bun_bo_001", "lat": 16.4637, "lng": 107.5909, "category": "restaurant", "wiki_query": "", "unsplash_q": "bun bo hue spicy noodle soup Vietnamese food"},
    {"name": "Kem Bơ Đà Lạt", "city": "Đà Lạt", "googlePlaceId": "ChIJseed_kem_bo_001", "lat": 11.9410, "lng": 108.4430, "category": "cafe", "wiki_query": "", "unsplash_q": "avocado ice cream dessert Vietnam cafe"},
    {"name": "Nhà hàng Hải sản Nha Trang", "city": "Nha Trang", "googlePlaceId": "ChIJseed_seafood_001", "lat": 12.2388, "lng": 109.1997, "category": "restaurant", "wiki_query": "", "unsplash_q": "seafood restaurant Vietnam grilled fish"},
]

# ─── Wikimedia Commons ───────────────────────────────────────────────────────

def search_wikimedia(query: str, max_images: int = 5) -> list:
    if not query:
        return []
    params = {
        "action": "query",
        "generator": "search",
        "gsrnamespace": 6,
        "gsrsearch": f"{query} filetype:bitmap",
        "gsrlimit": max(10, max_images * 2),
        "prop": "imageinfo",
        "iiprop": "url|extmetadata|dimensions",
        "iiurlwidth": 800,
        "format": "json",
        "origin": "*",
    }
    try:
        resp = requests.get(WIKIMEDIA_API, params=params, timeout=10)
        resp.raise_for_status()
        pages = resp.json().get("query", {}).get("pages", {})
        results = []
        for page in pages.values():
            info = page.get("imageinfo", [{}])[0]
            url = info.get("thumburl") or info.get("url", "")
            if not url or not url.lower().endswith((".jpg", ".jpeg", ".png", ".webp")):
                continue
            meta = info.get("extmetadata", {})
            license_name = meta.get("LicenseShortName", {}).get("value", "Unknown")
            if any(x in license_name for x in ["CC", "Public", "PD"]):
                results.append({"url": url, "license": license_name, "source": "wikimedia", "isIllustrative": False})
            if len(results) >= max_images:
                break
        return results
    except Exception as e:
        print(f"  [Wikimedia] Lỗi: {e}")
        return []


# ─── Unsplash API ────────────────────────────────────────────────────────────

def search_unsplash(query: str, max_images: int = 3) -> list:
    if not UNSPLASH_KEY:
        print("  [Unsplash] Chưa có UNSPLASH_ACCESS_KEY — bỏ qua")
        return []
    try:
        resp = requests.get(
            UNSPLASH_API,
            params={"query": query, "per_page": max_images, "orientation": "landscape"},
            headers={"Authorization": f"Client-ID {UNSPLASH_KEY}"},
            timeout=10,
        )
        resp.raise_for_status()
        return [
            {
                "url": p["urls"]["regular"],
                "license": "Unsplash License",
                "source": "unsplash",
                "isIllustrative": True,
                "photographer": p.get("user", {}).get("name", ""),
            }
            for p in resp.json().get("results", [])
        ]
    except Exception as e:
        print(f"  [Unsplash] Lỗi: {e}")
        return []


# ─── Main ────────────────────────────────────────────────────────────────────

def seed_place(place: dict) -> dict:
    name = place["name"]
    print(f"\n→ {name} ({place['city']})")
    photos = []

    if place.get("wiki_query"):
        wm = search_wikimedia(place["wiki_query"], max_images=4)
        photos.extend(wm)
        print(f"  Wikimedia: {len(wm)} ảnh")
        time.sleep(0.3)

    if len(photos) < 2 and place.get("unsplash_q"):
        up = search_unsplash(place["unsplash_q"], max_images=max(2 - len(photos), 2))
        photos.extend(up)
        print(f"  Unsplash:  {len(up)} ảnh")
        time.sleep(0.5)

    return {
        "name": name,
        "city": place["city"],
        "googlePlaceId": place.get("googlePlaceId"),
        "lat": place.get("lat"),
        "lng": place.get("lng"),
        "category": place.get("category"),
        "photos": photos,
        "primaryPhoto": photos[0]["url"] if photos else None,
    }


def main():
    print("=" * 60)
    print("WeGo Seed Script — Ảnh địa điểm Việt Nam")
    print("=" * 60)
    if not UNSPLASH_KEY:
        print("⚠  UNSPLASH_ACCESS_KEY chưa set — chỉ dùng Wikimedia")
    print()

    results = [seed_place(p) for p in PLACES]

    OUTPUT_FILE.parent.mkdir(parents=True, exist_ok=True)
    with open(OUTPUT_FILE, "w", encoding="utf-8") as f:
        json.dump(results, f, ensure_ascii=False, indent=2)

    total = sum(len(r["photos"]) for r in results)
    covered = sum(1 for r in results if r["photos"])

    print()
    print("=" * 60)
    print(f"✅ {covered}/{len(PLACES)} địa điểm có ảnh — tổng {total} ảnh")
    print(f"   Output: {OUTPUT_FILE.resolve()}")
    print("=" * 60)


if __name__ == "__main__":
    main()
