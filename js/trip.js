// 짧은 길 여행 — 출발지에서 시작해 네 곳을 모두 들르는 가장 짧은 차례를 찾는 놀이(한 판 5문제, 우리나라 지도)
// 지도에 출발지(주황)와 들를 곳 네 곳이 나옴. 들를 차례대로 지도에서 누르면 곧은 선이 이어지고 지금까지의 거리(km)가 나옴
//   거리는 가운데점끼리 잰 직선거리(「거리 어림하기」와 같은 셈). 돌아오지 않는 한 방향 여행
//   네 곳을 다 들르면 가능한 24가지 차례를 모두 셈해 가장 짧은 길과 견줌. 다 누르기 전에는 '처음부터 다시 고르기'로 고칠 수 있음
// 점수: 가장 짧은 길(2% 안쪽 차이 포함)이면 100점, 길어질수록 깎임(10% 길면 80점, 40% 넘게 길면 20점)
// 문제 고르기: 곳끼리 너무 붙지 않게, 가장 긴 차례가 가장 짧은 차례보다 35% 넘게 길고, 둘째로 짧은 길과도 3% 넘게 차이 날 때만(답이 애매하지 않게)
// 범위: 1단계 전국 시도·2단계 시도 하나 안·3단계 전국 시군구. 세계 지도는 넣지 않음(펼친 지도의 곧은 선과 실제 가장 짧은 길이 달라서)
(window.ENGINES = window.ENGINES || {}).trip = (() => {
  const N = 5, STOPS = 4;
  const lvNow = () => ([1, 2, 3].includes(G.lv) ? G.lv : 1);
  const km = (a, b) => window.ENGINES.hot.km(a, b);
  const fmt = (v) => `약 ${Math.round(v).toLocaleString("ko-KR")}km`;
  function range() {
    if (!M) return null;
    const lv = lvNow();
    if (lv === 1) return { key: "all", lv, groupLv: true, name: `${M.allName || "전국"} ${M.groupName}`,
      nodes: M.groups.filter(isQuiz).map((g) => ({ key: g.c, name: g.short || g.n, codes: unitsOf(g.c).map((u) => u.c), x: g.x, y: g.y })) };
    const us = (lv === 2 ? unitsOf(curGrp()) : M.units).filter(isQuiz);
    return { key: lv === 2 ? curGrp() : "u", lv, groupLv: false, name: lv === 2 ? groupBy[curGrp()].n : `전국 ${M.unitName}`,
      nodes: us.map((u) => ({ key: u.c, name: lv === 3 ? dupLabel(u) : u.n, codes: [u.c], x: u.x, y: u.y })) };
  }
  const perms = (a) => (a.length <= 1 ? [a] : a.flatMap((x, i) => perms([...a.slice(0, i), ...a.slice(i + 1)]).map((p) => [x, ...p])));
  const lenOf = (path) => path.reduce((s, n, i) => (i ? s + km(path[i - 1], n) : 0), 0);
  // 출발지와 들를 곳들의 모든 차례를 길이 순으로
  function solve(start, stops) { return perms(stops).map((p) => { const path = [start, ...p]; return { path, d: lenOf(path) }; }).sort((a, b) => a.d - b.d); }
  function make(s) {
    const xs = s.nodes.map((n) => n.x), ys = s.nodes.map((n) => n.y), diag = Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
    for (let t = 0; t < 80; t++) {
      const five = shuffle(s.nodes.slice()).slice(0, STOPS + 1), gap = diag * (t < 50 ? 0.12 : 0.07);
      if (five.some((a, i) => five.some((b, j) => j > i && Math.hypot(a.x - b.x, a.y - b.y) < gap))) continue;
      const all = solve(five[0], five.slice(1)), best = all[0];
      if (all[all.length - 1].d / best.d < 1.35 || all[1].d / best.d < 1.03) continue;
      return { start: five[0], stops: shuffle(five.slice(1)), best };
    }
    return null;
  }
  function pool() {
    const s = range(); if (!s || s.nodes.length < STOPS + 2) return [];
    const out = [], seen = new Set();
    for (let t = 0; t < 40 && out.length < N * 2; t++) {
      const m = make(s); if (!m) continue;
      const id = [m.start, ...m.stops].map((n) => n.key).sort().join(","); if (seen.has(id)) continue; seen.add(id);
      out.push({ title: `${m.start.name}에서 출발해요`, sub: s.name, groupLv: s.groupLv, groups: [m.start.codes, ...m.stops.map((n) => n.codes)], answers: m.best.path.map((n) => n.name),
        label: m.best.path.map((n) => n.name).join(" → "), key: "trip" + id, askText: "네 곳을 모두 들르는 가장 짧은 차례대로 지도에서 눌러요.", trip: { s, ...m } });
    }
    return out;
  }

  let st = null;
  const fb = (t, k) => { $("#feedback").textContent = t; $("#feedback").className = "feedback" + (k ? " " + k : ""); };
  const dOf = (path) => "M" + path.map((n) => `${n.x} ${n.y}`).join("L");
  // 누를 자리가 오른쪽 위 제보 단추 밑에 들어가면(작은 휴대폰) 위쪽 여백을 늘려 지도를 내림. 본체의 가림 목록(mapCovers)에 제보 단추를 넣으면 이름표 붙이기의 자리 잡기가 달라져서 여기서만 살핌
  function clearTop(ns) {
    const rb = $("#reportBtn"), r = rb && rb.getBoundingClientRect(); if (!r || !r.width) return;
    for (let k = 0; k < 4; k++) {
      const m = svg.getScreenCTM(); if (!m) return;
      if (!ns.some((n) => { const q = new DOMPoint(n.x, n.y).matrixTransform(m); return q.x > r.left - 14 && q.x < r.right + 14 && q.y > r.top - 14 && q.y < r.bottom + 14; })) return;
      home.y -= home.height * 0.14; home.height *= 1.14; fitHome();
    }
  }
  // 다섯 곳이 한 화면에, 이름표 자리가 지도 위 단추·진행판에 가려지지 않게(본체 fitHome 의 home.pts)
  function frame(q) { const ns = [q.trip.start, ...q.trip.stops], b = boxOf(elsOf(ns.flatMap((n) => n.codes))); const px = b.width * 0.1, py = b.height * 0.1; home = { x: b.x - px, y: b.y - py, width: b.width + px * 2, height: b.height + py * 2, pts: ns.map((n) => ({ x: n.x, y: n.y })) }; fitHome(); clearTop(ns); [80, 450].forEach((ms) => later(() => clearTop(ns), ms)); } // 진행판 크기가 자리 잡은 뒤(본체가 다시 맞춘 뒤)에도 한 번 더 살핌
  function base(q) {
    const { start, stops } = q.trip;
    elsOf(start.codes).forEach((e) => e.classList.add("here")); stops.forEach((n) => elsOf(n.codes).forEach((e) => e.classList.add("trip-stop")));
    tag("출발 · " + start.name, start.x, start.y, "trip-start"); stops.forEach((n) => tag(n.name, n.x, n.y, ""));
  }
  function paint() {
    gTags.querySelectorAll(".trip-line, .trip-pin").forEach((e) => e.remove());
    if (st.path.length > 1) gTags.prepend(el("path", { d: dOf(st.path), class: "trip-line" }));
    st.path.forEach((n, i) => gTags.append(el("circle", { cx: n.x, cy: n.y, class: "pin trip-pin " + (i ? "ok" : "a"), "data-r": 5 })));
    st.stops.forEach((n) => { const v = st.path.includes(n); elsOf(n.codes).forEach((e) => { e.classList.toggle("path", v); e.classList.toggle("trip-stop", !v); }); });
    const left = st.stops.length - (st.path.length - 1);
    $("#triesT").textContent = `지금까지 ${st.path.length > 1 ? fmt(lenOf(st.path)) : "0km"} · 남은 곳 ${left}곳`;
    // 다시 고르기 단추는 처음부터 자리를 차지함(누른 뒤에 나타나면 휴대폰에서 판이 커져 지도를 가림)
    const ao = $("#ansOpts"), rb = ao.querySelector(".trip-reset"); $("#ansBox").hidden = st.lock; $("#ansType").hidden = true; ao.hidden = false; if (rb) rb.disabled = st.path.length < 2;
    $("#app").classList.toggle("has-opts", !st.lock);
    setVB();
  }
  function ask(q) {
    st = { q, start: q.trip.start, stops: q.trip.stops, best: q.trip.best, path: [q.trip.start], lock: false };
    const ao = $("#ansOpts"); ao.innerHTML = `<button type="button" class="opt trip-reset">처음부터 다시 고르기</button>`;
    ao.onclick = (e) => { if (e.target.closest(".trip-reset") && st && !st.lock && G.on && !busy) { st.path = [st.start]; sfx.tap(); fb(""); paint(); } }; // 보기 칸은 여러 게임이 같이 쓰니 문제마다 다시 검
    base(q); frame(q); paint();
  }
  const score = (r) => (r <= 1.02 ? 100 : Math.max(20, Math.round(100 - (r - 1) * 200)));
  function finish(skipped) {
    st.lock = true;
    const mine = skipped ? null : lenOf(st.path), best = st.best, r = skipped ? Infinity : mine / best.d, ok = r <= 1.02, pts = skipped ? 0 : score(r);
    paint();
    if (!ok) { const mineLine = gTags.querySelector(".trip-line"), bl = el("path", { d: dOf(best.path), class: "trip-line best" }); if (mineLine) mineLine.after(bl); else gTags.prepend(bl); } // 가장 짧은 길(초록 점선)을 내 길 바로 위에(이름표보다는 아래)
    best.path.forEach((n, i) => { if (i) tag(String(i), n.x, n.y, "trip-no"); });
    if (ok) sfx.ok(); else sfx.no();
    const way = best.path.map((n) => n.name).join(" → ");
    endRound({ pts, ok, tries: ok ? 0 : 1, badge: ok ? null : skipped ? ["miss", "✕ 놓침"] : ["mid", `△ ${Math.round((r - 1) * 100)}% 더 긺`], kind: ok ? "ok" : "no",
      msg: skipped ? `가장 짧은 길은 ${fmt(best.d)}예요. ${way}` : ok ? `가장 짧은 길이에요! ${fmt(mine)}` : `내 길은 ${fmt(mine)}, 가장 짧은 길은 ${fmt(best.d)}예요. ${way}` });
  }
  function click(u) {
    if (!st || !G.on || busy || st.lock) return;
    const n = [st.start, ...st.stops].find((x) => x.codes.includes(u.c)); if (!n) return fb("이름표가 붙은 곳 가운데에서 골라요.");
    if (st.path.includes(n)) return fb(n === st.start ? "여기는 출발지예요. 다음에 들를 곳을 눌러요." : "이미 들른 곳이에요. 아직 안 들른 곳을 눌러요.");
    st.path.push(n); sfx.tap(); fb("");
    if (st.path.length === st.stops.length + 1) return finish(false);
    paint();
  }
  // 작은 섬처럼 누르기 어려운 곳: 바다를 눌렀어도 이름표 자리에서 손가락 한 마디(24px) 안이면 그곳을 누른 것으로 봄(본체의 clickNone)
  function near(p, nodes) { let best = null, bd = Math.max(vb.w / svg.clientWidth, vb.h / svg.clientHeight) * 24; for (const n of nodes) { const d = Math.hypot(n.x - p.x, n.y - p.y); if (d < bd) { bd = d; best = n; } } return best; }
  function clickNone(p) { if (!st || !G.on || busy || st.lock) return false; const n = near(p, [st.start, ...st.stops]); if (!n) return false; click({ c: n.codes[0] }); return true; }
  function review(q) {
    clearMap(); base(q); const p = q.trip.best.path;
    gTags.prepend(el("path", { d: dOf(p), class: "trip-line best" })); p.forEach((n, i) => { if (i) tag(String(i), n.x, n.y, "trip-no"); });
    frame(q); setVB();
  }
  return {
    rounds: N, free: true, fresh: true, wait: true,
    pool, ask, click, clickNone, review, skip: () => { if (st && !st.lock) finish(true); },
    lvs: () => [1, 2, 3],
    groupOk: (g) => unitsOf(g.c).filter(isQuiz).length >= STOPS + 4,
    cleanup() { const ao = $("#ansOpts"); ao.onclick = null; ao.innerHTML = ""; $("#app").classList.remove("has-opts"); st = null; if (M) home = { x: 0, y: 0, width: M.w, height: M.h }; },
    legend: '<span><i class="k-here"></i>출발지</span><span><i class="k-tripstop"></i>들를 곳</span><span><i class="k-ok"></i>들른 곳</span>',
    how: "출발지(주황)에서 시작해 네 곳을 모두 들러요. 들를 차례대로 지도에서 누르면 선이 이어지고 지금까지의 거리가 나와요. 모두 더한 길이가 가장 짧은 차례를 찾아요. 다 누르기 전에는 '처음부터 다시 고르기'로 고칠 수 있어요. 거리는 곳의 가운데끼리 곧게 잰 거리예요. 한 판에 다섯 문제예요.",
    range, solve, make, lenOf, score, get st() { return st; }, // 시험용
  };
})();
