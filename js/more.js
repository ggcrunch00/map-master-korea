// 12-10 더한 놀이 세 가지
//   dir(방위 맞히기): 주황 곳에서 보면 파랑 곳이 어느 쪽인지 4방위·8방위로 고르기. 지도의 위쪽이 북쪽(지도에서 보이는 방향)
//     경계에 걸쳐 헷갈리는 짝은 내지 않음(8방위는 방향 한가운데에서 13° 안, 4방위는 20° 안만)
//   order(순서대로 놓기): 네 곳을 넓이(또는 인구)가 큰 차례로 누르기. 이웃한 차례끼리 1.15배 넘게 차이 나는 넷만
//   cont(어느 대륙일까): 지도에 칠한 나라가 어느 대륙에 있는지 고르기. 두 대륙에 걸친 나라(러시아·튀르키예 등)는 뺌
(() => {
  const E = (window.ENGINES = window.ENGINES || {});
  const S = () => window.KSTATS || {};
  const rnd = (a) => a[(Math.random() * a.length) | 0];
  const fmtArea = (v) => (v >= 10000 ? `약 ${(v / 10000).toFixed(v >= 1e6 ? 0 : 1)}만 ㎢` : `약 ${Math.round(v).toLocaleString("ko-KR")}㎢`);
  const fmtPop = (v) => (v >= 1e8 ? `약 ${(v / 1e8).toFixed(v >= 1e9 ? 1 : 2).replace(/\.?0+$/, "")}억 명` : v >= 10000 ? `약 ${(v / 10000).toFixed(v >= 1e6 ? 0 : 1)}만 명` : `약 ${Math.round(v).toLocaleString("ko-KR")}명`);
  const optsBox = (html, onClick) => {
    $("#ansBox").hidden = false; $("#ansType").hidden = true; $("#ansOpts").hidden = false;
    $("#ansOpts").innerHTML = html; $("#ansOpts").onclick = (e) => { const b = e.target.closest("button"); if (b && !b.disabled && G.on && !busy) onClick(b); };
  };
  const seg = (id, label, items, val, onPick) => {
    const h = `<div><p class="label">${label}</p><div class="chips seg" id="${id}">${items.map(([v, t]) => `<button class="chip" data-v="${v}" aria-pressed="${v === val}">${t}</button>`).join("")}</div></div>`;
    return { h, bind: () => ($(`#${id}`).onclick = (e) => { const b = e.target.closest("button"); if (b) { onPick(b.dataset.v); paintMenu(); } }) };
  };
  // 곳(place) 목록: 우리나라는 시도 또는 시군구, 세계는 나라
  const places = (scope) => {
    if (M.id === "world") return M.units.filter((u) => isQuiz(u) && u.g !== "an").map((u) => ({ key: u.c, name: u.n, codes: [u.c], x: u.x, y: u.y, km2: u.km2 }));
    if (scope === "unit") return M.units.filter(isQuiz).map((u) => ({ key: u.c, name: dupLabel(u), codes: [u.c], x: u.x, y: u.y }));
    return M.groups.filter(isQuiz).map((s) => ({ key: s.c, name: s.n, codes: unitsOf(s.c).map((u) => u.c), x: s.x, y: s.y }));
  };
  const kmOf = (a, b) => (M.geo.proj === "tm" ? Math.hypot(a.x - b.x, a.y - b.y) * M.geo.km : window.ENGINES.hot.km(a, b));
  const fitPlaces = (ps, pad) => fitBox(boxOf(elsOf(ps.flatMap((p) => p.codes))), pad);

  // ───── 방위 맞히기 ─────
  const DIRS = ["동", "북동", "북", "북서", "서", "남서", "남", "남동"]; // 각도 0°(동)부터 45°씩 시계 반대 방향
  const ROSE = [["북서", "북", "북동"], ["서", null, "동"], ["남서", "남", "남동"]];
  const dirN = () => (G.dirN === 4 ? 4 : 8);
  const dirScope = () => (M.id === "world" || G.dirScope === "unit" ? "unit" : "sido"); // 모르는 값(#dir?scope=zzz)은 시도
  E.dir = {
    rounds: 10, free: true, fresh: true, wait: true, unitWord: "문제", ready: () => true,
    scope: () => `${dirN()}${dirScope()}`,
    menu(box) {
      const a = seg("dirSeg", "몇 방위로 할까요?", [["4", "4방위(동서남북)"], ["8", "8방위"]], String(dirN()), (v) => (G.dirN = +v));
      const b = M.id === "world" ? { h: "", bind() {} } : seg("dirScopeSeg", "어디끼리 견줄까요?", [["sido", "시도"], ["unit", "시군구"]], dirScope(), (v) => (G.dirScope = v));
      box.innerHTML = a.h + b.h + '<p class="hint">지도의 위쪽이 북쪽이에요. 방위표가 없으면 위가 북, 아래가 남, 오른쪽이 동, 왼쪽이 서예요.</p>';
      a.bind(); b.bind();
    },
    pool() {
      const P = places(dirScope()), n = dirN(), tol = n === 8 ? 13 : 20, out = [], used = new Set();
      const [lo, hi] = M.id === "world" ? [1200, 9000] : dirScope() === "sido" ? [35, 500] : [25, 400];
      for (let t = 0; out.length < 14 && t < 3000; t++) {
        const a = rnd(P), b = rnd(P); if (a === b || used.has(a.key + b.key)) continue;
        if (M.id === "world" && Math.abs(a.x - b.x) > M.w * 0.4) continue; // 지도 끝을 넘어 도는 짝은 헷갈려서 뺌
        const d = kmOf(a, b); if (d < lo || d > hi) continue;
        const ang = (Math.atan2(a.y - b.y, b.x - a.x) * 180) / Math.PI, step = 360 / n;
        const k = Math.round(((ang % 360) + 360) % 360 / step) % n, off = Math.abs(((ang - k * step + 540) % 360) - 180);
        if (off > tol) continue;
        const dir = DIRS[(k * 8) / n];
        used.add(a.key + b.key); used.add(b.key + a.key);
        out.push({ title: `${a.name} → ${b.name}`, sub: "방위", groupLv: false, groups: [b.codes], label: `${a.name}에서 본 ${b.name}`, key: "dir" + a.key + b.key, dir: { a, b, dir, d } });
      }
      return out;
    },
    mark(q, done) {
      const { a, b } = q.dir;
      elsOf(a.codes).forEach((e) => e.classList.add("here")); elsOf(b.codes).forEach((e) => e.classList.add("bside"));
      if (done) gTags.append(el("path", { d: `M${a.x} ${a.y}L${b.x} ${b.y}`, class: "ll-line dir-arrow" }));
      gTags.append(el("circle", { cx: a.x, cy: a.y, class: "pin a", "data-r": 5 }), el("circle", { cx: b.x, cy: b.y, class: "pin b", "data-r": 5 }));
      tag("기준 " + a.name, a.x, a.y, ""); tag(b.name, b.x, b.y, "");
      fitPlaces([a, b], 0.35);
    },
    ask(q) {
      const { a, b } = q.dir;
      $("#pName").textContent = `${a.name}에서 보면 ${josa(b.name, "은", "는")}?`; $("#pName").classList.add("mid");
      $("#pAsk").textContent = "주황(기준)에서 파랑이 있는 쪽을 방위표에서 골라요. 지도의 위쪽이 북쪽이에요.";
      $("#triesT").textContent = dirN() === 8 ? "8방위 중에서 골라요" : "동서남북 중에서 골라요";
      this.mark(q);
      const four = dirN() === 4;
      optsBox(`<div class="rose" role="group" aria-label="방위표">${ROSE.flat().map((d) => (d ? `<button class="opt" data-d="${d}" ${four && d.length > 1 ? 'disabled style="visibility:hidden"' : ""}>${d}</button>` : '<span class="rose-c" aria-hidden="true">기준</span>')).join("")}</div>`,
        (btn) => this.answer(btn.dataset.d));
    },
    answer(pick) {
      const q = cur(), right = q.dir.dir, i = DIRS.indexOf(pick), j = DIRS.indexOf(right);
      const ok = pick === right, near = !ok && dirN() === 8 && i >= 0 && Math.min((i - j + 8) % 8, (j - i + 8) % 8) === 1;
      $("#ansOpts").querySelectorAll(".opt").forEach((b) => { b.disabled = true; if (b.dataset.d === right) b.classList.add("right"); else if (b.dataset.d === pick) b.classList.add("wrong"); });
      gTags.innerHTML = ""; this.mark(q, true); setVB();
      ok ? sfx.ok() : sfx.no();
      endRound({ pts: ok ? 100 : near ? 40 : 0, ok, tries: ok ? 0 : near ? 1 : 3, badge: ok ? null : near ? ["late", "△ 가까워요"] : ["miss", "✕ 틀림"],
        msg: `${ok ? "맞아요!" : near ? "아깝네요." : "아쉬워요."} ${q.dir.a.name}에서 보면 ${josa(q.dir.b.name, "은", "는")} ${right}쪽이에요.`, kind: ok ? "ok" : "no" });
    },
    skip() { this.answer(null); },
    review(q) { clearMap(); this.mark(q, true); setVB(); },
    legend: '<span><i class="k-here"></i>기준</span><span><i class="k-b"></i>찾을 곳</span>',
    how: "주황으로 칠한 곳(기준)에서 보면 파랑으로 칠한 곳이 어느 쪽에 있는지 방위표에서 골라요. 지도의 위쪽이 북쪽이에요. 8방위에서 바로 옆 방위를 고르면 점수를 조금 받아요. 한 판에 열 문제예요.",
  };

  // ───── 순서대로 놓기 ─────
  const ordScope = () => (M.id === "world" || G.ordScope === "unit" ? "unit" : "sido"); // 모르는 값(#order?scope=zzz)은 시도: 전에는 그대로 써서 범위가 비고 시작하기가 안 먹었음
  const ordMetric = () => (G.metric === "pop" ? "pop" : "area");
  function ordItems() {
    const st = S(), m = ordMetric(), pop = m === "pop";
    return places(ordScope()).map((p) => {
      if (M.id === "world") return { ...p, val: pop ? wpop(p.codes[0]) : p.km2 };
      const r = ordScope() === "sido" ? (st.sido || {})[p.name] : (st.unit || {})[p.name];
      return { ...p, val: r ? (pop ? r.pop : r.km2) : null };
    }).filter((p) => p.val);
  }
  const LET = ["가", "나", "다", "라"];
  E.order = {
    rounds: 6, free: true, fresh: true, wait: true, unitWord: "문제", ready: () => true,
    scope: () => `${ordScope()}${ordMetric()}`,
    menu(box) {
      if (M.id === "world") {
        const w = seg("ordMet", "무엇으로 줄 세울까요?", [["area", "넓이"], ["pop", "인구"]], ordMetric(), (v) => (G.metric = v));
        box.innerHTML = w.h + `<p class="hint">${ordMetric() === "pop" ? `인구: ${WP_NOTE}` : "세계 나라의 넓이는 지도 경계로 계산한 값이라 공식 넓이와 조금 달라요."}</p>`; w.bind(); return;
      }
      const st = S();
      const a = seg("ordMet", "무엇으로 줄 세울까요?", [["area", "넓이"], ["pop", "인구"]], ordMetric(), (v) => (G.metric = v));
      const b = seg("ordScopeSeg", "어디끼리 견줄까요?", [["sido", "시도"], ["unit", "시군구"]], ordScope(), (v) => (G.ordScope = v));
      box.innerHTML = a.h + b.h + (st.asOf ? `<p class="hint">넓이: ${st.asOf.area} · 인구: ${st.asOf.pop}</p>` : ""); a.bind(); b.bind();
    },
    pool() {
      const it = ordItems(), out = [], used = new Set();
      for (let t = 0; out.length < 8 && t < 4000; t++) {
        const four = shuffle(it.slice()).slice(0, 4); if (four.length < 4) break;
        const s = four.slice().sort((x, y) => y.val - x.val);
        if (s.some((x, i) => i && s[i - 1].val / x.val < 1.15)) continue;
        if (M.id !== "world" && ordScope() === "unit" && s[0].val / s[3].val > 60) continue; // 너무 뻔한 넷은 빼기
        const k = s.map((x) => x.key).sort().join(); if (used.has(k)) continue; used.add(k);
        out.push({ title: four.map((x) => x.name).join(" · "), sub: ordMetric() === "pop" ? "인구" : "넓이", groupLv: false, groups: [s[0].codes], label: s.map((x) => x.name).join(" > "), key: "ord" + k, ord: { four, sorted: s } });
      }
      return out;
    },
    mark(q, done) {
      const { four, sorted } = q.ord;
      four.forEach((p, i) => { elsOf(p.codes).forEach((e) => e.classList.add(done ? "bside" : "here")); gTags.append(el("circle", { cx: p.x, cy: p.y, class: "pin a", "data-r": 5 }));
        tag(done ? `${sorted.indexOf(p) + 1}. ${p.name}` : `${LET[i]} ${p.name}`, p.x, p.y, ""); });
      fitPlaces(four, 0.25);
    },
    ask(q) {
      const pop = ordMetric() === "pop"; st = [];
      $("#pName").textContent = pop ? "사람이 많은 차례대로 눌러요" : "넓은 차례대로 눌러요"; $("#pName").classList.add("mid");
      $("#pAsk").textContent = `가장 ${pop ? "많은" : "넓은"} 곳부터 네 곳을 차례로 눌러요. 다시 누르면 그 뒤로 고른 것이 빠져요.`; $("#triesT").textContent = "네 곳을 모두 고르면 채점해요";
      this.mark(q);
      optsBox(`<ol class="ord-list">${q.ord.four.map((p, i) => `<li><button class="opt ord" data-i="${i}"><span class="rank" aria-hidden="true"></span>${LET[i]} ${esc(p.name)}</button></li>`).join("")}</ol>`,
        (btn) => this.pick(+btn.dataset.i));
    },
    click(u) { const i = cur().ord.four.findIndex((p) => p.codes.includes(u.c)); if (i >= 0) this.pick(i); },
    pick(i) {
      const k = st.indexOf(i); if (k >= 0) st = st.slice(0, k); else st.push(i);
      $("#ansOpts").querySelectorAll(".ord").forEach((b) => { const r = st.indexOf(+b.dataset.i); b.querySelector(".rank").textContent = r >= 0 ? r + 1 : ""; b.setAttribute("aria-pressed", String(r >= 0)); b.setAttribute("aria-label", `${b.textContent.trim()}${r >= 0 ? `, ${r + 1}번째` : ""}`); });
      if (st.length === 4) this.check();
    },
    check(skip) {
      const q = cur(), { four, sorted } = q.ord, pop = ordMetric() === "pop", f = pop ? fmtPop : M.id === "world" ? fmtArea : fmtArea;
      const right = skip ? 0 : st.filter((i, r) => sorted[r] === four[i]).length, ok = right === 4;
      $("#ansOpts").querySelectorAll(".ord").forEach((b) => { const i = +b.dataset.i, r = sorted.indexOf(four[i]); b.disabled = true; b.querySelector(".rank").textContent = r + 1;
        b.classList.add(st[r] === i ? "right" : "wrong"); b.insertAdjacentHTML("beforeend", `<small>${f(four[i].val)}</small>`); });
      gTags.innerHTML = ""; this.mark(q, true); setVB();
      ok ? sfx.ok() : sfx.no();
      endRound({ pts: right * 25, ok, tries: ok ? 0 : right >= 2 ? 1 : 3, badge: ok ? null : right >= 2 ? ["late", `△ ${right}/4`] : ["miss", `✕ ${right}/4`],
        msg: `${ok ? "모두 맞았어요!" : `네 곳 중 ${right}곳의 차례를 맞혔어요.`} ${sorted.map((x) => x.name).join(" > ")}`, kind: ok ? "ok" : "no" });
    },
    skip() { this.check(true); },
    review(q) { clearMap(); this.mark(q, true); setVB(); },
    legend: '<span><i class="k-here"></i>줄 세울 곳</span>',
    how: "지도에 칠한 네 곳을 넓이(또는 인구)가 큰 차례대로 눌러요. 보기 단추나 지도에서 눌러도 돼요. 잘못 눌렀으면 그 곳을 다시 누르면 빠져요. 차례가 맞은 곳마다 25점이에요. 한 판에 여섯 문제예요.",
  };
  let st = [];

  // ───── 어느 대륙일까 ─────
  const SPLIT = new Set(["RUS", "TUR", "KAZ", "AZE", "GEO", "ARM", "EGY", "CYP", "PAN", "TTO", "IDN", "TLS", "PNG"]); // 두 대륙에 걸치거나 나누는 기준이 여러 가지인 나라
  window.CONT_SPLIT = SPLIT; // 단서 모아 찾기(js/explore.js)도 씀
  const CONTS = ["as", "eu", "af", "na", "sa", "oc"];
  const contHide = () => G.contHide === 1;
  E.cont = {
    rounds: 10, free: true, fresh: true, wait: true, unitWord: "문제", ready: () => true,
    scope: () => (contHide() ? "hide" : "show"),
    menu(box) {
      if (M.id !== "world") { const a = seg("contSeg", "시군구 이름", [["0", "보여 주기"], ["1", "가리기(어려움)"]], contHide() ? "1" : "0", (v) => (G.contHide = +v)); box.innerHTML = a.h + '<p class="hint">이름이 같은 구(중구·동구 등)와 세종은 문제로 내지 않아요.</p>'; a.bind(); return; }
      const a = seg("contSeg", "나라 이름", [["0", "보여 주기"], ["1", "가리기(어려움)"]], contHide() ? "1" : "0", (v) => (G.contHide = +v));
      box.innerHTML = a.h + '<p class="hint">6대륙: 아시아·유럽·아프리카·북아메리카·남아메리카·오세아니아. 두 대륙에 걸친 나라(러시아·튀르키예·이집트 등)는 문제로 내지 않아요.</p>'; a.bind();
    },
    pool() {
      if (M.id !== "world") return M.units.filter((u) => isQuiz(u) && nameCount[u.n] === 1 && unitsOf(u.g).length > 1 && !u.n.includes(groupBy[u.g].short.slice(0, 2))) // 어느 시도일까: 이름이 겹치는 구, 시 하나뿐인 세종, 이름에 시도 이름이 든 곳(부산진구 등)은 뺌
        .map((u) => ({ title: u.n, sub: "시도", groupLv: false, groups: [[u.c]], label: u.n, key: "ct" + u.c, ct: u }));
      return M.units.filter((u) => isQuiz(u) && CONTS.includes(u.g) && !SPLIT.has(u.c))
        .map((u) => ({ title: u.n, sub: "대륙", groupLv: false, groups: [[u.c]], label: u.n, key: "ct" + u.c, ct: u }));
    },
    mark(u) {
      elsOf([u.c]).forEach((e) => e.classList.add("here"));
      gTags.append(el("circle", { cx: u.x, cy: u.y, class: "pin a", "data-r": 6 }));
      if (M.id !== "world") return fitHome();
      const w = M.w * 0.42, h = w * 0.62; fitBox({ x: u.x - w / 2, y: u.y - h / 2, width: w, height: h }, 0); // 둘레 대륙이 함께 보이게
    },
    ask(q) {
      const u = q.ct, w = M.id === "world", what = w ? "대륙" : "시도", thing = w ? "나라" : "곳";
      $("#pName").textContent = contHide() ? `칠한 ${josa(thing, "은", "는")} 어느 ${what}에 있을까요?` : `${josa(u.n, "은", "는")} 어느 ${what}에 있을까요?`; $("#pName").classList.add("mid");
      $("#pAsk").textContent = `지도에 주황으로 칠한 ${josa(thing, "을", "를")} 보고 ${josa(what, "을", "를")} 골라요.`; $("#triesT").textContent = "한 번에 하나만 골라요";
      this.mark(u);
      // 시도는 보기 4개: 정답 + 맞닿은 시도(헷갈리게) + 나머지
      const opts = w ? CONTS : shuffle([u.g, ...shuffle(groupNb(u.g)).slice(0, 2), ...shuffle(M.groups.filter((g) => g.c !== u.g && isQuiz(g)).map((g) => g.c))].filter((c, i, a) => a.indexOf(c) === i).slice(0, 4));
      optsBox(`<div class="cont-opts">${opts.map((c) => `<button class="opt" data-c="${c}">${M.groups.find((g) => g.c === c).n}</button>`).join("")}</div>`, (b) => this.answer(b.dataset.c));
    },
    answer(c) {
      const u = cur().ct, ok = c === u.g, gname = M.groups.find((g) => g.c === u.g).n;
      $("#ansOpts").querySelectorAll(".opt").forEach((b) => { b.disabled = true; if (b.dataset.c === u.g) b.classList.add("right"); else if (b.dataset.c === c) b.classList.add("wrong"); });
      tag(u.n, u.x, u.y, ok ? "ok" : "bad"); setVB();
      ok ? sfx.ok() : sfx.no();
      endRound({ pts: ok ? 100 : 0, ok, tries: ok ? 0 : 3, badge: ok ? null : ["miss", "✕ 틀림"], msg: `${ok ? "맞아요!" : "아쉬워요."} ${josa(u.n, "은", "는")} ${gname}에 있어요.`, kind: ok ? "ok" : "no" });
    },
    skip() { this.answer(null); },
    review(q) { clearMap(); this.mark(q.ct); tag(q.ct.n, q.ct.x, q.ct.y, "ok"); setVB(); },
    legend: '<span><i class="k-here"></i>문제 나라</span>',
    how: "지도에 주황으로 칠한 나라가 6대륙 중 어디에 있는지 골라요. '나라 이름 가리기'를 고르면 이름 없이 지도만 보고 맞혀요. 한 판에 열 문제예요.",
  };
})();

