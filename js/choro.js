// 색깔 지도 읽기(choro) — 인구 분포를 색으로 나타낸 지도(단계 구분도)를 범례와 함께 읽기
//   교육과정: 6사02-02 우리나라 지역별 인구 분포, 6사12-01 세계의 인구 분포(인구 분포 지도와 그래프), 4사05-01 지도의 요소(범례)
//   우리나라: 시군구 인구·넓이(data/stats.js) · 세계: 나라 인구·땅 넓이(data/wpop.js, 세계은행)
//   무엇을 칠할지: 인구 밀도(1㎢에 사는 사람 수, 기본) 또는 인구. G.metric이 "pop"이면 인구, 아니면 인구 밀도
//   문제 세 가지(섞어서 10문제)
//     pick: "○○에서 [범례 칸]에 드는 곳을 하나 눌러요" — 범례 색을 지도에서 찾기(기회 3번)
//     which: 테두리로 짚은 곳의 색이 범례 어느 칸인지 고르기(한 번)
//     most: "○○에서 가장 진한(연한) 색으로 칠한 곳을 눌러요" — 가장 진한 칸에 드는 곳이면 모두 정답(기회 3번)
//   범례 구간은 칸마다 고르게 들어가도록 자료를 보고 정함(2026-12-13). 자료 없는 곳은 회색 빗금, 문제에 안 나옴
(() => {
  const E = (window.ENGINES = window.ENGINES || {});
  const COLORS = ["#f3e7cc", "#eac58b", "#dc9554", "#bd5d2c", "#7a3215"]; // 연한 색 → 진한 색(많을수록 진하게). 색을 못 가려도 밝기로 구분되게
  const DENS = () => G.metric !== "pop";
  // 범례 구간(이 값 이상이면 다음 칸)
  const BREAKS = {
    korea: { dens: [100, 500, 2000, 10000], pop: [5e4, 2e5, 5e5, 1e6] },
    world: { dens: [20, 50, 100, 300], pop: [5e6, 2e7, 5e7, 1e8] },
  };
  const brk = () => BREAKS[M.id][DENS() ? "dens" : "pop"];
  const cls = (v) => { const b = brk(); let i = 0; while (i < b.length && v >= b[i]) i++; return i; };
  const num = (v) => (v >= 1e8 ? `${+(v / 1e8).toFixed(1)}억` : v >= 1e4 ? `${+(v / 1e4).toFixed(v >= 1e5 ? 0 : 1)}만` : Math.round(v).toLocaleString("ko-KR"));
  const word = () => (DENS() ? "인구 밀도" : "인구");
  // 범례 칸 이름: "㎢당 100~500명", "5만~20만 명"
  function clsLabel(i) {
    const b = brk(), u = DENS() ? "명" : " 명", pre = DENS() ? "㎢당 " : "";
    if (i === 0) return `${pre}${num(b[0])}${u} 미만`;
    if (i === b.length) return `${pre}${num(b[i - 1])}${u} 이상`;
    return `${pre}${num(b[i - 1])}~${num(b[i])}${u}`;
  }
  const fmtVal = (v) => (DENS() ? `1㎢에 약 ${num(v)}명` : `약 ${num(v)} 명`);
  // 곳마다 값. 우리나라는 시군구, 세계는 나라(지도의 단위)
  function valOf(u) {
    if (M.id === "world") { const r = ((window.WPOP || {}).v || {})[u.c]; if (!r) return null; return DENS() ? (r[1] ? r[0] / r[1] : null) : r[0]; }
    const r = ((window.KSTATS || {}).unit || {})[dupLabel(u)]; if (!r) return null;
    return DENS() ? r.pop / r.km2 : r.pop;
  }
  let V = new Map(); // 단위 코드 → { v, k(칸) }
  function compute() { V = new Map(); M.units.forEach((u) => { const v = valOf(u); if (v != null && isQuiz(u)) V.set(u.c, { v, k: cls(v) }); }); }
  function paint() {
    M.units.forEach((u) => {
      const d = V.get(u.c);
      u.el.classList.toggle("nodata", !d);
      if (d) { u.el.style.fill = COLORS[d.k]; u.el.style.stroke = COLORS[d.k]; } else u.el.removeAttribute("style");
    });
  }
  const focus = (u) => { u.el.classList.add("focus"); u.el.style.stroke = ""; }; // 테두리로 짚기(칠한 색은 그대로)
  const regionName = (g) => groupBy[g].n;
  const inRegion = (g) => M.units.filter((u) => u.g === g && V.has(u.c));
  const regions = () => M.groups.filter((s) => isQuiz(s) && inRegion(s.c).length >= (M.id === "world" ? 6 : 4));
  const fitRegion = (g) => fitBox(boxOf(unitsOf(g).map((u) => u.el)), M.id === "world" ? 0.12 : 0.15);
  const rnd = (a) => a[(Math.random() * a.length) | 0];

  function pool() {
    compute();
    const out = [], used = new Set(), RG = regions();
    const add = (q) => { if (!used.has(q.key)) { used.add(q.key); out.push(q); } };
    for (let t = 0; t < 400 && out.length < 30; t++) {
      const kind = rnd(["pick", "pick", "which", "most"]), s = rnd(RG); if (!s) break;
      const us = inRegion(s.c);
      if (kind === "pick") {
        const k = (Math.random() * COLORS.length) | 0, hit = us.filter((u) => V.get(u.c).k === k);
        if (!hit.length || hit.length > us.length * 0.5) continue; // 반 넘게 그 칸이면 너무 쉬움
        add({ title: clsLabel(k), sub: `${regionName(s.c)} 안에서`, groupLv: false, groups: [hit.map((u) => u.c)], label: `${regionName(s.c)} · ${clsLabel(k)}`, key: `p${s.c}${k}`, ch: { kind, g: s.c, k } });
      } else if (kind === "most") {
        const low = Math.random() < 0.3, ks = us.map((u) => V.get(u.c).k), k = low ? Math.min(...ks) : Math.max(...ks), hit = us.filter((u) => V.get(u.c).k === k);
        if (hit.length > 3 || hit.length === us.length) continue;
        add({ title: low ? "가장 연한 곳" : "가장 진한 곳", sub: `${regionName(s.c)} 안에서`, groupLv: false, groups: [hit.map((u) => u.c)], label: `${regionName(s.c)} · ${low ? "가장 연한" : "가장 진한"} 곳`, key: `m${s.c}${low ? 0 : 1}`, ch: { kind, g: s.c, k, low } });
      } else {
        const u = rnd(us); if (!u) continue;
        add({ title: dupLabel(u), sub: word(), groupLv: false, groups: [[u.c]], label: dupLabel(u), key: `w${u.c}`, ch: { kind, g: s.c, u, k: V.get(u.c).k } });
      }
    }
    // 세 가지가 고르게 섞이도록: 앞 10문제 안에 which·most가 적어도 두 개씩
    const by = (k) => out.filter((q) => q.ch.kind === k);
    return shuffle([...by("pick").slice(0, 5), ...by("which").slice(0, 3), ...by("most").slice(0, 2), ...shuffle(out)].filter((q, i, a) => a.indexOf(q) === i));
  }

  let st = null;
  // 범례: which 문제는 누르는 단추(세로 한 줄), 나머지는 보기만 하는 색 띠(가로)
  function legendHTML(pick) {
    const head = `<p class="ch-head">${DENS() ? "1㎢에 사는 사람 수" : "사는 사람 수"}</p>`;
    const lab = (i) => esc(clsLabel(i).replace("㎢당 ", ""));
    if (pick) return `${head}<div class="ch-legend" role="group" aria-label="범례">${COLORS.map((c, i) => `<button class="opt ch-k" data-k="${i}"><i style="background:${c}"></i><span>${lab(i)}</span></button>`).join("")}</div>`;
    return `${head}<div class="ch-strip" aria-hidden="true">${COLORS.map((c, i) => `<span><i style="background:${c}"></i>${lab(i)}</span>`).join("")}</div>`;
  }
  function optsBox(html, onClick) {
    $("#ansBox").hidden = false; $("#ansType").hidden = true; $("#ansOpts").hidden = false;
    $("#ansOpts").innerHTML = html; $("#ansOpts").onclick = (e) => { const b = e.target.closest("button"); if (b && !b.disabled && G.on && !busy) onClick(b); };
  }
  function ask(q) {
    st = { miss: 0 }; compute(); paint();
    const c = q.ch, where = regionName(c.g), thing = M.id === "world" ? "나라" : "시군구";
    $("#pName").classList.add("mid");
    if (c.kind === "which") {
      const u = c.u; focus(u); gTags.append(el("circle", { cx: u.x, cy: u.y, class: "pin a", "data-r": 6 }));
      $("#pName").textContent = `${dupLabel(u)}의 ${word()}는?`;
      $("#pAsk").textContent = `테두리로 짚은 ${thing}의 색을 범례에서 찾아 골라요.`; $("#triesT").textContent = "한 번에 하나만 골라요";
      fitRegion(c.g);
      optsBox(legendHTML(true), (b) => answerWhich(+b.dataset.k));
      return;
    }
    // pick·most: 범례는 보기만(누르지 않음), 지도에서 눌러요
    $("#pName").innerHTML = c.kind === "pick"
      ? `<span class="ch-sw" style="background:${COLORS[c.k]}"></span>${esc(clsLabel(c.k))}`
      : esc(c.low ? `${where}에서 가장 연한 곳` : `${where}에서 가장 진한 곳`);
    $("#pAsk").textContent = c.kind === "pick"
      ? `${where} 안에서 이 색으로 칠한 ${josa(thing, "을", "를")} 하나 찾아 눌러요.`
      : `${where} 안에서 ${c.low ? `${word()}가 가장 낮은` : `${word()}가 가장 높은`} 칸의 색으로 칠한 ${josa(thing, "을", "를")} 하나 눌러요.`;
    paintTries();
    M.units.forEach((u) => u.g !== c.g && u.el.classList.add("dim"));
    fitRegion(c.g);
    optsBox(legendHTML(false), () => {});
  }
  function paintTries() { $("#triesT").textContent = `기회 ${3 - st.miss}번`; }
  function click(u, p) {
    const q = cur(), c = q.ch; if (c.kind === "which") return;
    if (u.g !== c.g) { $("#feedback").textContent = `${regionName(c.g)} 안에서 찾아요.`; $("#feedback").className = "feedback no"; return; }
    const d = V.get(u.c);
    if (!d) { $("#feedback").textContent = "회색 빗금은 자료가 없는 곳이에요."; $("#feedback").className = "feedback no"; return; }
    if (q.groups[0].includes(u.c)) {
      sfx.ok(); focus(u); tag(dupLabel(u), p.x, p.y, "ok");
      const pts = [100, 50, 20][st.miss];
      return finish(true, pts, `맞아요. ${josa(dupLabel(u), "은", "는")} ${fmtVal(d.v)}이 살아요.`, u);
    }
    st.miss++; sfx.no();
    tag(`${dupLabel(u)} · ${clsLabel(d.k)}`, p.x, p.y, "bad", 1600);
    if (st.miss >= 3) return finish(false, 0, `아쉬워요. 깜빡이는 곳이 정답이에요.`);
    $("#feedback").textContent = `${josa(dupLabel(u), "은", "는")} ${clsLabel(d.k)} 칸이에요. 범례 색과 견주어 다시 찾아봐요 (기회 ${3 - st.miss}번 남음).`;
    $("#feedback").className = "feedback no"; paintTries();
  }
  function showAnswer(q) {
    q.groups[0].forEach((code) => focus(unitBy[code]));
    if (q.groups[0].length <= 4) q.groups[0].forEach((code) => { const u = unitBy[code]; tag(dupLabel(u), u.x, u.y, ""); });
  }
  function finish(ok, pts, msg) {
    const q = cur();
    if (!ok) { showAnswer(q); q.groups[0].forEach((code) => unitBy[code].el.classList.add("blinkline")); }
    $("#ansOpts").querySelectorAll(".ch-k").forEach((b) => { if (+b.dataset.k === q.ch.k) b.classList.add("right"); });
    const n = q.groups[0].length, more = ok && n > 1 ? ` 이 칸에 드는 곳이 ${n}곳 있어요.` : "";
    endRound({ pts, ok, tries: ok ? st.miss : 3, badge: ok ? (st.miss ? ["late", `△ ${st.miss + 1}번 만에`] : null) : ["miss", "✕ 못 찾음"], msg: msg + more, kind: ok ? "ok" : "no" });
  }
  function answerWhich(k) {
    const q = cur(), c = q.ch, ok = k === c.k, d = V.get(c.u.c);
    $("#ansOpts").querySelectorAll(".ch-k").forEach((b) => { b.disabled = true; const i = +b.dataset.k; if (i === c.k) b.classList.add("right"); else if (i === k) b.classList.add("wrong"); });
    tag(dupLabel(c.u), c.u.x, c.u.y, ok ? "ok" : "bad"); setVB();
    ok ? sfx.ok() : sfx.no();
    endRound({ pts: ok ? 100 : 0, ok, tries: ok ? 0 : 3, badge: ok ? null : ["miss", "✕ 틀림"],
      msg: `${ok ? "맞아요." : "아쉬워요."} ${josa(dupLabel(c.u), "은", "는")} ${clsLabel(c.k)} 칸이에요. ${fmtVal(d.v)}이 살아요.`, kind: ok ? "ok" : "no" });
  }
  function skip() { const c = cur().ch; if (c.kind === "which") return answerWhich(-1); sfx.no(); finish(false, 0, "깜빡이는 곳이 정답이에요."); }
  function review(q) {
    clearMap(); compute(); paint(); const c = q.ch;
    if (c.kind !== "which") M.units.forEach((u) => u.g !== c.g && u.el.classList.add("dim"));
    showAnswer(q); fitRegion(c.g);
  }
  const src = () => (M.id === "world" ? `${(window.WPOP || {}).src || "세계은행"} ${(window.WPOP || {}).year || ""}년 인구${DENS() ? `, ${(window.WPOP || {}).landYear}년 땅 넓이` : ""}` : `${(window.KSTATS || {}).asOf?.pop || "주민등록 인구"}${DENS() ? ` · ${(window.KSTATS || {}).asOf?.area || ""}` : ""}`);
  E.choro = {
    rounds: 10, free: true, fresh: true, wait: true, unitWord: "문제",
    ready: () => (M.id === "world" ? !!window.WPOP : !!(window.KSTATS || {}).unit),
    scope: () => (DENS() ? "dens" : "pop"),
    menu(box) {
      box.innerHTML = `<div><p class="label">무엇을 색으로 나타낼까요?</p><div class="chips seg" id="chSeg"><button class="chip" data-m="dens">인구 밀도</button><button class="chip" data-m="pop">인구</button></div>
        <p class="hint">${DENS() ? "인구 밀도는 1㎢(가로세로 1km 땅)에 사는 사람 수예요. 색이 진할수록 사람이 빽빽하게 살아요." : "색이 진할수록 사람이 많이 살아요."} 자료: ${esc(src())}</p></div>`;
      pressed($("#chSeg"), "m", DENS() ? "dens" : "pop");
      $("#chSeg").onclick = (e) => { const b = e.target.closest("button"); if (b) { G.metric = b.dataset.m; paintMenu(); } };
    },
    preview() { compute(); paint(); }, // 설정 화면에서도 색깔 지도를 미리 보여 줌
    get legend() {
      return `<span class="ch-title">${word()}${DENS() ? "(1㎢당)" : ""}</span>${COLORS.map((c, i) => `<span><i style="background:${c}"></i>${esc(clsLabel(i).replace("㎢당 ", ""))}</span>`).join("")}<span><i class="k-nodata"></i>자료 없음</span>`;
    },
    pool, ask, click, skip, review, skipText: "정답 보기",
    how: "지도를 인구 밀도(또는 인구)에 따라 색으로 칠했어요. 색이 진할수록 사람이 많아요. 범례의 색을 보고 그 칸에 드는 곳을 찾거나, 짚은 곳이 범례 어느 칸인지 골라요. 한 판에 열 문제예요.",
  };
})();
