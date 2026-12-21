// 곧은 길이 지나는 곳 — 두 곳 A·B 를 곧게(지도 위 곧은 선으로) 이으면 어디를 지나는지 맞히는 놀이(한 판 8문제, 우리나라 지도)
// 지도에 A(주황)·B(파랑)와 이름표가 나옴. 보기 네 곳 가운데 A 와 B 의 가운데점을 이은 곧은 선이 지나는 곳은 딱 한 곳. 답하기 전에는 선도 보기 칠도 이름표도 없음
// 선이 지나는 곳 셈: 선분 A→B 위의 점 200개를 고르게 찍어 각 점이 들어 있는 곳을 본체의 unitAtPoint 로 찾음(1단계는 그 시군구의 시도). A·B 자신은 뺌
//   정답 후보: 찍은 점의 8% 이상이 들어간 곳(스치기만 하는 곳은 정답으로 안 씀)
//   오답 후보: 선에도, 선을 양옆으로 선분 길이의 3%만큼 옮긴 두 평행선에도 점이 하나도 안 걸리는 곳. 선이 지나는 곳과 맞닿은 곳을 먼저 쓰고, 모자라면 A·B 와 맞닿은 곳, 그래도 모자라면 선에서 가까운 곳
//   A 와 B 는 맞닿지 않은 곳이고 사이에 지나는 곳이 한 곳 이상. 3단계는 A·B 거리가 전국 크기의 12~45%. 보기 이름 넷은 서로 다름
// 점수: 맞으면 100점, 틀리면 0점(기회 한 번). 답한 뒤 선을 긋고, 지나는 곳(8% 이상)을 모두 옅은 초록으로 칠하고, 보기 네 곳에 이름표. 해설(ex)에 지나는 곳을 A 쪽부터 차례로
// 범위: 우리나라 1단계 전국 시도·2단계 시도 하나 안·3단계 전국 시군구. 세계 지도는 넣지 않음(펼친 지도의 곧은 선은 실제 길과 달라서)
(window.ENGINES = window.ENGINES || {}).cross = (() => {
  const N = 8, PTS_N = 200, PASS = 0.08, SIDE = 0.03, TRY = 70;
  const lvNow = () => ([1, 2, 3].includes(G.lv) ? G.lv : 1);
  function range() {
    if (!M) return null;
    const lv = lvNow();
    let nodes;
    if (lv === 1) nodes = M.groups.filter(isQuiz).map((g) => ({ key: g.c, name: g.short || g.n, codes: unitsOf(g.c).map((u) => u.c), x: g.x, y: g.y, nb: groupNb(g.c) }));
    else nodes = (lv === 2 ? unitsOf(curGrp()) : M.units).filter(isQuiz).map((u) => ({ key: u.c, name: lv === 3 ? dupLabel(u) : u.n, codes: [u.c], x: u.x, y: u.y, nb: u.nb }));
    const keys = new Set(nodes.map((n) => n.key)); nodes.forEach((n) => (n.nb = n.nb.filter((k) => keys.has(k))));
    const xs = nodes.map((n) => n.x), ys = nodes.map((n) => n.y);
    return { key: lv === 1 ? "all" : lv === 2 ? curGrp() : "u", lv, groupLv: lv === 1, nodes, by: Object.fromEntries(nodes.map((n) => [n.key, n])),
      name: lv === 1 ? `${M.allName || "전국"} ${M.groupName}` : lv === 2 ? groupBy[curGrp()].n : `전국 ${M.unitName}`,
      diag: Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) };
  }
  // 선분 (a→b) 에서 옆으로 off 만큼 옮긴 선 위의 점 PTS_N 개가 들어 있는 곳: Map(key → { n 점 수, t 평균 위치(0~1) })
  function hits(s, a, b, off) {
    const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1, ox = (-dy / len) * off, oy = (dx / len) * off, out = new Map();
    for (let i = 0; i < PTS_N; i++) {
      const t = (i + 0.5) / PTS_N, u = unitAtPoint(a.x + dx * t + ox, a.y + dy * t + oy); if (!u) continue;
      const k = s.groupLv ? u.g : u.c; if (!s.by[k]) continue;
      const h = out.get(k) || { n: 0, t: 0 }; h.n++; h.t += t; out.set(k, h);
    }
    out.forEach((h) => (h.t /= h.n));
    return out;
  }
  const dSeg = (p, a, b) => { const dx = b.x - a.x, dy = b.y - a.y, t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(p.x - a.x - dx * t, p.y - a.y - dy * t); };
  // 문제 하나. 못 만들면 null
  function make(s) {
    const [a, b] = shuffle(s.nodes.slice()).slice(0, 2), d = Math.hypot(a.x - b.x, a.y - b.y);
    if (a.nb.includes(b.key) || d < s.diag * 0.12) return null;
    if (s.lv === 3 && (d < s.diag * 0.12 || d > s.diag * 0.45)) return null;
    const line = hits(s, a, b, 0); line.delete(a.key); line.delete(b.key);
    const pass = [...line].filter(([, h]) => h.n >= PTS_N * PASS).sort((x, y) => x[1].t - y[1].t).map(([k]) => s.by[k]);
    if (!pass.length) return null;
    const side = [hits(s, a, b, d * SIDE), hits(s, a, b, -d * SIDE)];
    const clean = s.nodes.filter((n) => n !== a && n !== b && !line.has(n.key) && !side[0].has(n.key) && !side[1].has(n.key));
    const near = (list) => clean.filter((n) => list.some((m) => m.nb.includes(n.key)));
    const touched = [...line.keys()].map((k) => s.by[k]);
    const dist = (n) => dSeg(n, a, b);
    let wrong = shuffle(near(touched)).slice(0, 8);
    if (wrong.length < 3) wrong = wrong.concat(shuffle(near([a, b]).filter((n) => !wrong.includes(n))));
    if (wrong.length < 3) wrong = wrong.concat(clean.filter((n) => !wrong.includes(n)).sort((x, y) => dist(x) - dist(y)));
    const right = pass[(Math.random() * pass.length) | 0], opts = [right], names = new Set([right.name]);
    for (const n of wrong) { if (opts.length === 4) break; if (names.has(n.name)) continue; names.add(n.name); opts.push(n); }
    if (opts.length < 4 || names.has(a.name) && a.name === b.name) return null;
    if (names.has(a.name) || names.has(b.name)) return null; // 보기에 A·B 와 같은 이름(시군구 이름 겹침)이 끼면 헷갈림
    return { s, a, b, pass, right, opts: shuffle(opts) };
  }
  function pool() {
    const s = range(); if (!s || s.nodes.length < 8) return [];
    const out = [], seen = new Set();
    for (let t = 0; t < TRY * N * 2 && out.length < N * 2; t++) {
      const m = make(s); if (!m) continue;
      const id = m.a.key + ">" + m.b.key; if (seen.has(id) || seen.has(m.b.key + ">" + m.a.key)) continue; seen.add(id);
      out.push({ title: `${m.a.name}에서 ${m.b.name}까지 곧게 가면`, sub: s.name, groupLv: s.groupLv, groups: [m.a.codes, m.b.codes], answers: [m.right.name],
        label: `${m.a.name} → ${m.b.name}`, key: "cross" + id, askText: "곧은 길이 지나는 곳을 보기에서 골라요.",
        ex: "지나는 곳: " + m.pass.map((n) => n.name).join(" → "), cross: m });
    }
    return out;
  }

  let st = null;
  const fb = (t, k) => { $("#feedback").textContent = t; $("#feedback").className = "feedback" + (k ? " " + k : ""); };
  // 누를 자리가 오른쪽 위 제보 단추 밑에 들어가면(작은 휴대폰) 위쪽 여백을 늘려 지도를 내림(본보기: js/trip.js)
  function clearTop(ns) {
    const rb = $("#reportBtn"), r = rb && rb.getBoundingClientRect(); if (!r || !r.width) return;
    for (let k = 0; k < 4; k++) {
      const m = svg.getScreenCTM(); if (!m) return;
      if (!ns.some((n) => { const q = new DOMPoint(n.x, n.y).matrixTransform(m); return q.x > r.left - 14 && q.x < r.right + 14 && q.y > r.top - 14 && q.y < r.bottom + 14; })) return;
      home.y -= home.height * 0.14; home.height *= 1.14; fitHome();
    }
  }
  // A·B 와 보기 네 곳이 한 화면에(이름표 자리가 지도 위 단추·진행판에 가려지지 않게)
  function frame(m) {
    const ns = [m.a, m.b, ...m.opts], b = boxOf(elsOf(ns.flatMap((n) => n.codes))), px = b.width * 0.1, py = b.height * 0.1;
    home = { x: b.x - px, y: b.y - py, width: b.width + px * 2, height: b.height + py * 2, pts: ns.map((n) => ({ x: n.x, y: n.y })) }; fitHome();
    clearTop(ns); [80, 450].forEach((ms) => later(() => clearTop(ns), ms)); // 진행판 크기가 자리 잡은 뒤에도 한 번 더 살핌
  }
  function base(m) {
    elsOf(m.a.codes).forEach((e) => e.classList.add("here")); elsOf(m.b.codes).forEach((e) => e.classList.add("bside"));
    tag(m.a.name, m.a.x, m.a.y, ""); tag(m.b.name, m.b.x, m.b.y, "");
  }
  // 답한 뒤 그림: 선, 지나는 곳 칠, 보기 네 곳 이름표
  function reveal(m) {
    gTags.prepend(el("path", { d: `M${m.a.x} ${m.a.y}L${m.b.x} ${m.b.y}`, class: "cr-line" }));
    m.pass.forEach((n) => elsOf(n.codes).forEach((e) => e.classList.add("cr-pass")));
    m.opts.forEach((n) => tag(n.name, n.x, n.y, n === m.right ? "cr-right" : ""));
  }
  function opts(m) {
    const ao = $("#ansOpts"); $("#ansBox").hidden = false; $("#ansType").hidden = true; ao.hidden = false;
    ao.innerHTML = m.opts.map((n) => `<button type="button" class="opt" data-k="${n.key}">${esc(n.name)}</button>`).join("");
    ao.onclick = (e) => { const bt = e.target.closest(".opt"); if (bt && !bt.disabled) choose(bt.dataset.k); }; // 보기 칸은 여러 게임이 같이 쓰니 문제마다 다시 검
    $("#app").classList.add("has-opts");
  }
  function ask(q) {
    const m = q.cross; st = { q, m, lock: false };
    opts(m); $("#triesT").textContent = "기회는 한 번이에요"; base(m); frame(m);
  }
  function finish(key) {
    st.lock = true;
    const m = st.m, ok = key === m.right.key;
    $("#ansOpts").querySelectorAll(".opt").forEach((b) => { b.disabled = true; if (b.dataset.k === m.right.key) b.classList.add("right"); else if (b.dataset.k === key) b.classList.add("wrong"); });
    reveal(m); setVB();
    if (ok) sfx.ok(); else sfx.no();
    endRound({ pts: ok ? 100 : 0, ok, tries: ok ? 0 : 1, badge: ok ? null : ["miss", "✕ 놓침"], kind: ok ? "ok" : "no",
      msg: `${key == null || ok ? (ok ? "맞아요! " : "") : "아쉬워요. "}곧은 길은 ${josa(m.right.name, "을", "를")} 지나요.` });
  }
  function choose(key) { if (!st || !G.on || busy || st.lock) return; finish(key); }
  function review(q) { clearMap(); const m = q.cross; base(m); reveal(m); frame(m); setVB(); }
  return {
    rounds: N, free: true, fresh: true, wait: true,
    pool, ask, review, skip: () => { if (st && !st.lock) finish(null); },
    lvs: () => [1, 2, 3],
    groupOk: (g) => unitsOf(g.c).filter(isQuiz).length >= 8,
    cleanup() { const ao = $("#ansOpts"); ao.onclick = null; ao.innerHTML = ""; $("#app").classList.remove("has-opts"); st = null; if (M) home = { x: 0, y: 0, width: M.w, height: M.h }; },
    legend: '<span><i class="k-here"></i>A</span><span><i class="k-bside"></i>B</span><span><i class="k-crpass"></i>선이 지나는 곳</span>',
    how: "지도에 두 곳 A(주황)와 B(파랑)가 나와요. 두 곳의 가운데를 곧은 선으로 이으면 그 선은 어느 곳을 지날까요? 보기 네 곳 가운데 선이 지나는 곳은 딱 한 곳이에요. 답하기 전에는 선이 보이지 않으니 머릿속 지도로 생각해 봐요. 기회는 한 번이고, 한 판에 여덟 문제예요.",
    range, make, hits, get st() { return st; }, // 시험용
  };
})();
