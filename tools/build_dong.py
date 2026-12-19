# 읍면동 지도집 파일(data/dong/<시도코드>.js) 만들기 — tools/make_dong.sh가 시도마다 부름
# 사용: python3 tools/build_dong.py <작업폴더> <출력 .js> <시도코드>
# 지도집(atlas) 형식은 우리나라·세계 지도와 같음: 묶음(groups: 시군구) → 단위(units: 읍면동)
#   작업폴더: full.json(단순화 전), units.json(단순화), uline.json(읍면동 경계선), sline.json(시군구 경계선)
# 하는 일: 단순화로 사라진 섬 되살리기(0.3㎢ 이상 + 독도), 이웃 계산, 화면 좌표(가로 1000)로 바꾸기
import json, math, sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from coast import coast_path, DONG_TOL_M

work, out, SIDO = sys.argv[1], sys.argv[2], sys.argv[3]
load = lambda n: json.load(open(os.path.join(work, n), encoding="utf-8"))
full, simp, uline, sline = load("full.json"), load("units.json"), load("uline.json"), load("sline.json")
MIN_ISLAND = 300_000  # 0.3㎢
DOKDO = (1387500, 1924750)
polys_of = lambda g: g["coordinates"] if g["type"] == "MultiPolygon" else [g["coordinates"]]

def area(r): return sum(r[i][0] * r[i + 1][1] - r[i + 1][0] * r[i][1] for i in range(len(r) - 1)) / 2
def centroid(r):
    a = area(r)
    if abs(a) < 1e-9: return sum(p[0] for p in r) / len(r), sum(p[1] for p in r) / len(r)
    cx = cy = 0
    for i in range(len(r) - 1):
        f = r[i][0] * r[i + 1][1] - r[i + 1][0] * r[i][1]
        cx += (r[i][0] + r[i + 1][0]) * f; cy += (r[i][1] + r[i + 1][1]) * f
    return cx / (6 * a), cy / (6 * a)
def inside(pt, r):
    x, y = pt; c = False
    for i in range(len(r) - 1):
        x1, y1 = r[i]; x2, y2 = r[i + 1]
        if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1) + x1: c = not c
    return c
