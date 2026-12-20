// 가장 북쪽은 어디 — 네 곳 가운데 가장 북쪽(남쪽·동쪽·서쪽)에 있는 곳을 보기 단추에서 고르는 놀이(한 판 10문제)
// 문제: 범위 안에서 네 곳을 뽑고, 방향 하나(북·남·동·서. 세계 지도는 지구가 둥글어 동·서가 애매하니 북·남만)를 물음
//   기준은 가운데점(x: 동서, y: 남북. y 가 작을수록 북쪽). 답이 애매하지 않게, 으뜸인 곳과 둘째인 곳의 차이가
//   범위 전체의 가로(동·서) 또는 세로(북·남) 길이(boxOf)의 4% 이상일 때만 문제로 냄. 네 곳의 이름은 서로 달라야 함(3단계는 dupLabel)
// 답하기 전에는 지도에 네 곳을 칠하지도 이름표를 붙이지도 않음(머릿속 지도로 먼저 생각). 지도는 범위 전체를 보여 줌
// 답한 뒤: 네 곳을 칠하고(정답은 주황, 나머지는 옅게) 이름표·가운데점을 붙이고, 정답 곳의 가운데점을 지나는 가로(북·남)·세로(동·서) 점선을 그어 견줄 수 있게 함
// 점수: 맞으면 100점, 틀리면 0점(기회 한 번). 모르겠어요는 0점
// 범위: 우리나라 1단계 전국 시도·2단계 시도 하나 안·3단계 전국 시군구, 세계 2단계 대륙 하나 안·3단계 전 세계
(window.ENGINES = window.ENGINES || {}).edge = (() => {
  const N = 10, K = 4, GAP = 0.04;
  const lvNow = () => { const ok = M && M.id === "world" ? [2, 3] : [1, 2, 3]; return ok.includes(G.lv) ? G.lv : ok[0]; };
  const WORD = { n: "북쪽", s: "남쪽", e: "동쪽", w: "서쪽" };
  const dirs = () => (M && M.id === "world" ? ["n", "s"] : ["n", "s", "e", "w"]);
  // 한 곳의 값: 클수록 그 방향 끝에 가까움(북: -y, 남: y, 동: x, 서: -x)
  const val = (n, d) => (d === "n" ? -n.y : d === "s" ? n.y : d === "e" ? n.x : -n.x);
  function range() {
    if (!M) return null;
    const lv = lvNow(); let nodes, name;
    if (lv === 1) { nodes = M.groups.filter(isQuiz).map((g) => ({ key: g.c, name: g.n, full: g.n, codes: unitsOf(g.c).map((u) => u.c), x: g.x, y: g.y })); name = `${M.allName || "전국"} ${M.groupName}`; }
    else {
      const us = (lv === 2 ? unitsOf(curGrp()) : M.units).filter(isQuiz);
      nodes = us.map((u) => ({ key: u.c, name: u.n, full: lv === 3 ? dupLabel(u) : u.n, codes: [u.c], x: u.x, y: u.y }));
      name = lv === 2 ? groupBy[curGrp()].n : `${M.id === "korea" ? "전국" : "전 세계"} ${M.unitName}`;
    }
    const box = lv === 2 ? boxOf(unitsOf(curGrp()).map((u) => u.el)) : boxOf(nodes.flatMap((n) => elsOf(n.codes)));
    return { lv, groupLv: lv === 1, nodes, name, box };
  }
  // 네 곳 뽑기: 이름이 서로 다르고, 으뜸과 둘째의 차이가 범위 길이의 4% 이상이어야 함
  function make(s, d) {
    const span = d === "n" || d === "s" ? s.box.height : s.box.width;
    for (let t = 0; t < 60; t++) {
      const four = shuffle(s.nodes).slice(0, K); if (new Set(four.map((n) => n.full)).size < K) continue;
      const o = four.slice().sort((a, b) => val(b, d) - val(a, d));
      if (val(o[0], d) - val(o[1], d) < GAP * span) continue;
      return { four, ans: o[0], d, span };
    }
    return null;
  }
  function pool() {
    const s = range(); if (!s || s.nodes.length < K + 2) return [];
    const out = [], seen = new Set(), ds = dirs();
    for (let t = 0; t < 200 && out.length < N * 2; t++) {
      const d = ds[t % ds.length], m = make(s, d); if (!m) continue;
      const id = d + m.four.map((n) => n.key).sort().join(","); if (seen.has(id)) continue; seen.add(id);
      out.push({ title: `가장 ${WORD[d]}은 어디일까요?`, sub: s.name, groupLv: s.groupLv, groups: m.four.map((n) => n.codes), answers: m.four.map((n) => n.full),
        label: `가장 ${WORD[d]}: ${m.ans.full}`, key: "edge" + id, askText: `네 곳 가운데 가장 ${WORD[d]}에 있는 곳은 어디일까요?`,
        ex: `가운데점을 견주면 ${josa(m.ans.full, "이", "가")} 가장 ${WORD[d]}이에요.`, edge: { s, ...m } });
    }
    return out;
  }

  let st = null;
  const fb = (t, k) => { $("#feedback").textContent = t; $("#feedback").className = "feedback" + (k ? " " + k : ""); };
  // 범위 전체를 보여 줌(2단계는 그 시도·대륙 전체. 날짜 변경선에 걸쳐 지도 너비를 거의 다 쓰면 전체 보기)
  function frame(s) {
    const b = s.box; home = s.lv === 2 && b.width < M.w * 0.9 ? { x: b.x, y: b.y, width: b.width, height: b.height } : { x: 0, y: 0, width: M.w, height: M.h };
    fitHome();
  }
  // 답한 뒤 표시: 네 곳 칠하기·이름표·가운데점, 정답 곳을 지나는 점선
  function reveal(q, fixed) {
    const { s, four, ans, d } = q.edge;
    four.forEach((n) => elsOf(n.codes).forEach((e) => e.classList.add(n === ans ? "here" : "ed-o")));
    const b = s.box, line = d === "n" || d === "s" ? `M${b.x} ${ans.y}L${b.x + b.width} ${ans.y}` : `M${ans.x} ${b.y}L${ans.x} ${b.y + b.height}`;
    gTags.prepend(el("path", { d: line, class: "ed-line" }));
    four.forEach((n) => gTags.append(el("circle", { cx: n.x, cy: n.y, class: "pin " + (n === ans ? "a" : "city"), "data-r": n === ans ? 6 : 4.5 })));
    four.forEach((n) => tag(n.full, n.x, n.y, n === ans ? "ed-ans" : ""));
    setVB();
  }
  function ask(q) {
    const { s, four } = q.edge; st = { q, four, lock: false };
    const ao = $("#ansOpts"); $("#ansBox").hidden = false; $("#ansType").hidden = true; ao.hidden = false;
    ao.innerHTML = four.map((n) => `<button type="button" class="opt" data-k="${esc(n.key)}">${esc(n.full)}</button>`).join("");
    ao.onclick = (e) => { const b = e.target.closest(".opt"); if (b && !b.disabled) choose(b.dataset.k); }; // 보기 칸은 여러 게임이 같이 쓰니 문제마다 다시 검
    $("#app").classList.add("has-opts");
    $("#triesT").textContent = "기회는 한 번이에요";
    frame(s);
  }
  function finish(key) {
    st.lock = true;
    const q = st.q, { ans, d } = q.edge, ok = key === ans.key, skipped = key == null;
    $("#ansOpts").querySelectorAll(".opt").forEach((b) => { b.disabled = true; if (b.dataset.k === ans.key) b.classList.add("right"); else if (b.dataset.k === key) b.classList.add("wrong"); });
    reveal(q); $("#triesT").textContent = "곳의 가운데를 기준으로 견줘요";
    if (ok) sfx.ok(); else sfx.no();
    endRound({ pts: ok ? 100 : 0, ok, tries: ok ? 0 : 1, badge: ok ? null : ["miss", "✕ 놓침"], kind: ok ? "ok" : "no",
      msg: skipped ? `가장 ${WORD[d]}은 ${josa(ans.full, "이에요", "예요")}.` : `${ok ? "맞아요!" : "아쉬워요."} 가장 ${WORD[d]}은 ${josa(ans.full, "이에요", "예요")}.` });
  }
  function choose(key) { if (!st || !G.on || busy || st.lock) return; finish(key); }
  function review(q) { clearMap(); reveal(q); frame(q.edge.s); }
  return {
    rounds: N, free: true, fresh: true, wait: true,
    pool, ask, review, skip: () => { if (st && !st.lock && G.on && !busy) finish(null); },
    lvs: () => (M && M.id === "world" ? [2, 3] : [1, 2, 3]),
    groupOk: (g) => unitsOf(g.c).filter(isQuiz).length >= K + 2,
    cleanup() { const ao = $("#ansOpts"); ao.onclick = null; ao.innerHTML = ""; $("#app").classList.remove("has-opts"); st = null; if (M) home = { x: 0, y: 0, width: M.w, height: M.h }; },
    legend: '<span><i class="k-here"></i>정답인 곳</span><span><i class="ed-k"></i>나머지 세 곳</span>',
    how: "네 곳의 이름이 나와요. 가장 북쪽(또는 남쪽·동쪽·서쪽)에 있는 곳을 골라요. 답하기 전에는 지도에 아무것도 표시되지 않으니, 머릿속 지도로 먼저 생각해 봐요. 답하면 네 곳이 칠해지고, 정답 곳의 가운데를 지나는 점선이 나와서 견줄 수 있어요. 한 판에 열 문제예요.",
    range, make, val, get st() { return st; }, // 시험용
  };
})();
