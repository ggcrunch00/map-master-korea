# 행정동 경계에 읍면동 지도집용 이름·묶음을 붙이는 스크립트 (tools/make_dong.sh가 씀)
# - 단위(unit): 행정동 하나. 이름은 adm_nm의 마지막 낱말(예: 사직동)
# - 묶음(grp): 게임의 시군구 단위(우리나라 지도와 같음: 일반구는 상위 시로, 세종은 시 하나)
import json, re, sys
src, out = sys.argv[1], sys.argv[2]
d = json.load(open(src, encoding="utf-8"))
for f in d["features"]:
    p = f["properties"]
    nm, sgg = p["sggnm"], p["sgg"]
    m = re.match(r"^(.+?시)(.+구)$", nm)
    grp, grpnm = (sgg[:4] + "0", m.group(1)) if m else (sgg, nm)
    if p["sidonm"] == "세종특별자치시": grp, grpnm = "36110", "세종특별자치시"
    f["properties"] = {"unit": p["adm_cd2"], "unitnm": p["adm_nm"].split()[-1], "grp": grp, "grpnm": grpnm, "sido": p["sido"], "sidonm": p["sidonm"]}
json.dump(d, open(out, "w", encoding="utf-8"), ensure_ascii=False)
print("읍면동", len(d["features"]))
