# 경위선(위도·경도선) 원본 만들기 — 투영 전(경도·위도) GeoJSON 선
# 사용: python3 tools/make_graticule.py <서경 동경 남위 북위 간격> <출력.geojson>
#   예) 우리나라: 124 132 33 39 1   세계: -180 180 -60 60 30
# 각 선에는 이름표(lab: "37°N", "127°E")와 종류(k: lat/lon, eq: 적도)가 붙음
import json, sys

w, e, s, n, step = map(float, sys.argv[1:6])
out = sys.argv[6]
feats = []
def lab_lat(v): return "0°" if v == 0 else f"{abs(v):g}°{'N' if v > 0 else 'S'}"
def lab_lon(v):
    v = ((v + 180) % 360) - 180
    return "180°" if abs(v) == 180 else "0°" if v == 0 else f"{abs(v):g}°{'E' if v > 0 else 'W'}"
lat = s
while lat <= n + 1e-9:
    pts = [[w + i * (e - w) / 200, lat] for i in range(201)]  # 곡선이 되도록 잘게 나눔
    feats.append({"type": "Feature", "properties": {"k": "eq" if lat == 0 else "lat", "lab": lab_lat(lat)}, "geometry": {"type": "LineString", "coordinates": pts}})
    lat += step
lon = w
while lon <= e + 1e-9:
    pts = [[lon, s + i * (n - s) / 200] for i in range(201)]
    feats.append({"type": "Feature", "properties": {"k": "lon", "lab": lab_lon(lon)}, "geometry": {"type": "LineString", "coordinates": pts}})
    lon += step
json.dump({"type": "FeatureCollection", "features": feats}, open(out, "w"))
print("경위선", len(feats))