// 연표 놓기(역사 탐방): 역사의 현장 문제 넷을 일어난 차례(오래된 것부터)로 놓기. 지도에는 그 일이 일어난 곳을 가·나·다·라로 표시
//   data/history.js의 t(해)가 있는 문제만 씀. 이웃한 차례끼리 해가 같으면 안 냄(어림한 해 tApprox는 300년 넘게 차이 날 때만)
(() => {
  const E = window.ENGINES;
  const LET = ["가", "나", "다", "라"];
  const H = () => (window.HIST_Q || []).filter((q) => q.t != null);
  const era = () => G.tlEra || "전체";
  const yearT = (q) => q.ty || (q.t < 0 ? `기원전 ${(-q.t).toLocaleString("ko-KR")}년 무렵` : q.tApprox ? `${q.t}년 무렵` : `${Math.floor(q.t)}년`);
  const at = (q) => { const u = q.lv === "sido" ? null : unitByLabel(q.a[0]); if (u) return { codes: [u.c], x: u.x, y: u.y }; const g = groupByName[q.a[0]]; return g ? { codes: unitsOf(g.c).map((x) => x.c), x: g.x, y: g.y } : null; };
  let st = [];
  E.timeline = {
    rounds: 6, free: true, fresh: true, wait: true, unitWord: "문제", ready: () => H().length >= 8,
    scope: () => era(),
    menu(box) {
      const eras = ["전체", ...new Set(H().map((q) => q.era))].filter((e) => e === "전체" || H().filter((q) => q.era === e && !q.tApprox).length >= 5);
      if (!eras.includes(era())) G.tlEra = "전체";
      box.innerHTML = `<div><p class="label">어느 시대에서 낼까요?</p><div class="chips" id="tlEra">${eras.map((e) => `<button class="chip" data-e="${e}" aria-pressed="${e === era()}">${e === "전체" ? "모든 시대" : e}</button>`).join("")}</div>
        <p class="hint">한 시대만 고르면 가까운 때끼리 견줘서 더 어려워요.</p></div>`;
      $("#tlEra").onclick = (e) => { const b = e.target.closest("button"); if (b) { G.tlEra = b.dataset.e; paintMenu(); } };
    },
    pool() {
      const list = H().filter((q) => era() === "전체" || q.era === era()), out = [], used = new Set();
      for (let t = 0; out.length < 8 && t < 5000; t++) {
        const four = shuffle(list.slice()).slice(0, 4); if (four.length < 4) break;
        const s = four.slice().sort((a, b) => a.t - b.t);
        if (s.some((x, i) => i && (Math.floor(x.t) === Math.floor(s[i - 1].t) || ((x.tApprox || s[i - 1].tApprox) && x.t - s[i - 1].t < 300)))) continue;
        if (era() === "전체" && new Set(four.map((q) => q.era)).size < 3) continue; // 모든 시대: 적어도 세 시대가 섞이게
        const k = s.map((q) => q.id).join(); if (used.has(k)) continue; used.add(k);
        const ps = four.map(at); if (ps.some((p) => !p)) continue;
        out.push({ title: "연표 놓기", sub: era() === "전체" ? "모든 시대" : era(), groupLv: false, groups: [ps[0].codes], label: s.map((q) => q.k).join(" → "), key: "tl" + k, tl: { four, sorted: s, ps } });
      }
      return out;
    },
    mark(q, done) {
      const { four, sorted, ps } = q.tl;
      four.forEach((h, i) => { const p = ps[i]; elsOf(p.codes).forEach((e) => e.classList.add(done ? "bside" : "here"));
        gTags.append(el("circle", { cx: p.x, cy: p.y, class: "pin a", "data-r": 5 })); tag(done ? `${sorted.indexOf(h) + 1}번째 · ${LET[i]}` : LET[i], p.x, p.y, ""); }); // 지도에는 짧게(겹치지 않게), 내용은 보기 단추에
      fitBox(boxOf(elsOf(ps.flatMap((p) => p.codes))), 0.25);
    },
    ask(q) {
      st = [];
      $("#pName").textContent = "오래된 일부터 차례로 눌러요"; $("#pName").classList.add("mid");
      $("#pAsk").textContent = "가장 먼저 일어난 일부터 네 가지를 차례로 눌러요. 다시 누르면 그 뒤로 고른 것이 빠져요. 지도에 그 일이 일어난 곳이 있어요.";
      $("#triesT").textContent = "네 가지를 모두 고르면 채점해요";
      this.mark(q);
      $("#ansBox").hidden = false; $("#ansType").hidden = true; $("#ansOpts").hidden = false;
      $("#ansOpts").innerHTML = `<ol class="ord-list">${q.tl.four.map((h, i) => `<li><button class="opt ord tl" data-i="${i}"><span class="rank" aria-hidden="true"></span><span>${LET[i]} ${esc(h.te || h.k)}</span></button></li>`).join("")}</ol>`;
      $("#ansOpts").onclick = (e) => { const b = e.target.closest("button"); if (b && !b.disabled && G.on && !busy) this.pick(+b.dataset.i); };
    },
    click(u) { const i = cur().tl.ps.findIndex((p) => p.codes.includes(u.c)); if (i >= 0) this.pick(i); },
    pick(i) {
      const k = st.indexOf(i); if (k >= 0) st = st.slice(0, k); else st.push(i);
      $("#ansOpts").querySelectorAll(".ord").forEach((b) => { const r = st.indexOf(+b.dataset.i); b.querySelector(".rank").textContent = r >= 0 ? r + 1 : ""; b.setAttribute("aria-pressed", String(r >= 0)); });
      if (st.length === 4) this.check();
    },
    check(skip) {
      const q = cur(), { four, sorted } = q.tl;
      const right = skip ? 0 : st.filter((i, r) => sorted[r] === four[i]).length, ok = right === 4;
      $("#ansOpts").querySelectorAll(".ord").forEach((b) => { const i = +b.dataset.i, r = sorted.indexOf(four[i]); b.disabled = true; b.querySelector(".rank").textContent = r + 1;
        b.classList.add(st[r] === i ? "right" : "wrong"); b.insertAdjacentHTML("beforeend", `<small>${yearT(four[i])}</small>`); });
      gTags.innerHTML = ""; this.mark(q, true); setVB();
      ok ? sfx.ok() : sfx.no();
      endRound({ pts: right * 25, ok, tries: ok ? 0 : right >= 2 ? 1 : 3, badge: ok ? null : right >= 2 ? ["late", `△ ${right}/4`] : ["miss", `✕ ${right}/4`],
        msg: `${ok ? "모두 맞았어요!" : `네 가지 중 ${right}가지의 차례를 맞혔어요.`} ${sorted.map((h) => `${h.k}(${yearT(h)})`).join(" → ")}`, kind: ok ? "ok" : "no" });
    },
    skip() { this.check(true); },
    review(q) { clearMap(); this.mark(q, true); setVB(); },
    legend: '<span><i class="k-here"></i>일어난 곳</span>',
    how: "역사 속 네 가지 일을 오래된 것부터 차례로 눌러요. 지도에는 그 일이 일어난 곳이 가·나·다·라로 표시돼요. 차례가 맞은 것마다 25점이에요. 한 판에 여섯 문제예요.",
  };
})();

