// 바뀐 이름표 찾기 — 지도에 붙은 이름표 여섯 개 가운데 서로 자리가 바뀐 두 개를 찾는 놀이(한 판 5문제)
// 가까이 모인 여섯 곳에 이름표를 붙이는데, 그중 두 곳의 이름표만 서로 바꿔 붙임. 바뀐 두 곳을 지도에서 눌러요
//   네 곳의 이름표는 맞으니, 아는 곳을 발판 삼아 둘레를 따져 볼 수 있음(위치와 이름을 함께 살피는 '교정' 놀이)
// 점수: 두 곳을 한 번에 찾으면 100점, 한 번 잘못 누르면 70점. 두 번 잘못 누르면 끝(찾은 곳마다 30점)
// 결과의 '맞힘'과 경험치는 문제 수가 아니라 찾을 곳 수(문제마다 2곳)로 셈(본체 endRound 의 sub)
// 범위: 우리나라 1단계 전국 시도·2단계 시도 하나 안·3단계 전국 시군구, 세계 2단계 대륙 하나 안·3단계 전 세계
(window.ENGINES = window.ENGINES || {}).swap = (() => {
  const N = 5, K = 6, MISS_MAX = 2;
  const lvNow = () => { const ok = M && M.id === "world" ? [2, 3] : [1, 2, 3]; return ok.includes(G.lv) ? G.lv : ok[0]; };
  function range() {
    if (!M) return null;
    const lv = lvNow();
    if (lv === 1) return { key: "all", lv, groupLv: true,
      nodes: M.groups.filter(isQuiz).map((g) => ({ key: g.c, name: g.short || g.n, full: g.n, codes: unitsOf(g.c).map((u) => u.c), x: g.x, y: g.y })) };
    const us = (lv === 2 ? unitsOf(curGrp()) : M.units).filter(isQuiz);
    return { key: lv === 2 ? curGrp() : "u", lv, groupLv: false, nodes: us.map((u) => ({ key: u.c, name: u.n, full: lv === 3 ? dupLabel(u) : u.n, codes: [u.c], x: u.x, y: u.y })) };
  }
  // 씨앗 한 곳과 가장 가까운 다섯 곳(이름이 겹치지 않게). 세계 지도는 날짜 변경선 건너를 가깝다고 보지 않음(화면에 함께 안 들어감)
  function cluster(s, seed) {
    const d = (n) => Math.hypot(n.x - seed.x, n.y - seed.y), names = new Set([seed.name]), out = [seed];
    for (const n of s.nodes.filter((n) => n !== seed).sort((a, b) => d(a) - d(b))) { if (names.has(n.name)) continue; names.add(n.name); out.push(n); if (out.length === K) break; }
    return out.length === K ? out : null;
  }
  function pool() {
    const s = range(); if (!s || s.nodes.length < K) return [];
    const out = [], used = new Set();
    for (const seed of shuffle(s.nodes.slice())) {
      if (out.length >= N * 2) break;
      const six = cluster(s, seed); if (!six) continue;
      const id = six.map((n) => n.key).sort().join(","); if (used.has(id)) continue; used.add(id);
      const [a, b] = shuffle(six.slice());
      out.push({ title: "바뀐 이름표 두 개를 찾아요", sub: s.groupLv ? `${M.allName || "전국"} ${M.groupName}` : s.lv === 2 ? groupBy[curGrp()].n : `${M.id === "korea" ? "전국" : "전 세계"} ${M.unitName}`,
        groupLv: s.groupLv, groups: [a.codes, b.codes], answers: [a.full, b.full], label: `${a.name} ↔ ${b.name}`, key: "swap" + id,
        askText: "이름표가 서로 바뀐 두 곳을 지도에서 눌러요.", swap: { s, six, a, b } });
    }
    return out;
  }

  let st = null;
  const fb = (t, k) => { $("#feedback").textContent = t; $("#feedback").className = "feedback" + (k ? " " + k : ""); };
  const shown = (n) => (n === st.a ? st.b.name : n === st.b ? st.a.name : n.name); // 지금 붙어 있는 이름
  const status = () => { $("#triesT").textContent = `찾은 곳 ${st.found.length}/2 · 잘못 누름 ${st.miss}/${MISS_MAX}`; };
  // 누를 자리가 오른쪽 위 제보 단추 밑에 들어가면(작은 휴대폰) 위쪽 여백을 늘려 지도를 내림. 본체의 가림 목록(mapCovers)에 제보 단추를 넣으면 이름표 붙이기의 자리 잡기가 달라져서 여기서만 살핌
  function clearTop(ns) {
    const rb = $("#reportBtn"), r = rb && rb.getBoundingClientRect(); if (!r || !r.width) return;
    for (let k = 0; k < 4; k++) {
      const m = svg.getScreenCTM(); if (!m) return;
      if (!ns.some((n) => { const q = new DOMPoint(n.x, n.y).matrixTransform(m); return q.x > r.left - 14 && q.x < r.right + 14 && q.y > r.top - 14 && q.y < r.bottom + 14; })) return;
      home.y -= home.height * 0.14; home.height *= 1.14; fitHome();
    }
  }
  // 여섯 곳이 한 화면에, 이름표 자리가 지도 위 단추·진행판에 가려지지 않게(본체 fitHome 의 home.pts). 날짜 변경선에 걸친 나라가 끼면 전체 보기
  function frame(six) { const b = boxOf(elsOf(six.flatMap((n) => n.codes))), wide = b.width >= M.w * 0.9; home = wide ? { x: 0, y: 0, width: M.w, height: M.h } : { x: b.x - b.width * 0.1, y: b.y - b.height * 0.1, width: b.width * 1.2, height: b.height * 1.2, pts: six.map((n) => ({ x: n.x, y: n.y })) }; fitHome(); if (!wide) { clearTop(six); [80, 450].forEach((ms) => later(() => clearTop(six), ms)); } } // 진행판 크기가 자리 잡은 뒤(본체가 다시 맞춘 뒤)에도 한 번 더 살핌
  function draw(q, fixed) {
    const { six, a, b } = q.swap;
    six.forEach((n) => elsOf(n.codes).forEach((e) => e.classList.add("sw-in")));
    const tags = new Map();
    six.forEach((n) => {
      const bad = n === a || n === b, text = fixed || !bad ? n.name : n === a ? b.name : a.name;
      tags.set(n, tag(text, n.x, n.y, fixed && bad ? "sw-fix" : ""));
    });
    return tags;
  }
  function ask(q) {
    const { six, a, b } = q.swap;
    st = { q, six, a, b, found: [], bad: [], miss: 0, lock: false, tags: null };
    $("#ansBox").hidden = true;
    st.tags = draw(q, false); frame(six); status();
  }
  // 끝: 바뀐 두 이름표를 제자리로 돌려놓고(초록 글자) 점수를 매김
  function finish(skipped) {
    st.lock = true;
    [st.a, st.b].forEach((n) => { const g = st.tags.get(n); g.querySelector("text").textContent = n.name; g.classList.add("sw-fix"); elsOf(n.codes).forEach((e) => { e.classList.remove("sw-in"); e.classList.add(st.found.includes(n) ? "sw-ok" : "sw-miss"); }); });
    setVB(); status();
    const f = st.found.length, ok = f === 2, pts = skipped ? 0 : ok ? (st.miss ? 70 : 100) : f * 30;
    if (ok) sfx.ok(); else sfx.no();
    endRound({ pts, ok, tries: st.miss + (ok ? 0 : 1), badge: ok ? (st.miss ? ["mid", "△ 한 번 틀림"] : null) : ["miss", "✕ 놓침"], kind: ok ? "ok" : "no",
      msg: `${ok ? "맞아요!" : "아쉬워요."} ${josa(st.a.name, "과", "와")} ${st.b.name}의 이름표가 서로 바뀌어 있었어요.`,
      sub: { n: 2, ok: f, first: st.miss ? Math.max(0, f - st.miss) : f, g: [], u: [] } });
  }
  function click(u) {
    if (!st || !G.on || busy || st.lock) return;
    const n = st.six.find((x) => x.codes.includes(u.c)); if (!n) return fb("이름표가 붙은 여섯 곳 가운데에서 골라요.");
    if (st.found.includes(n) || st.bad.includes(n)) return;
    if (n === st.a || n === st.b) {
      st.found.push(n); elsOf(n.codes).forEach((e) => { e.classList.remove("sw-in"); e.classList.add("sw-ok"); });
      if (st.found.length === 2) return finish(false);
      sfx.tap(); fb(`맞아요! 여기는 ${josa(shown(n), "이", "가")} 아니에요. 하나 더 찾아요.`, "ok"); status();
    } else {
      st.miss++; st.bad.push(n); elsOf(n.codes).forEach((e) => e.classList.add("sw-no"));
      if (st.miss >= MISS_MAX) return finish(false);
      sfx.no(); fb(`여기는 ${josa(n.name, "이", "가")} 맞아요. 다른 곳을 살펴봐요.`, "no"); status();
    }
  }
  // 작은 섬처럼 누르기 어려운 곳: 바다를 눌렀어도 이름표 자리에서 손가락 한 마디(24px) 안이면 그곳을 누른 것으로 봄(본체의 clickNone)
  function near(p, nodes) { let best = null, bd = Math.max(vb.w / svg.clientWidth, vb.h / svg.clientHeight) * 24; for (const n of nodes) { const d = Math.hypot(n.x - p.x, n.y - p.y); if (d < bd) { bd = d; best = n; } } return best; }
  function clickNone(p) { if (!st || !G.on || busy || st.lock) return false; const n = near(p, st.six); if (!n) return false; click({ c: n.codes[0] }); return true; }
  function review(q) { clearMap(); draw(q, true); [q.swap.a, q.swap.b].forEach((n) => elsOf(n.codes).forEach((e) => { e.classList.remove("sw-in"); e.classList.add("sw-ok"); })); frame(q.swap.six); }
  return {
    rounds: N, free: true, fresh: true, wait: true,
    pool, ask, click, clickNone, review, skip: () => { if (st && !st.lock) finish(true); },
    lvs: () => (M && M.id === "world" ? [2, 3] : [1, 2, 3]),
    groupOk: (g) => unitsOf(g.c).filter(isQuiz).length >= K,
    cleanup() { st = null; if (M) home = { x: 0, y: 0, width: M.w, height: M.h }; },
    legend: '<span><i class="k-swin"></i>이름표가 붙은 곳</span><span><i class="k-ok"></i>찾은 곳</span><span><i class="k-miss"></i>놓친 곳</span>',
    how: "지도의 여섯 곳에 이름표가 붙어 있어요. 그런데 두 곳의 이름표가 서로 바뀌었어요. 바뀐 두 곳을 찾아 지도에서 눌러요. 나머지 네 곳의 이름표는 맞으니, 아는 곳부터 짚어 가며 따져 봐요. 두 번 잘못 누르면 그 문제는 끝나요. 한 판에 다섯 문제예요.",
    range, cluster, get st() { return st; }, // 시험용
  };
})();
