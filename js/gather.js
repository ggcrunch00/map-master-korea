// 인구 모으기 — 출발지에서 맞닿은 곳을 하나씩 모아 인구의 합을 목표에 가깝게 만드는 놀이(한 판 5문제)
// 문제마다 출발지 한 곳(주황, 이름표와 인구가 보임)과 목표 인구를 줌. 지금까지 모은 땅과 맞닿은 곳(옅은 초록)을 눌러 모으면
//   그 곳이 칠해지고 이름표(이름+인구)가 붙으며 합이 바뀜. 한번 모은 곳은 뺄 수 없음. 눌러 보기 전에는 다른 곳의 이름·인구를 보여 주지 않음
//   '이만하면 됐어요' 를 누르면 채점. 더 모을 이웃이 없거나 여섯 곳을 더 모으면 저절로 채점
// 목표 만들기: 출발지에서 맞닿은 곳을 무작위로 2~4곳 더 이어 붙인 묶음의 인구 합(그러니 꼭 만들 수 있는 값). 어림수(유효 숫자 두 자리)로 보여 주고 채점도 그 어림수로 함(어림수와 3% 넘게 어긋나는 묶음은 버림)
// 점수: 차이 비율 e = |합 − 목표| ÷ 목표. e ≤ 3% 100점, ≤ 10% 80점, ≤ 20% 60점, ≤ 35% 30점, 그보다 크면 0점. 모르겠어요는 0점
// 인구 자료: 우리나라 window.KSTATS.sido·unit(data/stats.js), 세계 wpop(코드). 인구 자료가 없는 곳과 이웃이 없는 섬은 출발지와 길에서 뺌
// 범위: 우리나라 1단계 전국 시도(시도 통째로 한 곳)·2단계 시도 하나 안, 세계 2단계 대륙 하나 안
(window.ENGINES = window.ENGINES || {}).gather = (() => {
  const N = 5, MORE_MAX = 6, MIN_TARGET = 10000;
  const lvNow = () => { const ok = M && M.id === "world" ? [2] : [1, 2]; return ok.includes(G.lv) ? G.lv : ok[0]; };
  const pf = (v) => (window.fmtPop ? window.fmtPop(v) : `약 ${Math.round(v).toLocaleString("ko-KR")}명`);
  const pshort = (v) => pf(v).replace(/^약 /, "");
  // 어림수: 유효 숫자 두 자리
  const round2 = (v) => { const p = Math.pow(10, Math.max(0, Math.floor(Math.log10(v)) - 1)); return Math.round(v / p) * p; };
  // 범위: 인구가 있는 곳만, 이웃은 범위 안의 인구가 있는 곳만 남김. { nodes: [{key, name, codes, x, y, pop, nb:[key], nbs:[node]}] }
  function range() {
    if (!M) return null;
    const lv = lvNow(), st = window.KSTATS || {}, world = M.id === "world";
    let nodes, groupLv = false, name;
    if (lv === 1 && !world) {
      groupLv = true; name = `${M.allName || "전국"} ${M.groupName}`;
      nodes = M.groups.filter(isQuiz).map((g) => ({ key: g.c, name: g.short || g.n, codes: unitsOf(g.c).map((u) => u.c), x: g.x, y: g.y, pop: ((st.sido || {})[g.n] || {}).pop || null, nb: groupNb(g.c) }));
    } else {
      const us = unitsOf(curGrp()).filter(isQuiz); name = groupBy[curGrp()].n;
      nodes = us.map((u) => ({ key: u.c, name: world ? u.n : dupLabel(u), codes: [u.c], x: u.x, y: u.y, pop: world ? wpop(u.c) : ((st.unit || {})[dupLabel(u)] || {}).pop || null, nb: u.nb }));
    }
    nodes = nodes.filter((n) => n.pop > 0);
    const by = {}; nodes.forEach((n) => { by[n.key] = n; });
    nodes.forEach((n) => { n.nb = n.nb.filter((k) => by[k] && k !== n.key); });
    nodes.forEach((n) => { n.nbs = n.nb.map((k) => by[k]); });
    return { lv, groupLv, name, nodes, by };
  }
  // 묶음 하나 만들기: 출발지에서 맞닿은 곳을 2~4곳 더 이어 붙임. 못 만들면 null
  function make(s, start) {
    const want = 2 + ((Math.random() * 3) | 0), set = [start];
    while (set.length < 1 + want) {
      const front = [...new Set(set.flatMap((n) => n.nbs))].filter((n) => !set.includes(n)); if (!front.length) break;
      set.push(front[(Math.random() * front.length) | 0]);
    }
    if (set.length < 3) return null;
    const sum = set.reduce((a, n) => a + n.pop, 0), target = round2(sum); if (target < MIN_TARGET || Math.abs(sum - target) / target > 0.03) return null; // 어림수와 3% 넘게 어긋나면 버림(목표 묶음을 그대로 누르면 100점이 되게)
    return { start, set, sum, target };
  }
  function pool() {
    const s = range(); if (!s || s.nodes.length < 6) return [];
    const out = [], used = new Set();
    for (const start of shuffle(s.nodes.filter((n) => n.nb.length))) {
      if (out.length >= N * 2) break;
      let m = null; for (let t = 0; t < 12 && !m; t++) m = make(s, start); if (!m) continue;
      const id = m.set.map((n) => n.key).sort().join(","); if (used.has(id)) continue; used.add(id);
      out.push({ title: `인구 ${pf(m.target)} 만들기`, sub: s.name, groupLv: s.groupLv, groups: m.set.map((n) => n.codes), answers: m.set.map((n) => n.name),
        label: `${start.name}에서 ${pshort(m.target)}`, key: "gather" + id, askText: "모은 땅과 맞닿은 곳을 눌러 인구의 합을 목표에 가깝게 만들어요.", gather: { s, ...m } });
    }
    return out;
  }
  const score = (sum, target) => { const e = Math.abs(sum - target) / target; return e <= 0.03 ? 100 : e <= 0.1 ? 80 : e <= 0.2 ? 60 : e <= 0.35 ? 30 : 0; };

  let st = null;
  const fb = (t, k) => { $("#feedback").textContent = t; $("#feedback").className = "feedback" + (k ? " " + k : ""); };
  const sumOf = (set) => set.reduce((a, n) => a + n.pop, 0);
  const frontier = () => [...new Set(st.set.flatMap((n) => n.nbs))].filter((n) => !st.set.includes(n));
  function paint() {
    const can = st.lock ? [] : frontier();
    st.s.nodes.forEach((n) => n.codes.forEach((c) => {
      const e = unitBy[c].el, mine = st.set.includes(n);
      e.classList.toggle("here", n === st.start); e.classList.toggle("path", mine && n !== st.start); e.classList.toggle("land-can", can.includes(n));
    }));
    $("#triesT").textContent = `지금 합 ${pf(sumOf(st.set))} · 목표 ${pf(st.target)}`;
    // 단추는 처음부터 자리를 차지함(도중에 나타나면 휴대폰에서 판이 커져 지도를 가림)
    const ao = $("#ansOpts"), b = ao.querySelector(".ga-done"); $("#ansBox").hidden = st.lock; $("#ansType").hidden = true; ao.hidden = false; if (b) b.disabled = st.lock;
    $("#app").classList.toggle("has-opts", !st.lock);
    setVB();
  }
  // 누를 자리가 오른쪽 위 제보 단추 밑에 들어가면(작은 휴대폰) 위쪽 여백을 늘려 지도를 내림(본보기: js/trip.js)
  function clearTop() {
    const rb = $("#reportBtn"), r = rb && rb.getBoundingClientRect(); if (!r || !r.width) return;
    for (let k = 0; k < 4; k++) {
      const m = svg.getScreenCTM(); if (!m) return;
      if (!st.s.nodes.some((n) => { const q = new DOMPoint(n.x, n.y).matrixTransform(m); return q.x > r.left - 14 && q.x < r.right + 14 && q.y > r.top - 14 && q.y < r.bottom + 14; })) return;
      home.y -= home.height * 0.14; home.height *= 1.14; fitHome();
    }
  }
  function ask(q) {
    const g = q.gather; st = { q, s: g.s, start: g.start, target: g.target, set: [g.start], lock: false };
    const ao = $("#ansOpts"); ao.innerHTML = `<button type="button" class="opt ga-done">이만하면 됐어요</button>`;
    ao.onclick = (e) => { if (e.target.closest(".ga-done") && st && !st.lock && G.on && !busy) { sfx.tap(); finish(false); } }; // 보기 칸은 여러 게임이 같이 쓰니 문제마다 다시 검
    tag(`${st.start.name} ${pshort(st.start.pop)}`, st.start.x, st.start.y, "ga-start");
    fb(""); paint(); clearTop(); [80, 450].forEach((ms) => later(() => st && clearTop(), ms));
  }
  // 목표 묶음 가운데 내가 안 고른 곳을 보여 줌
  function showTarget(set, mineSet) {
    set.forEach((n) => {
      if (mineSet && mineSet.includes(n)) return;
      n.codes.forEach((c) => { const e = unitBy[c].el; e.classList.remove("land-can"); e.classList.add("ga-miss"); });
      tag(`${n.name} ${pshort(n.pop)}`, n.x, n.y, "ga-miss");
    });
  }
  function finish(skipped) {
    st.lock = true;
    const sum = sumOf(st.set), g = st.q.gather, pts = skipped ? 0 : score(sum, st.target), e = Math.abs(sum - st.target) / st.target, pct = Math.round(e * 100), ok = !skipped && pts === 100;
    paint(); showTarget(g.set, skipped ? null : st.set);
    if (ok) sfx.ok(); else sfx.no();
    const mineTxt = `모은 인구는 ${pf(sum)}, 목표와 약 ${pct}% 차이예요.`;
    endRound({ pts, ok, tries: ok ? 0 : 1, badge: ok ? null : skipped ? ["miss", "✕ 놓침"] : pts >= 30 ? ["mid", `△ 약 ${pct}% 차이`] : ["miss", `✕ 약 ${pct}% 차이`], kind: pts >= 60 ? "ok" : "no",
      msg: skipped ? `이런 묶음으로 만들 수 있어요. ${g.set.map((n) => n.name).join(" + ")} = ${pf(g.sum)}` : mineTxt });
  }
  function click(u) {
    if (!st || !G.on || busy || st.lock) return;
    const n = st.s.nodes.find((x) => x.codes.includes(u.c)); if (!n) return fb("모을 수 없는 곳이에요. 옅은 초록으로 칠한 곳을 눌러요.");
    if (st.set.includes(n)) return fb("이미 모은 곳이에요. 옅은 초록으로 칠한 곳을 눌러요.");
    if (!frontier().includes(n)) return fb("모은 땅과 맞닿은 곳(옅은 초록)만 모을 수 있어요.", "no");
    st.set.push(n); sfx.tap(); fb("");
    tag(`${n.name} ${pshort(n.pop)}`, n.x, n.y, "ga-got");
    if (st.set.length - 1 >= MORE_MAX || !frontier().length) { paint(); return finish(false); }
    paint();
  }
  // 작은 섬처럼 누르기 어려운 곳: 바다를 눌렀어도 고를 수 있는 곳의 가운데에서 손가락 한 마디(24px) 안이면 그곳을 누른 것으로 봄
  function clickNone(p) {
    if (!st || !G.on || busy || st.lock) return false;
    let best = null, bd = Math.max(vb.w / svg.clientWidth, vb.h / svg.clientHeight) * 24;
    for (const n of frontier()) { const d = Math.hypot(n.x - p.x, n.y - p.y); if (d < bd) { bd = d; best = n; } }
    if (!best) return false; click({ c: best.codes[0] }); return true;
  }
  function review(q) {
    clearMap(); const g = q.gather;
    g.set.forEach((n, i) => { n.codes.forEach((c) => unitBy[c].el.classList.add(i ? "path" : "here")); tag(`${n.name} ${pshort(n.pop)}`, n.x, n.y, i ? "ga-got" : "ga-start"); });
    setVB();
  }
  return {
    rounds: N, free: true, fresh: true, wait: true,
    pool, ask, click, clickNone, review, skip: () => { if (st && !st.lock) finish(true); },
    lvs: () => (M && M.id === "world" ? [2] : [1, 2]),
    groupOk: (g) => unitsOf(g.c).filter(isQuiz).length >= 6,
    cleanup() { const ao = $("#ansOpts"); ao.onclick = null; ao.innerHTML = ""; $("#app").classList.remove("has-opts"); st = null; if (M) home = { x: 0, y: 0, width: M.w, height: M.h }; },
    legend: '<span><i class="k-here"></i>출발지</span><span><i class="k-ok"></i>모은 곳</span><span><i class="k-gacan"></i>모을 수 있는 곳</span>',
    how: "출발지(주황)에서 시작해요. 지금까지 모은 땅과 맞닿은 곳(옅은 초록)을 눌러 하나씩 모아요. 모은 곳의 인구를 더한 값을 목표 인구에 가깝게 만드는 놀이예요. 한번 모은 곳은 뺄 수 없어요. 알맞다 싶으면 '이만하면 됐어요'를 눌러요. 여섯 곳을 더 모으면 저절로 끝나요. 한 판에 다섯 문제예요.",
    range, make, score, round2, get st() { return st; }, // 시험용
  };
})();