// 국기 고르기(flagpick): 지도에 칠한 나라의 국기를 보기 4개 중에서 고르기. 헷갈리게 같은 대륙 나라 국기를 섞음
// 60초 빨리 찾기(rush): 60초 동안 나오는 이름을 지도에서 찾기. 맞히면 바로 다음 이름, 틀려도 기회를 잃지 않음(시간만 흘러감)
(() => {
  const E = window.ENGINES;
  E.flagpick = {
    rounds: 10, free: true, fresh: true, wait: true, unitWord: "문제", ready: () => true,
    pool() { return M.units.filter((u) => isQuiz(u) && u.a2 && u.g !== "an").map((u) => ({ title: u.n, sub: "국기", groupLv: false, groups: [[u.c]], label: u.n, key: "fp" + u.c, fp: u })); },
    ask(q) {
      const u = q.fp, same = shuffle(M.units.filter((v) => v !== u && isQuiz(v) && v.a2 && v.g === u.g)), other = shuffle(M.units.filter((v) => v !== u && isQuiz(v) && v.a2 && v.g !== u.g));
      const opts = shuffle([u, ...same.slice(0, 2), ...other.slice(0, 3 - Math.min(2, same.length))].slice(0, 4));
      $("#pName").textContent = `${u.n}의 국기는?`; $("#pName").classList.add("mid");
      $("#pAsk").textContent = "지도에 주황으로 칠한 나라의 국기를 골라요."; $("#triesT").textContent = "한 번에 하나만 골라요";
      elsOf([u.c]).forEach((e) => e.classList.add("here")); gTags.append(el("circle", { cx: u.x, cy: u.y, class: "pin a", "data-r": 6 }));
      const w = M.w * 0.42, h = w * 0.62; fitBox({ x: u.x - w / 2, y: u.y - h / 2, width: w, height: h }, 0);
      $("#ansBox").hidden = false; $("#ansType").hidden = true; $("#ansOpts").hidden = false;
      $("#ansOpts").innerHTML = `<div class="flag-opts">${opts.map((v) => `<button class="opt fopt" data-c="${v.c}" aria-label="${esc(v.n)} 국기"><img src="flags/${v.a2}.svg" alt="" width="120" height="90"><span class="fname" hidden>${esc(v.n)}</span></button>`).join("")}</div>`;
      $("#ansOpts").onclick = (e) => { const b = e.target.closest("button"); if (b && !b.disabled && G.on && !busy) this.answer(b.dataset.c); };
    },
    answer(c) {
      const u = cur().fp, ok = c === u.c;
      $("#ansOpts").querySelectorAll(".fopt").forEach((b) => { b.disabled = true; b.querySelector(".fname").hidden = false; if (b.dataset.c === u.c) b.classList.add("right"); else if (b.dataset.c === c) b.classList.add("wrong"); });
      tag(u.n, u.x, u.y, ok ? "ok" : "bad"); setVB(); ok ? sfx.ok() : sfx.no();
      const pick = c && c !== u.c ? unitBy[c] : null;
      endRound({ pts: ok ? 100 : 0, ok, tries: ok ? 0 : 3, badge: ok ? null : ["miss", "✕ 틀림"], msg: ok ? `맞아요! ${u.n}의 국기예요.` : `아쉬워요.${pick ? ` 고른 것은 ${pick.n}의 국기예요.` : ""} 초록 테두리가 ${u.n}의 국기예요.`, kind: ok ? "ok" : "no" });
    },
    skip() { this.answer(null); },
    review(q) { clearMap(); const u = q.fp; elsOf([u.c]).forEach((e) => e.classList.add("here")); tag(u.n, u.x, u.y, "ok"); const w = M.w * 0.42, h = w * 0.62; fitBox({ x: u.x - w / 2, y: u.y - h / 2, width: w, height: h }, 0); },
    legend: '<span><i class="k-here"></i>문제 나라</span>',
    how: "지도에 주황으로 칠한 나라의 국기를 보기 4개 중에서 골라요. 같은 대륙 나라의 국기가 섞여 있어서 헷갈릴 수 있어요. 한 판에 열 문제예요.",
  };

  const SEC = 60;
  let left = SEC, missN = 0;
  E.rush = {
    rounds: 999, unitWord: "곳", ready: () => true,
    clock(ms) {
      left = Math.max(0, SEC - ms / 1000);
      if (left <= 0 && G.on) setTimeout(() => G.on && finish(), 0);
      $("#triesT").textContent = `남은 시간 ${Math.ceil(left)}초`;
      return `${Math.ceil(left)}초`;
    },
    pool() {
      if (G.lv === 1) return M.groups.filter(isQuiz).map((s) => fromName("group", s.c));
      return (G.lv === 2 ? unitsOf(curGrp()) : M.units).filter(isQuiz).map((u) => fromName("unit", u.c));
    },
    ask(q) {
      if (qi === 0) { left = SEC; missN = 0; }
      $("#pAsk").textContent = "이름을 보고 지도에서 빨리 눌러요. 모르면 '넘기기'를 눌러요.";
      $("#triesT").textContent = `남은 시간 ${Math.ceil(left)}초`;
    },
    click(u, p) {
      const q = cur(), hit = q.groups[0].includes(u.c);
      if (!hit) { missN++; sfx.no(); const els = q.groupLv ? unitsOf(u.g).map((v) => v.el) : [u.el]; els.forEach((e) => { e.classList.add("wrong"); setTimeout(() => e.classList.remove("wrong"), 500); });
        tag(placeName(u), p.x, p.y, "bad", 700); $("#feedback").textContent = `여기는 ${josa(placeName(u), "이에요", "예요")}.`; $("#feedback").className = "feedback no"; return; }
      sfx.ok(); elsOf(q.groups[0]).forEach((e) => e.classList.add("g1")); tag(q.label, p.x, p.y, "ok", 700);
      addScore(100); log.push({ q, tries: 0, ok: true }); $("#score").textContent = scoreText();
      $("#feedback").textContent = `맞아요! ${q.label}`; $("#feedback").className = "feedback ok";
      if (qi + 1 >= Q.length) return finish(); qi++; ask();
    },
    skip() {
      const q = cur(); log.push({ q, tries: 3, ok: false, badge: ["miss", "넘김"] }); sfx.no();
      elsOf(q.groups[0]).forEach((e) => { e.classList.add("wrong"); setTimeout(() => e.classList.remove("wrong"), 600); });
      $("#feedback").textContent = `${josa(q.label, "은", "는")} 빨갛게 반짝인 곳이에요.`; $("#feedback").className = "feedback no";
      if (qi + 1 >= Q.length) return finish(); qi++; ask();
    },
    skipText: "넘기기",
    legend: '<span><i class="k-ok"></i>찾은 곳</span>',
    how: "60초 동안 나오는 이름을 지도에서 빨리 찾아요. 맞히면 바로 다음 이름이 나와요. 잘못 눌러도 기회는 줄지 않지만 시간이 흘러가요. 모르면 '넘기기'를 눌러요. 찾은 곳마다 100점이에요.",
  };
})();

