// 이웃은 다른 색 — 맞닿은 곳끼리 색이 겹치지 않게 지도를 칠하는 퍼즐
// 한 판은 지도 3장까지(범위 3개까지. 세계 지도는 낼 범위가 적어 1단계는 2장, 3단계는 1장). 범위: 우리나라는 전국 시도 또는 시도 하나 안의 시군구, 세계는 대륙 하나 안의 나라(문제로 내는 나라만)
// 이웃 자료: 지도집 units[].nb(경계선을 맞댄 곳). 바다로 떨어진 섬은 이웃이 없어 아무 색이나 되고, 꼭짓점만 닿은 쌍(CUT)은 이웃으로 치지 않음
// 단계(G.colrLv, 주소·코스의 lv): 1 = 작은 범위(8~17곳)·색 4개, 2 = 큰 범위(18곳 이상)·색 4개, 3 = 색 3개로 칠할 수 있는 범위만·색 3개
//   내지 않는 범위: 4색(3단계는 3색)으로 안 되는 곳, 5곳보다 적은 곳, 맞닿은 곳이 하나도 없는 곳(오세아니아: 모두 바다로 떨어져 있어 퍼즐이 안 됨)
//   G.lv(다른 게임의 범위 단계)는 건드리지 않음. 본체에는 lv()·setLv()로 알려 줌(최고 기록 키, 성장 기록, 주소의 lv)
// 점수: 겹침(이웃과 같은 색으로 칠함) 없이 끝내면 100점, 겹칠 때마다 10점씩 줄어 50점까지. 풀이를 보면 0점
// 색만으로 가리지 않게 색마다 기호(동그라미·세모·네모·마름모)를 팔레트와 칠한 곳 가운데에 함께 그림
// 교육과정과 닿는 곳(화면에는 안 적음): 4사05-02 우리 지역의 위치, 6사09-02 세계 여러 나라의 위치와 영토 — 칠하면서 어디와 어디가 이웃인지 살핌
(window.ENGINES = window.ENGINES || {}).color = (() => {
  // tools/color_scopes.js 가 만든 표(직접 고치지 않음) ── NEED 범위: [칠할 곳 수, 필요한 최소 색 수] · CUT 꼭짓점만 닿아 이웃에서 뺀 쌍
  // 지도 자료(data/korea.js·world.js)를 다시 만들면 `node tools/color_scopes.js` 로 다시 뽑고, `--check` 로 맞는지 봐요
  const NEED = {
    korea: { kr: [16, 4], "11": [25, 4], "12": [27, 4], "26": [16, 4], "27": [9, 3], "28": [11, 4], "30": [5, 3], "31": [5, 4], "36": [1, 1], "41": [31, 4], "43": [11, 3], "44": [15, 4], "47": [22, 4], "48": [18, 4], "50": [2, 2], "51": [18, 4], "52": [14, 4] },
    world: { as: [45, 4], eu: [39, 4], af: [53, 4], na: [16, 3], sa: [12, 4], oc: [7, 1] },
  };
  const CUT = { korea: [["26110", "26200"]], world: [] };

  // 색 네 가지(값은 css/app.css 의 --colr-0~3)와 기호. d: 기호 모양(가운데가 0,0이고 한 변이 12쯤)
  const COLS = [
    { n: "주황", s: "동그라미", d: "M0-5.4A5.4 5.4 0 1 1 0 5.4A5.4 5.4 0 1 1 0-5.4Z" },
    { n: "파랑", s: "세모", d: "M0-5.9L6.1 4.7H-6.1Z" },
    { n: "초록", s: "네모", d: "M-4.8-4.8H4.8V4.8H-4.8Z" },
    { n: "분홍", s: "마름모", d: "M0-6.3L5.7 0L0 6.3L-5.7 0Z" },
  ];
  const SYM = 12.6; // 기호 모양의 크기(d의 단위)

  // ── 단계·범위 ──
  const lvNow = () => ([1, 2, 3].includes(G.colrLv) ? G.colrLv : 1);
  const inLv = (s, lv) => s.n >= 5 && s.chi >= 2 && s.chi <= 4 && (lv === 3 ? s.chi <= 3 : lv === 2 ? s.n >= 18 : s.n >= 8 && s.n <= 17);
  const mine = (lv = lvNow()) => scopes().filter((s) => inLv(s, lv));
  let SC = { m: null, list: [] };
  // 범위 목록: { key, name, word(곳을 세는 말), groupLv, nodes: [{ key, name, codes, x, y }], by: key → node, adj: key → 이웃 key들, n, chi }
  function scopes() {
    if (!M || !NEED[M.id]) return [];
    if (SC.m === M) return SC.list;
    const need = NEED[M.id], cut = new Set((CUT[M.id] || []).map((p) => p.join(" "))), list = [];
    const nbOf = (u) => u.nb.filter((c) => unitBy[c] && !cut.has(u.c < c ? u.c + " " + c : c + " " + u.c));
    const add = (key, name, word, groupLv, nodes, adj) => {
      const t = need[key]; if (!t || t[0] !== nodes.length) return; // 표와 지도 자료가 어긋나면(지도를 새로 만들고 표를 안 바꿈) 그 범위는 내지 않음
      list.push({ key, name, word, groupLv, nodes, adj, by: Object.fromEntries(nodes.map((n) => [n.key, n])), n: nodes.length, chi: t[1] });
    };
    if (M.id === "korea") { // 전국 시도: 서로 다른 시도에 속한 시군구가 맞닿으면 두 시도가 이웃
      const gs = M.groups.filter(isQuiz), adj = new Map(gs.map((g) => [g.c, new Set()]));
      M.units.forEach((u) => nbOf(u).forEach((c) => { const v = unitBy[c]; if (v.g !== u.g && adj.has(u.g) && adj.has(v.g)) { adj.get(u.g).add(v.g); adj.get(v.g).add(u.g); } }));
      add("kr", "전국 시도", M.groupName, true, gs.map((g) => ({ key: g.c, name: g.n, codes: unitsOf(g.c).map((u) => u.c), x: g.x, y: g.y })), adj);
    }
    M.groups.filter(isQuiz).forEach((g) => {
      const us = unitsOf(g.c).filter(isQuiz), set = new Set(us.map((u) => u.c));
      add(g.c, g.n, M.unitName, false, us.map((u) => ({ key: u.c, name: u.n, codes: [u.c], x: u.x, y: u.y })), new Map(us.map((u) => [u.c, new Set(nbOf(u).filter((c) => set.has(c)))])));
    });
    SC = { m: M, list }; return list;
  }

  // ── 모양 계산: 보여 줄 범위와 기호를 놓을 자리 ── 지도 단위의 경로(d)는 M·L·Z와 숫자뿐이라 고리(땅 한 덩이)마다 좌표 배열로 풀어 씀
  let RG = { m: null, by: new Map() };
  function ringsOf(c) {
    if (RG.m !== M) RG = { m: M, by: new Map() };
    let rs = RG.by.get(c); if (rs) return rs;
    rs = unitBy[c].d.split("M").slice(1).map((t) => {
      const a = t.match(/-?\d*\.?\d+(?:e-?\d+)?/g).map(Number), r = { a, x1: Infinity, y1: Infinity, x2: -Infinity, y2: -Infinity, ar: 0 };
      for (let i = 0, n = a.length; i < n; i += 2) {
        const j = (i + 2) % n; r.ar += a[i] * a[j + 1] - a[j] * a[i + 1];
        r.x1 = Math.min(r.x1, a[i]); r.x2 = Math.max(r.x2, a[i]); r.y1 = Math.min(r.y1, a[i + 1]); r.y2 = Math.max(r.y2, a[i + 1]);
      }
      r.ar = Math.abs(r.ar) / 2; return r;
    });
    RG.by.set(c, rs); return rs;
  }
  // 범위를 화면에 맞출 때는 곳마다 '대표 땅' 하나만 봄: 가장 큰 땅의 1/4보다 큰 땅 가운데 범위 한가운데와 가장 가까운 것.
  // 먼 섬·해외 영토(독도, 프랑스령 기아나, 알래스카) 때문에 지도가 작아지지 않게. 지도 가로의 30%를 넘는 땅(러시아)은 범위를 넓히지 않고, 이웃과 맞닿은 쪽만 함께 보임
  function frame(s) {
    if (s.box) return;
    const codes = s.nodes.flatMap((n) => n.codes), mid = (k) => { const v = codes.map((c) => unitBy[c][k]).sort((a, b) => a - b); return v[v.length >> 1]; }, mx = mid("x"), my = mid("y");
    let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity; s.rep = {};
    codes.forEach((c) => {
      const rs = ringsOf(c), big = Math.max(...rs.map((r) => r.ar)); let rep = rs[0], bd = Infinity;
      rs.forEach((r) => { if (r.ar < big / 4) return; const d = Math.hypot((r.x1 + r.x2) / 2 - mx, (r.y1 + r.y2) / 2 - my); if (d < bd) { bd = d; rep = r; } });
      s.rep[c] = rep;
      if (rep.x2 - rep.x1 > M.w * 0.3) return;
      x1 = Math.min(x1, rep.x1); y1 = Math.min(y1, rep.y1); x2 = Math.max(x2, rep.x2); y2 = Math.max(y2, rep.y2);
    });
    const pad = Math.max(x2 - x1, y2 - y1) * 0.03; // 가장자리에 놓인 곳과 기호가 화면 끝에 붙지 않게 조금 넉넉히
    s.box = x1 < x2 ? { x: x1 - pad, y: y1 - pad, width: x2 - x1 + 2 * pad, height: y2 - y1 + 2 * pad } : boxOf(elsOf(codes));
  }
  // 기호 자리: 그 곳 안에서 테두리와 가장 먼 점(가장 큰 동그라미가 들어가는 자리)을 눈금으로 찾아 둠 → { x, y, r }. 이름표 자리(땅의 무게중심)는 굽은 땅에서 이웃 땅에 떨어질 수 있어 쓰지 않음
  // 시도(시군구 여럿)는 시군구끼리 나눠 가진 선을 뺀 바깥 테두리로 따짐. 처음 칠할 때 한 번만 셈
  function spot(s, n) {
    if (n.at) return n.at;
    const rs = n.codes.flatMap(ringsOf), seg = [];
    if (n.codes.length === 1) rs.forEach(({ a }) => { for (let i = 0, m = a.length; i < m; i += 2) { const j = (i + 2) % m; seg.push(a[i], a[i + 1], a[j], a[j + 1]); } });
    else {
      const cnt = new Map();
      rs.forEach(({ a }) => { for (let i = 0, m = a.length; i < m; i += 2) { const j = (i + 2) % m, p = a[i] + "," + a[i + 1], q = a[j] + "," + a[j + 1]; if (p !== q) { const k = p < q ? p + "|" + q : q + "|" + p; cnt.set(k, (cnt.get(k) || 0) + 1); } } });
      cnt.forEach((v, k) => { if (v === 1) k.split(/[|,]/).forEach((t) => seg.push(+t)); });
    }
    n.seg = seg;
    // 안쪽인지는 화면에 칠해지는 규칙(감긴 수가 0이 아니면 안쪽)대로 따짐. 같은 땅이 두 번 겹쳐 그려진 곳(사천시·남해군)을 바깥으로 보면 기호 자리를 못 찾아 기호가 안 보였음.
    // 반대로 감긴 구멍(남아프리카 공화국 안의 레소토)은 감긴 수가 0이라 그대로 바깥
    const inside = (x, y) => {
      let w = 0;
      for (const r of rs) {
        if (x < r.x1 || x > r.x2 || y < r.y1 || y > r.y2) continue;
        const a = r.a; for (let i = 0, m = a.length, j = m - 2; i < m; j = i, i += 2) if ((a[i + 1] > y) !== (a[j + 1] > y) && x < ((a[j] - a[i]) * (y - a[i + 1])) / (a[j + 1] - a[i + 1]) + a[i]) w += a[i + 1] > a[j + 1] ? 1 : -1;
      }
      return w !== 0;
    };
    const dist = (x, y) => {
      let best = Infinity;
      for (let i = 0; i < seg.length; i += 4) {
        const ax = seg[i], ay = seg[i + 1], dx = seg[i + 2] - ax, dy = seg[i + 3] - ay, L = dx * dx + dy * dy;
        let t = L ? ((x - ax) * dx + (y - ay) * dy) / L : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
        const ex = ax + t * dx - x, ey = ay + t * dy - y, d = ex * ex + ey * ey; if (d < best) best = d;
      }
      return Math.sqrt(best);
    };
    // 찾는 곳: 대표 땅의 테두리 상자. 화면에 맞춘 범위를 벗어나는 긴 땅(러시아)은 범위 안쪽에서만 찾음(기호가 처음 화면에 보이게)
    let X1 = Infinity, Y1 = Infinity, X2 = -Infinity, Y2 = -Infinity;
    n.codes.forEach((c) => { const r = s.rep[c]; X1 = Math.min(X1, r.x1); Y1 = Math.min(Y1, r.y1); X2 = Math.max(X2, r.x2); Y2 = Math.max(Y2, r.y2); });
    const B = s.box, cx1 = Math.max(X1, B.x), cy1 = Math.max(Y1, B.y), cx2 = Math.min(X2, B.x + B.width), cy2 = Math.min(Y2, B.y + B.height);
    let cut = null; // 범위 밖으로 잘라 낸 쪽의 가장자리(기호가 화면 끝에 걸리지 않게 그 선과도 거리를 둠)
    if (cx1 < cx2 && cy1 < cy2) { cut = [cx1 > X1 ? cx1 : -Infinity, cy1 > Y1 ? cy1 : -Infinity, cx2 < X2 ? cx2 : Infinity, cy2 < Y2 ? cy2 : Infinity]; X1 = cx1; Y1 = cy1; X2 = cx2; Y2 = cy2; }
    let at = { x: n.x, y: n.y, r: 0 };
    const tryAt = (x, y) => {
      if (!inside(x, y)) return;
      let d = dist(x, y); if (cut) d = Math.min(d, x - cut[0], y - cut[1], cut[2] - x, cut[3] - y);
      if (d > at.r) at = { x, y, r: d };
    };
    const N = 12; let sx = (X2 - X1) / N, sy = (Y2 - Y1) / N;
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) tryAt(X1 + (i + 0.5) * sx, Y1 + (j + 0.5) * sy);
    for (let k = 0; k < 3; k++) { const { x, y } = at; sx /= 2.5; sy /= 2.5; for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) if (i || j) tryAt(x + i * sx, y + j * sy); }
    if (!at.r) at.r = Math.min(X2 - X1, Y2 - Y1) / 6; // 눈금에 하나도 안 걸릴 만큼 가는 땅: 이름표 자리에 작게
    return (n.at = at);
  }
  // 굵은 테두리로 쓸 길: 시군구·나라는 제 모양 그대로, 시도는 바깥 테두리 선분들
  function outline(s, n) {
    if (n.codes.length === 1) return unitBy[n.codes[0]].d;
    if (!n.out) { const g = spot(s, n) && n.seg, t = []; for (let i = 0; i < g.length; i += 4) t.push(`M${g[i]} ${g[i + 1]}L${g[i + 2]} ${g[i + 3]}`); n.out = t.join(""); }
    return n.out;
  }

  // ── 풀이: 되짚기(백트래킹)로 k색 칠 한 가지를 찾음. fix로 준 색(아이가 겹침 없이 칠한 곳)은 그대로 둠. 못 찾으면 null ──
  function solve(s, k, fix) {
    const keys = s.nodes.map((n) => n.key), col = new Map(fix || []); let steps = 0;
    const seen = (c) => { const u = new Set(); s.adj.get(c).forEach((x) => col.has(x) && u.add(col.get(x))); return u; };
    const pick = () => { let b = null, bs = -1; for (const c of keys) { if (col.has(c)) continue; const sc = seen(c).size * 100 + s.adj.get(c).size; if (sc > bs) { bs = sc; b = c; } } return b; }; // 이웃이 쓴 색이 많은 곳부터
    const go = () => {
      const c = pick(); if (c == null) return true; if (++steps > 20000) return false;
      const bad = seen(c); for (let i = 0; i < k; i++) { if (bad.has(i)) continue; col.set(c, i); if (go()) return true; }
      col.delete(c); return false;
    };
    return go() ? col : null;
  }

  // ── 한 장(문제) ──
  let st = null, L = null, mo = null, lastUpp = 0;
  const fb = (t, k) => { $("#feedback").textContent = t; $("#feedback").className = "feedback" + (k ? " " + k : ""); };
  const upp = () => vb.w / Math.max(1, svg.clientWidth);
  const stop = () => { if (mo) { mo.disconnect(); mo = null; } };
  // 기호 크기: 화면에서 16px, 그 곳에 들어가는 동그라미보다 크지 않게(작은 곳은 확대하면 보임)
  function place(n, m) {
    const a = spot(st.s, n), u = upp(), size = Math.min(16 * u, a.r * 1.5);
    m.setAttribute("transform", `translate(${a.x} ${a.y}) scale(${size / SYM})`); m.setAttribute("visibility", size < 3.5 * u ? "hidden" : "visible");
  }
  function resize() { // 확대·축소하면 기호 크기를 다시 맞춤. 기호를 그린 층이 지워졌으면(다른 게임·첫 화면) 지켜보기를 그만둠
    if (!L || !L.sym.isConnected) return stop();
    const u = upp(); if (u === lastUpp) return; lastUpp = u;
    st.sym.forEach((m, key) => place(st.s.by[key], m));
  }
  // 지도 준비(문제·결과에서 다시 보기가 함께 씀): 범위 밖 흐리게, 범위에 맞춰 확대, 테두리·기호 층
  function stage(s) {
    frame(s);
    const inS = new Set(s.nodes.flatMap((n) => n.codes));
    M.units.forEach((u) => !inS.has(u.c) && u.el.classList.add("off"));
    // 전체 보기 범위에 기호 자리(칠하려고 누를 자리)를 딸려 보냄 → 본체가 그 자리들이 지도 위 단추에 가려지지 않게 맞춤(휴대폰: 오른쪽 확대 단추 밑에 깔린 곳은 칠할 수 없었음)
    home = { ...s.box, pts: s.nodes.map((n) => spot(s, n)) }; fitHome();
    L = { hi: el("g", { class: "colr-hi" }), sym: el("g", { class: "colr-syms" }) }; gTags.append(L.hi, L.sym);
    stop(); lastUpp = 0; mo = new MutationObserver(resize); mo.observe(svg, { attributes: true, attributeFilter: ["viewBox"] });
  }
  // 한 곳을 i번 색으로 칠함(null이면 지움): 땅 색 + 가운데 기호
  function setCol(n, i) {
    n.codes.forEach((c) => { const e = unitBy[c].el; if (i == null) e.removeAttribute("style"); else e.style.fill = e.style.stroke = `var(--colr-${i})`; });
    let m = st.sym.get(n.key);
    if (i == null) { if (m) m.remove(); st.sym.delete(n.key); st.col.delete(n.key); return; }
    st.col.set(n.key, i);
    if (!m) { m = el("path", { class: "colr-sym" }); L.sym.append(m); st.sym.set(n.key, m); }
    m.setAttribute("d", COLS[i].d); place(n, m);
  }
  const sameNb = (key) => { const c = st.col.get(key); return c == null ? [] : [...st.s.adj.get(key)].filter((x) => st.col.get(x) === c); };
  // 이웃과 같은 색인 곳마다 굵은 테두리(바탕 선 + 먹선). 돌려주는 값: 그런 곳의 수
  function marks() {
    const bad = st.s.nodes.filter((n) => sameNb(n.key).length);
    L.hi.innerHTML = "";
    ["colr-hi-case", "colr-hi-line"].forEach((cls) => bad.forEach((n) => L.hi.append(el("path", { class: cls, d: outline(st.s, n) }))));
    return bad.length;
  }
  // 몇 곳 안 남았으면 남은 곳에 이름표(작은 나라·구를 못 찾아 헤매지 않게)
  function restTags(show) {
    st.rest.forEach((g) => g.remove()); st.rest = [];
    if (show) { st.rest = st.s.nodes.filter((n) => !st.col.has(n.key)).map((n) => nameTag(n, "")); setVB(); }
  }
  // 이름표는 기호 자리에 붙임. 범위의 왼쪽·오른쪽 끝에 있는 곳(카보베르데·모리셔스)은 글이 화면 밖으로 잘리지 않게 안쪽으로 뻗게 함.
  // 글 맞춤을 바꾼 뒤에는 setVB()를 한 번 불러 이름표끼리 겹치지 않게 다시 놓게 함
  function nameTag(n, kind, ms) {
    const a = spot(st.s, n), B = st.s.box, f = (a.x - B.x) / B.width, g = tag(n.name, a.x, a.y, kind, ms), t = g.firstChild;
    if (f < 0.2 || f > 0.8) t.setAttribute("text-anchor", f < 0.2 ? "start" : "end");
    // 이름표(점 위쪽)가 지도 위 단추 밑에 깔리면 점 아래쪽에 붙임(휴대폰: 오른쪽 위 글자·소리 단추 바로 아래에 놓이는 경상북도의 울릉군). 아래쪽도 가려지면 그대로 둠
    const r = t.getBoundingClientRect(), cov = mapCovers(), under = (dy) => cov.some((c) => r.left < c[2] && r.right > c[0] && r.top + dy < c[3] && r.bottom + dy > c[1]);
    const fs = +t.dataset.fs * uiZoom(), down = +t.dataset.off + fs + 4; // 아래로 옮기면 글이 내려가는 길이(px): 글 밑줄이 점 위 10px → 점 아래 18px
    if (under(0) && !under(down)) t.dataset.off = t.dataset.off0 = -fs - 4;
    return g;
  }
  // 이름표를 붙일 때: 3곳 이하로 남았거나, 남은 곳(12곳까지)이 모두 '작은 곳'일 때. 작은 곳 = 범위를 화면에 맞춘 처음 화면에서 한 변 8px인 네모보다 좁게 보이는 곳.
  // 휴대폰의 아프리카는 눈에 안 띄는 섬나라가 넷이라(코모로·상투메 프린시페·카보베르데·모리셔스) 3곳 규칙만으로는 어디가 남았는지 알 길이 없었음
  // 돌려주는 값: { show: 이름표를 붙일지, tiny: 남은 곳 가운데 작은 곳이 있는지(크게 보고 누르라고 알려 줌) }
  function restHint(left) {
    if (!left || left > 12) return { show: false, tiny: false };
    const B = st.s.box, u = 1.06 * Math.max(B.width / Math.max(1, svg.clientWidth), B.height / Math.max(1, svg.clientHeight)); // 처음 화면에서 1px이 지도에서 얼마인지
    const k = st.s.nodes.filter((n) => !st.col.has(n.key) && Math.sqrt(n.codes.reduce((t, c) => t + st.s.rep[c].ar, 0)) < 8 * u).length;
    return { show: left <= 3 || k === left, tiny: k > 0 };
  }
  const status = () => { $("#triesT").textContent = `${st.s.n}곳 중 ${st.col.size}곳 칠함` + (st.clash ? ` · 겹침 ${st.clash}번` : ""); };
  function pick(i) {
    st.sel = i;
    $("#ansOpts").querySelectorAll(".colr-btn").forEach((b) => b.setAttribute("aria-pressed", String(+b.dataset.i === i)));
  }
  function ask(q) {
    const { s, k } = q.colr;
    st = { q, s, k, sel: 0, col: new Map(), sym: new Map(), rest: [], warn: [], clash: 0, bad: 0 };
    stage(s);
    // 팔레트(문제 카드 안, 한 줄): 색 + 기호. 보기 칸은 여러 게임이 같이 쓰니 문제마다 다시 채우고 누름도 다시 검
    const ao = $("#ansOpts");
    $("#ansBox").hidden = false; $("#ansType").hidden = true; ao.hidden = false;
    ao.innerHTML = `<div class="colr-pal" role="group" aria-label="칠할 색 고르기">${COLS.slice(0, k).map((c, i) => `<button type="button" class="colr-btn colr-b${i}" data-i="${i}" aria-pressed="${i === 0}" aria-label="${c.n} ${c.s}" title="${c.n} ${c.s}"><svg viewBox="-8 -8 16 16" aria-hidden="true"><path d="${c.d}"/></svg></button>`).join("")}</div>`;
    ao.onclick = (e) => { const b = e.target.closest(".colr-btn"); if (b) pick(+b.dataset.i); };
    // 지도에 초점이 있을 때 숫자 키(1~4)로 색 고르기. 화살표·Enter는 본체가 맡음
    svg.onkeydown = (e) => { const i = "1234".indexOf(e.key); if (i >= 0 && i < st.k && G.on && !busy && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); pick(i); } };
    $("#pName").classList.add("mid");
    status();
  }
  function click(u) {
    const s = st.s, n = s.by[s.groupLv ? u.g : u.c]; if (!n) return;
    let note = null;
    if (st.col.get(n.key) === st.sel) { setCol(n, null); sfx.tap(); } // 같은 색으로 다시 누르면 지움
    else {
      setCol(n, st.sel);
      const same = sameNb(n.key).map((k) => s.by[k]);
      if (same.length) { // 이웃과 같은 색: 칠은 그대로 두고 알려 줌(스스로 고치게)
        st.clash++; sfx.no();
        const two = same.slice(0, 2);
        note = [`${josa(n.name, "과", "와")} ${josa(two.map((x) => x.name).join("·"), "이", "가")} 같은 색이에요. 이웃은 다른 색으로 칠해요.`, "no"];
        st.warn.forEach((g) => g.remove()); // 앞서 붙인 겹침 이름표가 아직 있으면 지우고 새로
        st.warn = [n, ...two].map((x) => nameTag(x, "bad", 1800)); setVB();
      } else sfx.tap();
    }
    const bad = marks(), left = s.n - st.col.size, was = st.bad, hint = restHint(left); st.bad = bad;
    restTags(hint.show && !note);
    status();
    if (!left && !bad) return win();
    if (note) return fb(...note);
    if (bad) return fb(left ? "굵은 테두리로 표시한 곳은 이웃과 같은 색이에요. 색을 바꿔 봐요." : "다 칠했지만 굵은 테두리로 표시한 곳이 이웃과 같은 색이에요. 색을 바꿔 봐요.", "no");
    if (was) return fb("좋아요! 이제 맞닿은 곳끼리 색이 달라요.", "ok");
    fb(hint.show ? `${left}곳 남았어요. 이름표가 붙은 곳을 칠해요.` + (hint.tiny ? " 작은 곳은 지도를 크게 보고 눌러요." : "") : "");
  }
  function win() {
    const pts = Math.max(50, 100 - 10 * st.clash);
    st.q.colr.last = new Map(st.col); sfx.ok();
    endRound({ pts, ok: true, tries: st.clash, badge: st.clash ? ["late", `△ 겹침 ${st.clash}번`] : null,
      msg: st.clash ? `다 칠했어요! 겹친 곳을 고쳐서 완성했어요. (+${pts}점)` : `한 번에 완성했어요! 맞닿은 곳이 모두 다른 색이에요. (+${pts}점)`, kind: "ok" });
  }
  // 모르겠어요: 가능한 칠 한 가지를 보여 줌(겹침 없이 칠해 둔 곳은 되도록 그대로)
  function skip() {
    const keep = [...st.col].filter(([key]) => !sameNb(key).length);
    const sol = solve(st.s, st.k, keep) || solve(st.s, st.k) || new Map(); // 표(NEED)에서 k색으로 되는 범위만 내므로 늘 풀이가 있음
    st.s.nodes.forEach((n) => setCol(n, sol.get(n.key)));
    marks(); restTags(false); status();
    st.q.colr.last = new Map(st.col); sfx.no();
    endRound({ pts: 0, ok: false, tries: st.clash, badge: ["miss", "✕ 풀이 봄" + (st.clash ? ` · 겹침 ${st.clash}번` : "")],
      msg: "칠하는 방법 한 가지를 보여 줬어요. 맞닿은 곳끼리 색이 다른지 살펴봐요.", kind: "no" });
  }
  // 결과에서 다시 보기: 그 장을 끝냈을 때의 칠(스스로 칠한 것 또는 보여 준 풀이)
  function review(q) {
    const { s, k, last } = q.colr;
    clearMap(); svg.classList.toggle("lv1", !!q.groupLv);
    st = { q, s, k, sel: 0, col: new Map(), sym: new Map(), rest: [], warn: [], clash: 0, bad: 0 };
    stage(s);
    if (last) last.forEach((c, key) => s.by[key] && setCol(s.by[key], c));
  }
  function pool() {
    const lv = lvNow(), k = lv === 3 ? 3 : 4;
    return mine(lv).map((s) => ({ title: s.name, sub: `${s.word} ${s.n}곳 · 색 ${k}개`, groupLv: s.groupLv, groups: [[]], label: s.name, key: "colr" + s.key,
      askText: "맞닿은 곳은 다른 색으로 칠해요.", colr: { s, k } }));
  }
  const STAGE = { 1: ["작은 지도", "8~17곳을 색 4개로"], 2: ["큰 지도", "18곳 이상인 지도를 색 4개로"], 3: ["색 3개로", "색 3개만 써서 칠하기"] };
  return {
    rounds: 3, free: true, fresh: true, wait: true, unitWord: "장", pool, ask, click, skip, review,
    lv: lvNow, setLv(v) { G.colrLv = v; },
    // 키보드 화살표가 건너뛸 자리(본체가 곳마다 물어봄): 기호 자리. 제 땅 안이고 처음 화면 안이라 Enter가 늘 그 곳을 칠함.
    // 이름표 자리로 건너뛰면 굽은 땅(베트남·노르웨이·소말리아·사천시)은 이웃 땅이나 바다를 누르게 되고, 먼 섬이 딸린 곳(옹진군)·큰 나라(러시아)는 그 자리가 화면 밖이라 못 골랐음
    kbAt(u) { const n = st && st.s.by[st.s.groupLv ? u.g : u.c]; return n ? spot(st.s, n) : null; },
    menu(box) {
      const lvs = [1, 2, 3].filter((l) => mine(l).length); if (!lvs.length) { box.innerHTML = ""; return; }
      if (!lvs.includes(lvNow())) G.colrLv = lvs[0];
      const names = mine().map((s) => s.name);
      box.innerHTML = `<div><p class="label">단계</p><div class="stages" id="colrStages">${lvs.map((l) => `<button class="stage" data-lv="${l}" aria-pressed="${l === lvNow()}"><span class="lv">${l}</span><b>${STAGE[l][0]}</b><span>${STAGE[l][1]}</span></button>`).join("")}</div>
        <p class="hint colr-hint">칠할 지도: ${names.map(esc).join(" · ")}${names.length > 3 ? " 가운데 3장" : ""}</p></div>`;
      $("#colrStages").onclick = (e) => { const b = e.target.closest("button"); if (b) { G.colrLv = +b.dataset.lv; paintMenu(); } };
    },
    // 판이 끝남(끝까지·그만하기): 지켜보기·키 처리·팔레트를 치움. 칠과 기호는 본체가 지도를 비울 때(clearMap) 함께 지워짐. 결과 화면은 지도 전체로
    cleanup() {
      stop(); svg.onkeydown = null;
      const ao = $("#ansOpts"); ao.onclick = null; ao.innerHTML = "";
      if (M) home = { x: 0, y: 0, width: M.w, height: M.h };
    },
    // 결과 아래 한 줄: 장마다 범위 이름과 겹친 횟수
    note: (log) => log.map((l) => `${l.q.label} 겹침 ${l.tries}번${l.ok ? "" : "(풀이 봄)"}`).join(" · "),
    scopes, mine, solve, frame, spot, // 시험용
    legend: '<span><i class="k-colr-hi"></i>굵은 테두리: 이웃과 같은 색</span>',
    how: "색을 고르고 지도에서 곳을 누르면 그 색으로 칠해져요. 맞닿은 이웃끼리는 다른 색이어야 해요. 같은 색을 고른 채 다시 누르면 지워져요. 이웃과 같은 색이 되면 굵은 테두리로 알려 주니 색을 바꿔 봐요. 바다로 떨어진 섬이나 한 점에서만 만나는 곳은 이웃이 아니라서 같은 색이어도 돼요. 한 판에 지도를 석 장까지 칠해요. 키보드로는 Tab 키로 지도를 고른 다음, 숫자 키로 색을 고르고 화살표로 옮겨 Enter로 칠해요.",
  };
})();
