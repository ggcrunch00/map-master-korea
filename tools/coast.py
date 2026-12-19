#!/usr/bin/env python3
"""해안선(땅과 바다가 만나는 바깥 테두리) 만들기.

지도집의 uline·sline 은 안쪽 경계선(innerlines)뿐이라 땅 바깥 테두리가 없어요. 바다와 땅의 밝기 차이는 1.2:1 이라 해안선이 따로 필요해요.
단위(units)의 윤곽을 이루는 선분 가운데 '딱 한 단위에만 속한 것'이 바깥 테두리예요(두 단위가 나누는 선분은 안쪽 경계).
mapshaper 로 합친 단위들은 같은 꼭짓점을 나누므로 선분이 정확히 맞아요. 단순화 뒤에 되살린 작은 섬은 혼자라 통째로 테두리가 돼요.

  - build_map.py·build_world.py·build_dong.py 가 지도집을 만들 때 `coast_path(units)` 를 불러 data["coast"] 에 넣어요.
  - 이미 만들어 둔 자료에는 (mapshaper·내려받기 없이) 저장소 폴더에서  python3 tools/coast.py  로 coast 만 더해요(여러 번 돌려도 같음).
  - 세계 지도는 위아래·좌우로 잘린 가장자리(지도 틀)에 놓인 선분은 해안선이 아니라 빼요.
"""
import glob, json, math, os, re, sys

# 점을 덜어 내는 허용 오차(지도 단위, 지도 가로 1000). 해안선은 땅 아래에 깔려 바깥 1px 만 보이므로 이 정도 어긋남은 눈에 안 띄어요.
# 점 수가 그리는 시간에 거의 그대로 비례해서(느린 기기에서 세계 지도 끌기: 17,600점 → 프레임 27ms, 10,100점 → 17ms) 큰 지도는 덜어 내요.
TOL = {"world": 0.3, "korea": 0.15}
DONG_TOL_M = 70  # 읍면동 지도(단순화 간격 90m)는 70m. 지도 단위로는 70m × (1m 가 몇 단위인지). 12(전남광주)는 섬이 많아 이 이상 덜지 않으면 끌기가 느려져요

TOK = re.compile(r"[MLZ]|-?[0-9.]+")


def rings_of(d):
    """경로 글자(M x yL x y…Z)를 고리(점 목록)들로."""
    rings, cur, nums = [], None, []
    toks = TOK.findall(d)
    i = 0
    while i < len(toks):
        t = toks[i]
        if t in "ML":
            if t == "M":
                if cur and len(cur) > 2: rings.append(cur)
                cur = []
            cur.append((toks[i + 1], toks[i + 2])); i += 3
        else:  # Z
            if cur and len(cur) > 2: rings.append(cur)
            cur = None; i += 1
    if cur and len(cur) > 2: rings.append(cur)
    return rings


def dp(pts, tol):
    """더글러스-포이커 단순화(양 끝점은 지킴)."""
    if len(pts) < 3: return pts
    a, b = pts[0], pts[-1]
    dx, dy = b[0] - a[0], b[1] - a[1]
    L = math.hypot(dx, dy)
    dmax, idx = 0.0, 0
    for i in range(1, len(pts) - 1):
        px, py = pts[i]
        d = abs(dy * (px - a[0]) - dx * (py - a[1])) / L if L else math.hypot(px - a[0], py - a[1])
        if d > dmax: dmax, idx = d, i
    if dmax > tol: return dp(pts[:idx + 1], tol)[:-1] + dp(pts[idx:], tol)
    return [a, b]


def simplify(pts, tol):
    if not tol: return pts
    if pts[0] == pts[-1] and len(pts) > 8:  # 닫힌 고리는 반으로 나눠 각각 단순화
        m = len(pts) // 2
        return dp(pts[:m + 1], tol)[:-1] + dp(pts[m:], tol)
    return dp(pts, tol)


def coast_path(units, w=None, h=None, tol=0):
    """units: [{'c':…, 'd':…}, …] → 해안선 경로 글자. tol: 점을 덜어 내는 허용 오차(지도 단위)."""
    owner = {}  # 선분 → 그 선분을 가진 단위 집합
    for u in units:
        for r in rings_of(u["d"]):
            n = len(r)
            for k in range(n):
                a, b = r[k], r[(k + 1) % n]
                if a == b: continue
                e = (a, b) if a < b else (b, a)
                owner.setdefault(e, set()).add(u["c"])
    edges = [e for e, o in owner.items() if len(o) == 1]
    if w and h:  # 지도 틀 위의 선분(세계 지도의 잘린 가장자리)은 뺌
        def on_frame(e):
            (x1, y1), (x2, y2) = [(float(p[0]), float(p[1])) for p in e]
            return (x1 <= 0.05 and x2 <= 0.05) or (x1 >= w - 0.05 and x2 >= w - 0.05) or (y1 <= 0.05 and y2 <= 0.05) or (y1 >= h - 0.05 and y2 >= h - 0.05)
        edges = [e for e in edges if not on_frame(e)]
    adj = {}
    for a, b in edges:
        adj.setdefault(a, []).append(b); adj.setdefault(b, []).append(a)
    seen, out = set(), []
    key = lambda a, b: (a, b) if a < b else (b, a)

    def walk(start, nxt):
        pts = [start]
        prev, cur = start, nxt
        seen.add(key(prev, cur))
        while True:
            pts.append(cur)
            if cur == start: break
            more = [n for n in adj[cur] if key(cur, n) not in seen]
            if not more: break
            n = more[0]; seen.add(key(cur, n)); prev, cur = cur, n
        return pts
    # 끝점(이웃이 1개 또는 3개 이상)에서 먼저 시작해야 선이 끊기지 않고 길게 이어짐
    order = sorted(adj, key=lambda p: (len(adj[p]) == 2, p))
    for p in order:
        for n in adj[p]:
            if key(p, n) not in seen: out.append(walk(p, n))
    fmt = lambda v: ("%.2f" % v).rstrip("0").rstrip(".")
    res = []
    for pts in out:
        q = simplify([(float(x), float(y)) for x, y in pts], tol) if tol else None
        res.append("M" + "L".join((fmt(x) + " " + fmt(y)) for x, y in q) if q else "M" + "L".join(x + " " + y for x, y in pts))
    return "".join(res)


def patch(path):
    s = open(path, encoding="utf8").read()
    i = s.index("= {") + 2; j = s.rindex("}") + 1
    d = json.loads(s[i:j])
    d["coast"] = coast_path(d["units"], d["w"], d["h"] if d["id"] == "world" else None, TOL.get(d["id"]) or (DONG_TOL_M / (d["geo"]["km"] * 1000) if d["id"].startswith("dong") else 0))
    out = s[:i] + json.dumps(d, ensure_ascii=False, separators=(",", ":")) + s[j:]
    open(path, "w", encoding="utf8").write(out)
    return len(d["coast"])


if __name__ == "__main__":
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    for f in sorted(glob.glob(os.path.join(root, "data", "*.js")) + glob.glob(os.path.join(root, "data", "dong", "*.js"))):
        if not re.search(r"ATLAS", open(f, encoding="utf8").read(400)): continue
        n = patch(f)
        print(os.path.relpath(f, root), "해안선", n // 1024, "KB")
