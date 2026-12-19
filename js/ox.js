// OX 지리 퀴즈 — 지도 자료로 만든 문장이 맞으면 ○, 틀리면 ✕ 를 고르는 놀이(한 판 10문제, 두 팀 대결도 됨)
// 문장은 그때그때 자료에서 만듦(외워 둔 문장 은행이 아님). 맞는 문장과 틀린 문장이 반반
//   넓이: "A는 B보다 넓어요."            — data/stats.js(우리나라)·data/world.js 의 km2(세계). 두 값이 1.2배 넘게 차이 날 때만
//   인구: "A는 B보다 인구가 많아요."      — data/stats.js·data/wpop.js. 1.2배 넘게 차이 날 때만
//   이웃: "A와 B는 서로 맞닿아 있어요."    — 지도 자료의 이웃(nb). 틀린 문장은 한 곳 건너 있는 곳으로(사이에 낀 곳을 해설에)
//   방위: "A는 B의 북쪽에 있어요."(우리나라만) — 가운데점. 한 방향이 뚜렷할 때만(그 방향 차이가 다른 방향의 2배 넘게)
//   소속: "A는 B에 있어요."(시군구·나라)    — 그 곳이 속한 시도·대륙. 틀린 문장은 맞닿은 시도·대륙으로
// 답하기 전에는 지도에 아무것도 칠하지 않음(먼저 머릿속 지도로 생각). 답하면 A(주황)·B(파랑)를 칠하고 이름표와 해설(실제 값)을 보여 줌
// 범위: 우리나라 1단계 시도끼리·3단계 시군구, 세계 2단계 대륙 하나 안·3단계 전 세계
(window.ENGINES = window.ENGINES || {}).ox = (() => {
  const RATIO = 1.2, N = 10;
  const S = () => window.KSTATS || {};
  const fmtArea = (v) => (v >= 10000 ? `약 ${(v / 10000).toFixed(v >= 1e6 ? 0 : 1)}만 ㎢` : `약 ${Math.round(v).toLocaleString("ko-KR")}㎢`);
  const lvNow = () => { const ok = M && M.id === "world" ? [2, 3] : [1, 3]; return ok.includes(G.lv) ? G.lv : ok[0]; };
  const eun = (w) => josa(w, "은", "는"), wa = (w) => josa(w, "과", "와");

  // 문제로 낼 곳들: { key, name, codes, x, y, nb, area, pop, grp(속한 묶음 이름), grpNb(맞닿은 묶음 이름들) }
  function items() {
    const lv = lvNow(), st = S();
    if (M.id !== "world" && lv === 1)
      return M.groups.filter(isQuiz).map((g) => { const r = (st.sido || {})[g.n] || {}; return { key: g.c, name: g.n, codes: unitsOf(g.c).map((u) => u.c), x: g.x, y: g.y, nb: groupNb(g.c), area: r.km2 || null, pop: r.pop || null }; });
    const us = (M.id === "world" && lv === 2 ? unitsOf(curGrp()) : M.units).filter(isQuiz);
    return us.map((u) => {
      const name = M.id === "world" ? u.n : dupLabel(u), r = M.id === "world" ? { km2: u.km2, pop: wpop(u.c) } : (st.unit || {})[name] || {};
      return { key: u.c, name, codes: [u.c], x: u.x, y: u.y, nb: u.nb, area: r.km2 || null, pop: r.pop || null, solo: nameCount[u.n] === 1, g: u.g, grp: groupBy[u.g].n };
    });
  }
  // 두 대륙에 걸치거나 나누는 기준이 여러 가지인 나라(js/more.js 의 「어느 대륙일까」와 같은 목록): 소속 문장으로 내지 않음
  const SPLIT = new Set(["RUS", "TUR", "KAZ", "AZE", "GEO", "ARM", "EGY", "CYP", "PAN", "TTO", "IDN", "TLS", "PNG"]);
  const pick = (a) => a[(Math.random() * a.length) | 0];
  const DIRS = { n: "북쪽", s: "남쪽", e: "동쪽", w: "서쪽" }, OPP = { n: "s", s: "n", e: "w", w: "e" };
  // 문장 하나 만들기. 못 만들면 null
  function make(kind, I, by) {
    const truth = Math.random() < 0.5;
    if (kind === "area" || kind === "pop") {
      const P = I.filter((i) => i[kind]); if (P.length < 2) return null;
      for (let t = 0; t < 30; t++) {
        const a = pick(P), b = pick(P); if (a === b) continue;
        const hi = Math.max(a[kind], b[kind]), lo = Math.min(a[kind], b[kind]); if (hi / lo < RATIO || hi / lo > 30) continue; // 너무 뻔한 짝(30배 넘음)도 뺌
        const [x, y] = (a[kind] > b[kind]) === truth ? [a, b] : [b, a]; // 문장: x 는 y 보다 …
        const f = kind === "area" ? fmtArea : fmtPop, word = kind === "area" ? "넓어요" : "인구가 많아요";
        return { a: x, b: y, truth, cat: kind === "area" ? "넓이" : "인구", text: `${eun(x.name)} ${y.name}보다 ${word}.`,
          ex: `${x.name} ${f(x[kind])}, ${y.name} ${f(y[kind])}${kind === "pop" && M.id === "world" && WP_NOTE ? ` (${WP_NOTE})` : ""}` };
      }
      return null;
    }
    if (kind === "nbr") {
      for (let t = 0; t < 30; t++) {
        const a = pick(I), nb = a.nb.map((k) => by[k]).filter(Boolean); if (!nb.length) continue;
        if (truth) { const b = pick(nb); return { a, b, truth, cat: "이웃", text: `${wa(a.name)} ${eun(b.name)} 서로 맞닿아 있어요.`, ex: `${wa(a.name)} ${eun(b.name)} 경계가 붙어 있어요.` }; }
        const mid = pick(nb), far = mid.nb.map((k) => by[k]).filter((x) => x && x !== a && !a.nb.includes(x.key)); if (!far.length) continue;
        const b = pick(far);
        return { a, b, truth, cat: "이웃", text: `${wa(a.name)} ${eun(b.name)} 서로 맞닿아 있어요.`, ex: `두 곳 사이에 ${josa(mid.name, "이", "가")} 있어서 맞닿아 있지 않아요.` };
      }
      return null;
    }
    if (kind === "dir") {
      if (M.id === "world") return null;
      for (let t = 0; t < 40; t++) {
        const a = pick(I), b = pick(I); if (a === b) continue;
        const dx = a.x - b.x, dy = a.y - b.y, far = Math.hypot(dx, dy) > Math.max(M.w, M.h) * 0.12;
        const d = Math.abs(dy) > 2 * Math.abs(dx) ? (dy < 0 ? "n" : "s") : Math.abs(dx) > 2 * Math.abs(dy) ? (dx > 0 ? "e" : "w") : null; if (!d || !far) continue;
        return { a, b, truth, cat: "방위", text: `${eun(a.name)} ${b.name}의 ${DIRS[truth ? d : OPP[d]]}에 있어요.`, ex: `${eun(a.name)} ${b.name}의 ${DIRS[d]}에 있어요.` };
      }
      return null;
    }
    if (kind === "belong") {
      const P = I.filter((i) => i.grp && i.solo && !SPLIT.has(i.key)); if (!P.length) return null;
      for (let t = 0; t < 30; t++) {
        const a = pick(P);
        if (truth) return { a, b: null, truth, cat: M.groupName, text: `${eun(a.name)} ${groupBy[a.g].n}에 있어요.`, ex: `${eun(a.name)} ${groupBy[a.g].n}에 있어요.` };
        const og = groupNb(a.g).filter((c) => groupBy[c] && isQuiz(groupBy[c])); if (!og.length) continue;
        return { a, b: null, truth, cat: M.groupName, text: `${eun(a.name)} ${groupBy[pick(og)].n}에 있어요.`, ex: `${eun(a.name)} ${groupBy[a.g].n}에 있어요.` };
      }
      return null;
    }
    return null;
  }
  function kinds() {
    const lv = lvNow(), k = ["area", "pop", "nbr"];
    if (M.id !== "world") k.push("dir");
    if (lv === 3 || (M.id === "world" && lv === 3)) k.push("belong"); // 대륙 하나 안(2단계)에서는 소속이 뻔해서 뺌
    return k;
  }
  function pool() {
    if (!M) return [];
    const I = items(), by = Object.fromEntries(I.map((i) => [i.key, i])), K = kinds(), out = [], seen = new Set();
    for (let t = 0; t < 200 && out.length < N * 2; t++) {
      const m = make(K[t % K.length], I, by); if (!m || seen.has(m.text)) continue; seen.add(m.text);
      out.push({ title: m.text, sub: m.cat, groupLv: lvNow() === 1 && M.id !== "world", groups: m.b ? [m.a.codes, m.b.codes] : [m.a.codes], answers: m.b ? [m.a.name, m.b.name] : [m.a.name],
        label: m.text, key: "ox" + out.length + "." + m.a.key + (m.b ? m.b.key : ""), askText: "맞으면 ○, 틀리면 ✕ 를 골라요.", ex: m.ex, ox: m });
    }
    return out;
  }
  function reveal(m) {
    elsOf(m.a.codes).forEach((e) => e.classList.add("here"));
    if (m.b) elsOf(m.b.codes).forEach((e) => e.classList.add("bside"));
    tag(m.a.name, m.a.x, m.a.y, ""); if (m.b) tag(m.b.name, m.b.x, m.b.y, "");
    const b = boxOf(elsOf([...m.a.codes, ...(m.b ? m.b.codes : [])]));
    if (b.width < M.w * 0.9) fitBox(b, m.b ? 0.3 : 1.2); else fitHome(); // 지구 반대편의 두 나라(날짜 변경선을 넘는 나라)는 전체 보기
  }
  function choose(v) {
    if (!G.on || busy) return;
    const q = cur(), m = q.ox, ok = v === m.truth;
    $("#ansOpts").querySelectorAll(".ox-btn").forEach((b) => { b.disabled = true; const mine = (b.dataset.v === "1") === v, right = (b.dataset.v === "1") === m.truth; b.classList.toggle("right", right); b.classList.toggle("wrong", mine && !right); });
    reveal(m); if (ok) sfx.ok(); else sfx.no();
    endRound({ pts: ok ? 100 : 0, ok, tries: ok ? 0 : 1, badge: ok ? null : ["miss", "✕ 놓침"], kind: ok ? "ok" : "no",
      msg: `${ok ? "맞아요!" : "아쉬워요."} 이 문장은 ${m.truth ? "맞는 문장(○)" : "틀린 문장(✕)"}이에요.` });
  }
  function ask(q) {
    $("#pName").classList.add("long"); $("#pName").classList.remove("mid");
    const ao = $("#ansOpts"); $("#ansBox").hidden = false; $("#ansType").hidden = true; ao.hidden = false;
    ao.innerHTML = `<button type="button" class="ox-btn o" data-v="1" aria-label="○ 맞아요"><b class="ox-ring" aria-hidden="true"></b><span>맞아요</span></button><button type="button" class="ox-btn x" data-v="0" aria-label="✕ 아니에요"><b aria-hidden="true">${icon("x")}</b><span>아니에요</span></button>`;
    ao.onclick = (e) => { const b = e.target.closest(".ox-btn"); if (b && !b.disabled) choose(b.dataset.v === "1"); }; // 보기 칸은 여러 게임이 같이 쓰니 문제마다 다시 검
    $("#triesT").textContent = "기회는 한 번이에요"; fitHome();
  }
  // 모르겠어요: 답을 보여 주고 0점
  function skip() {
    const m = cur().ox;
    $("#ansOpts").querySelectorAll(".ox-btn").forEach((b) => { b.disabled = true; b.classList.toggle("right", (b.dataset.v === "1") === m.truth); });
    reveal(m); sfx.no();
    endRound({ pts: 0, ok: false, tries: 1, badge: ["miss", "✕ 놓침"], kind: "no", msg: `이 문장은 ${m.truth ? "맞는 문장(○)" : "틀린 문장(✕)"}이에요.` });
  }
  return {
    rounds: N, free: true, fresh: true, wait: true,
    pool, ask, skip,
    lvs: () => (M && M.id === "world" ? [2, 3] : S().unit ? [1, 3] : [1]),
    groupOk: (g) => unitsOf(g.c).filter(isQuiz).length >= 6,
    cleanup() { const ao = $("#ansOpts"); ao.onclick = null; ao.innerHTML = ""; },
    legend: '<span><i class="k-here"></i>문장의 앞쪽 곳</span><span><i class="k-bside"></i>뒤쪽 곳</span>',
    how: "문장을 읽고 맞으면 ○, 틀리면 ✕ 를 골라요. 넓이·인구·이웃·방위·어디에 속하는지를 물어요. 먼저 머릿속 지도로 생각해 봐요. 답하면 지도에 두 곳이 칠해지고 실제 값이 나와요. 한 판에 열 문제예요.",
    make, items, kinds, // 시험용
  };
})();
