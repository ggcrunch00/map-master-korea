// 자연 지형 찾기(spot) — 산·산맥·강·평야·바다·섬(우리나라), 대양·산맥·강·사막·호수·해협(세계)을 지도에서 짚기
// 자료: data/spots.js(window.SPOTS). 모양은 점 하나(pt) · 선(line, 산맥·강) · 대표점 여러 개(pts, 바다·사막 등) 중 하나, r은 허용 반지름(km)
// 채점: 누른 곳과 지형(점·선) 사이 거리에서 r을 뺀 값으로. 우리나라 0km 100점 → 60km 0점, 세계 0km 100점 → 1,500km 0점
// 위경도 → 화면: 세계는 밀러 도법(latlon.project), 우리나라는 TM(GRS80, 원점 38°N 127.5°E) 계산 뒤 지도 파일의 경위선 교점에 맞춰 화면 좌표로 바꿈
(window.ENGINES = window.ENGINES || {}).spot = (() => {
  // ── TM(가로 메르카토르) 앞으로 계산(Snyder 1987) ──
  const A = 6378137, F = 1 / 298.257222101, E2 = F * (2 - F), EP2 = E2 / (1 - E2), K0 = 0.9996, LAT0 = 38, LON0 = 127.5, D = Math.PI / 180;
  const mer = (p) => A * ((1 - E2 / 4 - (3 * E2 ** 2) / 64 - (5 * E2 ** 3) / 256) * p - ((3 * E2) / 8 + (3 * E2 ** 2) / 32 + (45 * E2 ** 3) / 1024) * Math.sin(2 * p)
    + ((15 * E2 ** 2) / 256 + (45 * E2 ** 3) / 1024) * Math.sin(4 * p) - ((35 * E2 ** 3) / 3072) * Math.sin(6 * p));
  function tm(lat, lon) {
    const p = lat * D, N = A / Math.sqrt(1 - E2 * Math.sin(p) ** 2), T = Math.tan(p) ** 2, C = EP2 * Math.cos(p) ** 2, a = (lon - LON0) * D * Math.cos(p);
    const x = K0 * N * (a + ((1 - T + C) * a ** 3) / 6 + ((5 - 18 * T + T * T + 72 * C - 58 * EP2) * a ** 5) / 120);
    const y = K0 * (mer(p) - mer(LAT0 * D) + N * Math.tan(p) * (a * a / 2 + ((5 - T + 9 * C + 4 * C * C) * a ** 4) / 24 + ((61 - 58 * T + T * T + 600 * C - 330 * EP2) * a ** 6) / 720));
    return [x, y];
  }
  // 지도 파일의 경위선 교점(정수 위경도)으로 화면 = a·x + b, c·y + d 를 맞춤(최소 제곱)
  let fit = null;
  function fitKorea() {
    const P = [];
    for (let lat = 33; lat <= 39; lat++) for (let lon = 124; lon <= 132; lon++) { const s = window.ENGINES.latlon.project(lat, lon); if (s) P.push([tm(lat, lon), s]); }
    const line = (xs, ys) => { const n = xs.length, mx = xs.reduce((a, b) => a + b) / n, my = ys.reduce((a, b) => a + b) / n; let sxy = 0, sxx = 0; xs.forEach((x, i) => { sxy += (x - mx) * (ys[i] - my); sxx += (x - mx) ** 2; }); const k = sxy / sxx; return [k, my - k * mx]; };
    const [a, b] = line(P.map((p) => p[0][0]), P.map((p) => p[1][0])), [c, d] = line(P.map((p) => p[0][1]), P.map((p) => p[1][1]));
    fit = { a, b, c, d, n: P.length, err: Math.max(...P.map(([t, s]) => Math.hypot(a * t[0] + b - s[0], c * t[1] + d - s[1]))) };
    return fit;
  }
  function project(lat, lon) {
    if (M.geo.proj === "mill") return window.ENGINES.latlon.project(lat, lon);
    if (!fit || fit.id !== M.id) { fitKorea(); fit.id = M.id; }
    const [x, y] = tm(lat, lon); return [fit.a * x + fit.b, fit.c * y + fit.d];
  }
  // 화면 1단위가 몇 km인지(세계는 위도에 따라 달라짐)
  const kmPer = (lat) => (M.geo.proj === "mill" ? Math.cos(lat * D) / (M.geo.K * 1000) : M.geo.km);
  const items = () => ((window.SPOTS || {})[M && M.id === "world" ? "world" : "korea"] || []);
  const cat = () => G.spotCat || "전체";
  // 지형을 화면 점들로(선은 이은 점, pts는 따로따로)
  const shape = (s) => (s.line || s.pts || [s.pt]).map(([la, lo]) => ({ p: project(la, lo), lat: la }));
  // 누른 점에서 지형까지 거리(km). 세계는 좌우가 이어지므로 한 바퀴 옮긴 것도 봄
  function distKm(s, x, y) {
    const pts = shape(s), W = M.id === "world" ? M.w : 0;
    // 세계는 지도 위 거리가 위도마다 달라서, 가장 가까운 지형 점을 찾은 뒤 그 점까지 대권 거리(km)로 잼
    const real = (cx, q, lat) => (W ? window.ENGINES.hot.km({ x: cx, y }, { x: q[0], y: q[1] }) : Math.hypot(cx - q[0], y - q[1]) * kmPer(lat));
    let best = Infinity;
    for (const sh of W ? [-W, 0, W] : [0]) {
      const cx = x + sh;
      if (s.line) for (let i = 0; i < pts.length - 1; i++) {
        const [a, b] = [pts[i].p, pts[i + 1].p], dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy || 1;
        const t = Math.max(0, Math.min(1, ((cx - a[0]) * dx + (y - a[1]) * dy) / L)), q = [a[0] + t * dx, a[1] + t * dy], lat = pts[i].lat + t * (pts[i + 1].lat - pts[i].lat);
        best = Math.min(best, real(cx, q, lat));
      }
      else for (const { p, lat } of pts) best = Math.min(best, real(cx, p, lat));
    }
    return best;
  }
  // 바다 지형(점이 모두 바다 위: 동해·대양·지중해·해협 등)인지. 바다는 정답 원을 땅 아래에 그려 바다만 물들게 하고, 땅을 누르면 점수를 50점까지만
  // coast: 갯벌·습지처럼 땅과 바다에 걸친 곳은 땅을 눌러도 감점하지 않아요
  const isSea = (s) => (s._sea != null ? s._sea : (s._sea = !s.coast && shape(s).every(({ p }) => !unitAtPoint(p[0], p[1]))));
  // 정답 그리기: 점은 r 크기 원, 선은 굵은 띠, pts는 원 여러 개
  function draw(s, kind = "ok") {
    const pts = shape(s), g = el("g", { class: "spot-ans " + kind }), area = isSea(s) ? el("g", { class: "spot-ans " + kind }) : g;
    if (s.line) g.append(el("path", { d: "M" + pts.map(({ p }) => p.map((v) => v.toFixed(1)).join(" ")).join("L"), class: "spot-line" }));
    else pts.forEach(({ p, lat }) => area.append(el("circle", { cx: p[0], cy: p[1], r: Math.max(s.r / kmPer(lat), 0.5), class: "spot-area" })));
    pts.forEach(({ p }) => g.append(el("circle", { cx: p[0], cy: p[1], class: "pin ok", "data-r": 4 })));
    if (area !== g) gUnder.append(area);
    gTags.append(g);
    const mid = pts[Math.floor(pts.length / 2)].p; tag(s.n, mid[0], mid[1], "ok");
    return pts;
  }
  function frame(pts, pad) {
    const xs = pts.map(({ p }) => p[0]), ys = pts.map(({ p }) => p[1]);
    const w = Math.max(...xs) - Math.min(...xs), h = Math.max(...ys) - Math.min(...ys), m = M.id === "world" ? 60 : 40;
    fitBox({ x: Math.min(...xs) - m, y: Math.min(...ys) - m, width: w + 2 * m, height: h + 2 * m }, pad);
  }
  let shown = [];
  return {
    rounds: 10, free: true, fresh: true, wait: true, unitWord: "곳", skipText: "정답 보기",
    ready: () => ["korea", "world"].some((k) => ((window.SPOTS || {})[k] || []).length > 0),
    scope: () => cat() + (G.spotPlain ? ".plain" : ""),
    project, tm, dist: distKm, fitInfo: () => fit,
    // 지형 지도(높낮이 그림)를 깔고, 강줄기는 이름 없이 파란 선으로 보여 줌(어느 강인지는 학생이 가려냄). '백지도'를 고르면 끔
    relief: () => !G.spotPlain,
    reliefExtra(g) {
      items().filter((s) => s.line && s.cat.includes("강")).forEach((s) => g.append(el("path", { d: "M" + shape(s).map(({ p }) => p.map((v) => v.toFixed(1)).join(" ")).join("L"), class: "relief-river" })));
    },
    menu(box) {
      const L = items(), cats = ["전체", ...new Set(L.map((s) => s.cat))];
      if (!cats.includes(cat())) G.spotCat = "전체";
      box.innerHTML = `<div><p class="label">무엇을 찾을까요?</p><div class="chips" id="spotCats">${cats.map((c) => `<button class="chip" data-c="${c}" aria-pressed="${c === cat()}">${c} <small>${c === "전체" ? L.length : L.filter((s) => s.cat === c).length}</small></button>`).join("")}</div>
        <p class="hint">${M.id === "world" ? "바다(대양)나 사막처럼 넓은 곳은 그 안 어디를 눌러도 돼요." : "산맥·강은 줄기 어디를 눌러도 되고, 바다·평야는 그 안 어디를 눌러도 돼요."}</p></div>
        <div><p class="label">지도 모양</p><div class="chips seg" id="spotMap"><button class="chip" data-v="0" aria-pressed="${!G.spotPlain}">지형 지도</button><button class="chip" data-v="1" aria-pressed="${!!G.spotPlain}">백지도(어려움)</button></div></div>`;
      $("#spotCats").onclick = (e) => { const b = e.target.closest("button"); if (b) { G.spotCat = b.dataset.c; paintMenu(); } };
      $("#spotMap").onclick = (e) => { const b = e.target.closest("button"); if (b) { G.spotPlain = b.dataset.v === "1"; paintMenu(); } };
    },
    pool() {
      return items().filter((s) => cat() === "전체" || s.cat === cat())
        .map((s) => ({ title: s.n, sub: s.cat, groupLv: false, groups: [[]], label: s.n, ex: s.ex, key: "sp" + s.id, spot: s }));
    },
    ask(q) {
      shown = [];
      const s = q.spot, what = s.line ? (s.cat.includes("강") ? "강줄기" : "줄기") : s.pts ? "넓은 곳 안" : "그 자리";
      $("#pName").classList.toggle("mid", s.n.length > 7);
      $("#pAsk").textContent = `${josa(s.n, "이", "가")} 있는 곳을 지도에서 눌러요. ${what} 어디든 가까이 누를수록 점수가 높아요.`;
      $("#triesT").textContent = "한 번에 한 곳만 눌러요";
      fitHome();
    },
    clickAny(p) {
      const q = cur(), s = q.spot, d = Math.max(0, distKm(s, p.x, p.y) - s.r);
      const far = M.id === "world" ? 1500 : 60, land = isSea(s) && !!unitAtPoint(p.x, p.y);
      const pts = Math.min(land ? 50 : 100, Math.round(Math.max(0, Math.min(100, (100 * (far - d)) / far))));
      gTags.append(el("circle", { cx: p.x, cy: p.y, class: "pin bad", "data-r": 5 })); tag("누른 곳", p.x, p.y, pts >= 60 ? "mid" : "bad");
      const sp = draw(s); frame([...sp, { p: [p.x, p.y] }], 0.15);
      pts >= 60 ? sfx.ok() : sfx.no();
      endRound({ pts, ok: pts >= 60, tries: pts >= 90 ? 0 : 1, badge: pts >= 90 ? null : land && d < 1 ? ["late", "△ 땅을 누름"] : pts >= 60 ? ["late", `△ ${Math.round(d)}km`] : ["miss", `✕ ${Math.round(d)}km`],
        msg: land && d < 1 ? `가까워요! 그런데 땅을 눌렀어요. ${josa(s.n, "은", "는")} 바다라서 바다 위를 눌러야 해요. (+${pts}점)` : d < 1 ? `딱 맞았어요! (+${pts}점)` : `${s.n}까지 ${Math.round(d).toLocaleString("ko-KR")}km 떨어졌어요.${land ? " 바다는 바다 위를 눌러요." : ""} (+${pts}점)`, kind: pts >= 60 ? "ok" : "no" });
    },
    skip() { const s = cur().spot; frame(draw(s), 0.3); sfx.no(); endRound({ pts: 0, ok: false, tries: 9, badge: ["miss", "✕ 정답 보기"], msg: `초록으로 칠한 곳이 ${josa(s.n, "이에요", "예요")}.`, kind: "no" }); },
    review(q) { clearMap(); frame(draw(q.spot), 0.3); },
    legend: '<span><i class="k-ok"></i>○ 정답 자리</span><span><i class="k-miss"></i>✕ 누른 곳</span>',
    how: "산·강·바다 같은 자연 지형의 이름을 보고 지도에서 그 자리를 눌러요. 산맥과 강은 줄기 어디를, 바다·사막처럼 넓은 곳은 그 안 어디를 눌러도 돼요. 가까이 누를수록 점수가 높아요. 한 판에 열 곳이에요.",
  };
})();
