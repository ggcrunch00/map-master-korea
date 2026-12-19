// 짝 맞추기 — 뒤집어 둔 카드를 두 장씩 열어 짝(이름 ↔ 땅 모양·국기·수도)을 찾는 놀이
// 한 판은 3장까지(SHEETS), 한 장에 짝 6쌍까지(PER) = 카드 12장. 범위: 우리나라 1단계 전국 시도·2단계 시도 하나 안, 세계는 대륙 하나 안(2단계)
// 무엇과 짝지을지(G.pairWith): shape 땅 모양(우리나라는 이것만) · flag 국기 · capital 수도(세계만). 주소 `with=shape|flag|capital`
// 이름 카드를 열면 그 곳이 지도에 주황으로 칠해지고(이름과 자리를 함께 봄), 짝을 찾으면 초록으로 남아 지도가 성적표가 됨
// 점수: 장마다 100점에서 '이미 본 카드를 다시 틀린 것'마다 8점씩 깎음(가장 낮게 20점). 처음 여는 카드끼리 안 맞은 것은 운이라 안 깎음
//   '모두 열기'(모르겠어요)를 누르면 남은 짝을 보여 주고, 찾은 짝의 비율만큼만 점수
// 결과의 '맞힘'과 경험치는 장 수가 아니라 짝 수로 셈(본체 endRound 의 sub)
// 카드 앞면은 열 때 그려 넣음(뒤집어 둔 동안에는 문서 안에 답이 없음)
(window.ENGINES = window.ENGINES || {}).pair = (() => {
  const PER = 6, SHEETS = 3, SHOW = 1300, OFF = 8, MIN = 20;
  const WITH = { shape: "땅 모양", flag: "국기", capital: "수도" };
  const withNow = () => (M && M.id === "world" ? (WITH[G.pairWith] ? G.pairWith : "flag") : "shape");
  const lvNow = () => (M && M.id === "world" ? 2 : G.lv === 2 ? 2 : 1);

  // ── 범위 ──
  function range() {
    if (!M) return null;
    const lv = lvNow(), w = withNow();
    if (lv === 1) return { key: "all", name: `${M.allName || "전국"} ${M.groupName}`, groupLv: true, w,
      nodes: M.groups.filter(isQuiz).map((g) => ({ key: g.c, name: g.n, codes: unitsOf(g.c).map((u) => u.c), x: g.x, y: g.y })) };
    const g = groupBy[curGrp()];
    return { key: g.c, name: `${g.n} ${M.unitName}`, groupLv: false, w,
      nodes: unitsOf(g.c).filter((u) => isQuiz(u) && clueOk(w, u)).map((u) => ({ key: u.c, name: u.n, codes: [u.c], x: u.x, y: u.y })) };
  }
  function pool() {
    const s = range(); if (!s || s.nodes.length < 3) return [];
    // 이름이 같은 곳(부산 중구·대구 중구는 시도 안에서는 안 겹치지만 혹시 모를 경우)은 한 장에 하나만 들어가게 앞에서 걸러 둠
    const seen = new Set(), its = shuffle(s.nodes.slice()).filter((n) => !seen.has(n.name) && seen.add(n.name));
    const n = Math.min(its.length, PER * SHEETS), k = Math.ceil(n / PER), out = [];
    for (let i = 0, o = 0; i < k; i++) {
      const m = Math.floor(n / k) + (i < n % k ? 1 : 0), items = its.slice(o, o + m); o += m;
      out.push({ title: s.name, sub: `이름과 ${WITH[s.w]} · 짝 ${m}쌍`, groupLv: s.groupLv, groups: [[]], label: `${s.name} ${i + 1}장`, key: `pair${s.w}${s.key}.${i}`,
        askText: `카드를 두 장씩 열어 이름과 ${WITH[s.w]}의 짝을 찾아요.`, pair: { s, items } });
    }
    return out;
  }

  // ── 한 장 ──
  let st = null;
  const fb = (t, k) => { $("#feedback").textContent = t; $("#feedback").className = "feedback" + (k ? " " + k : ""); };
  const cardEl = (i) => $("#ansOpts").querySelector(`.pair-card[data-i="${i}"]`);
  const itemOf = (c) => st.by[c.k];
  const status = () => { $("#triesT").textContent = `짝 ${st.items.length}쌍 중 ${st.res.size}쌍 찾음 · ${st.turns}번 열어 봄`; };
  // 카드 앞면. a: 단서(땅 모양·국기·수도), b: 이름
  function face(c) {
    const it = itemOf(c);
    if (c.side === "b") return `<span class="pair-name${it.name.length > 4 ? " long" : ""}">${esc(it.name)}</span>`;
    if (st.s.w === "flag") return `<img src="flags/${unitBy[it.codes[0]].a2}.svg" alt="" width="80" height="60">`;
    if (st.s.w === "capital") return `<span class="pair-cap${CAP(it.codes[0]).cap.length > 4 ? " long" : ""}"><small>수도</small>${esc(CAP(it.codes[0]).cap)}</span>`;
    return silhouette(it.codes).replace('class="sil"', 'class="pair-sil"').replace(/ role="img" aria-label="[^"]*"/, ' aria-hidden="true"');
  }
  // 소리로 읽어 줄 이름(화면 낭독기): 뒤집힌 카드는 번호만, 연 카드는 무엇인지
  function say(c, i) {
    if (!c.up && !c.done) return `카드 ${i + 1}, 뒤집혀 있어요`;
    const it = itemOf(c), w = st.s.w;
    const t = c.side === "b" ? `이름 ${it.name}` : w === "capital" ? `수도 ${CAP(it.codes[0]).cap}` : c.done ? `${it.name}의 ${WITH[w]}` : `${WITH[w]} 카드`;
    return `카드 ${i + 1}, ${t}${c.done ? ", 짝을 찾았어요" : ""}`;
  }
  function paintCard(i) {
    const c = st.cards[i], b = cardEl(i); if (!b) return;
    const open = !!(c.up || c.done);
    b.classList.toggle("up", open); b.classList.toggle("done", !!c.done); b.classList.toggle("shown", c.done === "shown");
    b.innerHTML = open ? face(c) : '<span class="pair-back" aria-hidden="true"></span>';
    b.setAttribute("aria-label", say(c, i)); b.setAttribute("aria-disabled", String(!!c.done));
  }
  // 이름 카드가 열려 있는 동안 그 곳을 지도에 주황으로
  function here(c, on) { if (c.side !== "b") return; itemOf(c).codes.forEach((k) => { const e = unitBy[k].el; if (!e.classList.contains("g1") && !e.classList.contains("g2") && !e.classList.contains("pair-miss")) e.classList.toggle("here", on); }); }
  function close(i) { const c = st.cards[i]; if (c.done) return; c.up = false; here(c, false); paintCard(i); }
  function closeOpen() { clearTimeout(st.timer); st.timer = 0; st.open.forEach(close); st.open = []; }
  function settle(it, kind) { // kind: g1 한 번에 · g2 늦게 · pair-miss 보여 줌
    it.codes.forEach((k) => { const e = unitBy[k].el; e.classList.remove("here"); e.classList.add(kind); });
    tag(it.name, it.x, it.y, kind === "g1" ? "ok" : kind === "g2" ? "mid" : "");
  }
  function flip(i) {
    if (!st || !G.on || busy) return;
    const c = st.cards[i]; if (!c || c.done || c.up) return;
    if (st.open.length === 2) closeOpen(); // 안 맞은 두 장이 아직 열려 있으면 바로 덮고 새 카드를 엶
    c.up = true; st.open.push(i); paintCard(i); here(c, true);
    if (st.open.length < 2) { sfx.tap(); return fb(c.side === "b" ? `「${itemOf(c).name}」 카드예요. 지도에 칠한 곳이에요. 짝을 찾아 한 장 더 열어요.` : "한 장 더 열어 짝을 찾아요."); }
    st.turns++;
    const [i1, i2] = st.open, a = st.cards[i1], b = st.cards[i2];
    if (a.k === b.k) {
      const it = itemOf(a), late = st.late.has(it.key);
      a.done = b.done = "ok"; a.up = b.up = false; st.open = [];
      st.res.set(it.key, { ok: true, late });
      paintCard(i1); paintCard(i2); settle(it, late ? "g2" : "g1"); sfx.ok(); status();
      const left = st.items.length - st.res.size;
      if (!left) return end();
      return fb(`짝을 찾았어요! ${it.name}${st.s.w === "capital" ? `의 수도는 ${josa(CAP(it.codes[0]).cap, "이에요", "예요")}` : ""}. ${left}쌍 남았어요.`, "ok");
    }
    // 안 맞음: 둘 중 하나라도 전에 본 카드면 '아는 카드를 놓친 것'으로 셈
    const known = st.seen.has(i1) || st.seen.has(i2);
    st.seen.add(i1); st.seen.add(i2);
    if (known) { st.miss++; st.late.add(a.k); st.late.add(b.k); sfx.no(); } else sfx.tap();
    status();
    fb(a.side === b.side ? (a.side === "b" ? "둘 다 이름 카드예요. 이름 하나와 " + WITH[st.s.w] + " 하나를 열어요." : `둘 다 ${WITH[st.s.w]} 카드예요. 이름 카드도 하나 열어요.`) : "짝이 아니에요. 어디에 있었는지 기억해 둬요.", "no");
    st.timer = later(() => { if (st && st.open.length === 2) closeOpen(); }, SHOW);
  }
  function end(shown) {
    clearTimeout(st.timer);
    const n = st.items.length, R = st.items.map((it) => st.res.get(it.key)), ok = R.filter((r) => r.ok).length, first = R.filter((r) => r.ok && !r.late).length;
    const pts = Math.round((Math.max(MIN, 100 - OFF * st.miss) * ok) / n);
    const okIt = st.items.filter((it) => st.res.get(it.key).ok);
    st.q.pair.last = { items: st.items.slice(), res: new Map(st.res) };
    status();
    endRound({ pts, ok: ok === n, tries: n - first,
      badge: ok < n ? ["miss", `✕ ${n - ok}쌍 놓침`] : first < n ? ["late", `△ ${n - first}쌍 늦게`] : null,
      msg: shown ? `남은 짝을 보여 줬어요. ${n}쌍 가운데 ${ok}쌍을 찾았어요. (+${pts}점)` : st.miss ? `짝 ${n}쌍을 모두 찾았어요! 본 카드를 ${st.miss}번 놓쳤어요. (+${pts}점)` : `짝 ${n}쌍을 한 번도 놓치지 않고 찾았어요! (+${pts}점)`,
      kind: ok === n ? "ok" : "no",
      sub: { n, ok, first, g: st.s.groupLv ? okIt.map((it) => it.key) : [], u: st.s.groupLv ? [] : okIt.map((it) => it.key) } });
  }
  // 모두 열기: 남은 짝을 보여 주고 끝냄
  function skip() {
    if (!st) return;
    closeOpen();
    st.items.forEach((it) => { if (!st.res.has(it.key)) { st.res.set(it.key, { ok: false }); settle(it, "pair-miss"); } });
    st.cards.forEach((c, i) => { if (!c.done) { c.done = "shown"; paintCard(i); } });
    sfx.no(); end(true);
  }
  function view(s) {
    if (s.groupLv) { home = { x: 0, y: 0, width: M.w, height: M.h }; return fitHome(); }
    const C = window.ENGINES.color, f = { nodes: s.nodes }; C.frame(f); home = { ...f.box }; fitHome();
  }
  function ask(q) {
    const P = q.pair, s = P.s, items = P.items;
    const cards = shuffle(items.flatMap((it) => [{ k: it.key, side: "a" }, { k: it.key, side: "b" }]));
    st = { q, s, items, by: Object.fromEntries(items.map((it) => [it.key, it])), cards, open: [], seen: new Set(), late: new Set(), res: new Map(), miss: 0, turns: 0, timer: 0 };
    if (!s.groupLv) { const inS = new Set(s.nodes.flatMap((n) => n.codes)); M.units.forEach((u) => u.el.classList.toggle("off", !inS.has(u.c))); }
    const ao = $("#ansOpts");
    $("#ansBox").hidden = false; $("#ansType").hidden = true; ao.hidden = false;
    ao.innerHTML = `<div class="pair-grid${cards.length <= 8 ? " few" : ""}" role="group" aria-label="카드 ${cards.length}장">${cards.map((c, i) => `<button type="button" class="pair-card" data-i="${i}"></button>`).join("")}</div>`;
    cards.forEach((_, i) => paintCard(i));
    // 보기 칸은 여러 게임이 같이 쓰니 문제마다 다시 검
    ao.onclick = (e) => { const b = e.target.closest(".pair-card"); if (b) flip(+b.dataset.i); };
    ao.onkeydown = (e) => { // 화살표로 카드 사이를 옮김
      const b = e.target.closest && e.target.closest(".pair-card"); if (!b) return;
      const all = [...ao.querySelectorAll(".pair-card")], i = all.indexOf(b), cols = getComputedStyle(ao.querySelector(".pair-grid")).gridTemplateColumns.split(" ").length;
      const j = { ArrowLeft: i - 1, ArrowRight: i + 1, ArrowUp: i - cols, ArrowDown: i + cols, Home: 0, End: all.length - 1 }[e.key];
      if (j == null) return; e.preventDefault(); if (all[j]) all[j].focus();
    };
    status(); view(s);
  }
  // 결과에서 다시 보기: 그 장을 끝냈을 때의 지도
  function review(q) {
    const P = q.pair, last = P.last; if (!last) return;
    clearMap(); svg.classList.toggle("lv1", !!P.s.groupLv);
    if (!P.s.groupLv) { const inS = new Set(P.s.nodes.flatMap((n) => n.codes)); M.units.forEach((u) => u.el.classList.toggle("off", !inS.has(u.c))); }
    view(P.s);
    last.items.forEach((it) => { const r = last.res.get(it.key); if (r) settle(it, r.ok ? (r.late ? "g2" : "g1") : "pair-miss"); });
  }
  return {
    rounds: SHEETS, free: true, fresh: true, wait: true, unitWord: "장", skipText: "모두 열기",
    pool, ask, skip, review,
    lvs: () => (M && M.id === "world" ? [2] : [1, 2]),
    groupOk: (g) => unitsOf(g.c).filter((u) => isQuiz(u) && clueOk(withNow(), u)).length > 2,
    scope: () => withNow(), // 최고 기록을 짝 종류마다 따로
    menu(box) {
      if (!M || M.id !== "world") return;
      box.insertAdjacentHTML("beforeend", `<div><p class="label">이름과 무엇을 짝지을까요?</p><div class="chips seg seg3" id="pairSeg">${Object.entries(WITH).filter(([k]) => k !== "capital" || clueReady("capital")).map(([k, t]) => `<button class="chip" data-w="${k}">${t}</button>`).join("")}</div></div>`);
      pressed($("#pairSeg"), "w", withNow());
      $("#pairSeg").onclick = (e) => { const b = e.target.closest("button"); if (!b) return; G.pairWith = b.dataset.w; store.set("pairWith", G.pairWith); paintMenu(); };
    },
    cleanup() {
      if (st) clearTimeout(st.timer);
      const ao = $("#ansOpts"); ao.onclick = ao.onkeydown = null; ao.innerHTML = "";
      st = null; if (M) home = { x: 0, y: 0, width: M.w, height: M.h };
    },
    note: (log) => (log.length ? "장마다 찾은 짝: " + log.map((l, i) => `${i + 1}장 ${l.sub ? `${l.sub.ok}/${l.sub.n}` : "-"}`).join(" · ") : ""),
    legend: '<span><i class="k-here"></i>연 이름 카드</span><span><i class="k-ok"></i>한 번에</span><span><i class="k-mid"></i>늦게</span>',
    how: "뒤집어 둔 카드를 두 장씩 열어 이름과 짝이 되는 카드를 찾아요. 이름 카드를 열면 그 곳이 지도에 칠해져요. 짝이 아니면 다시 덮이니 어디에 있었는지 기억해 둬요. 한 번 본 카드를 다시 틀리면 8점씩 깎여요. 한 판에 석 장까지, 한 장에 짝 여섯 쌍까지 찾아요.",
    range, PER, SHEETS, get st() { return st; }, // 시험용
  };
})();
