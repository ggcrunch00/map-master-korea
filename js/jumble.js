// 섞인 글자 이름 — 뒤섞인 글자를 바로잡아 이름을 알아내고, 그곳을 지도에서 찾는 놀이(한 판 10문제)
// 큰 제목에 이름의 글자(음절) 차례를 뒤섞어 띄움(예: 해남군 → "남 군 해"). 바른 이름을 떠올려 지도에서 눌러요. 지도에는 이름표가 없음
// 점수(기회 3번): 한 번에 100점, 한 번 틀린 뒤 60점, 두 번 틀린 뒤 30점, 세 번 틀리면 정답을 보여 주고 0점
//   틀리면 누른 곳을 붉게 칠하고 그곳의 이름을 알려 줌. 두 번 틀리면 도움말로 첫 글자를 알려 줌
// 문제로 내는 이름: 띄어쓰기·기호를 뺀 글자가 3글자 이상, 범위 안에 같은 글자들로 된 다른 이름이 없는 곳(글자를 가나다순으로 늘어놓은 것이 같으면 같은 구성)
//   전국 시군구·전 세계에서는 이름이 겹치는 곳(nameCount > 1)도 뺌. 섞은 결과가 원래 이름과 같으면 다시 섞음
// 답한 뒤: 정답 곳을 칠하고 이름표, 큰 제목 아래 작은 글에 바른 이름
// 범위: 우리나라 1단계 전국 시도(시도 이름)·2단계 시도 하나 안·3단계 전국 시군구, 세계 2단계 대륙 하나 안·3단계 전 세계
(window.ENGINES = window.ENGINES || {}).jumble = (() => {
  const N = 10, TRIES = 3, PTS = [100, 60, 30];
  const lvNow = () => { const ok = M && M.id === "world" ? [2, 3] : [1, 2, 3]; return ok.includes(G.lv) ? G.lv : ok[0]; };
  const lettersOf = (name) => Array.from(name.replace(/[^가-힣]/g, ""));
  const keyOf = (name) => lettersOf(name).sort().join("");
  function range() {
    if (!M) return null;
    const lv = lvNow();
    let nodes;
    if (lv === 1) nodes = M.groups.filter(isQuiz).map((g) => ({ key: g.c, name: g.n, codes: unitsOf(g.c).map((u) => u.c), x: g.x, y: g.y, dup: false }));
    else nodes = (lv === 2 ? unitsOf(curGrp()) : M.units).filter(isQuiz).map((u) => ({ key: u.c, name: u.n, codes: [u.c], x: u.x, y: u.y, dup: lv === 3 && nameCount[u.n] > 1 }));
    const cnt = {}; nodes.forEach((n) => { n.sig = keyOf(n.name); cnt[n.sig] = (cnt[n.sig] || 0) + 1; });
    return { key: lv === 1 ? "all" : lv === 2 ? curGrp() : "u", lv, groupLv: lv === 1, nodes, cnt,
      by: Object.fromEntries(nodes.map((n) => [n.key, n])),
      ok: nodes.filter((n) => !n.dup && cnt[n.sig] === 1 && lettersOf(n.name).length >= 3) };
  }
  // 글자를 섞음. 원래 이름과 같으면 다시 섞고, 끝내 못 섞으면(모든 글자가 같은 이름 등) null
  function mix(name) {
    const L = lettersOf(name), orig = L.join(" ");
    for (let t = 0; t < 40; t++) { const m = shuffle(L).join(" "); if (m !== orig) return m; }
    return null;
  }
  function pool() {
    const s = range(); if (!s) return [];
    const out = [];
    for (const n of shuffle(s.ok)) {
      if (out.length >= N * 2) break;
      const m = mix(n.name); if (!m) continue;
      out.push({ title: m, sub: "", groupLv: s.groupLv, groups: [n.codes], answers: [n.name], label: n.name, key: "jumble" + n.key,
        askText: "글자를 바로잡으면 어디일까요? 지도에서 눌러요.", jumble: { s, n, mixed: m } });
    }
    return out;
  }

  let st = null;
  const fb = (t, k) => { $("#feedback").textContent = t; $("#feedback").className = "feedback" + (k ? " " + k : ""); };
  const status = () => { $("#triesT").textContent = st.miss >= TRIES ? "기회 없음" : `기회 ${TRIES - st.miss}번`; };
  function reveal(n) {
    elsOf(n.codes).forEach((e) => { e.classList.remove("wrong"); e.classList.add("jm-ok"); });
    tag(n.name, n.x, n.y, "jm-tag"); $("#pSub").textContent = n.name;
  }
  function ask(q) {
    st = { q, n: q.jumble.n, s: q.jumble.s, miss: 0, bad: [], lock: false };
    $("#ansBox").hidden = true; status(); fitHome();
  }
  function finish(skipped) {
    st.lock = true;
    const ok = !skipped && st.miss < TRIES, pts = ok ? PTS[st.miss] : 0;
    reveal(st.n); status();
    if (ok) sfx.ok(); else sfx.no();
    endRound({ pts, ok, tries: st.miss, badge: ok ? (st.miss ? ["mid", `△ ${st.miss}번 틀림`] : null) : ["miss", "✕ 놓침"], kind: ok ? "ok" : "no",
      msg: ok ? `맞아요! ${josa(st.n.name, "이에요", "예요")}.` : `정답은 ${josa(st.n.name, "이에요", "예요")}.` });
  }
  function click(u) {
    if (!st || !G.on || busy || st.lock) return;
    const n = st.s.by[st.s.groupLv ? u.g : u.c]; if (!n) return;
    if (st.bad.includes(n)) return fb(`여기는 이미 눌렀어요. ${josa(n.name, "이에요", "예요")}. 다른 곳을 눌러요.`, "no");
    if (n === st.n) return finish(false);
    st.miss++; st.bad.push(n); elsOf(n.codes).forEach((e) => e.classList.add("wrong"));
    if (st.miss >= TRIES) return finish(false);
    sfx.no(); status();
    const hint = st.miss >= 2 ? ` 첫 글자는 '${lettersOf(st.n.name)[0]}'예요.` : "";
    fb(`여기는 ${josa(n.name, "이에요", "예요")}.${hint}`, "no");
  }
  function review(q) { clearMap(); reveal(q.jumble.n); fitHome(); }
  return {
    rounds: N, free: true, fresh: true, wait: true,
    pool, ask, click, review, skip: () => { if (st && !st.lock) finish(true); },
    lvs: () => (M && M.id === "world" ? [2, 3] : [1, 2, 3]),
    groupOk: (g) => { // 한 판(10문제)을 채울 만큼 낼 수 있는 이름이 있는 묶음만
      const us = unitsOf(g.c).filter(isQuiz), cnt = {}; us.forEach((u) => { const k = keyOf(u.n); cnt[k] = (cnt[k] || 0) + 1; });
      return us.filter((u) => cnt[keyOf(u.n)] === 1 && lettersOf(u.n).length >= 3).length >= N;
    },
    cleanup() { st = null; if (M) home = { x: 0, y: 0, width: M.w, height: M.h }; },
    legend: '<span><i class="k-ok"></i>정답</span><span><i class="k-miss"></i>틀리게 누른 곳</span>',
    how: "큰 글씨에 이름의 글자가 뒤섞여 있어요. 글자의 차례를 바로잡으면 어디일까요? 지도에서 눌러요. 기회는 세 번이에요. 한 번에 맞히면 100점, 틀릴수록 점수가 줄어요. 두 번 틀리면 첫 글자를 알려 줘요. 한 판에 열 문제예요.",
    range, mix, lettersOf, keyOf, get st() { return st; }, // 시험용
  };
})();
