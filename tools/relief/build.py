#!/usr/bin/env python3
"""지형 그림(높낮이 색 + 음영) 만들기 → assets/relief_korea.webp, assets/relief_world.webp
고도 자료: AWS Terrain Tiles(terrarium; SRTM·GMTED 등 공개 자료 합성, https://registry.opendata.aws/terrain-tiles/)
  고도(m) = R*256 + G + B/256 - 32768
지도 파일(data/korea.js·world.js)과 같은 도법·좌표로 다시 그려서, 땅 모양(시군구·나라 경계)으로 오려 냄.
  우리나라: TM(GRS80, 원점 38°N 127.5°E, 0.9996) → 지도 좌표는 경위선 교점에 맞춘 1차식(fit.json: 브라우저에서 뽑은 맞춤점)
  세계: 밀러 도법(지도 파일 geo 값)
쓰기: python3 tools/relief/build.py <fit.json> <타일 저장 폴더> [korea|world] [가로 픽셀]
필요: numpy pillow pyproj scipy
"""
import sys, os, json, math, re, io, urllib.request, subprocess, pathlib
import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import gaussian_filter, map_coordinates

ROOT = pathlib.Path(__file__).resolve().parents[2]
FIT = json.load(open(sys.argv[1])); TILES = sys.argv[2]; WHICH = sys.argv[3] if len(sys.argv) > 3 else "korea"
os.makedirs(TILES, exist_ok=True)

def tile(z, x, y):
    f = os.path.join(TILES, f"{z}_{x}_{y}.png")
    if not os.path.exists(f):
        u = f"https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"
        for k in range(4):
            try:
                open(f, "wb").write(urllib.request.urlopen(urllib.request.Request(u, headers={"User-Agent": "map-edu-research/1.0"}), timeout=60).read()); break
            except Exception as e:
                if k == 3: raise
    a = np.asarray(Image.open(f).convert("RGB"), dtype=np.float32)
    return a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768

def mosaic(z, x0, x1, y0, y1):
    return np.block([[tile(z, x, y) for x in range(x0, x1 + 1)] for y in range(y0, y1 + 1)])

def merc_px(lat, lon, z):  # 위경도 → 웹 메르카토르 전체 픽셀 좌표
    n = 256 * 2 ** z
    return (lon + 180) / 360 * n, (1 - np.log(np.tan(np.radians(lat)) + 1 / np.cos(np.radians(lat))) / math.pi) / 2 * n

def atlas(id):
    js = (ROOT / f"data/{id}.js").read_text()
    out = subprocess.run(["node", "-e", f"global.window={{}};require('{ROOT}/data/{id}.js');const A=window.ATLAS['{id}'];console.log(JSON.stringify({{w:A.w,h:A.h,geo:A.geo,d:A.units.map(u=>u.d)}}))"], capture_output=True, text=True).stdout
    return json.loads(out)

def land_mask(A, W, H, ss=2):
    im = Image.new("L", (W * ss, H * ss), 0); dr = ImageDraw.Draw(im); k = W * ss / A["w"]
    for d in A["d"]:
        for sub in re.findall(r"M[^M]*", d):
            pts = [(float(a) * k, float(b) * k) for a, b in re.findall(r"(-?[\d.]+)[ ,](-?[\d.]+)", sub)]
            if len(pts) >= 3: dr.polygon(pts, fill=255)
    return np.asarray(im.resize((W, H), Image.LANCZOS), dtype=np.float32) / 255

def ramp(e, stops):
    xs = [s[0] for s in stops]; cols = np.array([[int(s[1][i:i + 2], 16) for i in (1, 3, 5)] for s in stops], dtype=np.float32)
    return np.stack([np.interp(e, xs, cols[:, i]) for i in range(3)], -1)

def shade(e, cell_m, zf, az=315, alt=45):
    gy, gx = np.gradient(e); gx = gx / cell_m * zf; gy = gy / cell_m * zf
    slope = np.arctan(np.hypot(gx, gy)); aspect = np.arctan2(gy, -gx)
    azr, altr = math.radians(360 - az + 90), math.radians(alt)
    return np.clip(np.sin(altr) * np.cos(slope) + np.cos(altr) * np.sin(slope) * np.cos(azr - aspect), 0, 1)

