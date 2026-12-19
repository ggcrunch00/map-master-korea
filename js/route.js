// 이웃 따라 여행 — 출발한 곳에서 맞닿은 곳(이웃)만 한 칸씩 지나 도착할 곳까지 가는 게임
// 가장 짧은 길(칸 수)과 비교해 점수를 매김. 지나온 곳을 누르면 거기까지 되돌아감
// 이웃 자료: 지도집 units[].nb(경계를 맞댄 곳). 섬처럼 이웃이 없는 곳은 출발·도착으로 쓰지 않음
(window.ENGINES = window.ENGINES || {}).route = (() => {
  // 단계별 길 그물(그래프): 노드 = 시도·대륙(1단계) 또는 시군구·나라
  function graph(lv, grp) {
    const adj = new Map(), node = {}, add = (a, b) => { if (a === b) return; adj.get(a).add(b); adj.get(b).add(a); };
    if (lv === 1) {
      M.groups.filter(isQuiz).forEach((s) => { adj.set(s.c, new Set()); node[s.c] = { key: s.c, name: s.n, x: s.x, y: s.y, codes: unitsOf(s.c).map((u) => u.c) }; });
      M.units.forEach((u) => u.nb.forEach((c) => { const v = unitBy[c]; if (v && adj.has(u.g) && adj.has(v.g)) add(u.g, v.g); }));
    } else {
      const us = lv === 2 ? unitsOf(grp) : M.units;
      us.forEach((u) => { adj.set(u.c, new Set()); node[u.c] = { key: u.c, name: lv === 3 ? dupLabel(u) : u.n, x: u.x, y: u.y, codes: [u.c], quiz: isQuiz(u) }; });
      us.forEach((u) => u.nb.forEach((c) => adj.has(c) && add(u.c, c)));
    }
    return { adj, node };
  }
  // 한 곳에서 다른 모든 곳까지 칸 수(너비 우선 탐색), 되짚어 갈 앞 칸
  function bfs(gr, s) {
    const dist = new Map([[s, 0]]), prev = new Map(), qu = [s];
    while (qu.length) { const a = qu.shift(); gr.adj.get(a).forEach((b) => { if (!dist.has(b)) { dist.set(b, dist.get(a) + 1); prev.set(b, a); qu.push(b); } }); }
    return { dist, prev };
  }
  const word = () => (G.lv === 1 ? M.groupName : M.unitName);
  // 시도·대륙 안에서 할 때: 이웃끼리 이어진 곳이 5곳 이상 있어야 함
  function groupOk(s) {
    const gr = graph(2, s.c); let best = 0;
    gr.adj.forEach((_, k) => { best = Math.max(best, bfs(gr, k).dist.size); });
    return best >= 5;
  }

  function pool() {
    const gr = graph(G.lv, curGrp());
    const keys = [...gr.adj.keys()].filter((k) => gr.adj.get(k).size && gr.node[k].quiz !== false);
    const [lo, hi] = G.lv === 1 ? [2, 4] : G.lv === 2 ? [2, 5] : [3, 7];
    const out = [], used = new Set();
    for (const s of shuffle(keys.slice())) {
      if (out.length >= 12) break;
      const { dist } = bfs(gr, s);
      let cand = [...dist].filter(([k, d]) => d >= lo && d <= hi && gr.node[k].quiz !== false && !used.has(k));
      if (!cand.length) cand = [...dist].filter(([k, d]) => d >= 2 && gr.node[k].quiz !== false);
      if (!cand.length || used.has(s)) continue;
      const [t, best] = cand[(Math.random() * cand.length) | 0];
      used.add(s); used.add(t);
      const a = gr.node[s], b = gr.node[t];
      out.push({ title: `${a.name} → ${b.name}`, sub: G.lv === 2 ? groupBy[curGrp()].n + " 안" : "", groupLv: G.lv === 1, groups: [b.codes], label: `${a.name} → ${b.name}`, key: `r${s}-${t}`, route: { gr, s, t, best } });
    }
    return out;
  }

  let st = null; // 이번 여행: { path: [노드], slips: 이웃이 아닌 곳을 누른 수 }
  const R = () => cur().route;
  const nodeOf = (u) => { const gr = R().gr, k = G.lv === 1 ? u.g : u.c; return gr.adj.has(k) ? k : null; };
  function paint() {
    const { gr, s, t, best } = R();
    clearMap(); if (G.lv === 2) M.units.forEach((u) => u.g !== curGrp() && u.el.classList.add("off"));
    const here = st.path[st.path.length - 1];
    st.path.forEach((k) => elsOf(gr.node[k].codes).forEach((e) => e.classList.add(k === here ? "here" : "path")));
    if (here !== t) elsOf(gr.node[t].codes).forEach((e) => e.classList.add("goal"));
    const a = gr.node[s], b = gr.node[t];
    tag("출발 " + a.name, a.x, a.y, ""); if (here !== t) tag("도착 " + b.name, b.x, b.y, "");
    if (here !== s && here !== t) { const h = gr.node[here]; tag(h.name, h.x, h.y, ""); }
    const steps = st.path.length - 1;
    $("#triesT").textContent = `${steps}칸 왔어요 · 가장 짧은 길은 ${best}칸`;
  }
  function ask(q) {
    st = { path: [q.route.s], slips: 0 };
    $("#pName").classList.toggle("mid", q.title.length > 9);
    $("#pAsk").textContent = `주황색이 지금 있는 곳이에요. 맞닿은 ${word()}를 눌러 한 칸씩 가요.`;
    paint();
    // 출발·도착이 다 보이게
    const { gr, s, t } = q.route; fitBox(boxOf(elsOf([...gr.node[s].codes, ...gr.node[t].codes])), G.lv === 1 ? 0.25 : 0.9);
  }
  function click(u, p) {
    const k = nodeOf(u); if (k == null) return;
    const { gr, t, best } = R(), here = st.path[st.path.length - 1];
    if (k === here) return;
    const at = st.path.indexOf(k);
    if (at >= 0) { // 지나온 곳 → 되돌아가기
      st.path = st.path.slice(0, at + 1); paint();
      $("#feedback").textContent = `${josa(gr.node[k].name, "으로", "로")} 되돌아왔어요.`; $("#feedback").className = "feedback";
      return;
    }
    if (!gr.adj.get(here).has(k)) {
      st.slips++; sfx.no();
      elsOf(gr.node[k].codes).forEach((e) => { e.classList.add("wrong"); setTimeout(() => e.classList.remove("wrong"), 600); });
      $("#feedback").textContent = `${josa(gr.node[k].name, "은", "는")} 지금 있는 ${josa(gr.node[here].name, "과", "와")} 맞닿아 있지 않아요.`;
      $("#feedback").className = "feedback no";
      return;
    }
    st.path.push(k); sfx.ok(); paint();
    $("#feedback").textContent = ""; $("#feedback").className = "feedback";
    if (k !== t) return;
    const steps = st.path.length - 1, extra = steps - best, pts = Math.max(20, 100 - 15 * extra);
    endRound({ pts, ok: true, tries: extra, badge: extra ? ["late", `△ ${extra}칸 더 걸림`] : null,
      msg: extra ? `도착했어요! ${steps}칸 걸렸어요. 가장 짧은 길은 ${best}칸이에요. (+${pts}점)` : `가장 짧은 길로 도착했어요! ${steps}칸이에요. (+100점)`, kind: "ok" });
    if (extra) showBest(false);
  }
  // 가장 짧은 길을 노랑으로 보여 줌(지금 칠한 길은 그대로)
  function showBest(all) {
    const { gr, s, t } = R(), { prev } = bfs(gr, s);
    const way = []; for (let k = t; k !== undefined; k = prev.get(k)) way.unshift(k);
    way.forEach((k) => { if (all || !st.path.includes(k)) elsOf(gr.node[k].codes).forEach((e) => { e.classList.remove("goal"); e.classList.add("way"); }); });
    way.slice(1, -1).forEach((k) => { const n = gr.node[k]; tag(n.name, n.x, n.y, ""); });
    return way;
  }
  function skip() {
    clearMap(); if (G.lv === 2) M.units.forEach((u) => u.g !== curGrp() && u.el.classList.add("off"));
    const { gr, s, t, best } = R(); showBest(true);
    const a = gr.node[s], b = gr.node[t]; tag("출발 " + a.name, a.x, a.y, ""); tag("도착 " + b.name, b.x, b.y, "");
    sfx.no(); endRound({ pts: 0, ok: false, tries: 99, badge: ["miss", "✕ 길 보기"], msg: `노랗게 칠한 곳이 가장 짧은 길(${best}칸)이에요.`, kind: "no" });
  }
  // 결과 화면에서 다시 볼 때: 가장 짧은 길을 보여 줌
  function review(q) {
    const save = { st, qi }; qi = Q.indexOf(q); st = { path: [q.route.s] };
    clearMap(); showBest(true);
    const { gr, s, t } = q.route; tag("출발 " + gr.node[s].name, gr.node[s].x, gr.node[s].y, ""); tag("도착 " + gr.node[t].name, gr.node[t].x, gr.node[t].y, "");
    fitBox(boxOf(elsOf([...gr.node[s].codes, ...gr.node[t].codes])), 0.6);
    ({ st, qi } = save);
  }

  return {
    rounds: 5, free: true, fresh: true, wait: true, pool, ask, click, skip, review, groupOk, skipText: "길 보기",
    legend: '<span><i class="k-here"></i>지금 있는 곳</span><span><i class="k-path"></i>지나온 곳</span><span><i class="k-goal"></i>도착할 곳</span>',
    graph, bfs, // 시험용
  };
})();
