// 비교 놀이 두 가지
//   bigger(어느 쪽이 더 넓을까): 두 곳 중 넓이(또는 인구)가 더 큰 쪽 고르기. 차이가 1.2배보다 작은 짝은 내지 않음
//     세계 넓이: 지도 경계로 계산한 값(data/world.js의 km2). 세계 인구: data/wpop.js(세계은행). 우리나라 넓이·인구: data/stats.js(공식 통계, 출처는 그 파일)
//   dist(거리 어림하기): 두 곳 사이 직선거리를 보기 4개 중에서 고르기. 우리나라는 시군구 가운데끼리, 세계는 수도끼리(없으면 나라 가운데)
(() => {
  const E = (window.ENGINES = window.ENGINES || {});
  const S = () => window.KSTATS || {};
  // 세계 인구(세계은행, data/wpop.js). 없으면 null
  const wpop = (c) => ((window.WPOP || {}).v || {})[c]?.[0] || null;
  const WP_NOTE = window.WPOP ? `${WPOP.src} ${WPOP.year}년 자료` : "";
  window.wpop = wpop; window.WP_NOTE = WP_NOTE;
  const fmtArea = (v) => (v >= 10000 ? `약 ${(v / 10000).toFixed(v >= 1e6 ? 0 : 1)}만 ㎢` : `약 ${Math.round(v).toLocaleString("ko-KR")}㎢`);
  const fmtPop = (v) => (v >= 1e8 ? `약 ${(v / 1e8).toFixed(v >= 1e9 ? 1 : 2).replace(/\.?0+$/, "")}억 명` : v >= 10000 ? `약 ${(v / 10000).toFixed(v >= 1e6 ? 0 : 1)}만 명` : `약 ${Math.round(v).toLocaleString("ko-KR")}명`);
  window.fmtPop = fmtPop;
  // 두 곳을 A(주황)·B(파랑)로 칠하고 이름표
  function markAB(a, b) {
    elsOf(a.codes).forEach((e) => e.classList.add("here")); elsOf(b.codes).forEach((e) => e.classList.add("bside"));
    // 아주 작은 나라도 보이게 두 곳에 점
    gTags.append(el("circle", { cx: a.x, cy: a.y, class: "pin a", "data-r": 5 }), el("circle", { cx: b.x, cy: b.y, class: "pin b", "data-r": 5 }));
    tag("A " + a.name, a.x, a.y, ""); tag("B " + b.name, b.x, b.y, "");
    fitBox(boxOf(elsOf([...a.codes, ...b.codes])), 0.25);
  }
  function choices(names, onPick) {
    $("#ansBox").hidden = false; $("#ansType").hidden = true; $("#ansOpts").hidden = false;
    $("#ansOpts").innerHTML = names.map((n, i) => `<button class="opt" data-i="${i}">${esc(n)}</button>`).join("");
    $("#ansOpts").onclick = (e) => { const b = e.target.closest(".opt"); if (b && !b.disabled && G.on && !busy) onPick(+b.dataset.i, b); };
  }
  const lock = (right) => $("#ansOpts").querySelectorAll(".opt").forEach((b) => { b.disabled = true; if (+b.dataset.i === right) b.classList.add("right"); });

  // ───── 어느 쪽이 더 넓을까 ─────
  const metric = () => (G.metric === "pop" ? "pop" : "area"); // 색깔 지도 읽기의 "dens"가 남아 있어도 넓이로
  function itemsB() {
    const m = metric(), st = S();
    const val = (kind, key) => { const r = kind === "sido" ? (st.sido || {})[key] : (st.unit || {})[key]; return r ? (m === "pop" ? r.pop : r.km2) : null; };
    if (M.id === "world") return (G.lv === 2 ? unitsOf(curGrp()) : M.units).map((u) => ({ key: u.c, name: u.n, codes: [u.c], x: u.x, y: u.y, val: m === "pop" ? wpop(u.c) : u.km2, q: isQuiz(u) })).filter((x) => x.q && x.val);
    if (G.lv === 1) return M.groups.filter(isQuiz).map((s) => ({ key: s.c, name: s.n, codes: unitsOf(s.c).map((u) => u.c), x: s.x, y: s.y, val: val("sido", s.n) })).filter((x) => x.val);
    return M.units.filter(isQuiz).map((u) => ({ key: u.c, name: dupLabel(u), codes: [u.c], x: u.x, y: u.y, val: val("unit", dupLabel(u)) })).filter((x) => x.val);
  }
  E.bigger = {
    rounds: 10, free: true, fresh: true, wait: true, unitWord: "문제",
    ready: () => true,
    lvs: () => (M.id === "world" ? [2, 3] : S().unit ? [1, 3] : [1]),
    scope: () => metric(),
    menu(box) {
      if (M.id === "world") {
        box.innerHTML = `<div><p class="label">무엇을 견줄까요?</p><div class="chips seg" id="metSeg"><button class="chip" data-m="area">넓이</button><button class="chip" data-m="pop" ${window.WPOP ? "" : "disabled"}>인구</button></div>
          <p class="hint">${metric() === "pop" ? `인구: ${WP_NOTE}` : "세계 나라의 넓이는 지도 경계로 계산한 값이라 공식 넓이와 조금 달라요."}</p></div>`;
        pressed($("#metSeg"), "m", metric());
        $("#metSeg").onclick = (e) => { const b = e.target.closest("button"); if (b && !b.disabled) { G.metric = b.dataset.m; paintMenu(); } };
        return;
      }
      const st = S();
      box.innerHTML = `<div><p class="label">무엇을 견줄까요?</p><div class="chips seg" id="metSeg"><button class="chip" data-m="area">넓이</button><button class="chip" data-m="pop" ${st.sido ? "" : "disabled"}>인구</button></div>
        <p class="hint">${st.asOf ? `넓이: ${st.asOf.area} · 인구: ${st.asOf.pop}` : "우리나라 통계 자료를 준비 중이에요."}</p></div>`;
      pressed($("#metSeg"), "m", metric());
      $("#metSeg").onclick = (e) => { const b = e.target.closest("button"); if (b && !b.disabled) { G.metric = b.dataset.m; paintMenu(); } };
    },
    pool() {
      const it = itemsB(), out = [], used = new Set();
      for (let tries = 0; out.length < 12 && tries < 500; tries++) {
        const a = it[(Math.random() * it.length) | 0], b = it[(Math.random() * it.length) | 0];
        if (!a || !b || a === b || used.has(a.key + b.key)) continue;
        const r = Math.max(a.val, b.val) / Math.min(a.val, b.val); if (r < 1.2) continue;
        used.add(a.key + b.key); used.add(b.key + a.key);
        out.push({ title: `${a.name} · ${b.name}`, sub: metric() === "pop" ? "인구" : "넓이", groupLv: false, groups: [a.val > b.val ? a.codes : b.codes], label: `${a.name} · ${b.name}`, key: "b" + a.key + b.key, big2: { a, b } });
      }
      return out;
    },
    ask(q) {
      const { a, b } = q.big2, pop = metric() === "pop";
      $("#pName").textContent = pop ? "어느 쪽이 사람이 더 많을까요?" : "어느 쪽이 더 넓을까요?"; $("#pName").classList.add("mid");
      $("#pAsk").textContent = "보기를 누르거나 지도에서 그곳을 눌러요."; $("#triesT").textContent = "한 번에 하나만 골라요";
      markAB(a, b);
      choices(["A " + a.name, "B " + b.name], (i) => this.answer(i === 0 ? a : b));
    },
    click(u) { const { a, b } = cur().big2; const hit = [a, b].find((x) => x.codes.includes(u.c)); if (hit) this.answer(hit); },
    answer(pick) {
      const { a, b } = cur().big2, win = a.val > b.val ? a : b, pop = metric() === "pop", f = pop ? fmtPop : fmtArea;
      const r = Math.max(a.val, b.val) / Math.min(a.val, b.val), ok = pick === win;
      lock(win === a ? 0 : 1); ok ? sfx.ok() : sfx.no();
      endRound({ pts: ok ? 100 : 0, ok, tries: ok ? 0 : 3, badge: ok ? null : ["miss", "✕ 틀림"],
        msg: `${ok ? "맞아요!" : "아쉬워요."} ${a.name} ${f(a.val)}, ${b.name} ${f(b.val)} — ${josa(win.name, "이", "가")} 약 ${r < 10 ? r.toFixed(1) : Math.round(r)}배 ${pop ? "많아요" : "넓어요"}.`, kind: ok ? "ok" : "no" });
    },
    skip() { this.answer(null); },
    review(q) { clearMap(); markAB(q.big2.a, q.big2.b); },
    legend: '<span><i class="k-here"></i>A</span><span><i class="k-b"></i>B</span>',
    how: "두 곳 중 더 넓은 곳(인구를 고르면 사람이 더 많은 곳)을 보기나 지도에서 골라요. 지도에서 보이는 크기는 실제 넓이와 다를 수 있어요(특히 세계 지도에서 북쪽·남쪽으로 갈수록 크게 보여요). 한 판에 열 문제예요.",
  };

  // ───── 거리 어림하기 ─────
  const CAPS = () => window.CAPITALS || {};
  function placesD() {
    if (M.id === "world") return M.units.filter(isQuiz).map((u) => {
      const c = CAPS()[u.c], pr = c && !c.skip && window.ENGINES.latlon.project(c.lat, c.lon);
      return pr ? { key: u.c, name: `${c.cap}(${u.n})`, codes: [u.c], x: pr[0], y: pr[1], ll: [c.lat, c.lon] } : { key: u.c, name: u.n + " 가운데", codes: [u.c], x: u.x, y: u.y };
    });
    return M.units.filter(isQuiz).map((u) => ({ key: u.c, name: dupLabel(u), codes: [u.c], x: u.x, y: u.y }));
  }
  function kmD(a, b) {
    if (M.geo.proj === "tm") return Math.hypot(a.x - b.x, a.y - b.y) * M.geo.km;
    if (a.ll && b.ll) { const r = Math.PI / 180, [p1, l1] = a.ll, [p2, l2] = b.ll; const h = Math.sin(((p2 - p1) * r) / 2) ** 2 + Math.cos(p1 * r) * Math.cos(p2 * r) * Math.sin(((l2 - l1) * r) / 2) ** 2; return 2 * 6371 * Math.asin(Math.sqrt(h)); }
    return window.ENGINES.hot.km(a, b);
  }
  const roundKm = (v) => (v < 100 ? Math.round(v / 5) * 5 : v < 1000 ? Math.round(v / 10) * 10 : Math.round(v / 100) * 100);
  E.dist = {
    rounds: 8, free: true, fresh: true, wait: true, unitWord: "문제", ready: () => true,
    pool() {
      const P = placesD(), [lo, hi] = M.id === "world" ? [800, 14000] : [30, 420], out = [];
      for (let t = 0; out.length < 10 && t < 800; t++) {
        const a = P[(Math.random() * P.length) | 0], b = P[(Math.random() * P.length) | 0]; if (!a || !b || a === b) continue;
        const d = kmD(a, b); if (d < lo || d > hi) continue;
        out.push({ title: `${a.name} ↔ ${b.name}`, sub: "직선거리", groupLv: false, groups: [a.codes], label: `${a.name} ↔ ${b.name}`, key: "d" + a.key + b.key, dist: { a, b, d } });
      }
      return out;
    },
    ask(q) {
      const { a, b, d } = q.dist;
      $("#pName").classList.add("mid");
      $("#pAsk").textContent = "두 곳 사이 직선거리는 약 몇 km일까요?"; $("#triesT").textContent = M.id === "world" ? "수도끼리 잰 거리예요" : "시군구 가운데끼리 잰 거리예요";
      gTags.append(el("path", { d: `M${a.x} ${a.y}L${b.x} ${b.y}`, class: "ll-line" }), el("circle", { cx: a.x, cy: a.y, class: "pin ok", "data-r": 5 }), el("circle", { cx: b.x, cy: b.y, class: "pin ok", "data-r": 5 }));
      tag(a.name, a.x, a.y, ""); tag(b.name, b.x, b.y, "");
      fitBox({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), width: Math.abs(a.x - b.x) || 1, height: Math.abs(a.y - b.y) || 1 }, 0.4);
      // 보기: 정답과 0.5·0.7·1.5·2배 가운데 셋(서로 너무 가깝지 않게)
      const right = roundKm(d), opts = [right];
      for (const f of shuffle([0.45, 0.65, 1.5, 2.1])) { const v = roundKm(d * f); if (v <= 19500 && opts.every((o) => Math.abs(o - v) / Math.max(o, v) > 0.2) && opts.length < 4) opts.push(v); } // 지구 반 바퀴(약 2만 km)보다 먼 보기는 없음
      for (const f of [0.3, 0.8, 1.25, 3]) { const v = roundKm(d * f); if (opts.length < 4 && v <= 19500 && v > 0 && opts.every((o) => Math.abs(o - v) / Math.max(o, v) > 0.15)) opts.push(v); }
      opts.sort((x, y) => x - y); st = { right, opts };
      choices(opts.map((v) => `약 ${v.toLocaleString("ko-KR")}km`), (i) => this.answer(i));
    },
    answer(i) {
      const { right, opts } = st, ok = opts[i] === right, ri = opts.indexOf(right);
      lock(ri); if (i != null && !ok) $(`#ansOpts .opt[data-i="${i}"]`).classList.add("wrong");
      ok ? sfx.ok() : sfx.no();
      endRound({ pts: ok ? 100 : 0, ok, tries: ok ? 0 : 3, badge: ok ? null : ["miss", "✕ 틀림"], msg: `${ok ? "맞아요!" : "아쉬워요."} 직선거리는 약 ${Math.round(cur().dist.d).toLocaleString("ko-KR")}km예요.`, kind: ok ? "ok" : "no" });
    },
    skip() { this.answer(null); },
    review(q) { clearMap(); const { a, b } = q.dist; gTags.append(el("path", { d: `M${a.x} ${a.y}L${b.x} ${b.y}`, class: "ll-line" })); tag(a.name, a.x, a.y, ""); tag(b.name, b.x, b.y, ""); fitBox({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), width: Math.abs(a.x - b.x) || 1, height: Math.abs(a.y - b.y) || 1 }, 0.4); setVB(); },
    legend: "",
    how: "지도에 이은 두 곳 사이의 직선거리를 보기 4개 중에서 골라요. 우리나라는 시군구 가운데끼리, 세계는 수도끼리 잰 거리예요. 한 판에 여덟 문제예요.",
  };
  let st = null;
})();

// 국토 지리의 '시도청' 분야: 시도청(청사)이 있는 시군구 찾기(data/stats.js의 hall)
//   청사가 정해지지 않은 곳(전남광주통합특별시, 2026-12 현재)과 시 하나인 세종은 뺌. 청사가 둘인 대구는 둘 다 정답
function hallBank() {
  const K = window.KSTATS; if (!K || !K.sido) return [];
  return Object.entries(K.sido).filter(([n, s]) => s.hall && n !== "세종특별자치시").map(([n, s], i) => ({
    id: "S" + String(i + 1).padStart(2, "0"), cat: "시도청", lv: "unit", k: n.replace(/(특별자치도|특별자치시|특별시|광역시|통합특별시)$/, "") + " 청사",
    q: `${n}의 청사(시도청)가 있는 시군구는 어디일까요?`, a: [s.hall, ...(s.hallAlt ? [s.hallAlt] : [])],
    ex: s.hallAlt ? `${n}는 청사가 두 곳이에요. ${s.addr.replace(/\s*\(.*\)$/, "")}(동인청사)와 ${s.hallAlt} 산격청사를 함께 써요.` : `${n} 청사는 ${s.addr.replace(/\s*\(.*\)$/, "")}에 있어요.`,
  }));
}