def save(rgb, a, name, q):
    out = np.dstack([np.clip(rgb, 0, 255), a * 255]).astype(np.uint8)
    p = ROOT / f"assets/{name}.webp"; Image.fromarray(out, "RGBA").save(p, "WEBP", quality=q, method=6)
    print(name, out.shape[1], "x", out.shape[0], os.path.getsize(p) // 1024, "KB")

if WHICH == "korea":
    from pyproj import Transformer
    A = atlas("korea"); W = int(sys.argv[4]) if len(sys.argv) > 4 else 1400; H = round(W * A["h"] / A["w"])
    tf = Transformer.from_crs("EPSG:4326", "+proj=tmerc +lat_0=38 +lon_0=127.5 +k=0.9996 +ellps=GRS80 +x_0=0 +y_0=0", always_xy=True)
    S = np.array(FIT["r"]); tx, ty = tf.transform(S[:, 1], S[:, 0])
    a, b = np.polyfit(tx, S[:, 2], 1); c, d = np.polyfit(ty, S[:, 3], 1)
    print("fit err", np.abs(a * np.array(tx) + b - S[:, 2]).max(), np.abs(c * np.array(ty) + d - S[:, 3]).max())
    X, Y = np.meshgrid((np.arange(W) + .5) * A["w"] / W, (np.arange(H) + .5) * A["h"] / H)
    lon, lat = tf.transform((X - b) / a, (Y - d) / c, direction="INVERSE")
    Z = 9; px, py = merc_px(lat, lon, Z)
    x0, x1, y0, y1 = int(px.min() // 256), int(px.max() // 256), int(py.min() // 256), int(py.max() // 256)
    print("tiles", (x1 - x0 + 1) * (y1 - y0 + 1)); dem = mosaic(Z, x0, x1, y0, y1)
    e = map_coordinates(dem, [py - y0 * 256 - .5, px - x0 * 256 - .5], order=1, mode="nearest")
    cell = A["geo"]["km"] * 1000 * A["w"] / W
    e = np.maximum(e, 0); es = gaussian_filter(e, 1.0)
    hs = shade(es, cell, 3.0) * 0.65 + shade(gaussian_filter(e, 4), cell, 5.0) * 0.35  # 잔 굴곡 + 큰 산줄기
    col = ramp(gaussian_filter(e, 1.5), [(0, "#dcebc8"), (60, "#e6efd2"), (200, "#f2efd0"), (450, "#ecd8a8"), (800, "#d9b888"), (1200, "#c39a70"), (1900, "#a67c5a")])
    k = (hs - shade(np.zeros((2, 2)), 1, 1)[0, 0]) * 1.5  # 평지 = 0, 햇빛 받는 비탈 +, 그늘 -
    rgb = col * (1 + np.clip(k, -0.5, 0.22))[..., None]
    save(rgb, land_mask(A, W, H), "relief_korea", 78)
else:
    A = atlas("world"); g = A["geo"]; W = int(sys.argv[4]) if len(sys.argv) > 4 else 2000; H = round(W * A["h"] / A["w"])
    X, Y = np.meshgrid((np.arange(W) + .5) * A["w"] / W, (np.arange(H) + .5) * A["h"] / H)
    mx = X / g["K"] + g["minx"]; my = g["maxy"] - Y / g["K"]
    lon = (np.degrees(mx / g["R"]) + g["lon0"] + 180) % 360 - 180; lat = np.degrees(2.5 * (np.arctan(np.exp(0.8 * my / g["R"])) - math.pi / 4))
    S = np.array(FIT["world"]["r"])  # 맞춤점으로 식 확인
    chk = lambda la, lo: ((np.radians(((lo - g["lon0"] + 180) % 360) - 180) * g["R"] - g["minx"]) * g["K"], (g["maxy"] - g["R"] * 1.25 * np.log(np.tan(math.pi / 4 + 0.4 * np.radians(la)))) * g["K"])
    cx, cy = chk(S[:, 0], S[:, 1]); print("miller err", np.abs(cx - S[:, 2]).max(), np.abs(cy - S[:, 3]).max())
    Z = 4; n = 2 ** Z; dem = mosaic(Z, 0, n - 1, 0, n - 1)
    px, py = merc_px(np.clip(lat, -85, 85), lon, Z)
    e = map_coordinates(dem, [py - .5, px - .5], order=1, mode="nearest")
    e = np.maximum(e, 0); cell = 40075000 / W * 0.75
    hs = shade(gaussian_filter(e, 0.8), cell, 9.0) * 0.6 + shade(gaussian_filter(e, 3), cell, 14.0) * 0.4
    col = ramp(gaussian_filter(e, 1.2), [(0, "#e6efd6"), (150, "#edf2de"), (500, "#f4f1dc"), (1000, "#f1e4c2"), (2000, "#e2c9a0"), (3500, "#cfad84"), (5500, "#b8916c")])
    k = (hs - shade(np.zeros((2, 2)), 1, 1)[0, 0]) * 1.15
    rgb = col * (1 + np.clip(k, -0.42, 0.25))[..., None]
    save(rgb, land_mask(A, W, H), "relief_world", 76)
