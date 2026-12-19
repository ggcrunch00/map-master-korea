// 이웃 모두 찾기 — 한 곳(주황)과 맞닿은 이웃을 지도에서 모두 누르기
// 이웃 자료는 이웃 따라 여행(js/route.js)의 길 그물을 그대로 씀. 2단계는 고른 시도·대륙 안의 이웃만
// 점수: 찾은 비율 × 100 − 틀린 횟수 × 15(0점 아래로는 안 내려감). 세 번 틀리면 남은 이웃을 보여 주고 끝
(window.ENGINES = window.ENGINES || {}).nbr = (() => {
  const RT = () => window.ENGINES.route;
  const word = () => (G.lv === 1 ? M.groupName : M.unitName);
  function pool() {
    const gr = RT().graph(G.lv, curGrp());
    const keys = [...gr.adj.keys()].filter((k) => gr.adj.get(k).size >= 2 && gr.node[k].quiz !== false);
    return shuffle(keys).map((k) => ({ title: gr.node[k].name, sub: G.lv === 2 ? groupBy[curGrp()].n + " 안" : "", groupLv: G.lv === 1, groups: [gr.node[k].codes], label: gr.node[k].name, key: "n" + k, nbr: { gr, k } }));
  }
  let st = null;
  const R = () => cur().nbr;
  function paint() {
    const { gr, k } = R(), all = gr.adj.get(k);
    $("#triesT").textContent = `${all.size}곳 중 ${st.found.size}곳 찾음 · 틀림 ${st.miss}/3`;
  }
  function ask(q) {
    st = { found: new Set(), miss: 0 };
    const { gr, k } = q.nbr;
    if (G.lv === 2) M.units.forEach((u) => u.g !== curGrp() && u.el.classList.add("off"));
    elsOf(gr.node[k].codes).forEach((e) => e.classList.add("here"));
    $("#pAsk").textContent = `주황색 ${josa(word(), "과", "와")} 맞닿은 이웃 ${gr.adj.get(k).size}곳을 지도에서 모두 눌러요.`;
    const box = boxOf(elsOf([gr.node[k].codes, ...[...gr.adj.get(k)].map((n) => gr.node[n].codes)].flat()));
    fitBox(box, 0.15); paint();
  }
  const nodeOf = (u) => { const gr = R().gr, k = G.lv === 1 ? u.g : u.c; return gr.adj.has(k) ? k : null; };
  function click(u, p) {
    const n = nodeOf(u); if (n == null) return;
    const { gr, k } = R(), all = gr.adj.get(k);
    if (n === k || st.found.has(n)) return;
    if (all.has(n)) {
      st.found.add(n); sfx.ok();
      elsOf(gr.node[n].codes).forEach((e) => e.classList.add("path"));
      tag(gr.node[n].name, p.x, p.y, "ok");
      if (st.found.size === all.size) return end(true);
      $("#feedback").textContent = `맞아요! ${all.size - st.found.size}곳 더 찾아요.`; $("#feedback").className = "feedback ok";
    } else {
      st.miss++; sfx.no();
      elsOf(gr.node[n].codes).forEach((e) => { e.classList.add("wrong"); setTimeout(() => e.classList.remove("wrong"), 700); });
      tag(gr.node[n].name, p.x, p.y, "bad", 1300);
      if (st.miss >= 3) return end(false);
      $("#feedback").textContent = `${josa(gr.node[n].name, "은", "는")} 맞닿아 있지 않아요 (틀림 ${st.miss}/3).`; $("#feedback").className = "feedback no";
    }
    paint();
  }
  // 남은 이웃을 노랑으로 보여 줌
  function rest() {
    const { gr, k } = R();
    [...gr.adj.get(k)].filter((n) => !st.found.has(n)).forEach((n) => { elsOf(gr.node[n].codes).forEach((e) => e.classList.add("way")); const nd = gr.node[n]; tag(nd.name, nd.x, nd.y, ""); });
  }
  function end(all) {
    const { gr, k } = R(), total = gr.adj.get(k).size;
    if (!all) rest();
    const pts = Math.max(0, Math.round((100 * st.found.size) / total) - 15 * st.miss);
    paint();
    endRound({ pts, ok: all, tries: st.miss, badge: all ? (st.miss ? ["late", `△ 틀림 ${st.miss}`] : null) : ["miss", `✕ ${st.found.size}/${total}곳`],
      msg: all ? `이웃 ${total}곳을 모두 찾았어요! (+${pts}점)` : `노랗게 칠한 곳이 남은 이웃이에요. (+${pts}점)`, kind: all ? "ok" : "no" });
  }
  function skip() { sfx.no(); st.miss = Math.max(st.miss, 0); end(false); }
  function review(q) {
    clearMap(); const { gr, k } = q.nbr;
    elsOf(gr.node[k].codes).forEach((e) => e.classList.add("here"));
    [...gr.adj.get(k)].forEach((n) => { elsOf(gr.node[n].codes).forEach((e) => e.classList.add("way")); const nd = gr.node[n]; tag(nd.name, nd.x, nd.y, ""); });
    fitBox(boxOf(elsOf([gr.node[k].codes, ...[...gr.adj.get(k)].map((n) => gr.node[n].codes)].flat())), 0.15);
  }
  return { rounds: 5, free: true, fresh: true, wait: true, pool, ask, click, skip, review, skipText: "정답 보기", unitWord: "곳",
    groupOk: (s) => RT().groupOk(s),
    legend: '<span><i class="k-here"></i>찾을 곳의 기준</span><span><i class="k-path"></i>찾은 이웃</span><span><i class="k-goal" style="background:var(--mid)"></i>남은 이웃</span>',
    how: "주황색으로 칠한 곳과 경계를 맞댄 이웃을 지도에서 모두 눌러요. 세 번 틀리면 남은 이웃을 보여 줘요. 한 판에 다섯 곳이에요." };
})();
