// 계절과 날씨(season) — 6사02-01 우리나라의 계절별 기후 특징을 자료에서 탐구하고, 기후변화로 인한 자연재해의 심각성을 이해한다
//   교육과정 적용 시 고려 사항: "기상청 누리집의 기후 관련 통계 자료와 그래프 활용", "기후·인구의 사실적 지식 습득 평가는 지양",
//   "초등학교에서는 지역별 기후 특징으로까지 확대하지 않는다" → 외우기 문제 없이, 그래프를 읽고 보기에서 고르는 문제만
//   자료: data/climate.js(우리나라 도시 7곳의 월별 기온·강수량 평년값), data/season.js(태풍·장마·계절 길이·폭염 — 모두 기상청 발표)
//   한 판 10문제 = 도시 기후 그래프 읽기 4 + 날씨·재해 자료 읽기 6. 장마 문제 하나는 지도에서 누르기
(() => {
  const E = (window.ENGINES = window.ENGINES || {});
  const D = () => window.SEASON || {};
  const rnd = (a) => a[(Math.random() * a.length) | 0];
  const CL = () => (window.CLIMATE || []).filter((c) => c.where === "korea");
  const SEAS = { 봄: [3, 4, 5], 여름: [6, 7, 8], 가을: [9, 10, 11], 겨울: [12, 1, 2] };

  // ── 막대그래프(어두운 문제 카드 위). series: [{ v: [...], cls }], 막대 위에 값
  function bars({ labels, series, unit, title, fmt = (v) => v }) {
    const W = 300, H = 176, L = 8, R = 8, T = 26, B = 24, w = W - L - R, h = H - T - B;
    const max = Math.max(...series.flatMap((s) => s.v)) * 1.18, n = labels.length, gw = w / n, bw = Math.min(30, (gw - 10) / series.length);
    let s = `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(title)}"><text x="${L}" y="12" class="tt u">${esc(title)}</text>`;
    s += `<line x1="${L}" x2="${W - R}" y1="${T + h}" y2="${T + h}" class="ax zero"/>`;
    labels.forEach((lb, i) => {
      const cx = L + gw * (i + 0.5);
      series.forEach((sr, k) => {
        const v = sr.v[i], x = cx - (bw * series.length) / 2 + bw * k, y = T + h * (1 - v / max);
        s += `<rect x="${x + 1}" y="${y}" width="${bw - 2}" height="${Math.max(0.5, T + h - y)}" rx="2" class="${sr.cls}"/>`;
        s += `<text x="${x + bw / 2}" y="${y - 4}" text-anchor="middle" class="bv">${esc(String(fmt(v)))}</text>`;
      });
      s += `<text x="${cx}" y="${H - 8}" text-anchor="middle" class="mo">${esc(lb)}</text>`;
    });
    return s + (unit ? `<text x="${W - R}" y="12" text-anchor="end" class="tp u">${esc(unit)}</text>` : "") + "</svg>";
  }
  // 장마 시작일·기간 띠그래프(6월 15일 ~ 7월 31일)
  function monsoonChart() {
    const W = 300, H = 140, L = 64, R = 8, T = 26, rowH = 30, d0 = 166, d1 = 213; // 6/15 = 166번째 날, 7/31 = 213번째 날(평년)
    const doy = ([m, d]) => [0, 31, 59, 90, 120, 151, 181, 212][m - 1] + d, x = (d) => L + ((W - L - R) * (d - d0)) / (d1 - d0);
    let s = `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="지역별 장마 시작일과 기간"><text x="8" y="12" class="tt u">장마 시작일과 기간(평년)</text>`;
    [[6, 15], [7, 1], [7, 15], [7, 31]].forEach((md) => (s += `<line x1="${x(doy(md))}" x2="${x(doy(md))}" y1="${T - 4}" y2="${T + rowH * 3}" class="ax"/><text x="${x(doy(md))}" y="${H - 8}" text-anchor="middle" class="mo">${md[0]}.${md[1]}</text>`));
    D().monsoon.forEach((r, i) => {
      const y = T + rowH * i + 6, a = doy(r.start);
      s += `<text x="${L - 6}" y="${y + 13}" text-anchor="end" class="mo">${esc(r.n)}</text><rect x="${x(a)}" y="${y}" width="${x(Math.min(d1, a + r.days)) - x(a)}" height="18" rx="3" class="pbar"/>`;
      s += `<text x="${x(a) + 4}" y="${y + 13}" class="bv dark">${r.start[0]}.${r.start[1]} 시작</text>`;
    });
    return s + "</svg>";
  }
  const cap = (t) => `<span class="chart-sum">${esc(t)}</span>`;

  // ── 도시 기후 그래프 읽기(기후 그래프 보고 찾기의 그래프를 그대로 씀)
  function cityQs() {
    const out = [];
    CL().forEach((c) => {
      const m4 = [6, 7, 8, 9], byT = m4.slice().sort((a, b) => c.t[b - 1] - c.t[a - 1]), byP = m4.slice().sort((a, b) => c.p[b - 1] - c.p[a - 1]);
      if (c.t[byT[0] - 1] - c.t[byT[1] - 1] >= 0.3)
        out.push({ k: "hot", c, q: `${c.n}에서 가장 더운 달은?`, opts: m4.map((m) => `${m}월`), a: `${byT[0]}월`, ex: `${c.n}에서 가장 더운 달은 ${byT[0]}월(${c.t[byT[0] - 1]}℃)이에요. 선이 가장 높은 곳을 찾으면 돼요.` });
      if (c.p[byP[0] - 1] - c.p[byP[1] - 1] >= 10)
        out.push({ k: "wet", c, q: `${c.n}에서 비가 가장 많이 오는 달은?`, opts: m4.map((m) => `${m}월`), a: `${byP[0]}월`, ex: `${c.n}은 ${byP[0]}월에 ${Math.round(c.p[byP[0] - 1])}mm로 비가 가장 많이 와요. 막대가 가장 긴 달이에요.` });
      const below = c.t.filter((v) => v < 0).length;
      out.push({ k: "zero", c, q: `${c.n}에서 평균 기온이 0℃보다 낮은 달은 몇 개월?`, opts: ["0개월", "1개월", "2개월", "3개월"], a: `${Math.min(3, below)}개월`, ok: below <= 3,
        ex: below ? `${c.t.map((v, i) => (v < 0 ? `${i + 1}월(${v}℃)` : "")).filter(Boolean).join(", ")}이 0℃보다 낮아요. 왼쪽 눈금의 0을 따라가 봐요.` : `${c.n}은 가장 추운 1월도 ${c.t[0]}℃로 0℃보다 높아요.` });
      const diff = Math.round(c.t[7] - c.t[0]), opts = [diff - 10, diff - 5, diff, diff + 5].filter((v) => v > 0);
      out.push({ k: "range", c, q: `${c.n}의 1월과 8월 평균 기온 차이는 약 몇 ℃?`, opts: opts.map((v) => `약 ${v}℃`), a: `약 ${diff}℃`,
        ex: `8월 ${c.t[7]}℃ − 1월 ${c.t[0]}℃ = ${(c.t[7] - c.t[0]).toFixed(1)}℃. 여름과 겨울의 기온 차이가 큰 것이 우리나라 기후의 특징이에요.` });
    });
    return out.filter((x) => x.ok !== false);
  }
  // ── 날씨·재해 자료 읽기(기상청 자료 그래프)
  function dataQs() {
    const d = D(); if (!d.typhoon) return [];
    const ty = () => bars({ title: "우리나라에 영향을 준 태풍(달별 평균)", unit: "개", labels: d.typhoon.months.map((m) => `${m}월`), series: [{ v: d.typhoon.v, cls: "pbar" }] }) + cap(d.typhoon.src);
    const sl = () => bars({ title: "계절 길이: 과거 30년 · 최근 30년", unit: "일", labels: d.seasonLen.names, series: [{ v: d.seasonLen.past, cls: "pbar old" }, { v: d.seasonLen.now, cls: "pbar" }] })
      + `<span class="chart-key"><i class="old"></i>1912~1940년 <i></i>1991~2020년</span>` + cap(d.seasonLen.src);
    const ht = (which) => bars({ title: which === "hot" ? "여름 폭염일수(최고기온 33℃ 이상인 날)" : "여름 열대야일수(밤 최저기온 25℃ 이상)", unit: "일", labels: d.heat.labels, series: [{ v: d.heat[which], cls: which === "hot" ? "pbar warm" : "pbar" }] }) + cap(d.heat.src);
    const wm = () => bars({ title: "1년 평균 기온: 과거 30년 · 최근 30년", unit: "℃", labels: ["1912~1940년", "1991~2020년"], series: [{ v: [d.warm.past, d.warm.now], cls: "pbar warm" }] }) + cap(d.warm.src);
    const rainBox = () => `<div class="figs"><div><b>+${d.warm.rain}mm</b><span>1년 강수량</span></div><div><b>${String(d.warm.rainDays).replace("-", "−")}일</b><span>1년 중 비 온 날</span></div></div>` + cap(`과거 30년(1912~1940년)과 견준 최근 30년(1991~2020년) · ${d.warm.src}`);
    const SL = d.seasonLen, dl = SL.now.map((v, i) => v - SL.past[i]);
    return [
      { k: "ty1", chart: ty, q: "우리나라에 영향을 주는 태풍이 가장 많은 달은?", opts: ["6월", "7월", "8월", "9월"], a: "8월", ex: "8월(1.2개) > 7월(1.0개) > 9월(0.8개) 순이에요. 1년에 평균 3.4개가 영향을 줘요." },
      { k: "ty2", chart: ty, q: "태풍은 주로 어느 때 우리나라에 영향을 줄까요?", opts: ["봄(3~5월)", "여름에서 초가을(7~9월)", "늦가을(10~11월)", "겨울(12~2월)"], a: "여름에서 초가을(7~9월)", ex: "7·8·9월 석 달에 온 태풍이 전체의 90%예요. 강한 바람과 많은 비로 큰 피해를 줄 수 있어요." },
      { k: "mo1", chart: () => monsoonChart() + cap(d.monsoonSrc), map: "monsoon", q: "장마가 가장 먼저 시작하는 곳을 지도에서 눌러요", ex: "장마는 6월 19일 무렵 제주에서 시작해 남부지방(6월 23일), 중부지방(6월 25일) 순으로 올라가요." },
      { k: "mo2", chart: () => monsoonChart() + cap(d.monsoonSrc), q: "장마는 어느 쪽으로 옮겨 가나요?", opts: ["남쪽에서 북쪽으로", "북쪽에서 남쪽으로", "동쪽에서 서쪽으로", "서쪽에서 동쪽으로"], a: "남쪽에서 북쪽으로", ex: "제주 → 남부 → 중부 순서로 시작해요. 장마 동안 한 달 넘게 비가 자주 오고, 집중호우가 내리기도 해요." },
      { k: "sl1", chart: sl, q: "가장 많이 길어진 계절은?", opts: SL.names, a: SL.names[dl.indexOf(Math.max(...dl))], ex: `여름이 ${SL.past[1]}일에서 ${SL.now[1]}일로 ${dl[1]}일 길어졌어요. 기온이 오르면서 여름이 일찍 시작하고 늦게 끝나요.` },
      { k: "sl2", chart: sl, q: "가장 많이 짧아진 계절은?", opts: SL.names, a: SL.names[dl.indexOf(Math.min(...dl))], ex: `겨울이 ${SL.past[3]}일에서 ${SL.now[3]}일로 ${-dl[3]}일 짧아졌어요.` },
      { k: "sl3", chart: sl, q: "최근 30년에 가장 긴 계절은?", opts: SL.names, a: SL.names[SL.now.indexOf(Math.max(...SL.now))], ex: `예전에는 겨울(${SL.past[3]}일)이 가장 길었는데, 최근에는 여름(${SL.now[1]}일, 약 4개월)이 가장 길어요.` },
      { k: "ht1", chart: () => ht("hot"), q: "여름 폭염일수가 가장 많았던 때는?", opts: d.heat.labels, a: d.heat.labels[d.heat.hot.indexOf(Math.max(...d.heat.hot))], ex: `2018년 여름 폭염일수는 ${d.heat.hot[1]}일로 평년(${d.heat.hot[0]}일)의 약 3배였어요. 2024년도 ${d.heat.hot[2]}일로 많았어요.` },
      { k: "ht2", chart: () => ht("night"), q: "2024년 여름 열대야일수는 평년의 약 몇 배인가요?", opts: ["약 2배", "약 3배", "약 5배", "약 10배"], a: "약 3배", ex: `${d.heat.night[2]}일 ÷ ${d.heat.night[0]}일 ≒ ${(d.heat.night[2] / d.heat.night[0]).toFixed(1)}배예요. 밤에도 덥다 보니 잠을 설치고 건강을 해치기 쉬워요.` },
      { k: "wm1", chart: wm, q: "1년 평균 기온은 얼마나 올랐나요?", opts: ["약 0.5℃", "약 1.6℃", "약 5℃", "약 10℃"], a: "약 1.6℃", ex: `${d.warm.past}℃에서 ${d.warm.now}℃로 약 1.6℃ 올랐어요. 서울·인천·부산·대구·목포·강릉 6곳의 평균이에요.` },
      { k: "rn1", chart: rainBox, q: "비 온 날은 줄었는데 1년 강수량은 늘었어요. 무엇을 뜻할까요?", opts: ["한 번 올 때 비가 더 세게 와요", "비가 여러 날에 고르게 나눠 와요", "비 대신 눈이 많이 와요", "가뭄이 모두 없어졌어요"], a: "한 번 올 때 비가 더 세게 와요",
        ex: "비 오는 날은 21.2일 줄었는데 강수량은 135.4mm 늘었어요. 짧은 시간에 많은 비가 쏟아지면 홍수나 산사태 같은 피해가 커질 수 있어요." },
    ];
  }
  function pool() {
    const cq = shuffle(cityQs()), used = new Set(), city = [];
    for (const x of cq) { if (city.length >= 4) break; if (used.has(x.c.id) || used.has(x.k)) continue; used.add(x.c.id); used.add(x.k); city.push(x); } // 도시도 문제 꼴도 겹치지 않게
    const data = [], seen = new Set();
    for (const x of shuffle(dataQs())) { const g = x.k.slice(0, 2); if (data.length >= 6 || seen.has(g)) continue; seen.add(g); data.push(x); } // 같은 그래프는 한 번만
    for (const x of shuffle(dataQs())) { if (data.length >= 6) break; if (!data.includes(x) && !data.some((y) => y.k === x.k)) data.push(x); }
    return shuffle([...city, ...data]).map((x, i) => ({ title: x.q, sub: x.c ? "기후 그래프" : "날씨 자료", groupLv: false, groups: [[]], label: x.q, key: "se" + x.k + (x.c ? x.c.id : "") + i, se: x }));
  }
  function optsBox(html, onClick) {
    $("#ansBox").hidden = false; $("#ansType").hidden = true; $("#ansOpts").hidden = false;
    $("#ansOpts").innerHTML = html; $("#ansOpts").onclick = (e) => { const b = e.target.closest("button"); if (b && !b.disabled && G.on && !busy) onClick(b); };
  }
  let tries = 0;
  // 장마 지도: 지역마다 색, 시작일 이름표
  function paintMonsoon(show) {
    const cols = { jeju: "#e9b45c", south: "#9cc7a4", mid: "#9db9de" };
    D().monsoon.forEach((r) => r.sido.forEach((g) => unitsOf(g).forEach((u) => { u.el.style.fill = cols[r.id]; u.el.style.stroke = cols[r.id]; })));
    D().monsoon.forEach((r) => { const us = r.sido.flatMap((g) => unitsOf(g)), b = boxOf(us.map((u) => u.el)); tag(show ? `${r.n} ${r.start[0]}.${r.start[1]}` : r.n, b.x + b.width / 2, b.y + b.height / 2, show && r.id === "jeju" ? "ok" : ""); });
  }
  function markCity(c) {
    const u = unitByLabel(c.unit); if (u) u.el.classList.add("here");
    const [x, y] = E.climate.where(c); gTags.append(el("circle", { cx: x, cy: y, class: "pin a", "data-r": 6 })); tag(c.n, x, y, "");
  }
  function ask(q) {
    const x = q.se; tries = 0;
    $("#pName").innerHTML = (x.c ? E.climate.chart(x.c) : x.chart()); $("#pName").classList.remove("long", "mid"); $("#pName").classList.add("chart-box");
    $("#pAsk").textContent = x.q;
    fitHome();
    if (x.c) markCity(x.c);
    if (x.map === "monsoon") { $("#ansBox").hidden = true; $("#ansOpts").innerHTML = ""; paintMonsoon(false); $("#triesT").textContent = "기회 3번"; return; }
    $("#triesT").textContent = "한 번에 하나만 골라요";
    optsBox(`<div class="cont-opts${x.opts.some((o) => o.length > 8) ? " wide" : ""}">${x.opts.map((o) => `<button class="opt" data-a="${esc(o)}">${esc(o)}</button>`).join("")}</div>`, (b) => answer(b.dataset.a));
  }
  function answer(a) {
    const x = cur().se, ok = a === x.a;
    $("#ansOpts").querySelectorAll(".opt").forEach((b) => { b.disabled = true; if (b.dataset.a === x.a) b.classList.add("right"); else if (b.dataset.a === a) b.classList.add("wrong"); });
    ok ? sfx.ok() : sfx.no();
    endRound({ pts: ok ? 100 : 0, ok, tries: ok ? 0 : 3, badge: ok ? null : ["miss", "✕ 틀림"], msg: `${ok ? "맞아요." : `아쉬워요. 답은 '${x.a}'예요.`} ${x.ex}`, kind: ok ? "ok" : "no" });
  }
  function click(u, p) {
    const x = cur().se; if (x.map !== "monsoon") return;
    if (u.g === "50") { sfx.ok(); gTags.innerHTML = ""; paintMonsoon(true); const pts = [100, 50, 20][tries]; return endRound({ pts, ok: true, tries, badge: tries ? ["late", `△ ${tries + 1}번 만에`] : null, msg: `맞아요. ${x.ex}`, kind: "ok" }); }
    tries++; sfx.no(); tag(groupBy[u.g].short, p.x, p.y, "bad", 1300);
    if (tries >= 3) return monsoonMiss();
    $("#triesT").textContent = `기회 ${3 - tries}번`;
    $("#feedback").textContent = `그래프에서 막대가 가장 왼쪽(가장 이른 날)에서 시작하는 지역을 찾아봐요 (기회 ${3 - tries}번 남음).`; $("#feedback").className = "feedback no";
  }
  function monsoonMiss() { sfx.no(); gTags.innerHTML = ""; paintMonsoon(true); endRound({ pts: 0, ok: false, tries: 3, badge: ["miss", "✕ 못 찾음"], msg: `답은 제주예요. ${cur().se.ex}`, kind: "no" }); }
  function skip() { const x = cur().se; if (x.map === "monsoon") return monsoonMiss(); answer(null); }
  function review(q) { clearMap(); fitHome(); const x = q.se; if (x.c) markCity(x.c); if (x.map === "monsoon") paintMonsoon(true); }
  E.season = {
    rounds: 10, free: true, fresh: true, wait: true, unitWord: "문제",
    ready: () => !!window.SEASON && CL().length > 0,
    pool, ask, click, skip, review,
    how: "문제 카드의 그래프를 읽고 답을 골라요. 도시 기후 그래프에서 막대는 달마다 내린 비의 양(mm), 선은 달마다의 평균 기온(℃)이에요. 태풍·장마·폭염·계절 길이 그래프는 모두 기상청이 발표한 자료예요. 장마 문제는 지도에서 눌러요. 한 판에 열 문제예요.",
  };
})();
