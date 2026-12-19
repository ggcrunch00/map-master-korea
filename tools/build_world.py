# 세계 지도집 파일(data/world.js) 만들기
# 사용: python3 tools/build_world.py <작업폴더> <출력 world.js>
#   작업폴더: mapshaper로 만든 units.json(나라, 투영·단순화), uline.json(나라 경계선), sline.json(대륙 경계선)
# 지도집(atlas) 형식은 우리나라(tools/build_map.py)와 같음: 묶음(groups: 대륙) → 단위(units: 나라)
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from coast import coast_path, TOL

work, out = sys.argv[1], sys.argv[2]
load = lambda n: json.load(open(os.path.join(work, n), encoding="utf-8"))
units_fc, uline, sline = load("units.json"), load("uline.json"), load("sline.json")

MIN_QUIZ_KM2 = 1000  # 이보다 작은 나라는 세계 지도에서 누르기 어려워 일단 문제에서 뺌(나중에 누르는 동그라미로 보완)
GROUPS = [("as", "아시아"), ("eu", "유럽"), ("af", "아프리카"), ("na", "북아메리카"), ("sa", "남아메리카"), ("oc", "오세아니아"), ("an", "남극")]
GROUP_ALT = {"as": ["Asia"], "eu": ["Europe"], "af": ["Africa"], "na": ["North America", "북미"], "sa": ["South America", "남미"], "oc": ["Oceania"], "an": ["Antarctica"]}

polys_of = lambda g: g["coordinates"] if g["type"] == "MultiPolygon" else [g["coordinates"]]
def area(r): return sum(r[i][0] * r[i + 1][1] - r[i + 1][0] * r[i][1] for i in range(len(r) - 1)) / 2
def centroid(r):
    a = area(r)
    if abs(a) < 1e-9: return sum(p[0] for p in r) / len(r), sum(p[1] for p in r) / len(r)
    cx = cy = 0
    for i in range(len(r) - 1):
        k = r[i][0] * r[i + 1][1] - r[i + 1][0] * r[i][1]
        cx += (r[i][0] + r[i + 1][0]) * k; cy += (r[i][1] + r[i + 1][1]) * k
    return cx / (6 * a), cy / (6 * a)

feats = [f for f in units_fc["features"] if f["geometry"]]
xs = [x for f in feats for p in polys_of(f["geometry"]) for x, _ in p[0]]
ys = [y for f in feats for p in polys_of(f["geometry"]) for _, y in p[0]]
minx, maxx, miny, maxy = min(xs), max(xs), min(ys), max(ys)
W = 1000; K = W / (maxx - minx); H = round((maxy - miny) * K)
T = lambda x, y: (round((x - minx) * K, 2), round((maxy - y) * K, 2))
fmt = lambda v: ("%.2f" % v).rstrip("0").rstrip(".")

def ring_path(r):
    pts, last = [], None
    for p in (T(*q) for q in r[:-1]):
        if p != last: pts.append(p)
        last = p
    return "M" + "L".join(fmt(x) + " " + fmt(y) for x, y in pts) + "Z" if len(pts) >= 3 else ""

def lines_path(fc):
    geoms = [f["geometry"] for f in fc["features"]] if "features" in fc else fc["geometries"]
    s = ""
    for g in geoms:
        if not g: continue
        for line in (g["coordinates"] if g["type"] == "MultiLineString" else [g["coordinates"]]):
            s += "M" + "L".join(fmt(x) + " " + fmt(y) for x, y in (T(*p) for p in line))
    return s

