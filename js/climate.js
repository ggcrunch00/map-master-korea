// 기후 그래프 보고 찾기 — 월별 기온(선)·강수량(막대) 그래프를 읽고 어느 도시인지 지도에서 찾기(data/climate.js)
// 지도에 후보 도시를 모두 점·이름으로 보여 줌 → 위치 외우기가 아니라 '그래프 읽기'에 집중. 그 도시가 있는 시군구·나라를 누르면 됨
// 문제 흐름은 본체의 '문제 읽고 찾기'와 같음(기회 세 번, 맞히거나 놓치면 해설)
(window.ENGINES = window.ENGINES || {}).climate = (() => {
  // 세계 지도에서 너무 작아 누를 수 없는 나라(싱가포르 등, 문제로 내지 않는 곳)의 도시는 뺌
  const LIST = () => (window.CLIMATE || []).filter((c) => (M.id === "world" ? c.where === "world" && unitBy[c.c] && isQuiz(unitBy[c.c]) : c.where === "korea"));
  // 경위도 → 화면 좌표. 세계는 밀러 도법 계산, 우리나라는 둘레 정수 경위선 교점 네 개로 보간
  function where(c) {
    const LL = window.ENGINES.latlon;
    if (M.geo.proj === "mill") return LL.project(c.lat, c.lon);
    const la = Math.floor(c.lat), lo = Math.floor(c.lon), fa = c.lat - la, fo = c.lon - lo;
    const p = [[la, lo], [la, lo + 1], [la + 1, lo], [la + 1, lo + 1]].map(([a, o]) => LL.project(a, o));
    if (p.some((x) => !x)) { const u = unitOf(c); return u ? [u.x, u.y] : [0, 0]; }
    const mix = (a, b, f) => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
    return mix(mix(p[0], p[1], fo), mix(p[2], p[3], fo), fa);
  }
  const unitOf = (c) => (c.where === "world" ? unitBy[c.c] : unitByLabel(c.unit));
  // 기후 그래프(어두운 문제 카드 위): 막대 = 강수량(mm, 오른쪽 눈금), 선 = 기온(℃, 왼쪽 눈금)
  function chart(c) {
    const W = 300, H = 186, L = 30, Rr = 34, T = 20, B = 24, w = W - L - Rr, h = H - T - B;
    const tLo = Math.min(-10, Math.floor(Math.min(...c.t) / 10) * 10), tHi = Math.max(30, Math.ceil(Math.max(...c.t) / 10) * 10);
    const pHi = Math.max(100, Math.ceil(Math.max(...c.p) / 100) * 100);
    const x = (i) => L + (w * (i + 0.5)) / 12, yT = (v) => T + h * (1 - (v - tLo) / (tHi - tLo)), yP = (v) => T + h * (1 - v / pHi);
    let s = `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="월별 기온과 강수량 그래프">`;
    for (let v = tLo; v <= tHi; v += 10) s += `<line x1="${L}" x2="${W - Rr}" y1="${yT(v)}" y2="${yT(v)}" class="ax${v === 0 ? " zero" : ""}"/><text x="${L - 4}" y="${yT(v) + 4}" text-anchor="end" class="tt">${v}</text>`;
    for (let i = 0; i <= 4; i++) { const v = (pHi * i) / 4; s += `<text x="${W - Rr + 4}" y="${yP(v) + 4}" class="tp">${Math.round(v)}</text>`; }
    c.p.forEach((v, i) => (s += `<rect x="${x(i) - 8}" y="${yP(v)}" width="16" height="${Math.max(0.5, T + h - yP(v))}" class="pbar"/>`));
    s += `<polyline points="${c.t.map((v, i) => `${x(i)},${yT(v)}`).join(" ")}" class="tl"/>` + c.t.map((v, i) => `<circle cx="${x(i)}" cy="${yT(v)}" r="2.6" class="td"/>`).join("");
    for (let i = 0; i < 12; i++) s += `<text x="${x(i)}" y="${H - 8}" text-anchor="middle" class="mo">${i + 1}</text>`;
    s += `<text x="4" y="10" class="tt u">기온(℃)</text><text x="${W - 2}" y="10" text-anchor="end" class="tp u">강수량(mm)</text></svg>`;
    return s + `<span class="chart-sum">연평균 ${c.ty}℃ · 연강수량 ${Math.round(c.py).toLocaleString("ko-KR")}mm · 1~12월</span>`;
  }
  function pool() {
    return shuffle(LIST().slice()).map((c) => {
      const u = unitOf(c); if (!u) return null;
      const name = c.where === "world" ? `${c.n}(${u.n})` : c.n;
      return { quiz: true, big: true, title: "기후 그래프", sub: "어느 도시의 기후일까요?", groupLv: false, groups: [[u.c]], label: name, ex: `${c.zone}. ${c.ex}`, answers: [name], key: "cl" + c.id, clim: c };
    }).filter(Boolean);
  }
  // 후보 도시를 모두 점·이름으로
  function pins() {
    LIST().forEach((c) => { const [x, y] = where(c); gTags.append(el("circle", { cx: x, cy: y, class: "pin city", "data-r": 5 })); tag(c.n, x, y, ""); });
    setVB();
  }
  function ask(q) {
    $("#pName").innerHTML = chart(q.clim); $("#pName").classList.remove("long", "mid"); $("#pName").classList.add("chart-box");
    $("#pAsk").textContent = "그래프를 읽고, 지도의 도시 가운데 어느 곳인지 그곳을 눌러요.";
    pins(); fitHome();
  }
  return { rounds: 8, fresh: true, pool, ask, chart, where, ready: () => (window.CLIMATE || []).length > 0, unitWord: "문제",
    groupsLabel: (q) => q.label,
    how: "문제 카드의 그래프에서 막대는 달마다 내린 비의 양(mm), 선은 달마다의 평균 기온(℃)이에요. 그래프를 읽고 지도에 점으로 표시한 도시 가운데 어느 곳인지 골라 그 도시가 있는 곳을 눌러요. 한 문제에 기회는 세 번이에요. 값은 1991~2020년 평년값이에요." };
})();
