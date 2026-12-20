// 방위와 거리로 찾기 — 출발지(주황)에서 방위(8방위)와 거리를 따라가면 닿는 곳을 지도에서 한 번 눌러 찾는 놀이(한 판 8문제, 우리나라 지도)
// 문제: 큰 제목 "○○에서 북동쪽으로 약 120km", 안내 "그만큼 가면 닿는 곳을 지도에서 눌러요. 지도의 위쪽이 북쪽이에요."(방위표 대신)
//   거리를 어림할 수 있게 지도에 축척 막대를 그림(지도 좌표 1 단위 = M.geo.km km. 지도를 확대·축소해도 실제 길이를 따라감). 보이는 범위에 맞게 5·10·20·50·100km 가운데
// 문제 고르기: 닿는 곳 B 는 출발지 A 와 맞닿지 않은 곳. B 의 가운데점이 A 에서 본 그 방위의 한가운데 각도(북 0°, 북동 45°…)에서 ±12° 안에 있고, 거리는 실제 가운데점 거리를
//   10km 단위(2단계에서 범위가 작으면 5km 단위)로 어림한 값. 지도에서 위쪽이 북(y 가 작을수록 북), 오른쪽이 동
//   답이 둘이 되지 않게: A 에서 같은 방위(한가운데 각도 ±22.5°)·비슷한 거리(어림한 값의 ±15%)에 B 말고 다른 곳의 가운데점이 있으면 그 문제는 버림
// 지도 맞춤: A 를 가운데에 두고 사방으로 같은 거리만큼 보이는 정사각형 범위(맞춤이 답의 방위를 알려 주지 않게). 둘 사이 거리의 1.5배 둘레까지, 축척 막대가 가려지지 않게
// 점수: B 를 누르면 100점, B 와 맞닿은 곳을 누르면 50점("아깝게 옆이에요"), 그 밖은 0점. 한 번 누르면 끝. 모르겠어요는 B 를 보여 주고 0점
// 답한 뒤: A→B 선과 거리 글, B 를 초록으로 칠하고 이름표, 누른 곳이 다르면 그곳을 붉게 칠하고 이름표
// 범위: 우리나라만, 2단계 시도 하나 안·3단계 전국 시군구
(window.ENGINES = window.ENGINES || {}).arrive = (() => {
  const N = 8, DIRS = ["북", "북동", "동", "남동", "남", "남서", "서", "북서"];
  const lvNow = () => (G.lv === 3 ? 3 : 2);
  const km = (a, b) => window.ENGINES.hot.km(a, b);
  const kmU = () => M.geo.km; // 지도 좌표 1 단위가 몇 km 인지
  function range() {
    if (!M || M.id !== "korea") return null;
    const lv = lvNow(); return build(lv, (lv === 2 ? unitsOf(curGrp()) : M.units).filter(isQuiz), lv === 2 ? groupBy[curGrp()].n : `전국 ${M.unitName}`);
  }
  function build(lv, us, name) {
    const nodes = us.map((u) => ({ key: u.c, name: lv === 3 ? dupLabel(u) : u.n, codes: [u.c], x: u.x, y: u.y, nb: u.nb || [] }));
    const xs = nodes.map((n) => n.x), ys = nodes.map((n) => n.y), diag = Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) * kmU();
    return { key: lv === 2 ? us[0].g : "u", lv, name, nodes, diag, step: lv === 2 && diag < 150 ? 5 : 10 };
  }
  // A 에서 B 를 본 방위 각도(북 0°, 시계 방향). 지도에서 위쪽이 북
  const angle = (A, B) => (((Math.atan2(B.x - A.x, A.y - B.y) * 180) / Math.PI) + 360) % 360;
  const gap = (a, c) => Math.abs(((a - c + 540) % 360) - 180); // 두 각도 사이(0~180°)
  const minR = (s) => 4 * s.step; // 너무 가까운 짝(어림값이 거리와 많이 달라지는 짝)은 안 냄
  // 문제 하나를 만듦(출발지 A). 못 만들면 null
  function make(s, A) {
    const byDir = DIRS.map(() => []);
    for (const B of s.nodes) {
      if (B === A || B.name === A.name || A.nb.includes(B.key)) continue;
      const a = angle(A, B), k = Math.round(a / 45) % 8; if (gap(a, k * 45) > 12) continue;
      const d = km(A, B), r = Math.round(d / s.step) * s.step; if (r < minR(s)) continue;
      // 같은 방위(±22.5°)·비슷한 거리(±15%)에 다른 곳의 가운데점이 있으면 버림
      if (s.nodes.some((C) => C !== A && C !== B && gap(angle(A, C), k * 45) <= 22.5 && km(A, C) >= 0.85 * r && km(A, C) <= 1.15 * r)) continue;
      byDir[k].push({ B, k, r, d });
    }
    const ks = shuffle(byDir.map((l, k) => k).filter((k) => byDir[k].length)); if (!ks.length) return null;
    const pick = shuffle(byDir[ks[0]])[0]; return { A, ...pick };
  }
  function pool() {
    const s = range(); if (!s || s.nodes.length < 8) return [];
    const out = [], seen = new Set();
    for (const A of shuffle(s.nodes.slice())) {
      if (out.length >= N * 2) break;
      const m = make(s, A); if (!m) continue;
      const key = "arrive" + A.key + m.B.key; if (seen.has(key)) continue; seen.add(key);
      out.push({ title: `${A.name}에서 ${DIRS[m.k]}쪽으로 약 ${m.r}km`, sub: s.name, groupLv: false, groups: [A.codes, m.B.codes], answers: [m.B.name],
        label: `${A.name} → ${DIRS[m.k]}쪽 ${m.r}km`, key, askText: "그만큼 가면 닿는 곳을 지도에서 눌러요. 지도의 위쪽이 북쪽이에요.", arrive: { s, ...m, dir: DIRS[m.k] } });
    }
    return out;
  }

  let st = null;
  const fb = (t, k) => { $("#feedback").textContent = t; $("#feedback").className = "feedback" + (k ? " " + k : ""); };
  function clearTop(ns) {
    const rb = $("#reportBtn"), r = rb && rb.getBoundingClientRect(); if (!r || !r.width) return;
    for (let k = 0; k < 4; k++) {
      const m = svg.getScreenCTM(); if (!m) return;
      if (!ns.some((n) => { const q = new DOMPoint(n.x, n.y).matrixTransform(m); return q.x > r.left - 14 && q.x < r.right + 14 && q.y > r.top - 14 && q.y < r.bottom + 14; })) return;
      home.y -= home.height * 0.14; home.height *= 1.14; fitHome();
    }
  }
  // 축척 막대의 길이(km): 보이는 너비의 5분의 1을 넘지 않는 가장 긴 것(100·50·20·10·5km). 먼 길 문제에서 막대가 너무 작아지지 않게
  const barKm = (s, side) => [100, 50, 20, 10, 5].find((v) => v <= side * 0.2) || 5;
  // 막대 자리와 맞춤 범위: A 가운데의 정사각형(한 변 2h), 막대는 왼쪽 아래 구석 가까이
  function geom(q) {
    const { s, A, B } = q.arrive, dm = Math.hypot(B.x - A.x, B.y - A.y), h = dm * 1.5, side = 2 * h * kmU(), bk = barKm(s, side), bw = bk / kmU();
    const bx = A.x - h + h * 0.1, by = A.y + h - h * 0.09; // 막대의 왼쪽 끝(아래쪽 줄)
    return { dm, h, bk, bw, bx, by };
  }
  function frame(q) {
    const A = q.arrive.A, g = geom(q);
    // 한 곳(B)의 방위를 알려 주지 않게 같은 거리(dm)의 둘레 16곳을 '꼭 보일 자리'로 삼음. 막대 두 끝도 함께
    const ring = Array.from({ length: 16 }, (_, i) => ({ x: A.x + Math.sin((i * Math.PI) / 8) * g.dm * 1.1, y: A.y - Math.cos((i * Math.PI) / 8) * g.dm * 1.1 }));
    const pts = [...ring, { x: g.bx, y: g.by }, { x: g.bx + g.bw, y: g.by }, { x: g.bx + g.bw / 2, y: g.by - g.h * 0.06 }];
    home = { x: A.x - g.h, y: A.y - g.h, width: g.h * 2, height: g.h * 2, pts }; fitHome();
    clearTop([A]); [80, 450].forEach((ms) => later(() => clearTop([A]), ms));
  }
  // 축척 막대(지도 좌표로 그려서 확대·축소해도 실제 길이를 따라감)와 글
  function bar(q) {
    const g = geom(q), th = g.h * 0.016;
    gTags.append(el("rect", { class: "arrive-bar", x: g.bx, y: g.by - th / 2, width: g.bw, height: th, "data-km": g.bk }));
    const gt = el("g", { class: "tag arrive-scale" }), t = el("text", { x: g.bx + g.bw / 2, y: g.by - th / 2, "text-anchor": "middle", "data-fs": 13, "data-ay": g.by - th / 2, "data-off": 6 });
    t.textContent = `${g.bk}km`; gt.append(t); gTags.append(gt);
  }
  function base(q) {
    const { A } = q.arrive; elsOf(A.codes).forEach((e) => e.classList.add("here")); tag("출발 · " + A.name, A.x, A.y, "arrive-start");
    bar(q); setVB();
  }
  function ask(q) {
    const { s, A, B } = q.arrive;
    st = { q, s, A, B, lock: false };
    $("#ansBox").hidden = true; $("#triesT").textContent = "곳의 가운데끼리 잰 거리예요"; fb("");
    base(q); frame(q);
  }
  // 닿는 곳을 보여 줌(누른 곳이 다르면 그곳도). 한 번 눌러 끝
  function show(q, picked) {
    const { A, B, r } = q.arrive;
    elsOf(B.codes).forEach((e) => e.classList.add("arrive-ok"));
    if (picked && picked !== B) elsOf(picked.codes).forEach((e) => e.classList.add("arrive-bad"));
    gTags.append(el("path", { d: `M${A.x} ${A.y}L${B.x} ${B.y}`, class: "arrive-line" }), el("circle", { cx: B.x, cy: B.y, class: "pin ok", "data-r": 5 }));
    tag(`약 ${r}km`, (A.x + B.x) / 2, (A.y + B.y) / 2, "arrive-dist"); tag(B.name, B.x, B.y, "ok");
    if (picked && picked !== B) tag(picked.name, picked.x, picked.y, "bad");
    setVB();
  }
  function finish(n, skipped) {
    st.lock = true;
    const { q, A, B } = st, pts = skipped ? 0 : n === B ? 100 : B.nb.includes(n.key) ? 50 : 0, ok = pts === 100;
    show(q, skipped ? null : n);
    if (ok) sfx.ok(); else sfx.no();
    const way = `닿는 곳은 ${josa(B.name, "이에요", "예요")}.`;
    endRound({ pts, ok, tries: ok ? 0 : 1, badge: ok ? null : pts === 50 ? ["mid", "△ 아깝게 옆"] : ["miss", skipped ? "✕ 놓침" : "✕ 틀림"], kind: ok ? "ok" : "no",
      msg: ok ? `맞아요! ${way}` : pts === 50 ? `아깝게 옆이에요. ${way}` : skipped ? way : `아쉬워요. ${way}` });
  }
  function click(u) {
    if (!st || !G.on || busy || st.lock) return;
    const n = st.s.nodes.find((x) => x.codes.includes(u.c)); if (!n) return;
    if (n === st.A) return fb("여기는 출발지예요. 그만큼 가면 닿는 곳을 눌러요.");
    finish(n, false);
  }
  // 작은 섬처럼 누르기 어려운 곳: 바다를 눌렀어도 가운데 자리에서 손가락 한 마디(24px) 안이면 그곳을 누른 것으로 봄(본체의 clickNone)
  function near(p, nodes) { let best = null, bd = Math.max(vb.w / svg.clientWidth, vb.h / svg.clientHeight) * 24; for (const n of nodes) { const d = Math.hypot(n.x - p.x, n.y - p.y); if (d < bd) { bd = d; best = n; } } return best; }
  function clickNone(p) { if (!st || !G.on || busy || st.lock) return false; const n = near(p, st.s.nodes); if (!n) return false; click({ c: n.codes[0] }); return true; }
  function review(q) { clearMap(); base(q); show(q, null); frame(q); }
  return {
    rounds: N, free: true, fresh: true, wait: true,
    pool, ask, click, clickNone, review, skip: () => { if (st && !st.lock) finish(null, true); },
    lvs: () => [2, 3],
    groupOk: (g) => { const us = unitsOf(g.c).filter(isQuiz); if (us.length < 8) return false; const s = build(2, us, g.n); return s.nodes.filter((A) => make(s, A)).length >= N; }, // 문제 여덟 개를 만들 수 있는 시도만
    cleanup() { st = null; if (M) home = { x: 0, y: 0, width: M.w, height: M.h }; },
    legend: '<span><i class="k-here"></i>출발지</span><span><i class="k-arriveok"></i>닿는 곳</span>',
    how: "주황으로 칠한 출발지에서 '북동쪽으로 약 120km'처럼 방위와 거리가 나와요. 지도의 위쪽이 북쪽, 오른쪽이 동쪽이에요. 지도 왼쪽 아래의 막대(축척)로 거리를 어림해서, 그만큼 가면 닿는 곳을 지도에서 한 번 눌러요. 바로 맞히면 100점, 닿는 곳 바로 옆을 누르면 50점이에요. 거리는 곳의 가운데끼리 곧게 잰 거리예요. 한 판에 여덟 문제예요.",
    range, make, angle, get st() { return st; }, // 시험용
  };
})();