// 어느 시대일까(역사 탐방): 역사의 현장 하나(이름 + 지도에 일어난 곳)를 보고 7시대 중 언제인지 고르기
(() => {
  const ERAS = ["선사", "삼국·가야", "남북국", "고려", "조선", "개항·일제 강점기", "광복 이후"];
  const at = (q) => { const u = q.lv === "sido" ? null : unitByLabel(q.a[0]); if (u) return { codes: [u.c], x: u.x, y: u.y }; const g = groupByName[q.a[0]]; return g ? { codes: unitsOf(g.c).map((x) => x.c), x: g.x, y: g.y } : null; };
  window.ENGINES.era = {
    rounds: 10, free: true, fresh: true, wait: true, unitWord: "문제", ready: () => (window.HIST_Q || []).length >= 10,
    pool() { return (window.HIST_Q || []).filter((q) => ERAS.includes(q.era) && at(q)).map((q) => ({ title: q.k, sub: "시대", groupLv: false, groups: [at(q).codes], label: q.k, ex: q.ex, key: "era" + q.id, er: q })); },
    mark(q) { const p = at(q.er); elsOf(p.codes).forEach((e) => e.classList.add("here")); gTags.append(el("circle", { cx: p.x, cy: p.y, class: "pin a", "data-r": 5 })); fitHome(); return p; },
    ask(q) {
      $("#pName").classList.toggle("mid", q.er.k.length > 8);
      $("#pAsk").textContent = "이 유적·사건은 어느 시대의 것일까요? 지도에 그 자리가 있어요."; $("#triesT").textContent = "한 번에 하나만 골라요";
      this.mark(q);
      $("#ansBox").hidden = false; $("#ansType").hidden = true; $("#ansOpts").hidden = false;
      $("#ansOpts").innerHTML = `<div class="era-opts">${ERAS.map((e, i) => `<button class="opt" data-i="${i}"><small>${i + 1}</small> ${e}</button>`).join("")}</div>`;
      $("#ansOpts").onclick = (e) => { const b = e.target.closest("button"); if (b && !b.disabled && G.on && !busy) this.answer(+b.dataset.i); };
    },
    answer(i) {
      const q = cur().er, r = ERAS.indexOf(q.era), ok = i === r, near = i != null && Math.abs(i - r) === 1;
      $("#ansOpts").querySelectorAll(".opt").forEach((b) => { b.disabled = true; if (+b.dataset.i === r) b.classList.add("right"); else if (+b.dataset.i === i) b.classList.add("wrong"); });
      const p = at(q); tag(q.k, p.x, p.y, ok ? "ok" : "bad"); setVB(); ok ? sfx.ok() : sfx.no();
      endRound({ pts: ok ? 100 : near ? 30 : 0, ok, tries: ok ? 0 : near ? 1 : 3, badge: ok ? null : near ? ["late", "△ 바로 옆 시대"] : ["miss", "✕ 틀림"],
        msg: `${ok ? "맞아요!" : near ? "아깝네요, 바로 옆 시대예요." : "아쉬워요."} ${q.k}: ${q.era} (${q.ty || q.y})`, kind: ok ? "ok" : "no" });
    },
    skip() { this.answer(null); },
    review(q) { clearMap(); const p = this.mark(q); tag(q.er.k, p.x, p.y, "ok"); setVB(); },
    legend: '<span><i class="k-here"></i>일어난 곳</span>',
    how: "역사의 현장(유적·사건) 이름과 지도 속 자리를 보고 일곱 시대 중 언제인지 골라요. 바로 옆 시대를 고르면 점수를 조금 받아요. 맞히거나 틀리면 해설이 나와요. 한 판에 열 문제예요.",
  };
})();

