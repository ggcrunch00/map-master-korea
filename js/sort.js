// 갈래 나누기 — 섞여 있는 이름을 두 곳(시도 둘·대륙 둘) 가운데 어디에 속하는지 가르는 놀이(한 판 3문제)
// 문제 하나 = 서로 맞닿은 두 묶음 A·B(시도 둘, 세계는 대륙 둘). 두 묶음에서 4곳씩 뽑아 섞은 이름 8개를 하나씩 보여 주고,
//   보기 칸의 단추 두 개(A 이름·B 이름) 가운데 그 곳이 속한 쪽을 골라요. 누르면 바로 채점하고 0.9초(틀리면 1.6초) 뒤 다음 이름으로 넘어가요.
//   지도에는 두 묶음이 옅은 두 색(파랑·주황 계열)으로 칠해져 있고, 단추 색이 지도 색과 같아요. 시군구 이름표는 없고 묶음 이름표 둘만 있어요(답을 알려 주지 않음).
// 점수: 한 문제 = round(100 × 맞힌 수 ÷ 8). 모르겠어요를 누르면 남은 이름의 자리를 보여 주고, 그때까지 맞힌 것만 점수로 셈
//   결과의 '맞힘'은 문제 수가 아니라 이름 수(문제마다 8곳)로 셈(본체 endRound 의 sub)
// 문제로 안 내는 곳: 이름이 다른 묶음에도 있는 곳(nameCount > 1: 중구·동구 등), 세계에서 두 대륙에 걸친 나라(js/ox.js 의 SPLIT 과 같은 목록),
//   문제로 내지 않는 곳(isQuiz 가 아님). 문제로 낼 곳이 4곳이 안 되는 묶음은 쓰지 않음
// 범위: 우리나라 2단계(고른 시도와 그 이웃 시도 하나)·3단계(전국에서 맞닿은 두 시도), 세계 2단계(고른 대륙과 그 이웃 대륙)·3단계(맞닿은 두 대륙)
(window.ENGINES = window.ENGINES || {}).sort = (() => {
  const N = 3, PER = 4, TOTAL = PER * 2, T_OK = 900, T_NO = 1600;
  const SPLIT = new Set(["RUS", "TUR", "KAZ", "AZE", "GEO", "ARM", "EGY", "CYP", "PAN", "TTO", "IDN", "TLS", "PNG"]); // 두 대륙에 걸친 나라(ox.js 와 같은 목록)
  const lvNow = () => (G.lv === 3 ? 3 : 2);
  const usable = (g) => unitsOf(g).filter((u) => isQuiz(u) && nameCount[u.n] === 1 && !SPLIT.has(u.c));
  const okGroup = (c) => !!groupBy[c] && isQuiz(groupBy[c]) && usable(c).length >= PER;
  const neighbors = (c) => groupNb(c).filter(okGroup);
  // 한 판에서 묶을 수 있는 짝들: 2단계는 고른 묶음과 그 이웃, 3단계는 맞닿은 모든 짝
  function pairs() {
    if (!M) return [];
    if (lvNow() === 2) { const a = curGrp(); return okGroup(a) ? neighbors(a).map((b) => [a, b]) : []; }
    const out = [];
    M.groups.forEach((g) => { if (okGroup(g.c)) neighbors(g.c).forEach((b) => { if (g.c < b) out.push([g.c, b]); }); });
    return out;
  }
  const gname = (c) => groupBy[c].n, gshort = (c) => groupBy[c].short || groupBy[c].n;
  function pool() {
    const P = pairs(); if (!P.length) return [];
    const out = [], seen = new Set(); let order = [];
    for (let t = 0; t < 60 && out.length < N * 2; t++) {
      if (!order.length) order = shuffle(P.slice());
      const [x, y] = order.pop(), [a, b] = lvNow() === 2 || Math.random() < 0.5 ? [x, y] : [y, x]; // 2단계는 A 가 고른 묶음
      const items = shuffle([...shuffle(usable(a)).slice(0, PER).map((u) => ({ u, g: a })), ...shuffle(usable(b)).slice(0, PER).map((u) => ({ u, g: b }))]);
      const key = "sort" + a + b + items.map((i) => i.u.c).sort().join(",");
      if (seen.has(key)) continue; seen.add(key);
      out.push({ title: "어느 쪽일까요?", sub: `${gname(a)} · ${gname(b)}`, groupLv: false, groups: items.map((i) => [i.u.c]), answers: items.map((i) => dupLabel(i.u)),
        label: `${gshort(a)} · ${gshort(b)}`, key, askText: `이름을 보고, 그곳이 어느 ${M.groupName}에 있는지 골라요.`, sort: { a, b, items } });
    }
    return out;
  }

  let st = null;
  const fb = (t, k) => { $("#feedback").textContent = t; $("#feedback").className = "feedback" + (k ? " " + k : ""); };
  const side = (q, g) => (g === q.sort.a ? "a" : "b");
  const codesOf = (q) => [...unitsOf(q.sort.a), ...unitsOf(q.sort.b)].map((u) => u.c);
  const status = () => { $("#triesT").textContent = `${TOTAL}개 중 ${Math.min(st.i + 1, TOTAL)}번째 · 맞힘 ${st.ok}개`; };
  // 누를 자리는 없지만, 묶음 이름표가 오른쪽 위 제보 단추 밑에 들어가면(작은 휴대폰) 위쪽 여백을 늘려 지도를 내림
  function clearTop(ns) {
    const rb = $("#reportBtn"), r = rb && rb.getBoundingClientRect(); if (!r || !r.width) return;
    for (let k = 0; k < 4; k++) {
      const m = svg.getScreenCTM(); if (!m) return;
      if (!ns.some((n) => { const q = new DOMPoint(n.x, n.y).matrixTransform(m); return q.x > r.left - 14 && q.x < r.right + 14 && q.y > r.top - 14 && q.y < r.bottom + 14; })) return;
      home.y -= home.height * 0.14; home.height *= 1.14; fitHome();
    }
  }
  // 두 묶음이 한 화면에(지구 반대편에 걸치면 전체 보기)
  function frame(q) {
    const { a, b } = q.sort, b0 = boxOf(elsOf(codesOf(q))), wide = b0.width >= M.w * 0.9, gs = [groupBy[a], groupBy[b]];
    home = wide ? { x: 0, y: 0, width: M.w, height: M.h } : { x: b0.x - b0.width * 0.08, y: b0.y - b0.height * 0.08, width: b0.width * 1.16, height: b0.height * 1.16, pts: gs.map((g) => ({ x: g.x, y: g.y })) };
    fitHome(); if (!wide) { clearTop(gs); [80, 450].forEach((ms) => later(() => clearTop(gs), ms)); }
  }
  // 바탕: 두 묶음을 옅은 두 색으로 칠하고 묶음 이름표를 붙임. 그 밖의 곳은 흐리게
  function base(q) {
    const { a, b } = q.sort, keep = new Set(codesOf(q));
    M.units.forEach((u) => { if (!keep.has(u.c)) u.el.classList.add("off"); });
    unitsOf(a).forEach((u) => u.el.classList.add("so-a")); unitsOf(b).forEach((u) => u.el.classList.add("so-b"));
    [a, b].forEach((c, i) => tag(gshort(c), groupBy[c].x, groupBy[c].y, "so-g so-g" + (i ? "b" : "a")));
  }
  const paintUnit = (q, it, how) => { // how: ok(맞힘) · no(틀림) · show(보여 주기만)
    const e = it.u.el, s = side(q, it.g);
    e.classList.remove("so-a", "so-b"); e.classList.add(how === "no" ? "so-no" : "so-hit-" + s);
    const t = tag(dupLabel(it.u), it.u.x, it.u.y, how === "ok" ? "ok" : how === "no" ? "bad" : ""); t.classList.add("so-utag");
  };
  function render(q) {
    const { a, b, items } = q.sort, it = items[st.i], ao = $("#ansOpts"), name = dupLabel(it.u);
    $("#pName").textContent = name; $("#pName").classList.toggle("mid", name.length > 9);
    ao.innerHTML = [a, b].map((c, i) => `<button type="button" class="opt so-btn so-btn-${i ? "b" : "a"}" data-k="${c}"><i class="so-dot" aria-hidden="true"></i><span>${esc(gname(c))}</span></button>`).join("");
    status();
  }
  function ask(q) {
    st = { q, i: 0, ok: 0, wrong: 0, lock: false, done: false };
    $("#ansBox").hidden = false; $("#ansType").hidden = true; const ao = $("#ansOpts"); ao.hidden = false; $("#app").classList.add("has-opts");
    ao.onclick = (e) => { const b = e.target.closest(".so-btn"); if (b && !b.disabled) choose(b.dataset.k); }; // 보기 칸은 여러 게임이 같이 쓰니 문제마다 다시 검
    base(q); frame(q); render(q); fb("");
  }
  function choose(g) {
    if (!st || !G.on || busy || st.lock || st.done) return;
    const q = st.q, it = q.sort.items[st.i], right = g === it.g; st.lock = true;
    $("#ansOpts").querySelectorAll(".so-btn").forEach((b) => { b.disabled = true; b.classList.toggle("right", b.dataset.k === it.g); b.classList.toggle("wrong", !right && b.dataset.k === g); });
    paintUnit(q, it, right ? "ok" : "no");
    const name = dupLabel(it.u);
    if (right) { st.ok++; sfx.ok(); fb(`맞아요! ${josa(name, "은", "는")} ${gname(it.g)}에 있어요.`, "ok"); }
    else { st.wrong++; sfx.no(); fb(`아쉬워요. ${josa(name, "은", "는")} ${gname(it.g)}에 있어요.`, "no"); }
    status();
    later(() => { if (!st || st.done) return; if (st.i + 1 >= TOTAL) return finish(false); st.i++; st.lock = false; render(q); fb(""); }, right ? T_OK : T_NO);
  }
  function finish(skipped) {
    st.done = true; st.lock = true;
    const q = st.q, items = q.sort.items;
    const shown = skipped ? st.i + (st.answered ? 1 : 0) : TOTAL;
    for (let i = shown; i < TOTAL; i++) paintUnit(q, items[i], "show");
    $("#ansOpts").querySelectorAll(".so-btn").forEach((b) => { b.disabled = true; });
    const k = st.ok, pts = Math.round((100 * k) / TOTAL), ok = k === TOTAL;
    status(); if (ok) sfx.ok(); else sfx.no();
    endRound({ pts, ok, tries: st.wrong + (skipped ? TOTAL - shown : 0), badge: ok ? null : k >= TOTAL / 2 ? ["mid", `△ ${TOTAL}곳 중 ${k}곳`] : ["miss", `✕ ${TOTAL}곳 중 ${k}곳`], kind: ok ? "ok" : "no",
      msg: `${TOTAL}곳 중 ${k}곳을 맞혔어요.`, sub: { n: TOTAL, ok: k, first: k, g: [], u: [] } });
  }
  // 모르겠어요: 지금 보이는 이름이 아직 채점 전이면 그것도 포함해 남은 이름의 자리를 모두 보여 줌. 그때까지 맞힌 것만 점수
  function skip() {
    if (!st || st.done) return;
    st.answered = st.lock; // 지금 이름을 이미 채점했으면(넘어가는 중) 그것은 지도에 이미 있음
    finish(true);
  }
  function review(q) {
    clearMap(); base(q); q.sort.items.forEach((it) => paintUnit(q, it, "show")); frame(q); setVB();
  }
  return {
    rounds: N, free: true, fresh: true, wait: true,
    pool, ask, skip, review,
    lvs: () => [2, 3],
    groupOk: (g) => okGroup(g.c) && neighbors(g.c).length > 0,
    cleanup() { const ao = $("#ansOpts"); ao.onclick = null; ao.innerHTML = ""; $("#app").classList.remove("has-opts"); st = null; if (M) home = { x: 0, y: 0, width: M.w, height: M.h }; },
    legend: '<span><i class="k-soa"></i>첫째 단추의 곳</span><span><i class="k-sob"></i>둘째 단추의 곳</span><span><i class="k-miss"></i>틀린 곳</span>',
    how: "지도에 이웃한 두 곳(시도나 대륙)이 두 가지 색으로 칠해져 있어요. 위에 이름이 하나 나오면, 그 곳이 어느 쪽에 있는지 아래 단추 두 개 가운데에서 골라요. 단추 색은 지도의 색과 같아요. 고르면 바로 맞았는지 알려 주고 다음 이름이 나와요. 한 문제에 이름이 여덟 개예요. 한 판에 세 문제예요.",
    pairs, usable, okGroup, get st() { return st; }, // 시험용
  };
})();
