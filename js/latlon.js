// 위도·경도 찾기 — 위도·경도를 보고 지도에서 그 자리를 콕 짚기. 이 게임에서만 경위선을 그림(기본 지도에는 안 그림)
// 우리나라: 1°마다 선(지도 파일의 grat), 정수 위경도가 만나는 땅 위 점. 세계: 10°마다 선(밀러 도법 계산), 10° 단위 교점
// 점수: 누른 곳과 정답 사이 거리로(우리나라 10km 안 100점 → 120km 0점, 세계 150km 안 100점 → 2,500km 0점)
(window.ENGINES = window.ENGINES || {}).latlon = (() => {
  const R = 6371;
  // 경위도 → 화면 좌표
  function project(lat, lon) {
    const g = M.geo;
    if (g.proj === "mill") {
      const dl = (((lon - g.lon0) % 360) + 540) % 360 - 180, r = Math.PI / 180;
      const xm = g.R * dl * r, ym = g.R * 1.25 * Math.log(Math.tan(Math.PI / 4 + 0.4 * lat * r));
      return [(xm - g.minx) * g.K, (g.maxy - ym) * g.K];
    }
    return crossing(lat, lon); // 우리나라(TM): 경위선 두 줄이 만나는 점
  }
  const lineOf = (t) => (M.grat.labels.find((l) => l.t === t) || {}).p;
  function crossing(lat, lon) {
    const a = lineOf(`${lat}°N`), b = lineOf(`${lon}°E`); if (!a || !b) return null;
    for (let i = 0; i < a.length - 1; i++) for (let j = 0; j < b.length - 1; j++) {
      const [p, q] = [a[i], a[i + 1]], [r, s] = [b[j], b[j + 1]];
      const d = (q[0] - p[0]) * (s[1] - r[1]) - (q[1] - p[1]) * (s[0] - r[0]); if (!d) continue;
      const t = ((r[0] - p[0]) * (s[1] - r[1]) - (r[1] - p[1]) * (s[0] - r[0])) / d, u = ((r[0] - p[0]) * (q[1] - p[1]) - (r[1] - p[1]) * (q[0] - p[0])) / d;
      if (t >= 0 && t <= 1 && u >= 0 && u <= 1) return [p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])];
    }
    return null;
  }
  // 두 화면 점 사이 실제 거리(km)
  function km(a, b) {
    if (M.geo.proj === "tm") return Math.hypot(a[0] - b[0], a[1] - b[1]) * M.geo.km;
    const H = window.ENGINES.hot.km; return H({ x: a[0], y: a[1] }, { x: b[0], y: b[1] });
  }
  const latT = (v) => (v === 0 ? "적도(0°)" : `${v > 0 ? "북위" : "남위"} ${Math.abs(v)}°`);
  const lonT = (v) => (v === 0 || Math.abs(v) === 180 ? `${Math.abs(v)}°` : `${v > 0 ? "동경" : "서경"} ${Math.abs(v)}°`);
  // 경위선 그리기(세계: 10°마다, 30°마다 굵게)
  function drawGrid() {
    const old = gMain.querySelector(".grid"); if (old) old.remove();
    const g = el("g", { class: "grid" }); gMain.insertBefore(g, gTags);
    const lab = (t, x, y, anchor) => { const e = el("text", { x, y, "text-anchor": anchor, class: "glab", "data-fs": 12, "data-ay": y, "data-off": 0 }); e.textContent = t; g.append(e); };
    if (M.geo.proj === "tm") {
      g.append(el("path", { d: M.grat.d, class: "gline g30" })); // 우리나라는 1°마다라 선이 적어서 굵게
      M.grat.labels.forEach((l) => { const p = l.p.find((q) => q[0] > 5 && q[0] < M.w - 5 && q[1] > 5 && q[1] < M.h - 5); if (p) lab(l.t.replace("°N", "°N").replace("°E", "°E"), p[0], p[1], "start"); });
      return;
    }
    let d = "", d30 = "";
    const narrow = svg.clientWidth < 600; // 휴대폰: 눈금 숫자를 줄여 겹치지 않게(선은 그대로 10°마다)
    for (let lat = -50; lat <= 80; lat += 10) { const pts = []; for (let lon = -180; lon <= 180; lon += 5) pts.push(project(lat, lon)); pts.sort((a, b) => a[0] - b[0]); const s = "M" + pts.map((p) => p.map((v) => v.toFixed(1)).join(" ")).join("L"); lat % 30 ? (d += s) : (d30 += s); if (!narrow || lat % 30 === 0) lab(latT(lat), 4, pts[0][1] - 2, "start"); }
    for (let lon = -180; lon < 180; lon += 10) { const a = project(-56, lon), b = project(82, lon); const s = `M${a[0].toFixed(1)} ${a[1].toFixed(1)}L${b[0].toFixed(1)} ${b[1].toFixed(1)}`; lon % 30 ? (d += s) : (d30 += s); if (lon % (narrow ? 60 : 30) === 0) lab(lonT(lon), b[0] + 2, b[1] + 12, "start"); }
    g.append(el("path", { d, class: "gline" }), el("path", { d: d30, class: "gline g30" }));
  }
  // 문제: 땅 위에 있는 교점만
  function pool() {
    const out = [];
    const tm = M.geo.proj === "tm";
    for (let lat = tm ? 33 : -50; lat <= (tm ? 38 : 70); lat += tm ? 1 : 10) for (let lon = tm ? 124 : -170; lon <= (tm ? 131 : 180); lon += tm ? 1 : 10) {
      const p = project(lat, lon); if (!p) continue;
      const u = unitAtPoint(p[0], p[1]); if (!u) continue;
      out.push({ title: `${latT(lat)}, ${lonT(lon)}`, sub: "위도·경도", groupLv: false, groups: [[u.c]], label: `${latT(lat)}, ${lonT(lon)}`, key: `ll${lat},${lon}`, ll: { lat, lon, p, u } });
    }
    return shuffle(out);
  }
  let st = null;
  function ask(q) {
    if (!gMain.querySelector(".grid")) drawGrid();
    st = {};
    $("#pName").classList.add("mid");
    $("#pAsk").textContent = "이 위도·경도가 만나는 자리를 지도에서 눌러요. 바다를 눌러도 돼요.";
    $("#triesT").textContent = "한 번에 한 곳만 눌러요";
    fitHome();
  }
  function clickAny(p) {
    const q = cur(), t = q.ll.p, d = km([p.x, p.y], t);
    const [near, far] = M.geo.proj === "tm" ? [10, 120] : [150, 2500];
    const pts = Math.round(Math.max(0, Math.min(100, (100 * (far - d)) / (far - near))));
    gTags.append(el("path", { d: `M${p.x} ${p.y}L${t[0]} ${t[1]}`, class: "ll-line" }));
    gTags.append(el("circle", { cx: p.x, cy: p.y, class: "pin bad", "data-r": 5 }), el("circle", { cx: t[0], cy: t[1], class: "pin ok", "data-r": 6 }));
    tag("누른 곳", p.x, p.y, "bad"); tag(`${q.ll.u.n} 근처`, t[0], t[1], "ok");
    setVB();
    const word = d < 1 ? "딱 맞았어요!" : `정답과 ${d < 10 ? d.toFixed(1) : Math.round(d).toLocaleString("ko-KR")}km 떨어졌어요.`;
    pts >= 60 ? sfx.ok() : sfx.no();
    endRound({ pts, ok: pts >= 60, tries: pts >= 90 ? 0 : 1, badge: pts >= 90 ? null : pts >= 60 ? ["late", `△ ${Math.round(d)}km`] : ["miss", `✕ ${Math.round(d)}km`],
      msg: `${word} (+${pts}점)`, kind: pts >= 60 ? "ok" : "no" });
  }
  function skip() { const q = cur(), t = q.ll.p; gTags.append(el("circle", { cx: t[0], cy: t[1], class: "pin ok", "data-r": 6 })); tag(`${q.ll.u.n} 근처`, t[0], t[1], "ok"); setVB(); sfx.no(); endRound({ pts: 0, ok: false, tries: 9, badge: ["miss", "✕ 정답 보기"], msg: "초록 점이 그 자리예요.", kind: "no" }); }
  function review(q) { clearMap(); const t = q.ll.p; gTags.append(el("circle", { cx: t[0], cy: t[1], class: "pin ok", "data-r": 6 })); tag(q.label, t[0], t[1], "ok"); fitBox({ x: t[0] - 40, y: t[1] - 30, width: 80, height: 60 }, 0.5); }
  return { rounds: 8, free: true, fresh: true, wait: true, pool, ask, clickAny, skip, review, skipText: "정답 보기", unitWord: "곳",
    legend: '<span><i class="k-ok"></i>○ 정답 자리</span><span><i class="k-miss"></i>✕ 누른 곳</span>', project, km, drawGrid,
    how: "위도와 경도를 보고, 두 선이 만나는 자리를 지도에서 눌러요. 가로선이 위도(북위·남위), 세로선이 경도(동경·서경)예요. 가까이 누를수록 점수가 높아요. 한 판에 여덟 곳이에요." };
})();