# 경위선: 선 경로와 눈금 숫자용 점들
def grat_out():
    path = os.path.join(work, "grat.json")
    if not os.path.exists(path): return {"d": "", "eq": "", "labels": []}
    g = json.load(open(path, encoding="utf-8"))
    d, eq, labels = "", "", []
    for f in g["features"]:
        geom = f["geometry"]
        if not geom: continue
        parts = geom["coordinates"] if geom["type"] == "MultiLineString" else [geom["coordinates"]]
        k, lab = f["properties"]["k"], f["properties"]["lab"]
        for line in parts:
            pts = [T(*p) for p in line]
            seg = "M" + "L".join(fmt(x) + " " + fmt(y) for x, y in pts)
            if k == "eq": eq += seg
            else: d += seg
        # 화면에서 눈금 숫자를 가장자리에 붙이려고 선 위 점을 몇 개 남김(위선은 x순, 경선은 y순)
        pts = sorted((T(*p) for line in parts for p in line), key=(lambda q: q[1]) if k == "lon" else (lambda q: q[0]))
        step = max(1, len(pts) // 40)
        labels.append({"t": lab, "k": "lon" if k == "lon" else "lat", "p": [list(q) for q in pts[::step]] + [list(pts[-1])]})
    return {"d": d, "eq": eq, "labels": labels}

# 이웃(국경이 맞닿은 나라): 단순화 뒤 같은 꼭짓점을 2개 이상 나누면 이웃
owner = {}
for f in feats:
    for p in polys_of(f["geometry"]):
        for r in p:
            for q in r[:-1]: owner.setdefault((q[0], q[1]), set()).add(f["properties"]["c"])
pair = {}
for us in owner.values():
    us = sorted(us)
    for i in range(len(us)):
        for j in range(i + 1, len(us)): pair[(us[i], us[j])] = pair.get((us[i], us[j]), 0) + 1
nb = {}
for (a, b), n in pair.items():
    if n >= 2: nb.setdefault(a, set()).add(b); nb.setdefault(b, set()).add(a)

# 단순화로 사라진 울릉도·독도를 대한민국에 다시 넣음. 너무 작아 점이 되면 작은 마름모로 그림(누를 수 있게)
keep = load("kor_keep.json")["features"] if os.path.exists(os.path.join(work, "kor_keep.json")) else []
def keep_path(f):
    r = polys_of(f["geometry"])[0][0]
    pts = [T(*q) for q in r]
    if max(x for x, _ in pts) - min(x for x, _ in pts) > 0.3: return ring_path(r)
    x, y = T(*centroid(r)); k = 0.25
    return "M%s %sL%s %sL%s %sL%s %sZ" % tuple(fmt(v) for v in (x, y - k, x + k, y, x, y + k, x - k, y))
units, gpts = [], {}
for f in sorted(feats, key=lambda f: f["properties"]["n"]):
    p = f["properties"]
    big = max((pl[0] for pl in polys_of(f["geometry"])), key=lambda r: abs(area(r)))
    x, y = T(*centroid(big))
    d = "".join(ring_path(r) for pl in polys_of(f["geometry"]) for r in pl)
    if p["c"] == "KOR": d += "".join(keep_path(k) for k in keep)
    if not d: continue
    quiz = bool(p["quiz"]) and p["km2"] >= MIN_QUIZ_KM2
    alt = p["alt"] if isinstance(p.get("alt"), list) else json.loads(p.get("alt") or "[]")
    units.append({"c": p["c"], "n": p["n"], "alt": alt, "a2": (p.get("a2") or "").lower(), "g": p["g"], "d": d, "x": x, "y": y, "nb": sorted(nb.get(p["c"], [])), "km2": p["km2"], "quiz": quiz})
    gpts.setdefault(p["g"], []).append((x, y, abs(area(big))))

groups = []
for code, name in GROUPS:
    pts = gpts.get(code, [])
    tw = sum(w for *_, w in pts) or 1
    groups.append({"c": code, "n": name, "short": name, "alt": GROUP_ALT.get(code, []), "x": round(sum(x * w for x, _, w in pts) / tw, 1), "y": round(sum(y * w for _, y, w in pts) / tw, 1), "quiz": code != "an"})

data = {"id": "world", "name": "세계", "groupName": "대륙", "unitName": "나라", "ver": "Natural Earth 5.2 (한국 시각판)",
        "src": "Natural Earth(퍼블릭 도메인) 한국 시각판 나라 경계를 밀러 도법·태평양 중심(150°E), 남위 58°~북위 84°으로 가공",
        "w": W, "h": H,
        # 화면 좌표 → 경위도 되돌리기(거리 계산용): x_m = X/K + minx, y_m = maxy - Y/K, 밀러 도법(구 반지름 R, 중심 경도 lon0)
        "geo": {"proj": "mill", "K": K, "minx": minx, "maxy": maxy, "R": 6378137, "lon0": 150},
        "grat": grat_out(), "units": units, "groups": groups, "marks": [],
        "uline": lines_path(uline), "sline": lines_path(sline), "coast": coast_path(units, W, H, TOL["world"])}  # 해안선: tools/coast.py(지도 틀 위의 선분은 뺌)
with open(out, "w", encoding="utf-8") as fo:
    fo.write("// 자동 생성 파일(tools/build_world.py). 직접 고치지 마세요.\n")
    fo.write("// 경계 출처: Natural Earth(퍼블릭 도메인) 한국 시각판. 독도는 대한민국 영역에 들어 있음\n")
    fo.write("(window.ATLAS = window.ATLAS || {}).world = " + json.dumps(data, ensure_ascii=False, separators=(",", ":")) + ";\n")
q = [u for u in units if u["quiz"]]
print("나라·지역", len(units), "문제로 낼 나라", len(q), "크기", os.path.getsize(out) // 1024, "KB", "화면", W, "x", H)
print("대륙별 문제 수", {g: sum(1 for u in q if u["g"] == g) for g, _ in GROUPS})
print("작아서 문제에서 뺀 나라", sorted(u["n"] for u in units if not u["quiz"] and u["km2"] < MIN_QUIZ_KM2 and u["c"] not in ("ATA",)))
