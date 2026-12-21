// 수도 콕 짚기 — 칠한 나라(주황)에서 수도가 있는 자리를 지도에 콕 짚는 놀이(한 판 8문제, 세계 지도만)
// 문제: 수도 자료(window.CAPITALS)가 있고(skip 인 나라는 뺌) 넓이(u.km2)가 50,000㎢ 이상인 나라. 큰 제목은 수도 이름, 작은 글은 나라 이름
//   수도의 위도·경도는 위도·경도 찾기(js/latlon.js)의 project 로 지도 좌표로 바꿈. 나라가 화면에 넉넉히 들어오게 맞춤
//   날짜 변경선에 걸친 나라(boxOf 너비가 지도 너비의 60% 넘음)는 지도 맞춤이 이상해져서 뺌
//   수도 점이 그 나라 땅 안(또는 지도에서 3칸 이내)에 안 떨어지는 나라도 뺌(자료나 지도 가공 때문에 어긋난 경우)
// 누르기: 지도의 한 점을 한 번 누름(바다·다른 나라를 눌러도 그 점으로 채점). 본체의 clickAny 훅을 씀
// 점수: 누른 점과 수도 사이 대권 거리 d(km). 허용 거리 T = max(100, 0.25 × √나라 넓이(㎢))
//   d ≤ T 100점, ≤ 2T 70점, ≤ 4T 40점, 그보다 멀면 0점. 모르겠어요는 0점
// 답한 뒤: 수도 자리에 초록 점과 이름표, 누른 자리에 점, 둘 사이 점선, 결과 글에 떨어진 거리
// 범위: 세계 2단계 대륙 하나 안·3단계 전 세계
(window.ENGINES = window.ENGINES || {}).cappin = (() => {
  const N = 8, MIN_KM2 = 50000, WIDE = 0.6, NEAR = 3; // NEAR: 수도 점이 땅 바깥이어도 이 거리(지도 좌표) 안이면 받음
  const lvNow = () => ([2, 3].includes(G.lv) ? G.lv : 3);
  const tolOf = (km2) => Math.max(100, 0.25 * Math.sqrt(km2));
  const grade = (d, T) => (d <= T ? 100 : d <= 2 * T ? 70 : d <= 4 * T ? 40 : 0);
  const kmOf = (a, b) => window.ENGINES.hot.km({ x: a[0], y: a[1] }, { x: b[0], y: b[1] });
  const fmt = (d) => (d < 100 ? Math.round(d) : Math.round(d / 10) * 10).toLocaleString("ko-KR");

  // 땅 안이거나 가까이인지(둘레 여덟 방향 NEAR 칸 안에 땅이 있으면 받음)
  function onLand(u, p) {
    const hit = (x, y) => u.el.isPointInFill(new DOMPoint(x, y));
    if (hit(p[0], p[1])) return true;
    for (let k = 0; k < 8; k++) { const a = (k * Math.PI) / 4; if (hit(p[0] + NEAR * Math.cos(a), p[1] + NEAR * Math.sin(a))) return true; }
    return false;
  }
  // 문제로 낼 수 있는 나라들(지도마다 한 번 셈). 못 내는 나라와 까닭은 시험이 읽음
  const cache = new WeakMap();
  function scan() {
    if (!M || M.id !== "world") return { ok: [], out: [] };
    if (cache.has(M)) return cache.get(M);
    const caps = window.CAPITALS || {}, L = window.ENGINES.latlon, ok = [], out = [];
    for (const u of M.units) {
      if (!isQuiz(u)) continue;
      const c = caps[u.c]; if (!c || c.skip || !(u.km2 >= MIN_KM2)) continue;
      const p = L.project(c.lat, c.lon), b = boxOf([u.el]);
      if (!p) { out.push([u.n, "좌표 없음"]); continue; }
      if (b.width > M.w * WIDE) { out.push([u.n, "날짜 변경선에 걸침"]); continue; }
      if (!onLand(u, p)) { out.push([u.n, "수도 점이 땅 밖"]); continue; }
      ok.push({ u, cap: c.cap, p, box: b, T: tolOf(u.km2) });
    }
    const r = { ok, out }; cache.set(M, r); return r;
  }
  function pool() {
    if (!M || M.id !== "world") return [];
    const lv = lvNow(), g = lv === 2 ? curGrp() : null;
    return shuffle(scan().ok.filter((e) => !g || e.u.g === g)).slice(0, N * 2).map((e) => ({
      title: e.cap, sub: e.u.n, groupLv: false, groups: [[e.u.c]], answers: [e.cap], label: `${e.cap} (${e.u.n})`, key: "cap" + e.u.c,
      askText: "수도가 있는 자리를 나라 안에서 콕 짚어요.", cappin: e }));
  }

  let st = null;
  // 나라가 화면에 넉넉히 들어오게(둘레 여백 포함). 아주 작은 나라는 너무 크게 확대하지 않게 최소 너비를 둠
  function frame(e) {
    const b = e.box, w = Math.max(b.width * 1.5, 36), h = Math.max(b.height * 1.5, 24), cx = b.x + b.width / 2, cy = b.y + b.height / 2;
    home = { x: cx - w / 2, y: cy - h / 2, width: w, height: h }; fitHome();
  }
  function ask(q) {
    const e = q.cappin; st = { q, e, lock: false };
    $("#ansBox").hidden = true;
    elsOf([e.u.c]).forEach((x) => x.classList.add("here"));
    $("#pName").classList.toggle("mid", e.cap.length > 9);
    $("#triesT").textContent = "한 번에 한 곳만 눌러요";
    frame(e);
  }
  // 수도 자리(초록 점·이름표)와 누른 자리(점)·점선을 그리고, 둘이 다 보이게 맞춤
  function mark(e, p) {
    const t = e.p;
    gTags.append(el("circle", { cx: t[0], cy: t[1], class: "pin ok", "data-r": 6 })); tag(e.cap, t[0], t[1], "ok");
    let box = { x: e.box.x, y: e.box.y, width: e.box.width, height: e.box.height };
    if (p) {
      gTags.prepend(el("path", { d: `M${p[0]} ${p[1]}L${t[0]} ${t[1]}`, class: "ll-line" }));
      gTags.append(el("circle", { cx: p[0], cy: p[1], class: "pin bad", "data-r": 5 })); tag("누른 곳", p[0], p[1], "bad");
      const x1 = Math.min(box.x, p[0]), y1 = Math.min(box.y, p[1]), x2 = Math.max(box.x + box.width, p[0]), y2 = Math.max(box.y + box.height, p[1]);
      box = { x: x1, y: y1, width: x2 - x1, height: y2 - y1 };
    }
    if (box.width >= M.w * 0.9) fitHome(); else fitBox(box, 0.25);
    setVB();
  }
  function clickAny(pt) {
    if (!st || !G.on || busy || st.lock) return;
    st.lock = true;
    const e = st.e; let x = pt.x; // 날짜 변경선 쪽: 수도에 더 가까운 복사본의 자리로 그림
    if (x - e.p[0] > M.w / 2) x -= M.w; else if (e.p[0] - x > M.w / 2) x += M.w;
    const p = [x, pt.y], d = kmOf([pt.x, pt.y], e.p), pts = grade(d, e.T), ok = pts === 100;
    mark(e, p);
    if (pts >= 70) sfx.ok(); else sfx.no();
    endRound({ pts, ok, tries: ok ? 0 : 1, badge: ok ? null : pts >= 40 ? ["mid", `△ ${fmt(d)}km`] : pts > 0 ? ["mid", `△ ${fmt(d)}km`] : ["miss", `✕ ${fmt(d)}km`], kind: pts >= 70 ? "ok" : "no",
      msg: `수도 ${e.cap}에서 약 ${fmt(d)} km 떨어진 곳을 짚었어요. (+${pts}점)` });
  }
  function skip() {
    if (!st || st.lock) return;
    st.lock = true; const e = st.e; mark(e, null); sfx.no();
    endRound({ pts: 0, ok: false, tries: 1, badge: ["miss", "✕ 놓침"], kind: "no", msg: `초록 점이 수도 ${e.cap}의 자리예요.` });
  }
  function review(q) {
    clearMap(); const e = q.cappin; elsOf([e.u.c]).forEach((x) => x.classList.add("here"));
    gTags.append(el("circle", { cx: e.p[0], cy: e.p[1], class: "pin ok", "data-r": 6 })); tag(e.cap, e.p[0], e.p[1], "ok"); frame(e); setVB();
  }
  return {
    rounds: N, free: true, fresh: true, wait: true,
    pool, ask, clickAny, skip, review,
    lvs: () => [2, 3],
    groupOk: (g) => scan().ok.filter((e) => e.u.g === g.c).length >= 4,
    cleanup() { st = null; if (M) home = { x: 0, y: 0, width: M.w, height: M.h }; },
    legend: '<span><i class="k-here"></i>칠한 나라</span><span><i class="k-ok"></i>○ 수도 자리</span><span><i class="k-miss"></i>✕ 누른 곳</span>',
    how: "지도에 주황색으로 칠한 나라가 있고, 위에 그 나라의 수도 이름이 나와요. 수도가 있는 자리를 나라 안에서 한 번 콕 눌러요. 바다나 다른 나라를 눌러도 그 자리로 채점해요. 수도에 가까울수록 점수가 높아요. 큰 나라는 조금 멀어도 괜찮아요. 한 판에 여덟 문제예요.",
    scan, tolOf, grade, get st() { return st; }, // 시험용
  };
})();
