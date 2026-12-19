// 지도 빙고 — 지도에 주황으로 칠한 곳의 이름을 빙고 판에서 눌러 줄을 만드는 놀이
// 한 판은 빙고 판 2장(SHEETS). 판은 4×4(이름 16개), 범위에 곳이 16개가 안 되면 3×3(9개). 4×4 는 3줄, 3×3 은 2줄을 만들면 빙고
// 판에 있는 곳이 섞인 차례로 하나씩 불림(지도에 칠해짐). 불린 곳의 이름 칸을 누르면 ○, 다른 칸을 누르거나 '모르겠어요'면 그 칸은 ✕ 로 막힘(기회는 한 번)
//   ✕ 칸이 낀 줄은 완성되지 않음. 빙고가 되거나 모든 곳이 불리면 그 장이 끝남
// 점수: 장마다 100점 × (맞힌 수 ÷ 불린 수). 결과의 '맞힘'과 경험치는 장 수가 아니라 불린 곳 수로 셈(본체 endRound 의 sub)
// 범위: 우리나라 1단계 전국 시도(16칸에 꼭 맞음)·2단계 시도 하나 안·3단계 전국 시군구, 세계 2단계 대륙 하나 안·3단계 전 세계
// 전자칠판에서 반 전체가 함께 하기 좋게: 칸은 크게, 지도는 불린 곳과 둘레가 함께 보이게 옮김
(window.ENGINES = window.ENGINES || {}).bingo = (() => {
  const SHEETS = 2, OK_MS = 900, NO_MS = 1900;
  const lvNow = () => { const ok = M && M.id === "world" ? [2, 3] : [1, 2, 3]; return ok.includes(G.lv) ? G.lv : ok[0]; };

  function range() {
    if (!M) return null;
    const lv = lvNow();
    if (lv === 1) return { key: "all", lv, name: `${M.allName || "전국"} ${M.groupName}`, groupLv: true,
      nodes: M.groups.filter(isQuiz).map((g) => ({ key: g.c, name: g.n, cell: g.short || g.n, codes: unitsOf(g.c).map((u) => u.c), x: g.x, y: g.y })) };
    const us = (lv === 2 ? unitsOf(curGrp()) : M.units).filter(isQuiz);
    const name = lv === 2 ? `${groupBy[curGrp()].n} ${M.unitName}` : `${M.allName || (M.id === "korea" ? "전국" : "전 세계")} ${M.unitName}`;
    return { key: lv === 2 ? curGrp() : "u", lv, name, groupLv: false, nodes: us.map((u) => { const n = lv === 3 ? dupLabel(u) : u.n; return { key: u.c, name: n, cell: n, codes: [u.c], x: u.x, y: u.y }; }) };
  }
  const sizeOf = (n) => (n >= 16 ? 4 : n >= 9 ? 3 : 0);
  function pool() {
    const s = range(); if (!s) return [];
    const seen = new Set(), its = shuffle(s.nodes.slice()).filter((n) => !seen.has(n.cell) && seen.add(n.cell)); // 한 판에 같은 이름이 둘이면 어느 칸인지 알 수 없음
    const N = sizeOf(its.length); if (!N) return [];
    const k = Math.min(SHEETS, Math.max(1, Math.floor(its.length / (N * N)))), out = [];
    for (let i = 0; i < SHEETS; i++) {
      // 곳이 모자라면(전국 시도 16곳) 둘째 장은 같은 곳을 다시 섞어 씀
      const items = i < k ? its.slice(i * N * N, (i + 1) * N * N) : shuffle(its.slice(0, N * N));
      out.push({ title: s.name, sub: `${N}×${N} 빙고 · ${N === 4 ? 3 : 2}줄 만들기`, groupLv: s.groupLv, groups: [[]], label: `${s.name} ${i + 1}장`, key: `bingo${s.key}.${i}`,
        askText: "주황으로 칠한 곳의 이름을 빙고 판에서 눌러요.", bingo: { s, items, N } });
    }
    return out;
  }

  let st = null;
  const fb = (t, k) => { $("#feedback").textContent = t; $("#feedback").className = "feedback" + (k ? " " + k : ""); };
  const cellEl = (i) => $("#ansOpts").querySelector(`.bingo-cell[data-i="${i}"]`);
  // 줄 목록(가로·세로·대각선): 칸 번호 묶음
  function linesOf(N) {
    const L = [];
    for (let r = 0; r < N; r++) L.push([...Array(N)].map((_, c) => r * N + c));
    for (let c = 0; c < N; c++) L.push([...Array(N)].map((_, r) => r * N + c));
    L.push([...Array(N)].map((_, i) => i * N + i), [...Array(N)].map((_, i) => i * N + (N - 1 - i)));
    return L;
  }
  const doneLines = () => st.lines.filter((l) => l.every((i) => st.mark[i] === "ok"));
  const status = () => { $("#triesT").textContent = `빙고 ${doneLines().length}줄 / ${st.need}줄 · 남은 곳 ${st.calls.length - st.ci}곳`; };
  function paintCell(i) {
    const b = cellEl(i), m = st.mark[i], it = st.board[i]; if (!b) return;
    b.classList.toggle("hit", m === "ok"); b.classList.toggle("miss", m === "no");
    b.classList.toggle("line", m === "ok" && doneLines().some((l) => l.includes(i)));
    b.setAttribute("aria-disabled", String(!!m));
    b.setAttribute("aria-label", it.name + (m === "ok" ? ", 맞혔어요" : m === "no" ? ", 놓쳤어요" : ""));
  }
  const paintAll = () => { st.board.forEach((_, i) => paintCell(i)); status(); };
  // 불린 곳을 지도에 주황으로, 둘레가 함께 보이게
  function show(it) {
    M.units.forEach((u) => u.el.classList.remove("here")); gTags.querySelectorAll(".where-pin").forEach((e) => e.remove());
    const els = elsOf(it.codes); els.forEach((e) => e.classList.add("here"));
    if (st.s.lv === 1) return; // 전국 시도: 전체 지도 그대로
    gTags.append(el("circle", { cx: it.x, cy: it.y, class: "pin a where-pin", "data-r": 5 }));
    const b = boxOf(els), side = Math.max(b.width, b.height, (M.id === "world" ? 0.3 : 0.18) * Math.max(M.w, M.h));
    fitBox({ x: b.x + b.width / 2 - side, y: b.y + b.height / 2 - side * 0.75, width: side * 2, height: side * 1.5 }, 0);
  }
  function settle(it, ok) {
    gTags.querySelectorAll(".where-pin").forEach((e) => e.remove());
    it.codes.forEach((k) => { const e = unitBy[k].el; e.classList.remove("here"); e.classList.add(ok ? "g1" : "bingo-miss"); });
    tag(it.name, it.x, it.y, ok ? "ok" : "", st.s.lv === 1 ? 0 : 2500);
  }
  function call() {
    st.lock = false;
    if (st.ci >= st.calls.length) return end(false);
    show(st.calls[st.ci]); status();
    if (st.ci) fb(`${st.ci + 1}번째 곳이에요. 주황으로 칠한 곳의 이름을 눌러요.`); // 첫 곳은 문제 카드의 안내 글로 충분(시작하자마자 알림 칸을 채우지 않음)
  }
  // 불린 곳을 채점(i: 누른 칸, null 이면 모르겠어요)
  function answer(i) {
    if (!st || !G.on || busy || st.lock) return;
    const it = st.calls[st.ci], at = st.board.indexOf(it);
    if (i != null && st.mark[i]) return; // 이미 정해진 칸
    const ok = i === at;
    st.lock = true; st.mark[at] = ok ? "ok" : "no"; st.res.push({ key: it.key, ok }); st.ci++;
    const before = st.got; st.got = doneLines().length;
    settle(it, ok); paintAll();
    if (ok) sfx.ok(); else { sfx.no(); if (i != null) { const b = cellEl(i); b.classList.add("shake"); setTimeout(() => b.classList.remove("shake"), 500); } }
    if (st.got >= st.need) return end(true);
    if (st.ci >= st.calls.length) return end(false);
    fb(ok ? (st.got > before ? `맞아요! 한 줄을 완성했어요. (${st.got}줄 / ${st.need}줄)` : `맞아요! ${josa(it.name, "이에요", "예요")}.`)
      : `칠한 곳은 ${josa(it.name, "이에요", "예요")}. 그 칸은 ✕ 로 막혔어요.`, ok ? "ok" : "no");
    st.timer = later(call, ok ? OK_MS : NO_MS);
  }
  function end(bingo) {
    clearTimeout(st.timer); st.lock = true;
    const n = st.res.length, ok = st.res.filter((r) => r.ok).length, pts = Math.round((100 * ok) / Math.max(1, n));
    const okK = st.res.filter((r) => r.ok).map((r) => r.key);
    st.q.bingo.last = { res: st.res.slice(), mark: st.mark.slice() };
    if (!st.s.groupLv) fitHome();
    status();
    endRound({ pts, ok: bingo, tries: n - ok,
      badge: !bingo ? ["miss", "✕ 빙고 못 함"] : ok < n ? ["late", `△ ${n - ok}곳 놓침`] : null,
      msg: bingo ? `빙고! ${st.need}줄을 완성했어요. ${n}곳 가운데 ${ok}곳을 맞혔어요. (+${pts}점)` : `모든 곳이 불렸어요. ${st.got}줄을 만들었어요. ${n}곳 가운데 ${ok}곳을 맞혔어요. (+${pts}점)`,
      kind: bingo ? "ok" : "no",
      sub: { n, ok, first: ok, g: st.s.groupLv ? okK : [], u: st.s.groupLv ? [] : okK } });
  }
  function stage(s) {
    if (s.lv === 2) { const inS = new Set(s.nodes.flatMap((n) => n.codes)); M.units.forEach((u) => u.el.classList.toggle("off", !inS.has(u.c))); }
    if (s.lv === 2) { const f = { nodes: s.nodes }; window.ENGINES.color.frame(f); home = { ...f.box }; } else home = { x: 0, y: 0, width: M.w, height: M.h };
    fitHome();
  }
  function ask(q) {
    const B = q.bingo, N = B.N, board = shuffle(B.items.slice());
    st = { q, s: B.s, N, board, calls: shuffle(B.items.slice()), ci: 0, mark: Array(N * N).fill(null), res: [], lines: linesOf(N), need: N === 4 ? 3 : 2, got: 0, lock: false, timer: 0 };
    stage(B.s);
    const ao = $("#ansOpts");
    $("#ansBox").hidden = false; $("#ansType").hidden = true; ao.hidden = false;
    ao.innerHTML = `<div class="bingo-grid n${N}" role="group" aria-label="빙고 판 ${N}×${N}">${board.map((it, i) => `<button type="button" class="bingo-cell${it.cell.length > 5 ? " long" : ""}" data-i="${i}"><span>${esc(it.cell)}</span></button>`).join("")}</div>`;
    ao.onclick = (e) => { const b = e.target.closest(".bingo-cell"); if (b) answer(+b.dataset.i); }; // 보기 칸은 여러 게임이 같이 쓰니 문제마다 다시 검
    ao.onkeydown = (e) => {
      const b = e.target.closest && e.target.closest(".bingo-cell"); if (!b) return;
      const all = [...ao.querySelectorAll(".bingo-cell")], i = all.indexOf(b);
      const j = { ArrowLeft: i - 1, ArrowRight: i + 1, ArrowUp: i - N, ArrowDown: i + N, Home: 0, End: all.length - 1 }[e.key];
      if (j == null) return; e.preventDefault(); if (all[j]) all[j].focus();
    };
    paintAll(); call();
  }
  function review(q) {
    const B = q.bingo, last = B.last; if (!last) return;
    clearMap(); svg.classList.toggle("lv1", !!B.s.groupLv);
    st = null; const s = B.s; if (s.lv === 2) { const inS = new Set(s.nodes.flatMap((n) => n.codes)); M.units.forEach((u) => u.el.classList.toggle("off", !inS.has(u.c))); }
    const by = Object.fromEntries(B.items.map((it) => [it.key, it])), bad = last.res.filter((r) => !r.ok).map((r) => by[r.key]);
    last.res.forEach((r) => by[r.key].codes.forEach((k) => unitBy[k].el.classList.add(r.ok ? "g1" : "bingo-miss")));
    bad.forEach((it) => tag(it.name, it.x, it.y, ""));
    if (bad.length && !s.groupLv) fitBox(boxOf(bad.flatMap((it) => elsOf(it.codes))), 0.6); else fitHome();
  }
  return {
    rounds: SHEETS, free: true, fresh: true, wait: true, unitWord: "장",
    pool, ask, review, skip: () => answer(null),
    lvs: () => (M && M.id === "world" ? [2, 3] : [1, 2, 3]),
    groupOk: (g) => unitsOf(g.c).filter(isQuiz).length >= 9,
    cleanup() {
      if (st) clearTimeout(st.timer);
      const ao = $("#ansOpts"); ao.onclick = ao.onkeydown = null; ao.innerHTML = "";
      gTags.querySelectorAll(".where-pin").forEach((e) => e.remove());
      st = null; if (M) home = { x: 0, y: 0, width: M.w, height: M.h };
    },
    note: (log) => (log.length ? "장마다 맞힌 곳: " + log.map((l, i) => `${i + 1}장 ${l.sub ? `${l.sub.ok}/${l.sub.n}` : "-"}${l.ok ? " 빙고" : ""}`).join(" · ") : ""),
    legend: '<span><i class="k-here"></i>불린 곳</span><span><i class="k-ok"></i>○ 맞힘</span><span><i class="k-miss"></i>✕ 놓침</span>',
    how: "지도에 주황으로 칠한 곳이 하나씩 나와요. 그 곳의 이름을 빙고 판에서 눌러요. 맞히면 ○, 틀리면 그 칸은 ✕ 로 막혀요(기회는 한 번). 가로·세로·대각선으로 줄을 만들어요. 4×4 판은 세 줄, 3×3 판은 두 줄을 만들면 빙고예요. 한 판에 빙고 판 두 장을 해요.",
    range, linesOf, get st() { return st; }, // 시험용
  };
})();
