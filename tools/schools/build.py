#!/usr/bin/env python3
"""학교 목록(data/schools.js) 만들기 — 선생님이 학급을 만들 때 학교를 찾아 고르는 데 써요.

자료: 공공데이터포털 '전국초중등학교위치표준데이터'(제공 한국교육시설안전원)
      https://www.data.go.kr/data/15021148/standard.do  → 'CSV' 로 내려받은 파일(cp949)
쓰기: python3 tools/schools/build.py 내려받은.csv
      (주소의 시도·시군구 이름을 그대로 씀. 2026-10-01 기준 자료는 2026-07-01 행정구역으로 되어 있음)

나오는 꼴(용량을 줄이려고 줄글 하나로 묶음, 푸는 법은 js/school.js):
  window.SCHOOLS = { asof: "자료 기준일", sido: [[정식 이름, 줄인 이름]], sgg: ["시도번호|시군구 이름"],
                     rows: "학교ID 뒤 숫자(36진)\t이름\t시군구번호(36진)+학교급 한 글자\n…" }
  학교급: e 초 · m 중 · h 고. 이름이 '○○초등학교'처럼 학교급 말로 끝나면 그 말을 떼고 소문자, 아니면 이름을 그대로 두고 대문자.
"""
import csv, json, pathlib, re, sys, collections

ROOT = pathlib.Path(__file__).resolve().parents[2]
SHORT = {"서울특별시": "서울", "부산광역시": "부산", "대구광역시": "대구", "인천광역시": "인천", "대전광역시": "대전", "울산광역시": "울산",
         "세종특별자치시": "세종", "경기도": "경기", "강원특별자치도": "강원", "충청북도": "충북", "충청남도": "충남", "전북특별자치도": "전북",
         "전남광주통합특별시": "전남광주", "경상북도": "경북", "경상남도": "경남", "제주특별자치도": "제주"}
ORDER = list(SHORT)
LV = {"초등학교": ("e", "초등학교"), "중학교": ("m", "중학교"), "고등학교": ("h", "고등학교")}
B36 = "0123456789abcdefghijklmnopqrstuvwxyz"


def b36(n):
    s = ""
    while True:
        n, r = divmod(n, 36)
        s = B36[r] + s
        if not n:
            return s


def region(addr):
    t = addr.split()
    sido = t[0]
    if sido not in SHORT:
        raise SystemExit(f"모르는 시도 이름: {sido!r} ({addr})")
    if sido == "세종특별자치시":
        return sido, ""
    sgg = t[1]
    if not re.search(r"(시|군|구)$", sgg):
        raise SystemExit(f"시군구가 아닌 것 같아요: {addr}")
    if sgg.endswith("시") and len(t) > 2 and re.fullmatch(r"[가-힣]{1,4}구", t[2]):
        sgg += " " + t[2]  # 구가 있는 시: "청주시 흥덕구"
    return sido, sgg


def main(src):
    rows = list(csv.DictReader(open(src, encoding="cp949")))
    asof = collections.Counter(r["데이터기준일자"] for r in rows).most_common(1)[0][0]
    out, seen = [], set()
    for r in rows:
        if r["운영상태"] != "운영" or r["학교급구분"] not in LV:
            continue
        sid, name = r["학교ID"].strip(), re.sub(r"\s+", " ", r["학교명"]).strip()
        m = re.fullmatch(r"B0000(\d{5})", sid)
        if not m or sid in seen or not name or "\t" in name or "|" in name:
            raise SystemExit(f"예상과 다른 줄: {sid} {name}")
        seen.add(sid)
        sido, sgg = region(r["소재지도로명주소"] or r["소재지지번주소"])
        out.append((ORDER.index(sido), sgg, "emh".index(LV[r["학교급구분"]][0]), name, int(m.group(1)), r["학교급구분"]))
    out.sort()
    sggs, idx = [], {}
    lines = []
    for si, sgg, _, name, num, lv in out:
        k = (si, sgg)
        if k not in idx:
            idx[k] = len(sggs)
            sggs.append(f"{si}|{sgg}")
        ch, suf = LV[lv]
        if name.endswith(suf) and len(name) > len(suf):
            name = name[: -len(suf)]
        else:
            ch = ch.upper()
        lines.append(f"{b36(num)}\t{name}\t{b36(idx[k])}{ch}")
    data = {"asof": asof, "sido": [[s, SHORT[s]] for s in ORDER], "sgg": sggs, "rows": "\n".join(lines)}
    js = ("// 자동으로 만든 파일이에요(tools/schools/build.py). 직접 고치지 않아요.\n"
          "// 자료: 공공데이터포털 '전국초중등학교위치표준데이터'(한국교육시설안전원), 기준일 " + asof + "\n"
          "window.SCHOOLS = " + json.dumps(data, ensure_ascii=False, separators=(",", ":")) + ";\n")
    (ROOT / "data/schools.js").write_text(js, encoding="utf-8")
    n = collections.Counter(o[5] for o in out)
    print(f"{len(out)}곳 (초 {n['초등학교']} · 중 {n['중학교']} · 고 {n['고등학교']}), 시군구 {len(sggs)}, {len(js.encode())} bytes, 기준일 {asof}")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit(__doc__)
    main(sys.argv[1])
