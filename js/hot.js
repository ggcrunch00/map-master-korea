// 숨은 고장 찾기 — 숨은 곳 하나를 거리 힌트로 찾는 게임
// 누른 곳은 숨은 곳과 가까울수록 붉게, 멀수록 파랗게 칠하고 거리(km)를 알려 줌. 적게 눌러 찾을수록 점수가 높음
// 본체(index.html)의 M, G, cur, tag, endRound 등을 씀. 이 파일은 함수만 정의하고, 불릴 때 본체 값을 읽음
(window.ENGINES = window.ENGINES || {}).hot = (() => {
  const MAX_TRY = 12; // 이만큼 눌러도 못 찾으면 정답을 보여 줌
  // 거리 색: 붉음(가까움) → 노랑 → 파랑(멂). 범례(.legend .heat)와 같은 색
  const HEAT = ["#b8321e", "#e2683c", "#f0a660", "#f2dca8", "#a9cbe0", "#4f86b5"];
  const STEP = [0.06, 0.14, 0.26, 0.42, 0.62];

  // 화면 좌표 → 경위도(세계 지도, 밀러 도법 되돌리기)
  function lonlat(x, y) {
    const g = M.geo, X = x / g.K + g.minx, Y = g.maxy - y / g.K;
    return [g.lon0 + (X / g.R) * 180 / Math.PI, (2.5 * Math.atan(Math.exp((0.8 * Y) / g.R)) - 0.625 * Math.PI) * 180 / Math.PI];
  }
  // 두 곳(중심점) 사이 거리(km). 우리나라는 평면 거리, 세계는 대권 거리
  function km(a, b) {
    if (M.geo.proj === "tm") return Math.hypot(a.x - b.x, a.y - b.y) * M.geo.km;
    const [l1, p1] = lonlat(a.x, a.y), [l2, p2] = lonlat(b.x, b.y), r = Math.PI / 180;
    const h = Math.sin(((p2 - p1) * r) / 2) ** 2 + Math.cos(p1 * r) * Math.cos(p2 * r) * Math.sin(((l2 - l1) * r) / 2) ** 2;
    return 2 * 6371 * Math.asin(Math.sqrt(h));
  }
  const fmtKm = (d) => (d < 10 ? Math.round(d) : d < 1000 ? Math.round(d / 5) * 5 : Math.round(d / 50) * 50).toLocaleString("ko-KR") + "km";

  // 찾을 수 있는 곳들(단계별): 1단계 시도·대륙, 2단계 고른 시도·대륙 안, 3단계 전체
  function items() {
    if (G.lv === 1) return M.groups.filter(isQuiz).map((s) => ({ key: s.c, name: s.n, x: s.x, y: s.y, codes: unitsOf(s.c).map((u) => u.c) }));
    return (G.lv === 2 ? unitsOf(curGrp()) : M.units).filter(isQuiz).map((u) => ({ key: u.c, name: G.lv === 3 ? dupLabel(u) : u.n, x: u.x, y: u.y, codes: [u.c] }));
  }
  const word = () => (G.lv === 1 ? M.groupName : M.unitName);

  function pool() {
    const all = items();
    return shuffle(all.slice()).map((t) => {
      const far = Math.max(...all.map((i) => km(i, t)));
      return { title: `숨은 ${word()}`, sub: G.lv === 2 ? groupBy[curGrp()].n + " 안" : "", groupLv: G.lv === 1, groups: [t.codes], label: t.name, key: "h" + t.key, hot: { t, all, far } };
    });
  }
  let st = null; // 이번 판: { tried: Set, best, last }
  function paint() {
    const n = st.tried.size;
    $("#triesT").textContent = n ? `${n}번 눌렀어요 · 가장 가까웠던 곳 ${st.best.name} ${fmtKm(st.best.d)}` : "아직 안 눌렀어요";
  }
  function ask(q) {
    st = { tried: new Set(), best: null, last: Infinity };
    $("#pAsk").textContent = `아무 ${word()}나 눌러 보세요. 가까우면 붉게, 멀면 파랗게 칠해져요.`;
    paint();
  }
  function itemOf(u) { const q = cur(); return q.hot.all.find((i) => i.codes.includes(u.c)); }
  function click(u, p) {
    const q = cur(), H = q.hot, it = itemOf(u);
    if (!it || st.tried.has(it.key)) return;
    st.tried.add(it.key); tries = st.tried.size - 1;
    if (it.key === H.t.key) {
      sfx.ok(); elsOf(it.codes).forEach((e) => { e.removeAttribute("style"); e.classList.add("g1"); });
      tag(it.name, p.x, p.y, "ok");
      const wrong = st.tried.size - 1, pts = Math.max(20, 100 - 8 * wrong);
      return endRound({ pts, ok: true, tries: wrong, badge: wrong ? ["late", `△ ${wrong + 1}번 만에`] : null,
        msg: wrong ? `찾았어요! ${st.tried.size}번 만에 찾았어요. (+${pts}점)` : "한 번에 찾았어요! 대단해요. (+100점)", kind: "ok" });
    }
    const d = km(it, H.t), r = d / H.far, i = STEP.findIndex((s) => r < s), col = HEAT[i < 0 ? HEAT.length - 1 : i];
    elsOf(it.codes).forEach((e) => { e.style.fill = col; e.style.stroke = col; });
    tag(`${it.name} ${fmtKm(d)}`, p.x, p.y, "");
    const closer = d < st.last; st.last = d;
    if (!st.best || d < st.best.d) st.best = { name: it.name, d };
    sfx.no(); paint();
    if (st.tried.size >= MAX_TRY) return reveal(`${MAX_TRY}번 눌러도 못 찾았어요. 숨은 곳은 깜빡이는 ${josa(H.t.name, "이에요", "예요")}.`);
    $("#feedback").textContent = st.tried.size === 1 ? `숨은 곳까지 ${fmtKm(d)} 떨어져 있어요.` : `${closer ? "더 가까워졌어요!" : "더 멀어졌어요."} 숨은 곳까지 ${fmtKm(d)}.`;
    $("#feedback").className = "feedback " + (closer || st.tried.size === 1 ? "ok" : "no");
  }
  function reveal(msg) {
    const q = cur(), t = q.hot.t, els = elsOf(t.codes);
    els.forEach((e) => { e.removeAttribute("style"); e.classList.add("reveal"); });
    tag(t.name, t.x, t.y, "");
    const b = boxOf(els); if (b.x < vb.x || b.y < vb.y || b.x + b.width > vb.x + vb.w || b.y + b.height > vb.y + vb.h) fitHome();
    later(() => els.forEach((e) => { e.classList.remove("reveal"); e.classList.add("g0"); }), 2000); // 다음 문제로 넘어갔으면 안 칠함
    sfx.no(); endRound({ pts: 0, ok: false, tries: st.tried.size, badge: ["miss", "✕ 못 찾음"], msg, kind: "no" });
  }
  function skip() { reveal(`숨은 곳은 깜빡이는 ${josa(cur().hot.t.name, "이에요", "예요")}.`); }

  return {
    rounds: 5, free: true, fresh: true, wait: true, pool, ask, click, skip, skipText: "정답 보기",
    legend: '<span>가까워요<i class="heat"></i>멀어요</span><span><i class="k-ok"></i>○ 찾음</span><span><i class="k-miss"></i>✕ 못 찾음</span>',
    km, // 시험용
  };
})();