// 어느 반구일까(세계): 칠한 나라가 적도의 북쪽(북반구)·남쪽(남반구), 본초 자오선의 동쪽(동반구)·서쪽(서반구) 중 어디인지 고르기
//   적도·본초 자오선·180° 경선을 지도에 굵게 그림. 이 선에 걸친 나라(브라질·영국·러시아 등)는 문제로 내지 않음
//   '남북만'은 보기 둘, '남북+동서'는 보기 넷(반만 맞히면 50점)
(() => {
  const r = Math.PI / 180;
  const mode = () => (G.hemiMode === 2 ? 2 : 1);
  // 화면 좌표 ↔ 경위도(밀러 도법). 경도는 지도 왼쪽 끝부터 이어지게(-30°~330°)
  const lonOf = (x) => { const g = M.geo; return g.lon0 + ((x / g.K + g.minx) / g.R) / r; };
  const latOf = (y) => { const g = M.geo; return (2.5 * Math.atan(Math.exp((0.8 * (g.maxy - y / g.K)) / g.R)) - 0.625 * Math.PI) / r; };
  const xOf = (lon) => { const g = M.geo, dl = (((lon - g.lon0) % 360) + 540) % 360 - 180; return (g.R * dl * r - g.minx) * g.K; };
  const yOf = (lat) => { const g = M.geo; return (g.maxy - g.R * 1.25 * Math.log(Math.tan(Math.PI / 4 + 0.4 * lat * r))) * g.K; };
  const NAMES = { N: "북반구", S: "남반구", E: "동반구", W: "서반구" };
  function hemiOf(u) {
    const e = elsOf([u.c]); if (!e.length) return null;
    const b = boxOf(e); if (!b || b.width > M.w * 0.4) return null; // 지도 끝에서 잘려 양쪽에 걸친 나라
    const la1 = latOf(b.y + b.height), la2 = latOf(b.y), lo1 = lonOf(b.x), lo2 = lonOf(b.x + b.width);
    if (la1 < 1 && la2 > -1) return null; // 적도에 걸침
    const cross = (L) => [L - 360, L, L + 360].some((v) => lo1 < v + 1 && lo2 > v - 1);
    if (cross(0) || cross(180)) return null; // 본초 자오선·180° 경선에 걸침
    const lon = (((lonOf(u.x) % 360) + 360) % 360);
    return { ns: la2 > 0 ? "N" : "S", ew: lon < 180 ? "E" : "W" };
  }
  window.ENGINES.hemi = {
    rounds: 10, free: true, fresh: true, wait: true, unitWord: "문제", ready: () => true,
    scope: () => "m" + mode(),
    menu(box) {
      const items = [["1", "남북만(쉬움)"], ["2", "남북+동서"]];
      box.innerHTML = `<div><p class="label">무엇을 맞힐까요?</p><div class="chips seg" id="hemiSeg">${items.map(([v, t]) => `<button class="chip" data-v="${v}" aria-pressed="${+v === mode()}">${t}</button>`).join("")}</div></div>` +
        '<p class="hint">적도의 북쪽은 북반구, 남쪽은 남반구예요. 본초 자오선(경도 0°)에서 동쪽으로 180°까지는 동반구, 서쪽은 서반구예요. 선에 걸친 나라는 문제로 내지 않아요.</p>';
      $("#hemiSeg").onclick = (e) => { const b = e.target.closest("button"); if (b) { G.hemiMode = +b.dataset.v; paintMenu(); } };
    },
    pool() {
      return M.units.filter((u) => isQuiz(u) && u.g !== "an").map((u) => ({ u, h: hemiOf(u) })).filter((o) => o.h)
        .map(({ u, h }) => ({ title: u.n, sub: "반구", groupLv: false, groups: [[u.c]], label: u.n, key: "hm" + u.c, hm: { u, h } }));
    },
    lines() {
      const y0 = yOf(0), xs = [xOf(0), xOf(180)];
      gTags.append(el("path", { d: `M${-M.w} ${y0}H${2 * M.w}`, class: "hemi-line" }), ...xs.flatMap((x) => [x - M.w, x, x + M.w]).map((x) => el("path", { d: `M${x} ${-M.h}V${2 * M.h}`, class: "hemi-line" }))); // 지도 끝을 넘어 이어 보여도 선이 끊기지 않게
      const lab = (t, x, y, anchor) => { const e = el("text", { x, y, class: "glab hemi-lab", "text-anchor": anchor || "start", "data-fs": 13, "data-ay": y, "data-off": 4 }); e.textContent = t; gTags.append(e); };
      lab("적도", M.w * 0.02, y0); lab("본초 자오선(0°)", xs[0] + 4, yOf(66)); lab("180°", xs[1] + 4, yOf(66));
    },
    mark(q) {
      const { u } = q.hm; this.lines();
      elsOf([u.c]).forEach((e) => e.classList.add("here"));
      gTags.append(el("circle", { cx: u.x, cy: u.y, class: "pin a", "data-r": 6 }));
      fitHome();
    },
    ask(q) {
      $("#pName").textContent = `${josa(q.hm.u.n, "은", "는")} 어느 반구에 있을까요?`; $("#pName").classList.add("mid");
      $("#pAsk").textContent = mode() === 2 ? "적도와 본초 자오선을 보고 남북·동서 반구를 함께 골라요." : "적도(가로 굵은 선)를 보고 북반구인지 남반구인지 골라요.";
      $("#triesT").textContent = "한 번에 하나만 골라요";
      this.mark(q);
      const opts = mode() === 2 ? ["NE", "NW", "SE", "SW"] : ["N", "S"];
      $("#ansBox").hidden = false; $("#ansType").hidden = true; $("#ansOpts").hidden = false;
      $("#ansOpts").innerHTML = `<div class="cont-opts">${opts.map((o) => `<button class="opt" data-v="${o}">${[...o].map((c) => NAMES[c]).join(" · ")}</button>`).join("")}</div>`;
      $("#ansOpts").onclick = (e) => { const b = e.target.closest("button"); if (b && !b.disabled && G.on && !busy) this.answer(b.dataset.v); };
    },
    answer(v) {
      const { u, h } = cur().hm, right = mode() === 2 ? h.ns + h.ew : h.ns;
      const hit = v ? [...v].filter((c, i) => c === right[i]).length : 0, ok = v === right, half = !ok && mode() === 2 && hit === 1;
      $("#ansOpts").querySelectorAll(".opt").forEach((b) => { b.disabled = true; if (b.dataset.v === right) b.classList.add("right"); else if (b.dataset.v === v) b.classList.add("wrong"); });
      tag(u.n, u.x, u.y, ok ? "ok" : "bad"); setVB(); ok ? sfx.ok() : sfx.no();
      const rn = [...right].map((c) => NAMES[c]).join("·");
      endRound({ pts: ok ? 100 : half ? 50 : 0, ok, tries: ok ? 0 : half ? 1 : 3, badge: ok ? null : half ? ["late", "△ 반만 맞음"] : ["miss", "✕ 틀림"],
        msg: `${ok ? "맞아요!" : half ? "반만 맞았어요." : "아쉬워요."} ${josa(u.n, "은", "는")} ${rn}에 있어요.`, kind: ok ? "ok" : "no" });
    },
    skip() { this.answer(null); },
    review(q) { clearMap(); this.mark(q); tag(q.hm.u.n, q.hm.u.x, q.hm.u.y, "ok"); setVB(); },
    legend: '<span><i class="k-here"></i>문제 나라</span>',
    how: "지도에 주황으로 칠한 나라가 북반구인지 남반구인지(어려움: 동반구·서반구까지) 골라요. 적도와 본초 자오선이 굵은 선으로 보여요. 한 판에 열 문제예요.",
  };
})();

