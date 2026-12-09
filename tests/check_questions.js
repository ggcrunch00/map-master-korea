// 문제 은행 점검: 저장소 폴더에서 node tests/check_questions.js
// 국토 지리(data/geo.js), 역사의 현장(data/history.js), 특산물(data/products.js)을 모두 확인
// - 번호 겹침, 분야·시대 이름, 정답 지역이 지도에 실제로 있는지, 이름이 겹치는 시군구를 시도 없이 쓰지 않았는지
// - 역사: 문제 글에 정답 시군구 이름이 그대로 들어 있지 않은지(답을 알려 주는 문제 막기)
global.window = {};
require("../data/korea.js");
require("../data/geo.js");
require("../data/history.js");
require("../data/products.js");
const M = window.ATLAS.korea;
const sidoNames = new Set(M.groups.map((s) => s.n));
const shortOf = Object.fromEntries(M.groups.map((s) => [s.c, s.short]));
const byName = {};
M.units.forEach((u) => (byName[u.n] = byName[u.n] || []).push(u));
let bad = 0;
const err = (q, m) => { bad++; console.log(`✗ ${q.id} ${m}`); };
const ids = new Set();
function checkAnswers(q, lv) {
  if (!Array.isArray(q.a) || !q.a.length) return err(q, "정답이 없어요");
  if (q.all && q.a.length < 2) err(q, "all은 정답이 2곳 이상일 때만");
  if (new Set(q.a).size !== q.a.length) err(q, "정답이 겹쳐요");
  for (const a of q.a) {
    if (lv === "sido") { if (!sidoNames.has(a)) err(q, "시도 이름이 지도에 없어요: " + a); continue; }
    const m = a.match(/^(\S+) (.+)$/);
    if (m) {
      const hit = (byName[m[2]] || []).filter((u) => shortOf[u.g] === m[1]);
      if (hit.length !== 1) err(q, "시군구를 찾지 못했어요: " + a);
    } else {
      const hit = byName[a] || [];
      if (hit.length === 0) err(q, "시군구 이름이 지도에 없어요: " + a);
      if (hit.length > 1) err(q, `'${a}'은(는) ${hit.length}곳이라 "부산 중구"처럼 시도를 붙여야 해요`);
    }
  }
}
function checkBank(name, list, catKey, cats, fields) {
  for (const q of list) {
    if (ids.has(q.id)) err(q, "번호가 겹쳐요"); ids.add(q.id);
    if (!cats.includes(q[catKey])) err(q, `${catKey} 이름이 이상해요: ${q[catKey]}`);
    const lv = q.lv || "unit";
    if (!["sido", "unit"].includes(lv)) err(q, "lv는 sido 또는 unit");
    for (const k of fields) if (!q[k]) err(q, k + " 이(가) 비었어요");
    checkAnswers(q, lv);
  }
  const cnt = {}; list.forEach((q) => (cnt[q[catKey]] = (cnt[q[catKey]] || 0) + 1));
  console.log(`${name} ${list.length}개`, cnt);
}
checkBank("국토 지리 문제", window.GEO_Q, "cat", ["산·강·호수", "바다·섬·갯벌", "도시·행정", "가장 ~한 곳"], ["q", "k", "ex"]);
checkBank("역사의 현장", window.HIST_Q, "era", ["선사", "삼국·가야", "남북국", "고려", "조선", "개항·일제 강점기", "광복 이후"], ["q", "k", "ex", "y"]);
for (const q of window.HIST_Q) for (const a of q.a) {
  const base = a.split(" ").pop().replace(/(시|군|구|광역시|특별시|특별자치도|통합특별시)$/, "");
  if (q.lv !== "sido" && base.length >= 2 && q.q.includes(base)) err(q, `문제 글에 정답 이름 '${base}'이(가) 들어 있어요`);
}
checkBank("특산물", window.PRODUCTS, "kind", ["곡물", "과일", "채소", "인삼·약초", "차", "축산", "수산", "가공식품", "임산물"], ["n", "ex"]);
for (const p of window.PRODUCTS) if (!/^\S+ \S/.test(p.n)) err(p, "이름은 '고장 품목' 꼴이어야 해요: " + p.n);
console.log(bad ? `문제 ${bad}건 — 고쳐 주세요` : "모두 통과");
process.exit(bad ? 1 : 0);
