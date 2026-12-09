#!/usr/bin/env bash
# 읍면동 지도집(data/dong/<시도코드>.js) 다시 만들기 — 저장소 폴더에서: bash tools/make_dong.sh
# 시도마다 파일 하나(그 시도를 고를 때만 불러옴). 묶음 = 시군구, 단위 = 읍면동(행정동)
set -euo pipefail
VER=ver20260701
W=$(mktemp -d)
(cd tools && npm install --silent)
curl -sSL -o "$W/hjd.geojson" "https://raw.githubusercontent.com/vuski/admdongkor/master/$VER/HangJeongDong_$VER.geojson"
python3 tools/prep_dong.py "$W/hjd.geojson" "$W/in.geojson"
P='+proj=tmerc +lat_0=38 +lon_0=127.5 +k=0.9996 +x_0=1000000 +y_0=2000000 +ellps=GRS80 +units=m +no_defs'
MS=tools/node_modules/.bin/mapshaper
mkdir -p data/dong
for S in 11 26 27 28 12 30 31 36 41 51 43 44 52 47 48 50; do
  D="$W/$S"; mkdir -p "$D"
  $MS -i "$W/in.geojson" name=units -filter "sido == '$S'" -proj "$P" -o "$D/full.json" format=geojson precision=1
  $MS -i "$W/in.geojson" name=units -filter "sido == '$S'" -proj "$P" -simplify interval=${DONG_SIMPLIFY:-90} keep-shapes \
    -o "$D/units.json" format=geojson precision=1 \
    -innerlines + name=uline -o "$D/uline.json" format=geojson precision=1 target=uline \
    -dissolve grp target=units + name=grp -innerlines target=grp + name=sline -o "$D/sline.json" format=geojson precision=1 target=sline
  python3 tools/build_dong.py "$D" "data/dong/$S.js" "$S"
done
