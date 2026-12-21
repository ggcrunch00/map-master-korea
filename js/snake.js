// 한 번씩만 지나기 — 출발지에서 맞닿은 곳으로만 옮겨 가며, 간 곳은 다시 가지 않고 최대한 많이 지나는 놀이(한 판 3문제)
// 지금 있는 곳(주황)과 맞닿았고 아직 안 간 곳(옅은 초록)을 눌러 옮겨 감. 지나온 길은 가운데점을 잇는 선과 칠로 보이고, 이름표(차례 숫자와 이름)는 지나간 곳에만 붙음
//   '한 걸음 물리기'는 한 문제에 3번까지. '여기서 멈추기'를 누르면 채점. 갈 곳이 없으면 저절로 끝남(물리기가 남았으면 끝내지 않고 알려 줌)
// 목표: 출발지에서 갈 수 있는 가장 긴 길을 컴퓨터가 어림함(무작위 순서의 깊이 우선 탐색, 노드 3,000개쯤까지만이라 정확한 최댓값은 아닐 수 있음)
//   목표 = 그 길이의 80%(올림, 적어도 4곳). 범위의 곳 수가 8곳보다 적으면 문제를 만들지 않고, 이웃이 2곳보다 적은 곳은 출발지로 쓰지 않음
// 점수: min(100, round(100 × 지나간 곳 수 ÷ 목표)). 목표 이상이면 100점. 모르겠어요는 컴퓨터가 찾은 길을 보여 주고 0점
// 범위: 우리나라 1단계 전국 시도(시도 통째로 한 곳)·2단계 시도 하나 안, 세계 2단계 대륙 하나 안
(window.ENGINES = window.ENGINES || {}).snake = (() => {
  const N = 3, BACK_MAX = 3, MIN_NODES = 8, BUDGET = 3000, MIN_BEST = 5;
  const lvNow = () => { const ok = M && M.id === "world" ? [2] : [1, 2]; return ok.includes(G.lv) ? G.lv : ok[0]; };
  // 범위: { nodes: [{key, name, codes, x, y, nb:[key], nbs:[node]}] } (이웃은 범위 안의 곳만)
  function range() {
    if (!M) return null;
    const lv = lvNow(), world = M.id === "world";
    let nodes, groupLv = false, name;
    if (lv === 1 && !world) {
      groupLv = true; name = `${M.allName || "전국"} ${M.groupName}`;
      nodes = M.groups.filter(isQuiz).map((g) => ({ key: g.c, name: g.short || g.n, codes: unitsOf(g.c).map((u) => u.c), x: g.x, y: g.y, nb: groupNb(g.c) }));
    } else {
      const us = unitsOf(curGrp()).filter(isQuiz); name = groupBy[curGrp()].n;
      nodes = us.map((u) => ({ key: u.c, name: world ? u.n : dupLabel(u), codes: [u.c], x: u.x, y: u.y, nb: u.nb }));
    }
    const by = {}; nodes.forEach((n) => { by[n.key] = n; });
    nodes.forEach((n) => { n.nb = n.nb.filter((k) => by[k] && k !== n.key); n.nbs = null; });
    nodes.forEach((n) => { n.nbs = n.nb.map((k) => by[k]); });
    return { lv, groupLv, name, nodes, by };
  }
  // 가장 긴 길 어림: 무작위 순서의 깊이 우선 탐색을 세 번(합쳐서 노드 3,000개쯤까지)
  function longest(s, start) {
    let best = [start], used = 0;
    const per = Math.floor(BUDGET / 3);
    for (let r = 0; r < 3; r++) {
      let cnt = 0; const path = [start], seen = new Set([start]);
      const dfs = (n) => {
        if (path.length > best.length) best = path.slice();
        if (best.length === s.nodes.length) return;
        for (const m of shuffle(n.nbs)) {
          if (seen.has(m) || cnt >= per || best.length === s.nodes.length) continue;
          cnt++; seen.add(m); path.push(m); dfs(m); path.pop(); seen.delete(m);
        }
      };
      dfs(start); used += cnt;
    }
    return best;
  }
  const goalOf = (len) => Math.max(4, Math.ceil(len * 0.8));
  function pool() {
    const s = range(); if (!s || s.nodes.length < MIN_NODES) return [];
    const out = [];
    for (const start of shuffle(s.nodes.filter((n) => n.nb.length >= 2))) {
      if (out.length >= N * 2) break;
      const best = longest(s, start); if (best.length < MIN_BEST) continue;
      out.push({ title: `${start.name}에서 출발해요`, sub: s.name, groupLv: s.groupLv, groups: best.map((n) => n.codes), answers: best.map((n) => n.name),
        label: `${start.name}에서 ${best.length}곳`, key: "snake" + start.key, askText: "맞닿은 곳으로만 옮겨 가요. 간 곳은 다시 못 가요. 최대한 많이 지나요.", snake: { s, start, best, goal: goalOf(best.length) } });
    }
    return out;
  }
  const score = (n, goal) => Math.min(100, Math.round((100 * n) / goal));

  let st = null;
  const fb = (t, k) => { $("#feedback").textContent = t; $("#feedback").className = "feedback" + (k ? " " + k : ""); };
  const cur = () => st.path[st.path.length - 1];
  const moves = () => (st.lock ? [] : cur().nbs.filter((n) => !st.path.includes(n)));
  const dOf = (path) => "M" + path.map((n) => `${n.x} ${n.y}`).join("L");
  function paint() {
    const can = moves();
    st.s.nodes.forEach((n) => n.codes.forEach((c) => {
      const e = unitBy[c].el, i = st.path.indexOf(n);
      e.classList.toggle("here", i >= 0 && i === st.path.length - 1); e.classList.toggle("path", i >= 0 && i < st.path.length - 1); e.classList.toggle("land-can", can.includes(n));
    }));
    gTags.innerHTML = "";
    if (st.path.length > 1) gTags.append(el("path", { d: dOf(st.path), class: "sn-line" }));
    st.path.forEach((n, i) => { gTags.append(el("circle", { cx: n.x, cy: n.y, class: "pin sn-pin " + (i === st.path.length - 1 ? "a" : "ok"), "data-r": 5 })); tag(`${i + 1} ${n.name}`, n.x, n.y, i === st.path.length - 1 ? "sn-now" : "sn-got"); });
    $("#triesT").textContent = `지금 ${st.path.length}곳 · 목표 ${st.goal}곳 · 물리기 ${st.back}번`;
    // 단추는 처음부터 자리를 차지함(도중에 나타나면 휴대폰에서 판이 커져 지도를 가림)
    const ao = $("#ansOpts"), bb = ao.querySelector(".sn-back"), ss = ao.querySelector(".sn-stop");
    $("#ansBox").hidden = st.lock; $("#ansType").hidden = true; ao.hidden = false;
    if (bb) { bb.disabled = st.lock || st.path.length < 2 || st.back < 1; bb.textContent = `한 걸음 물리기 ${st.back}번`; }
    if (ss) ss.disabled = st.lock;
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
    const g = q.snake; st = { q, s: g.s, best: g.best, goal: g.goal, path: [g.start], back: BACK_MAX, lock: false };
    const ao = $("#ansOpts"); ao.innerHTML = `<button type="button" class="opt sn-back">한 걸음 물리기</button><button type="button" class="opt sn-stop">여기서 멈추기</button>`;
    ao.onclick = (e) => { // 보기 칸은 여러 게임이 같이 쓰니 문제마다 다시 검
      if (!st || st.lock || !G.on || busy) return;
      if (e.target.closest(".sn-back") && st.path.length > 1 && st.back > 0) { st.path.pop(); st.back--; sfx.tap(); fb(""); paint(); }
      else if (e.target.closest(".sn-stop")) { sfx.tap(); finish(false); }
    };
    fb(""); paint(); clearTop(); [80, 450].forEach((ms) => later(() => st && clearTop(), ms));
  }
  function finish(skipped) {
    st.lock = true;
    const n = st.path.length, goal = st.goal, best = st.best, pts = skipped ? 0 : score(n, goal), ok = !skipped && n >= goal;
    paint();
    const bl = el("path", { d: dOf(best), class: "sn-line best" }); gTags.prepend(bl);
    if (skipped) { gTags.querySelectorAll(".sn-line:not(.best), .sn-pin, .tag").forEach((e) => e.remove()); best.forEach((x, i) => tag(`${i + 1} ${x.name}`, x.x, x.y, "sn-no")); }
    if (ok) sfx.ok(); else sfx.no();
    const most = `컴퓨터가 찾은 가장 긴 길은 ${best.length}곳이에요.`;
    endRound({ pts, ok, tries: ok ? 0 : 1, badge: ok ? null : skipped ? ["miss", "✕ 놓침"] : ["mid", `△ ${n}/${goal}곳`], kind: pts >= 60 ? "ok" : "no",
      msg: skipped ? `이렇게 ${best.length}곳을 지날 수 있어요. ${best.map((x) => x.name).join(" → ")}` : ok ? `목표를 이뤘어요! ${n}곳을 지나갔어요. ${most}` : `${n}곳을 지나갔어요(목표 ${goal}곳). ${most}` });
  }
  function click(u) {
    if (!st || !G.on || busy || st.lock) return;
    const n = st.s.nodes.find((x) => x.codes.includes(u.c)); if (!n) return fb("갈 수 없는 곳이에요. 옅은 초록으로 칠한 곳을 눌러요.");
    if (n === cur()) return fb("여기가 지금 있는 곳이에요. 옅은 초록으로 칠한 곳을 눌러요.");
    if (st.path.includes(n)) return fb("이미 지나온 곳이에요. 옅은 초록으로 칠한 곳을 눌러요.", "no");
    if (!cur().nbs.includes(n)) return fb("지금 있는 곳과 맞닿은 곳(옅은 초록)만 갈 수 있어요.", "no");
    st.path.push(n); sfx.tap(); fb("");
    if (!moves().length) {
      if (st.back > 0 && st.path.length < st.s.nodes.length) { paint(); return fb("막혔어요. 물리거나 멈춰요.", "no"); }
      paint(); return finish(false);
    }
    paint();
  }
  // 작은 섬처럼 누르기 어려운 곳: 바다를 눌렀어도 갈 수 있는 곳의 가운데에서 손가락 한 마디(24px) 안이면 그곳을 누른 것으로 봄
  function clickNone(p) {
    if (!st || !G.on || busy || st.lock) return false;
    let best = null, bd = Math.max(vb.w / svg.clientWidth, vb.h / svg.clientHeight) * 24;
    for (const n of moves()) { const d = Math.hypot(n.x - p.x, n.y - p.y); if (d < bd) { bd = d; best = n; } }
    if (!best) return false; click({ c: best.codes[0] }); return true;
  }
  function review(q) {
    clearMap(); const best = q.snake.best;
    best.forEach((n, i) => n.codes.forEach((c) => unitBy[c].el.classList.add(i === 0 ? "here" : "path")));
    gTags.append(el("path", { d: dOf(best), class: "sn-line best" })); best.forEach((n, i) => tag(`${i + 1} ${n.name}`, n.x, n.y, "sn-no"));
    setVB();
  }
  return {
    rounds: N, free: true, fresh: true, wait: true,
    pool, ask, click, clickNone, review, skip: () => { if (st && !st.lock) finish(true); },
    lvs: () => (M && M.id === "world" ? [2] : [1, 2]),
    groupOk: (g) => unitsOf(g.c).filter(isQuiz).length >= MIN_NODES,
    cleanup() { const ao = $("#ansOpts"); ao.onclick = null; ao.innerHTML = ""; $("#app").classList.remove("has-opts"); st = null; if (M) home = { x: 0, y: 0, width: M.w, height: M.h }; },
    legend: '<span><i class="k-here"></i>지금 있는 곳</span><span><i class="k-ok"></i>지나온 곳</span><span><i class="k-sncan"></i>갈 수 있는 곳</span>',
    how: "출발지(주황)에서 시작해요. 지금 있는 곳과 맞닿았고 아직 안 간 곳(옅은 초록)을 눌러 옮겨 가요. 간 곳은 다시 갈 수 없어요. 목표 곳 수 이상 지나면 100점이에요. '한 걸음 물리기'는 한 문제에 세 번까지 쓸 수 있고, 다 지났다 싶으면 '여기서 멈추기'를 눌러요. 갈 곳이 없으면 저절로 끝나요. 한 판에 세 문제예요.",
    range, longest, goalOf, score, get st() { return st; }, // 시험용
  };
})();
