#!/usr/bin/env bash
# 세계 지도집(data/world.js) 다시 만들기 — 저장소 폴더에서: bash tools/make_world.sh
# 1) Natural Earth 한국 시각판 나라 경계 받기  2) 이름·대륙 붙이기  3) 넓이 재기·투영·단순화(mapshaper)  4) 화면 좌표·이웃 계산
set -euo pipefail
W=$(mktemp -d)
(cd tools && npm install --silent)
curl -sSL -o "$W/src.geojson" "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_admin_0_countries_kor.geojson"
python3 tools/prep_world.py "$W/src.geojson" "$W/in.geojson"
# 태평양 중심(가운데 경도 150°E) 로빈슨 도법 — 우리나라 교과서 세계지도처럼
P='+proj=robin +lon_0=150'
MS=tools/node_modules/.bin/mapshaper
$MS -i "$W/in.geojson" name=units -each 'km2=Math.round(this.area/1e6)' -proj "$P" -simplify interval=6000 keep-shapes \
  -o "$W/units.json" format=geojson precision=100 \
  -innerlines + name=uline -o "$W/uline.json" format=geojson precision=100 target=uline \
  -dissolve g target=units + name=cont -innerlines target=cont + name=sline -o "$W/sline.json" format=geojson precision=100 target=sline
# 경위선: 같은 투영으로 바꿔 둠
python3 tools/make_graticule.py -180 180 -60 60 30 "$W/grat_in.geojson"
$MS -i "$W/grat_in.geojson" -proj "$P" -o "$W/grat.json" format=geojson precision=100
python3 tools/build_world.py "$W" data/world.js
echo "확인: 독도가 대한민국(KOR) 안에 있는지, 문제로 낼 나라 수"
