// 빠진 이름 찾기 — 옅게 칠한 곳들 가운데, 이름 목록에서 빠진 한 곳을 지도에서 찾는 놀이(한 판 5문제)
// 가까이 모인 K곳(K = min(12, 범위의 곳 수). 씨앗 한 곳과 가장 가까운 곳들, 이름이 서로 달라야 함)을 지도에 옅게 칠하되 이름표는 붙이지 않아요.
//   보기 칸에는 그 가운데 한 곳만 뺀 이름 K-1개를 가나다순 작은 조각으로 늘어놓아요. 칠한 곳 가운데 목록에 없는 한 곳을 지도에서 눌러요
//   틀리게 누르면 그 곳에 이름표를 붙이고 목록에서 그 이름에 줄을 그어 줘요(남은 이름을 좁혀 갈 수 있음). 칠한 곳 밖을 눌러도 기회는 안 줄어요
// 점수: 한 번에 맞히면 100점, 한 번 틀린 뒤 60점, 두 번 틀린 뒤 30점, 세 번 틀리면 정답을 보여 주고 0점. 모르겠어요도 0점
// 범위: 우리나라 1단계 전국 시도·2단계 시도 하나 안, 세계 2단계 대륙 하나 안. 범위의 곳이 6곳보다 적으면 문제를 만들지 않아요
(window.ENGINES = window.ENGINES || {}).missing = (() => {
  const N = 5, KMAX = 12, KMIN = 6, MISS_MAX = 3, PTS = [100, 60, 30];
  const lvNow = () => { const ok = M && M.id === "world" ? [2] : [1, 2]; return ok.includes(G.lv) ? G.lv : ok[0]; };
  function range() {
    if (!M) return null;
    const lv = lvNow();
    if (lv === 1) return { key: "all", lv, groupLv: true,
      nodes: M.groups.filter(isQuiz).map((g) => ({ key: g.c, name: g.n, codes: unitsOf(g.c).map((u) => u.c), x: g.x, y: g.y })) };
    const us = unitsOf(curGrp()).filter(isQuiz);
    return { key: curGrp(), lv, groupLv: false, nodes: us.map((u) => ({ key: u.c, name: u.n, codes: [u.c], x: u.x, y: u.y })) };
  }
  // 씨앗 한 곳과 가장 가까운 K곳(이름이 겹치지 않게)
  function cluster(s, seed, K) {
    const d = (n) => Math.hypot(n.x - seed.x, n.y - seed.y), names = new Set([seed.name]), out = [seed];
    for (const n of s.nodes.filter((n) => n !== seed).sort((a, b) => d(a) - d(b))) { if (names.has(n.name)) continue; names.add(n.name); out.push(n); if (out.length === K) break; }
    return out.length === K ? out : null;
  }
  const kOf = (s) => Math.min(KMAX, s.nodes.length);
  function pool() {
    const s = range(); if (!s || s.nodes.length < KMIN) return [];
    const K = kOf(s), out = [], used = new Set();
    for (let t = 0; t < 200 && out.length < N * 2; t++) {
      const seed = s.nodes[(Math.random() * s.nodes.length) | 0], all = cluster(s, seed, K); if (!all) continue;
      const miss = all[(Math.random() * K) | 0], id = all.map((n) => n.key).sort().join(",") + ">" + miss.key; if (used.has(id)) continue; used.add(id);
      const names = all.filter((n) => n !== miss).map((n) => n.name).sort((a, b) => a.localeCompare(b, "ko"));
      out.push({ title: "이름이 빠진 곳은 어디일까요?", sub: s.groupLv ? `${M.allName || "전국"} ${M.groupName}` : groupBy[curGrp()].n, groupLv: s.groupLv,
        groups: [all.flatMap((n) => n.codes)], answers: [miss.name], label: miss.name, key: "miss" + id,
        askText: "칠한 곳 가운데 아래 목록에 이름이 없는 한 곳을 지도에서 눌러요.", missing: { s, all, miss, names } });
    }
    return out;
  }

  let st = null;
  const fb = (t, k) => { $("#feedback").textContent = t; $("#feedback").className = "feedback" + (k ? " " + k : ""); };
  const status = () => { $("#triesT").textContent = `기회 ${Math.max(0, MISS_MAX - st.miss)}번`; };
  // 누를 자리가 오른쪽 위 제보 단추 밑에 들어가면(작은 휴대폰) 위쪽 여백을 늘려 지도를 내림
  function clearTop(ns) {
    const rb = $("#reportBtn"), r = rb && rb.getBoundingClientRect(); if (!r || !r.width) return;
    for (let k = 0; k < 4; k++) {
      const m = svg.getScreenCTM(); if (!m) return;
      if (!ns.some((n) => { const q = new DOMPoint(n.x, n.y).matrixTransform(m); return q.x > r.left - 14 && q.x < r.right + 14 && q.y > r.top - 14 && q.y < r.bottom + 14; })) return;
      home.y -= home.height * 0.14; home.height *= 1.14; fitHome();
    }
  }
  // K곳이 한 화면에, 누를 자리가 지도 위 단추·진행판에 가려지지 않게(본체 fitHome 의 home.pts). 날짜 변경선에 걸친 나라가 끼면 전체 보기
  function frame(all) { const b = boxOf(elsOf(all.flatMap((n) => n.codes))), wide = b.width >= M.w * 0.9; home = wide ? { x: 0, y: 0, width: M.w, height: M.h } : { x: b.x - b.width * 0.1, y: b.y - b.height * 0.1, width: b.width * 1.2, height: b.height * 1.2, pts: all.map((n) => ({ x: n.x, y: n.y })) }; fitHome(); if (!wide) { clearTop(all); [80, 450].forEach((ms) => later(() => clearTop(all), ms)); } }
  const chips = (names) => `<div class="ms-list" aria-label="목록에 있는 이름">${names.map((n) => `<span class="ms-chip" data-n="${esc(n)}">${esc(n)}</span>`).join("")}</div>`;
  function ask(q) {
    const { all, miss, names } = q.missing;
    st = { q, all, gone: miss, miss: 0, bad: [], lock: false }; // gone: 이름이 빠진 곳, miss: 틀린 횟수
    all.forEach((n) => elsOf(n.codes).forEach((e) => e.classList.add("ms-in")));
    $("#ansBox").hidden = false; $("#ansType").hidden = true; const ao = $("#ansOpts"); ao.hidden = false; ao.innerHTML = chips(names); ao.onclick = null; // 목록은 누르는 곳이 아님
    $("#app").classList.add("has-opts");
    frame(all); status();
  }
  // 끝: 정답 곳을 주황으로 칠하고 K곳 모두에 이름표를 붙임
  function finish(found, skipped) {
    st.lock = true;
    gTags.innerHTML = "";
    st.all.forEach((n) => { if (n !== st.gone) tag(n.name, n.x, n.y, ""); });
    elsOf(st.gone.codes).forEach((e) => { e.classList.remove("ms-in", "ms-no"); e.classList.add("here"); });
    tag(st.gone.name, st.gone.x, st.gone.y, found ? "ok" : "bad");
    const g = [...gTags.querySelectorAll(".tag")].pop(); if (g) g.classList.add("ms-answer");
    setVB(); status();
    const pts = found ? PTS[st.miss] : 0;
    if (found) sfx.ok(); else sfx.no();
    endRound({ pts, ok: found, tries: st.miss, badge: found ? (st.miss ? ["mid", `△ ${st.miss}번 틀림`] : null) : ["miss", "✕ 놓침"], kind: found ? "ok" : "no",
      msg: `${found ? "맞아요! " : skipped ? "" : "아쉬워요. "}빠진 곳은 ${josa(st.gone.name, "이에요", "예요")}.` });
  }
  function click(u) {
    if (!st || !G.on || busy || st.lock) return;
    const n = st.all.find((x) => x.codes.includes(u.c)); if (!n) return fb("옅게 칠한 곳 가운데에서 골라요.");
    if (st.bad.includes(n)) return;
    if (n === st.gone) return finish(true, false);
    st.miss++; st.bad.push(n);
    elsOf(n.codes).forEach((e) => { e.classList.remove("ms-in"); e.classList.add("ms-no"); });
    tag(n.name, n.x, n.y, "bad");
    $("#ansOpts").querySelectorAll(".ms-chip").forEach((c) => { if (c.dataset.n === n.name) c.classList.add("ms-cut"); });
    if (st.miss >= MISS_MAX) return finish(false, false);
    sfx.no(); fb(`여기는 ${josa(n.name, "이에요", "예요")}. 목록에 있어요.`, "no"); status();
  }
  // 작은 섬처럼 누르기 어려운 곳: 바다를 눌렀어도 이름표 자리에서 손가락 한 마디(24px) 안이면 그곳을 누른 것으로 봄(본체의 clickNone)
  function near(p, nodes) { let best = null, bd = Math.max(vb.w / svg.clientWidth, vb.h / svg.clientHeight) * 24; for (const n of nodes) { const d = Math.hypot(n.x - p.x, n.y - p.y); if (d < bd) { bd = d; best = n; } } return best; }
  function clickNone(p) { if (!st || !G.on || busy || st.lock) return false; const n = near(p, st.all); if (!n) return false; click({ c: n.codes[0] }); return true; }
  function review(q) {
    clearMap(); const { all, miss } = q.missing;
    all.forEach((n) => { elsOf(n.codes).forEach((e) => e.classList.add(n === miss ? "here" : "ms-in")); tag(n.name, n.x, n.y, n === miss ? "ok" : ""); });
    frame(all); setVB();
  }
  return {
    rounds: N, free: true, fresh: true, wait: true,
    pool, ask, click, clickNone, review, skip: () => { if (st && !st.lock) finish(false, true); },
    lvs: () => (M && M.id === "world" ? [2] : [1, 2]),
    groupOk: (g) => unitsOf(g.c).filter(isQuiz).length >= KMIN,
    cleanup() { const ao = $("#ansOpts"); ao.onclick = null; ao.innerHTML = ""; $("#app").classList.remove("has-opts"); st = null; if (M) home = { x: 0, y: 0, width: M.w, height: M.h }; },
    legend: '<span><i class="k-swin"></i>옅게 칠한 곳</span><span><i class="k-here"></i>이름이 빠진 곳</span><span><i class="k-miss"></i>틀리게 누른 곳</span>',
    how: "지도에 옅게 칠한 곳들이 있어요. 칠한 곳 가운데 한 곳만 빼고 모든 이름이 아래 목록에 있어요. 목록에 없는 한 곳을 지도에서 눌러요. 잘못 누르면 그곳의 이름이 나오고 목록에서 줄이 그어져요. 남은 이름을 하나씩 지워 가며 찾아봐요. 세 번 틀리면 정답을 보여 줘요. 한 판에 다섯 문제예요.",
    range, cluster, get st() { return st; }, // 시험용
  };
})();
