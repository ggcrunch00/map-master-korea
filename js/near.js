// 가장 가까운 곳 — 기준이 되는 한 곳(주황)에서 가장 가까운 곳을 보기 네 곳 가운데에서 고르는 놀이(한 판 10문제)
// 문제: 큰 제목 "○○에서 가장 가까운 곳은?", 보기 단추 4개(곳의 이름). 답하기 전에는 보기 네 곳을 지도에 칠하지도 이름표를 붙이지도 않고(기준 곳만), 지도는 범위 전체를 보여 줌
//   거리는 곳의 가운데끼리 잰 직선거리(「거리 어림하기」와 같은 셈: window.ENGINES.hot.km)
// 문제 고르기: 네 곳의 이름은 서로(그리고 기준 곳과도) 달라야 함(3단계는 dupLabel). 가장 가까운 곳의 거리가 둘째로 가까운 곳 거리의 85% 이하(애매하지 않게),
//   가장 먼 보기가 가장 가까운 보기의 4배 이하(너무 뻔하지 않게)일 때만 냄. 정답이 기준 곳과 바로 맞닿은 곳만 되지 않게, 절반쯤은 맞닿지 않은 곳이 정답이 되게 섞음
//   세계 지도: 날짜 변경선 때문에 화면에서는 멀어 보여도 실제로는 가까운 짝이 있어서, 지도상 가로 거리가 지도 너비의 45%를 넘는 짝은 문제에서 뺌
// 답한 뒤: 네 곳을 칠하고(정답은 초록, 나머지는 옅은 파랑) 이름표에 "이름 · 약 N km"를 붙이고 기준 곳에서 네 곳으로 선을 그음(정답 선은 굵게). 지도는 기준 곳과 네 곳이 다 보이게 맞춤
//   (세계에서 그 너비가 지도의 90%를 넘으면 전체 보기)
// 점수: 맞으면 100점, 틀리면 0점(기회 한 번)
// 범위: 우리나라 1단계 전국 시도·2단계 시도 하나 안·3단계 전국 시군구, 세계 2단계 대륙 하나 안·3단계 전 세계
(window.ENGINES = window.ENGINES || {}).near = (() => {
  const N = 10, K = 4;
  const world = () => !!M && M.id === "world";
  const lvNow = () => { const ok = world() ? [2, 3] : [1, 2, 3]; return ok.includes(G.lv) ? G.lv : ok[0]; };
  const km = (a, b) => window.ENGINES.hot.km(a, b);
  const fmt = (v) => `약 ${Math.round(v).toLocaleString("ko-KR")}km`;
  function range() {
    if (!M) return null;
    const lv = lvNow();
    if (lv === 1) return { key: "all", lv, groupLv: true, name: `${M.allName || "전국"} ${M.groupName}`,
      nodes: M.groups.filter(isQuiz).map((g) => ({ key: g.c, name: g.short || g.n, codes: unitsOf(g.c).map((u) => u.c), x: g.x, y: g.y, nb: groupNb(g.c) })) };
    const us = (lv === 2 ? unitsOf(curGrp()) : M.units).filter(isQuiz);
    return { key: lv === 2 ? curGrp() : "u", lv, groupLv: false, name: lv === 2 ? groupBy[curGrp()].n : `${M.id === "korea" ? "전국" : "전 세계"} ${M.unitName}`,
      nodes: us.map((u) => ({ key: u.c, name: lv === 3 ? dupLabel(u) : u.n, codes: [u.c], x: u.x, y: u.y, nb: u.nb || [] })) };
  }
  // 세계 지도: 지도상 가로 거리가 지도 너비의 45%를 넘는 짝(날짜 변경선 건너)
  const far = (a, b) => world() && Math.abs(a.x - b.x) > M.w * 0.45;
  // 기준 곳 A 하나로 문제 하나를 만듦. wantFar: 정답이 A 와 맞닿지 않은 곳이어야 함. 못 만들면 null
  function make(s, A, wantFar) {
    const others = s.nodes.filter((n) => n !== A && n.name !== A.name && !far(A, n)).map((n) => ({ n, d: km(A, n) })).sort((a, b) => a.d - b.d);
    if (others.length < K + 2) return null;
    const head = shuffle(others.slice(0, Math.min(10, others.length)));
    for (const B of head) {
      if (wantFar && A.nb.includes(B.n.key)) continue;
      const names = new Set([A.name, B.n.name]), rest = [];
      for (const o of shuffle(others)) {
        if (o === B || names.has(o.n.name) || o.d < B.d / 0.85 || o.d > 4 * B.d) continue;
        names.add(o.n.name); rest.push(o.n); if (rest.length === K - 1) break;
      }
      if (rest.length === K - 1) return { A, B: B.n, opts: shuffle([B.n, ...rest]) };
    }
    return null;
  }
  function pool() {
    const s = range(); if (!s || s.nodes.length < K + 4) return [];
    const out = [], usedA = new Set();
    for (const A of shuffle(s.nodes.slice())) {
      if (out.length >= N * 2) break;
      if (usedA.has(A.key)) continue;
      const m = make(s, A, Math.random() < 0.5) || make(s, A, false); if (!m) continue;
      usedA.add(A.key);
      out.push({ title: `${A.name}에서 가장 가까운 곳은?`, sub: s.name, groupLv: s.groupLv, groups: [A.codes, ...m.opts.map((n) => n.codes)], answers: [m.B.name],
        label: `${A.name} → ${m.B.name}`, key: "near" + A.key + "," + m.opts.map((n) => n.key).sort().join(","), askText: "보기 가운데 가장 가까운 곳을 골라요.", near: { s, ...m } });
    }
    return out;
  }

  let st = null;
  const fb = (t, k) => { $("#feedback").textContent = t; $("#feedback").className = "feedback" + (k ? " " + k : ""); };
  // 누를 자리가 오른쪽 위 제보 단추 밑에 들어가면(작은 휴대폰) 위쪽 여백을 늘려 지도를 내림(trip.js 와 같음)
  function clearTop(ns) {
    const rb = $("#reportBtn"), r = rb && rb.getBoundingClientRect(); if (!r || !r.width) return;
    for (let k = 0; k < 4; k++) {
      const m = svg.getScreenCTM(); if (!m) return;
      if (!ns.some((n) => { const q = new DOMPoint(n.x, n.y).matrixTransform(m); return q.x > r.left - 14 && q.x < r.right + 14 && q.y > r.top - 14 && q.y < r.bottom + 14; })) return;
      home.y -= home.height * 0.14; home.height *= 1.14; fitHome();
    }
  }
  const whole = () => ({ x: 0, y: 0, width: M.w, height: M.h });
  // 답하기 전: 범위 전체. 1·3단계(전국)는 지도 전체, 2단계는 그 시도·대륙
  function frameAll(q) {
    const s = q.near.s, A = q.near.A;
    if (s.lv !== 2) home = whole();
    else { const b = boxOf(elsOf(s.nodes.flatMap((n) => n.codes))), wide = world() && b.width >= M.w * 0.9; home = wide ? whole() : { x: b.x - b.width * 0.04, y: b.y - b.height * 0.04, width: b.width * 1.08, height: b.height * 1.08 }; }
    if (home.width < M.w) home.pts = [{ x: A.x, y: A.y }];
    fitHome(); if (home.pts) { clearTop([A]); [80, 450].forEach((ms) => later(() => clearTop([A]), ms)); }
  }
  // 답한 뒤: 기준 곳과 네 곳이 다 보이게(날짜 변경선에 걸쳐 너비가 지도의 90%를 넘으면 전체 보기)
  function frameFive(q) {
    const { A, opts } = q.near, ns = [A, ...opts], b = boxOf(elsOf(ns.flatMap((n) => n.codes))), wide = b.width >= M.w * 0.9 && world();
    home = wide ? whole() : { x: b.x - b.width * 0.1, y: b.y - b.height * 0.1, width: b.width * 1.2, height: b.height * 1.2, pts: ns.map((n) => ({ x: n.x, y: n.y })) };
    fitHome(); if (!wide) { clearTop(ns); [80, 450].forEach((ms) => later(() => clearTop(ns), ms)); }
  }
  const start = (q) => { const A = q.near.A; elsOf(A.codes).forEach((e) => e.classList.add("here")); tag("기준 · " + A.name, A.x, A.y, "near-start"); };
  const line = (A, n, best) => el("path", { d: `M${A.x} ${A.y}L${n.x} ${n.y}`, class: "near-line" + (best ? " best" : "") });
  // 보기 네 곳을 칠하고 이름표·선을 붙임
  function reveal(q) {
    const { A, B, opts } = q.near;
    opts.forEach((n) => elsOf(n.codes).forEach((e) => e.classList.add(n === B ? "near-ok" : "near-opt")));
    opts.filter((n) => n !== B).forEach((n) => gTags.prepend(line(A, n, false)));
    gTags.append(line(A, B, true));
    opts.forEach((n) => tag(`${n.name} · ${fmt(km(A, n))}`, n.x, n.y, n === B ? "ok" : ""));
    frameFive(q); setVB();
  }
  function ask(q) {
    const { A, B, opts } = q.near;
    st = { q, A, B, opts, lock: false };
    const ao = $("#ansOpts"); $("#ansBox").hidden = false; $("#ansType").hidden = true; ao.hidden = false;
    ao.innerHTML = opts.map((n) => `<button type="button" class="opt" data-k="${esc(n.key)}">${esc(n.name)}</button>`).join("");
    ao.onclick = (e) => { const b = e.target.closest(".opt"); if (b && !b.disabled && st && !st.lock && G.on && !busy) choose(b.dataset.k); }; // 보기 칸은 여러 게임이 같이 쓰니 문제마다 다시 검
    $("#app").classList.add("has-opts"); // 처음부터 자리를 차지함(도중에 나타나면 휴대폰에서 판이 커져 지도를 가림)
    $("#triesT").textContent = "곳의 가운데끼리 잰 직선거리예요"; fb("");
    start(q); frameAll(q); setVB();
  }
  function choose(key) {
    if (!st || st.lock) return;
    st.lock = true;
    const { q, A, B, opts } = st, ok = key === B.key, skipped = key == null;
    $("#ansOpts").querySelectorAll(".opt").forEach((b) => { b.disabled = true; if (b.dataset.k === B.key) b.classList.add("right"); else if (b.dataset.k === key) b.classList.add("wrong"); });
    reveal(q);
    if (ok) sfx.ok(); else sfx.no();
    endRound({ pts: ok ? 100 : 0, ok, tries: ok ? 0 : 1, badge: ok ? null : ["miss", skipped ? "✕ 놓침" : "✕ 틀림"], kind: ok ? "ok" : "no",
      msg: `${ok ? "맞아요! " : skipped ? "" : "아쉬워요. "}가장 가까운 곳은 ${B.name}(${fmt(km(A, B))})이에요.` });
  }
  function review(q) { clearMap(); start(q); reveal(q); }
  return {
    rounds: N, free: true, fresh: true, wait: true,
    pool, ask, review, skip: () => { if (st && !st.lock) choose(null); },
    lvs: () => (world() ? [2, 3] : [1, 2, 3]),
    groupOk: (g) => unitsOf(g.c).filter(isQuiz).length >= K + 4,
    cleanup() { const ao = $("#ansOpts"); ao.onclick = null; ao.innerHTML = ""; $("#app").classList.remove("has-opts"); st = null; if (M) home = { x: 0, y: 0, width: M.w, height: M.h }; },
    legend: '<span><i class="k-here"></i>기준이 되는 곳</span><span><i class="k-nearok"></i>가장 가까운 곳</span><span><i class="k-nearopt"></i>다른 보기</span>',
    how: "지도에 주황으로 칠한 곳이 기준이에요. 보기 네 곳 가운데 기준에서 가장 가까운 곳을 골라요. 답하기 전에는 보기가 지도에 나오지 않으니, 기준 곳 둘레를 떠올려 봐요. 거리는 곳의 가운데끼리 곧게 잰 거리예요. 한 판에 열 문제예요.",
    range, make, km, get st() { return st; }, // 시험용
  };
})();
