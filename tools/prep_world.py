# 세계 지도 원본(Natural Earth, 한국 시각판)에 게임용 이름·대륙을 붙이는 스크립트
# 사용: python3 tools/prep_world.py <ne_10m_admin_0_countries_kor.geojson> <출력.geojson>
#
# - 이름: Natural Earth의 한글 이름(NAME_KO)을 쓰되, 교과서에서 쓰는 이름으로 몇 곳 바꿈
# - 대륙: 6대륙 + 남극. '대양'으로 분류된 섬나라는 가까운 대륙으로 옮김
# - 문제로 낼 곳(quiz): 주권 국가 위주. 무주지·암초·속령·영유가 정리되지 않은 곳은 지도에는 그리되 문제로 내지 않음
import json, sys

src, out = sys.argv[1], sys.argv[2]
d = json.load(open(src, encoding="utf-8"))

NAME_FIX = {"PRK": "북한", "CHN": "중국", "TWN": "타이완", "TUR": "튀르키예", "VAT": "바티칸"}
CONT = {"Asia": "as", "Europe": "eu", "Africa": "af", "North America": "na", "South America": "sa", "Oceania": "oc", "Antarctica": "an"}
CONT_FIX = {"MUS": "af", "SYC": "af", "MDV": "as", "IOT": "as"}
NOT_QUIZ = {
    "BRT", "SCR", "PGA", "BRI", "IOT",  # 무주지·암초·작은 섬
    "GIB", "GGY", "JEY", "IMN", "ALD", "MAC", "HKG", "FLK", "GRL", "SXM", "ABW", "CUW",  # 속령·특별행정구
    "ATA",  # 남극
    "SAH", "PSX",  # 영유가 정리되지 않은 곳
}
QUIZ_TYPES = {"Sovereign country", "Country", "Sovereignty", "Disputed"}

# 함께 받아 줄 이름(빈 지도 채우기·이름 쓰기): 영어 이름·약칭·국가 코드 + 흔히 쓰는 다른 이름
EN_EXTRA = {
    "USA": ["America", "US", "United States"], "GBR": ["UK", "Britain", "Great Britain", "England"], "KOR": ["Korea", "South Korea"],
    "PRK": ["North Korea"], "NLD": ["Holland"], "CZE": ["Czech Republic", "Czechia"], "CIV": ["Ivory Coast"], "MMR": ["Burma"],
    "SWZ": ["Swaziland"], "TUR": ["Turkey", "Turkiye"], "ARE": ["UAE", "Emirates"], "COD": ["DR Congo", "DRC"], "VAT": ["Vatican"],
    "RUS": ["Russia"], "CHN": ["China"], "TWN": ["Taiwan"], "MKD": ["Macedonia"], "CPV": ["Cape Verde"], "TLS": ["East Timor"],
}
KO_EXTRA = {"ARE": ["아랍에미리트연합", "아랍에미레이트", "UAE"], "USA": ["미합중국", "아메리카합중국"], "GBR": ["영국연방", "잉글랜드"]}
KO_SKIP = {"TUR"}  # 옛 이름(터키)은 채우지 않고 '지금은 튀르키예'라고 알려 줌(index.html ATLAS_TEXT.world.old)
def alt_names(p, a3, name):
    out = []
    if a3 not in KO_SKIP and p.get("NAME_KO") and p["NAME_KO"] != name: out.append(p["NAME_KO"])
    out += KO_EXTRA.get(a3, [])
    for k in ("NAME_EN", "NAME", "NAME_LONG", "FORMAL_EN", "ISO_A3", "ADM0_A3"):  # 약칭(ABBREV: "Mor." 등)은 나라끼리 겹칠 수 있어 뺌
        v = p.get(k)
        if v and v not in ("-99", "-099") and v not in out: out.append(v)
    out += [v for v in EN_EXTRA.get(a3, []) if v not in out]
    return out

feats = []
for f in d["features"]:
    p = f["properties"]
    a3 = p["ADM0_A3"]
    cont = CONT_FIX.get(a3) or CONT.get(p["CONTINENT"])
    if not cont:
        continue
    feats.append({"type": "Feature", "geometry": f["geometry"], "properties": {
        "c": a3, "n": NAME_FIX.get(a3, p["NAME_KO"]), "g": cont, "alt": alt_names(p, a3, NAME_FIX.get(a3, p["NAME_KO"])), "a2": next((v for v in (p.get("ISO_A2_EH"), p.get("ISO_A2")) if v and v not in ("-99", "-1")), ""),
        "quiz": int(p["TYPE"] in QUIZ_TYPES and a3 not in NOT_QUIZ),
    }})
json.dump({"type": "FeatureCollection", "features": feats}, open(out, "w", encoding="utf-8"), ensure_ascii=False)
print("나라·지역", len(feats), "문제 후보", sum(f["properties"]["quiz"] for f in feats))
