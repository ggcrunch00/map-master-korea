// 오늘의 문제 — 날짜로 정한 10문제(시군구 찾기 4 · 국토 지리 3 · 역사 3). 누가 풀어도 같은 문제라 결과를 견줘 볼 수 있음
// 본체의 '이름 찾기' 엔진에 문제 목록만 바꿔 넣음. 결과는 네모 그림으로 복사해 나눔(서버 없음)
function todayKey() { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; }
function seeded(seed) { let s = seed % 2147483647 || 1; return () => (s = (s * 16807) % 2147483647) / 2147483647; }
const hashStr = (t) => [...t].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 2147483647, 7) || 1;
function dailyPool() {
  const r = seeded(hashStr("mmk-" + todayKey()));
  const pick = (arr, n) => { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = (r() * (i + 1)) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a.slice(0, n); };
  const lv0 = G.lv; G.lv = 3; // 시군구 문제를 만들 때만 3단계로, 끝나면 되돌림(다른 게임의 단계가 바뀌던 오류)
  const units = pick(M.units.filter(isQuiz), 4).map((u) => fromName("unit", u.c));
  G.lv = lv0;
  const geo = pick(window.GEO_Q || [], 3).map(fromQuiz);
  const hist = pick(window.HIST_Q || [], 3).map((q) => fromQuiz({ ...q, cat: q.era }));
  return pick([...units, ...geo, ...hist], 10);
}
// 결과를 네모 그림 글로: 🟩 한 번에, 🟨 두세 번 만에, 🟥 놓침
function dailyShare(lg, score) {
  const sq = lg.map((l) => (!l.ok ? "🟥" : l.tries ? "🟨" : "🟩")).join("");
  return `지도 마스터 코리아 · 오늘의 문제 ${todayKey()}\n${sq}\n${score}점 / ${lg.length * 100}점`;
}
function dailyNote(lg, o = {}) {
  if (o.quit || o.retry) return o.quit ? "끝까지 풀면 오늘의 문제 기록이 남아요." : ""; // 그만두거나 틀린 곳만 다시 한 것은 오늘 기록이 아님
  store.set("daily." + todayKey(), { score: lg.reduce((a, l) => a + (l.ok ? PTS[l.tries] : 0), 0) });
  return "오늘의 문제를 끝냈어요. 내일 새 문제가 나와요.";
}
