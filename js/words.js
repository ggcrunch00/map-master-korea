// 지명 낱말 찾기 — 지도에 주황으로 칠한 곳들의 이름을 글자판(6×6)에서 찾는 놀이
// 한 판은 글자판 2장(SHEETS), 한 장에 이름 5개(곳이 모자라면 4개). 이름은 가로(왼→오른)나 세로(위→아래)로 숨어 있음
// 찾을 이름의 목록은 보여 주지 않음: 지도에 칠한 곳을 보고 그 이름을 떠올려 글자판에서 찾음(지도 읽기 + 이름). 찾으면 그 곳이 초록으로 바뀌고 이름표가 붙음
// 고르기: 첫 글자를 누르고 끝 글자를 누름(끌어도 됨). 키보드는 화살표로 옮겨 Enter 두 번
// 점수: 장마다 (100 − 틀린 고르기 × 5, 가장 낮게 20) × 찾은 비율. '모르겠어요'는 남은 이름을 글자판에 보여 주고 끝냄
// 범위: 시도·대륙 하나 안(2단계)·전국 시군구·전 세계(3단계). 이름은 2~6글자, 띄어쓰기 없는 것만. 같은 이름이 여러 곳인 이름(중구 등)은 뺌
(window.ENGINES = window.ENGINES || {}).words = (() => {
  const SHEETS = 2, SIZE = 6, PER = 5, OFF = 5, MIN = 20;
  const lvNow = () => (G.lv === 3 ? 3 : 2);
  const okName = (n) => /^[가-힣]{2,6}$/.test(n);

  function range() {
    if (!M) return null;
    const lv = lvNow(), us = (lv === 2 ? unitsOf(curGrp()) : M.units).filter((u) => isQuiz(u) && okName(u.n) && nameCount[u.n] === 1);
    return { key: lv === 2 ? curGrp() : "u", lv, name: lv === 2 ? `${groupBy[curGrp()].n} ${M.unitName}` : `${M.allName || (M.id === "korea" ? "전국" : "전 세계")} ${M.unitName}`,
      nodes: us.map((u) => ({ key: u.c, name: u.n, codes: [u.c], x: u.x, y: u.y })) };
  }
  // 글자판 만들기: 이름들을 가로·세로로 놓고(겹치는 칸은 같은 글자일 때만), 남은 칸은 다른 이름의 글자로 채움. 못 놓으면 null
  function build(items, fillers) {
    for (let t = 0; t < 60; t++) {
      const g = Array(SIZE * SIZE).fill(""), pos = {};
      let ok = true;
      for (const it of items.slice().sort((a, b) => b.name.length - a.name.length)) {
        const L = it.name.length; let put = false;
        for (let k = 0; k < 80 && !put; k++) {
          const down = Math.random() < 0.5, r = (Math.random() * (down ? SIZE - L + 1 : SIZE)) | 0, c = (Math.random() * (down ? SIZE : SIZE - L + 1)) | 0;
          const cells = [...it.name].map((_, i) => (down ? (r + i) * SIZE + c : r * SIZE + c + i));
          if (cells.some((x, i) => g[x] && g[x] !== it.name[i])) continue;
          cells.forEach((x, i) => (g[x] = it.name[i])); pos[it.key] = cells; put = true;
        }
        if (!put) { ok = false; break; }
      }
      if (!ok) continue;
      const names = items.map((it) => it.name);
      for (let i = 0; i < g.length; i++) if (!g[i]) g[i] = fillers[(Math.random() * fillers.length) | 0];
      // 채운 글자 때문에 찾을 이름이 한 번 더 생기지 않았는지(가로·세로 모두 한 번씩만)
      const lines = []; for (let r = 0; r < SIZE; r++) { lines.push(g.slice(r * SIZE, r * SIZE + SIZE).join("")); lines.push([...Array(SIZE)].map((_, k) => g[k * SIZE + r]).join("")); }
      const cnt = (n) => lines.reduce((a, l) => a + l.split(n).length - 1, 0);
      if (names.every((n) => cnt(n) === 1)) return { g, pos };
    }
    return null;
  }
  function pool() {
    const s = range(); if (!s || s.nodes.length < 4) return [];
    const its = shuffle(s.nodes.slice()), per = its.length >= PER * SHEETS ? PER : its.length >= PER ? PER : 4, out = [];
    const fillers = [...new Set(M.units.filter((u) => okName(u.n)).flatMap((u) => [...u.n]))];
    for (let i = 0; i < SHEETS; i++) {
      // 한 장에 서로 품는 이름(양주시·남양주시)이 함께 들어가지 않게 골라 담음. 곳이 모자라면 둘째 장은 다시 섞어 씀
      const src = its.length >= per * (i + 1) ? its.slice(i * per).concat(its.slice(0, i * per)) : shuffle(its.slice()), items = [];
      for (const it of src) { if (items.length >= per) break; if (!items.some((x) => x.name.includes(it.name) || it.name.includes(x.name))) items.push(it); }
      if (items.length < 3) continue;
      out.push({ title: s.name, sub: `글자판에 숨은 이름 ${items.length}개`, groupLv: false, groups: [[]], label: `${s.name} ${i + 1}장`, key: `words${s.key}.${i}`,
        askText: "지도에 칠한 곳의 이름을 찾아 첫 글자와 끝 글자를 눌러요.", words: { s, items, fillers } });
    }
    return out;
  }

  let st = null, drag = null;
  const fb = (t, k) => { $("#feedback").textContent = t; $("#feedback").className = "feedback" + (k ? " " + k : ""); };
  const cell = (i) => $("#ansOpts").querySelector(`.ws-cell[data-i="${i}"]`);
  const status = () => { $("#triesT").textContent = `이름 ${st.items.length}개 중 ${[...st.res.values()].filter((r) => r.ok).length}개 찾음` + (st.miss ? ` · 틀린 고르기 ${st.miss}번` : ""); };
  // a 칸에서 b 칸까지(같은 줄, 왼→오른·위→아래) 칸 번호들. 아니면 null
  function span(a, b) {
    const ra = (a / SIZE) | 0, ca = a % SIZE, rb = (b / SIZE) | 0, cb = b % SIZE;
    if (ra === rb && cb > ca) return [...Array(cb - ca + 1)].map((_, i) => a + i);
    if (ca === cb && rb > ra) return [...Array(rb - ra + 1)].map((_, i) => a + i * SIZE);
    return null;
  }
  function paint() {
    $("#ansOpts").querySelectorAll(".ws-cell").forEach((b) => {
      const i = +b.dataset.i;
      b.classList.toggle("sel", st.from === i); b.classList.toggle("found", st.done.has(i)); b.classList.toggle("shown", st.shown.has(i) && !st.done.has(i));
      b.setAttribute("aria-pressed", String(st.from === i));
    });
    status();
  }
  function settle(it, ok) {
    it.codes.forEach((k) => { const e = unitBy[k].el; e.classList.remove("here"); e.classList.add(ok ? "g1" : "ws-miss"); });
    gTags.querySelectorAll(`.where-pin[data-k="${it.key}"]`).forEach((e) => e.remove());
    tag(it.name, it.x, it.y, ok ? "ok" : "");
  }
  function tryPick(a, b) {
    const cells = span(a, b);
    st.from = null;
    if (!cells) { paint(); return fb("이름은 왼쪽에서 오른쪽, 위에서 아래로 숨어 있어요. 첫 글자를 다시 눌러요.", "no"); }
    const word = cells.map((i) => st.g[i]).join(""), it = st.items.find((x) => x.name === word && !st.res.has(x.key));
    if (!it) {
      st.miss++; sfx.no(); paint();
      cells.forEach((i) => { const c = cell(i); c.classList.add("bad"); setTimeout(() => c.classList.remove("bad"), 600); });
      return fb(`「${word}」${st.items.some((x) => x.name === word) ? "은(는) 이미 찾았어요." : "은(는) 지도에 칠한 곳의 이름이 아니에요."}`, "no");
    }
    cells.forEach((i) => st.done.add(i)); st.res.set(it.key, { ok: true }); settle(it, true); sfx.ok(); paint();
    const left = st.items.length - st.res.size;
    if (!left) return end(false);
    fb(`찾았어요! ${it.name}. ${left}개 남았어요.`, "ok");
  }
  function press(i) {
    if (!st || !G.on || busy) return;
    if (st.from == null) { st.from = i; sfx.tap(); paint(); return fb(`「${st.g[i]}」에서 시작해요. 이름의 끝 글자를 눌러요.`); }
    if (st.from === i) { st.from = null; paint(); return fb("고르기를 지웠어요."); }
    tryPick(st.from, i);
  }
  function end(shown) {
    const n = st.items.length, ok = [...st.res.values()].filter((r) => r.ok).length;
    const pts = Math.round((Math.max(MIN, 100 - OFF * st.miss) * ok) / n), first = Math.max(0, ok - st.miss);
    const okK = st.items.filter((it) => st.res.get(it.key).ok).map((it) => it.key);
    st.q.words.last = { res: new Map(st.res) };
    status();
    endRound({ pts, ok: ok === n, tries: n - first,
      badge: ok < n ? ["miss", `✕ ${n - ok}개 놓침`] : st.miss ? ["late", `△ 틀린 고르기 ${st.miss}번`] : null,
      msg: shown ? `남은 이름을 글자판에 보여 줬어요. ${n}개 가운데 ${ok}개를 찾았어요. (+${pts}점)` : st.miss ? `이름 ${n}개를 모두 찾았어요! (+${pts}점)` : `이름 ${n}개를 한 번도 틀리지 않고 찾았어요! (+${pts}점)`,
      kind: ok === n ? "ok" : "no", sub: { n, ok, first, g: [], u: okK } });
  }
  function skip() {
    if (!st) return;
    st.from = null;
    st.items.forEach((it) => { if (!st.res.has(it.key)) { st.res.set(it.key, { ok: false }); st.pos[it.key].forEach((i) => st.shown.add(i)); settle(it, false); } });
    sfx.no(); paint(); end(true);
  }
  function stage(s, items) {
    if (s.lv === 2) { const inS = new Set(unitsOf(s.key).map((u) => u.c)); M.units.forEach((u) => u.el.classList.toggle("off", !inS.has(u.c))); }
    if (s.lv === 2) { const f = { nodes: unitsOf(s.key).filter(isQuiz).map((u) => ({ codes: [u.c] })) }; window.ENGINES.color.frame(f); home = { ...f.box }; } else home = { x: 0, y: 0, width: M.w, height: M.h };
    home.pts = items.map((it) => ({ x: it.x, y: it.y })); fitHome();
  }
  function ask(q) {
    const W = q.words;
    let B = build(W.items, W.fillers), items = W.items;
    for (let k = items.length - 1; !B && k >= 3; k--) { items = items.slice(0, k); B = build(items, W.fillers); } // 드물게 못 놓으면 이름을 하나 줄임
    st = { q, s: W.s, items, g: B.g, pos: B.pos, from: null, done: new Set(), shown: new Set(), res: new Map(), miss: 0 };
    stage(W.s, items);
    items.forEach((it) => { elsOf(it.codes).forEach((e) => e.classList.add("here")); gTags.append(el("circle", { cx: it.x, cy: it.y, class: "pin a where-pin", "data-r": 5, "data-k": it.key })); });
    const ao = $("#ansOpts"); $("#ansBox").hidden = false; $("#ansType").hidden = true; ao.hidden = false;
    ao.innerHTML = `<div class="ws-grid" role="group" aria-label="글자판 ${SIZE}×${SIZE}">${st.g.map((ch, i) => `<button type="button" class="ws-cell" data-i="${i}" aria-pressed="false">${esc(ch)}</button>`).join("")}</div>`;
    // 누르기(첫 글자·끝 글자)는 click, 끌기는 pointer: 누른 칸과 뗀 칸이 다르면 그 둘을 첫·끝으로 봄. 보기 칸은 여러 게임이 같이 쓰니 문제마다 다시 검
    ao.onpointerdown = (e) => { const b = e.target.closest(".ws-cell"); drag = b && e.button <= 0 ? { i: +b.dataset.i, id: e.pointerId } : null; };
    ao.onpointerup = (e) => {
      if (!drag || e.pointerId !== drag.id) return; const d = drag; drag = null;
      const t = document.elementFromPoint(e.clientX, e.clientY), b = t && t.closest && t.closest(".ws-cell"); if (!b || +b.dataset.i === d.i) return; // 같은 칸이면 click 이 맡음
      if (!st || !G.on || busy) return;
      st.from = null; tryPick(Math.min(d.i, +b.dataset.i), Math.max(d.i, +b.dataset.i));
    };
    ao.onpointercancel = () => { drag = null; };
    ao.onclick = (e) => { const b = e.target.closest(".ws-cell"); if (b) press(+b.dataset.i); }; // 끌어서 다른 칸에서 떼면 click 은 칸이 아니라 글자판에 떨어져 여기로 안 옴
    ao.onkeydown = (e) => {
      const b = e.target.closest && e.target.closest(".ws-cell"); if (!b) return;
      const all = [...ao.querySelectorAll(".ws-cell")], i = all.indexOf(b);
      const j = { ArrowLeft: i - 1, ArrowRight: i + 1, ArrowUp: i - SIZE, ArrowDown: i + SIZE, Home: 0, End: all.length - 1 }[e.key];
      if (j == null) return; e.preventDefault(); if (all[j]) all[j].focus();
    };
    $("#app").classList.add("ws-big"); // 휴대폰: 글자판 여섯 줄과 아래 단추가 한 화면에 들어오게 판을 높이고 안내 글을 줄임(css/app.css)
    paint();
  }
  function review(q) {
    const W = q.words, last = W.last; if (!last) return;
    clearMap(); svg.classList.remove("lv1"); st = null;
    const its = W.items.filter((it) => last.res.has(it.key));
    if (W.s.lv === 2) { const inS = new Set(unitsOf(W.s.key).map((u) => u.c)); M.units.forEach((u) => u.el.classList.toggle("off", !inS.has(u.c))); }
    its.forEach((it) => { const ok = last.res.get(it.key).ok; it.codes.forEach((k) => unitBy[k].el.classList.add(ok ? "g1" : "ws-miss")); tag(it.name, it.x, it.y, ok ? "ok" : ""); });
    fitBox(boxOf(its.flatMap((it) => elsOf(it.codes))), 0.5);
  }
  return {
    rounds: SHEETS, free: true, fresh: true, wait: true, unitWord: "장",
    pool, ask, skip, review,
    lvs: () => [2, 3],
    groupOk: (g) => unitsOf(g.c).filter((u) => isQuiz(u) && okName(u.n) && nameCount[u.n] === 1).length >= 4,
    cleanup() {
      const ao = $("#ansOpts"); ao.onclick = ao.onkeydown = ao.onpointerdown = ao.onpointerup = ao.onpointercancel = null; ao.innerHTML = "";
      drag = null; gTags.querySelectorAll(".where-pin").forEach((e) => e.remove()); $("#app").classList.remove("ws-big");
      st = null; if (M) home = { x: 0, y: 0, width: M.w, height: M.h };
    },
    note: (log) => (log.length ? "장마다 찾은 이름: " + log.map((l, i) => `${i + 1}장 ${l.sub ? `${l.sub.ok}/${l.sub.n}` : "-"}`).join(" · ") : ""),
    legend: '<span><i class="k-here"></i>이름을 찾을 곳</span><span><i class="k-ok"></i>○ 찾음</span><span><i class="k-miss"></i>✕ 놓침</span>',
    how: "지도에 주황으로 칠한 곳들의 이름이 글자판에 숨어 있어요. 이름은 왼쪽에서 오른쪽, 또는 위에서 아래로 읽어요. 이름의 첫 글자를 누르고 끝 글자를 누르면 골라져요(끌어도 돼요). 찾으면 그 곳이 초록으로 바뀌어요. 한 판에 글자판 두 장을 해요.",
    range, build, span, SIZE, get st() { return st; }, // 시험용
  };
})();
