#!/usr/bin/env bash
# 세계 지도집(data/world.js) 다시 만들기 — 저장소 폴더에서: bash tools/make_world.sh [출력 파일]
#   도법은 WORLD_PROJ로 바꿀 수 있음(기본: 밀러 도법, 태평양 중심). 예) WORLD_PROJ='+proj=merc +lon_0=150' bash tools/make_world.sh
# 1) Natural Earth 한국 시각판 나라 경계 받기  2) 이름·대륙 붙이기  3) 넓이 재기·투영·단순화(mapshaper)  4) 화면 좌표·이웃 계산
set -euo pipefail
W=$(mktemp -d)
(cd tools && npm install --silent)
curl -sSL -o "$W/src.geojson" "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_admin_0_countries_kor.geojson"
python3 tools/prep_world.py "$W/src.geojson" "$W/in.geojson"
# 태평양 중심(가운데 경도 150°E) 직사각형 지도. 위아래가 휘는 로빈슨 도법은 보기 불편하다는 의견(11-17)으로 바꿈
P=${WORLD_PROJ:-'+proj=mill +lon_0=150'}
OUT=${1:-data/world.js}
MS=tools/node_modules/.bin/mapshaper
# 남극은 빼고 남위 58°~북위 84°만 씀(직사각형 도법은 극지방이 끝없이 커짐)
$MS -i "$W/in.geojson" name=units -filter 'c != "ATA"' -each 'km2=Math.round(this.area/1e6)' -clip bbox=-180,-58,180,84 -proj "$P" -simplify interval=${WORLD_SIMPLIFY:-10000} keep-shapes \
  -o "$W/units.json" format=geojson precision=100 \
  -innerlines + name=uline -o "$W/uline.json" format=geojson precision=100 target=uline \
  -dissolve g target=units + name=cont -innerlines target=cont + name=sline -o "$W/sline.json" format=geojson precision=100 target=sline
# 단순화하면 사라지는 우리 섬(울릉도·독도: 동경 130.5° 동쪽)은 원본 그대로 따로 투영해 두었다가 다시 넣음
$MS -i "$W/in.geojson" -filter 'c == "KOR"' -explode -filter 'this.bounds[0] > 130.5' -proj "$P" -o "$W/kor_keep.json" format=geojson precision=100
# 경위선: 같은 투영으로 바꿔 둠
python3 tools/make_graticule.py -180 180 -58 84 30 "$W/grat_in.geojson"
$MS -i "$W/grat_in.geojson" -proj "$P" -o "$W/grat.json" format=geojson precision=100
python3 tools/build_world.py "$W" "$OUT"
echo "확인: 독도가 대한민국(KOR) 안에 있는지, 문제로 낼 나라 수"