// 시대가 다른 하나(역사 탐방): 역사의 현장 넷 가운데 셋은 같은 시대, 하나만 다른 시대. 다른 하나 고르기
//   헷갈리지 않게 다른 하나는 두 시대 넘게 떨어진 시대에서만 고름(예: 조선 셋 + 삼국·가야 하나)
(() => {
  const ERAS = ["선사", "삼국·가야", "남북국", "고려", "조선", "개항·일제 강점기", "광복 이후"];
  const LET = ["가", "나", "다", "라"];
  const at = (q) => { const u = q.lv === "sido" ? null : unitByLabel(q.a[0]); if (u) return { codes: [u.c], x: u.x, y: u.y }; const g = groupByName[q.a[0]]; return g ? { codes: unitsOf(g.c).map((x) => x.c), x: g.x, y: g.y } : null; };
  const rnd = (a) => a[(Math.random() * a.length) | 0];
  window.ENGINES.odd = {
    rounds: 8, free: true, fresh: true, wait: true, unitWord: "문제", ready: () => (window.HIST_Q || []).length >= 20,
    pool() {
      const H = (window.HIST_Q || []).filter((q) => ERAS.includes(q.era) && at(q)), by = {};
      H.forEach((q) => (by[q.era] = by[q.era] || []).push(q));
      const big = ERAS.filter((e) => (by[e] || []).length >= 3), out = [], used = new Set();
      for (let t = 0; out.length < 14 && t < 2000; t++) {
        const A = rnd(big), far = ERAS.filter((e) => by[e] && Math.abs(ERAS.indexOf(e) - ERAS.indexOf(A)) >= 2); if (!far.length) continue;
        const three = shuffle(by[A].slice()).slice(0, 3), one = rnd(by[rnd(far)]), four = shuffle([...three, one]);
        const k = four.map((q) => q.id).sort().join(); if (used.has(k) || used.has("o" + one.id)) continue; used.add(k); used.add("o" + one.id);
        const ps = four.map(at);
        out.push({ title: "시대가 다른 하나", sub: "역사 탐방", groupLv: false, groups: [ps[four.indexOf(one)].codes], label: one.k, key: "od" + k, od: { four, one, era: A, ps } });
      }
      return out;
    },
    mark(q, done) {
      const { four, one, ps } = q.od;
      four.forEach((h, i) => { const p = ps[i]; elsOf(p.codes).forEach((e) => e.classList.add(done && h !== one ? "bside" : "here"));
        gTags.append(el("circle", { cx: p.x, cy: p.y, class: "pin a", "data-r": 5 })); tag(LET[i], p.x, p.y, done ? (h === one ? "bad" : "ok") : ""); });
      fitBox(boxOf(elsOf(ps.flatMap((p) => p.codes))), 0.25);
    },
    ask(q) {
      $("#pName").textContent = "시대가 다른 하나는?"; $("#pName").classList.add("mid");
      $("#pAsk").textContent = "넷 가운데 셋은 같은 시대의 유적·사건이에요. 시대가 다른 하나를 골라요. 지도에 일어난 곳이 가·나·다·라로 있어요.";
      $("#triesT").textContent = "한 번에 하나만 골라요";
      this.mark(q);
      $("#ansBox").hidden = false; $("#ansType").hidden = true; $("#ansOpts").hidden = false;
      $("#ansOpts").innerHTML = `<ol class="ord-list">${q.od.four.map((h, i) => `<li><button class="opt ord od" data-i="${i}"><span class="rank" aria-hidden="true">${LET[i]}</span><span>${esc(h.te || h.k)}</span></button></li>`).join("")}</ol>`;
      $("#ansOpts").onclick = (e) => { const b = e.target.closest("button"); if (b && !b.disabled && G.on && !busy) this.answer(+b.dataset.i); };
    },
    click(u) { const i = cur().od.ps.findIndex((p) => p.codes.includes(u.c)); if (i >= 0) this.answer(i); },
    answer(i) {
      const q = cur(), { four, one, era } = q.od, r = four.indexOf(one), ok = i === r;
      $("#ansOpts").querySelectorAll(".ord").forEach((b) => { const j = +b.dataset.i; b.disabled = true; if (j === r) b.classList.add("right"); else if (j === i) b.classList.add("wrong");
        b.insertAdjacentHTML("beforeend", `<small>${four[j].era}</small>`); });
      gTags.innerHTML = ""; this.mark(q, true); setVB(); ok ? sfx.ok() : sfx.no();
      endRound({ pts: ok ? 100 : 0, ok, tries: ok ? 0 : 3, badge: ok ? null : ["miss", "✕ 틀림"],
        msg: `${ok ? "맞아요!" : "아쉬워요."} ${josa(one.k, "은", "는")} ${one.era}, 나머지 셋은 ${era} 때예요.`, kind: ok ? "ok" : "no" });
    },
    skip() { this.answer(-1); },
    review(q) { clearMap(); this.mark(q, true); setVB(); },
    legend: '<span><i class="k-here"></i>일어난 곳</span>',
    how: "역사의 현장 넷 가운데 셋은 같은 시대예요. 시대가 다른 하나를 보기나 지도에서 골라요. 맞히거나 틀리면 넷의 시대가 모두 나와요. 한 판에 여덟 문제예요.",
  };
})();