def small_ring(r):
    n = len(r) - 1; step = max(1, n // 8)
    return r[:-1:step] + [r[0]]

feats = [f for f in simp["features"] if f["geometry"]]
simp_by = {f["properties"]["unit"]: f for f in feats}
added = 0
for f in full["features"]:
    sf = simp_by.get(f["properties"]["unit"])
    if not sf or not f["geometry"]: continue
    souts = [p[0] for p in polys_of(sf["geometry"])]
    for poly in polys_of(f["geometry"]):
        r = poly[0]; a = abs(area(r)); c = centroid(r)
        must = math.hypot(c[0] - DOKDO[0], c[1] - DOKDO[1]) < 5000
        if (a < MIN_ISLAND and not must) or any(inside(c, sr) for sr in souts): continue
        g = sf["geometry"]
        if g["type"] == "Polygon": g["type"], g["coordinates"] = "MultiPolygon", [g["coordinates"]]
        g["coordinates"].append([small_ring(r)]); added += 1

xs = [x for f in feats for p in polys_of(f["geometry"]) for x, _ in p[0]]
ys = [y for f in feats for p in polys_of(f["geometry"]) for _, y in p[0]]
minx, maxx, miny, maxy = min(xs), max(xs), min(ys), max(ys)
PAD = (maxx - minx) * 0.02
minx -= PAD; maxx += PAD; miny -= PAD; maxy += PAD
W = 1000; K = W / (maxx - minx); H = round((maxy - miny) * K)
T = lambda x, y: (round((x - minx) * K, 1), round((maxy - y) * K, 1))
fmt = lambda v: ("%.1f" % v).rstrip("0").rstrip(".")
def ring_path(r):
    out_, last = [], None
    for p in (T(*q) for q in r[:-1]):
        if p != last: out_.append(p)
        last = p
    return "M" + "L".join(fmt(x) + " " + fmt(y) for x, y in out_) + "Z" if len(out_) >= 3 else ""
def lines_path(fc):
    s = ""
    geoms = [f["geometry"] for f in fc["features"]] if "features" in fc else fc.get("geometries", [])
    for g in (g for g in geoms if g):
        for line in (g["coordinates"] if g["type"] == "MultiLineString" else [g["coordinates"]]):
            s += "M" + "L".join(fmt(x) + " " + fmt(y) for x, y in (T(*p) for p in line))
    return s

owner = {}
for f in feats:
    for poly in polys_of(f["geometry"]):
        for r in poly:
            for p in r[:-1]: owner.setdefault((p[0], p[1]), set()).add(f["properties"]["unit"])
pair = {}
for us in owner.values():
    us = sorted(us)
    for i in range(len(us)):
        for j in range(i + 1, len(us)): pair[(us[i], us[j])] = pair.get((us[i], us[j]), 0) + 1
nb = {}
for (a, b), n in pair.items():
    if n >= 2: nb.setdefault(a, set()).add(b); nb.setdefault(b, set()).add(a)

units, grps = [], {}
for f in sorted(feats, key=lambda f: f["properties"]["unit"]):
    p = f["properties"]
    big = max((pl[0] for pl in polys_of(f["geometry"])), key=lambda r: abs(area(r)))
    cx, cy = T(*centroid(big))
    d = "".join(ring_path(r) for pl in polys_of(f["geometry"]) for r in pl)
    if not d: continue
    units.append({"c": p["unit"], "n": p["unitnm"], "g": p["grp"], "d": d, "x": cx, "y": cy, "nb": sorted(nb.get(p["unit"], []))})
    g = grps.setdefault(p["grp"], {"c": p["grp"], "n": p["grpnm"], "short": p["grpnm"], "pts": []})
    g["pts"].append((cx, cy, abs(area(big))))
    sidonm = p["sidonm"]
groups = []
for g in grps.values():
    tw = sum(w for *_, w in g["pts"]) or 1
    g["x"] = round(sum(x * w for x, _, w in g["pts"]) / tw, 1); g["y"] = round(sum(y * w for _, y, w in g["pts"]) / tw, 1)
    del g["pts"]; groups.append(g)
groups.sort(key=lambda g: g["c"])
marks = [{"n": "독도", "x": T(*DOKDO)[0], "y": T(*DOKDO)[1]}] if SIDO == "47" else []
data = {"id": "dong" + SIDO, "name": sidonm, "groupName": "시군구", "unitName": "읍면동", "allName": sidonm + " 전체", "sido": SIDO,
        "ver": "2026-07-01", "src": "통계청 SGIS 행정동 경계를 admdongkor(MIT)가 정리한 자료를 가공",
        "w": W, "h": H, "geo": {"proj": "tm", "km": round(1 / K / 1000, 6)}, "grat": {"d": "", "eq": "", "labels": []},
        "units": units, "groups": groups, "marks": marks, "uline": lines_path(uline), "sline": lines_path(sline), "coast": coast_path(units, tol=DONG_TOL_M * K)}  # 해안선: tools/coast.py
with open(out, "w", encoding="utf-8") as fo:
    fo.write("// 자동 생성 파일(tools/build_dong.py). 직접 고치지 마세요.\n")
    fo.write("// 경계 출처: 통계청 SGIS 행정동 경계 → vuski/admdongkor ver20260701(MIT) 가공\n")
    fo.write(f'(window.ATLAS = window.ATLAS || {{}})["dong{SIDO}"] = ' + json.dumps(data, ensure_ascii=False, separators=(",", ":")) + ";\n")
print(sidonm, "읍면동", len(units), "시군구", len(groups), "되살린 섬", added, "크기", os.path.getsize(out) // 1024, "KB", "이웃 없음", sum(1 for u in units if not u["nb"]))
