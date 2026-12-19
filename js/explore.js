// 지도 탐험 놀이 네 가지(2026-12)
//   between(두 곳 사이 찾기): 주황 A와 파랑 B에 '둘 다' 맞닿은 곳을 지도에서 찾기. 이웃 자료는 이웃 따라 여행(js/route.js)의 길 그물
//   top(으뜸 찾기): 색칠된 범위(우리나라·시도·대륙) 안에서 가장 넓은·좁은·인구가 많은·적은 곳 찾기. 통계는 bigger와 같음(data/stats.js, world.js km2, wpop.js)
//   twenty(단서 모아 찾기): 단서(자리 → 넓이·인구 → 이웃 → 첫 글자)를 하나씩 열며 숨은 곳 찾기. 단서를 적게 열수록 점수가 높음
//   memory(기억해서 찾기): 칠한 곳 몇 군데의 이름과 자리를 보고 외운 뒤, 이름만 보고 다시 찾기
// 본체(index.html)의 M, G, cur, tag, answerHit, answerMiss, endRound 등을 씀. 이 파일은 함수만 정의하고, 불릴 때 본체 값을 읽음
(() => {
  const E = (window.ENGINES = window.ENGINES || {});
  const RT = () => E.route;
  const KS = () => window.KSTATS || {};
  const fmtArea = (v) => (v >= 10000 ? `약 ${(v / 10000).toFixed(v >= 1e6 ? 0 : 1)}만 ㎢` : `약 ${Math.round(v).toLocaleString("ko-KR")}㎢`);
  const fmtP = (v) => (window.fmtPop ? window.fmtPop(v) : `약 ${Math.round(v).toLocaleString("ko-KR")}명`);
  const word = () => (G.lv === 1 ? M.groupName : M.unitName);
  const offOutside = () => { if (G.lv === 2) M.units.forEach((u) => u.g !== curGrp() && u.el.classList.add("off")); };
  const scopeSub = () => (G.lv === 2 ? groupBy[curGrp()].n + " 안" : "");

  // 넓이·인구: 우리나라는 공식 통계, 세계는 지도 경계로 잰 넓이와 세계은행 인구
  function statsOf(kind, x) {
    if (M.id === "world") return kind === "group" ? null : { area: x.km2 || null, pop: (window.wpop && window.wpop(x.c)) || null };
    if (M.id !== "korea") return null;
    const r = kind === "group" ? (KS().sido || {})[x.n] : (KS().unit || {})[dupLabel(x)];
    return r ? { area: r.km2 || null, pop: r.pop || null } : null;
  }
  // 고를 수 있는 곳(단계별): 1단계 시도·대륙, 2단계 고른 시도·대륙 안, 3단계 전체
  function items() {
    if (G.lv === 1) return M.groups.filter(isQuiz).map((s) => ({ key: s.c, name: s.n, x: s.x, y: s.y, codes: unitsOf(s.c).filter(isQuiz).map((u) => u.c), grp: null, st: statsOf("group", s), nb: groupNb(s.c) }));
    return (G.lv === 2 ? unitsOf(curGrp()) : M.units).filter(isQuiz).map((u) => ({ key: u.c, name: G.lv === 3 ? dupLabel(u) : u.n, x: u.x, y: u.y, codes: [u.c], grp: u.g, st: statsOf("unit", u), nb: u.nb }));
  }
  const itemOf = (list, u) => list.find((i) => i.codes.includes(u.c));
  const DIRS = ["동", "북동", "북", "북서", "서", "남서", "남", "남동"]; // 각도 0°(동)부터 45°씩 시계 반대 방향(화면은 아래가 남쪽)
  // 틀린 곳을 잠깐 빨갛게
  const flash = (codes, ms = 800) => elsOf(codes).forEach((e) => { e.classList.add("wrong"); setTimeout(() => e.classList.remove("wrong"), ms); });
  const fb = (text, kind) => { $("#feedback").textContent = text; $("#feedback").className = "feedback " + kind; };
  // 문제 칸 아래 판(#ansOpts)을 이 게임이 씀. 게임이 시작될 때 본체가 비우고 opts4로 되돌림
  function panel(html, cls) {
    $("#ansBox").hidden = false; $("#ansType").hidden = true; $("#ansOpts").hidden = false;
    $("#ansOpts").className = cls; $("#ansOpts").innerHTML = html;
    $("#app").classList.add("has-opts");
  }

  // ───── 두 곳 사이 찾기 ─────
  E.between = (() => {
    function bfs2(gr, s) { // s에서 두 칸 떨어진 곳
      const one = gr.adj.get(s), two = new Set();
      one.forEach((n) => gr.adj.get(n).forEach((m) => { if (m !== s && !one.has(m)) two.add(m); }));
      return two;
    }
    function pool() {
      const gr = RT().graph(G.lv, curGrp()), ok = (k) => gr.node[k].quiz !== false;
      const keys = shuffle([...gr.adj.keys()].filter((k) => ok(k) && gr.adj.get(k).size));
      const out = [], use = new Map(), pairs = new Set(), n = (k) => use.get(k) || 0;
      for (const a of [...keys, ...shuffle(keys.slice())]) { // 곳이 적으면(1단계) 한 곳을 두 번까지 씀
        if (out.length >= 12) break;
        if (n(a) >= 2) continue;
        // 사이에 낀 곳이 1~2곳인 짝을 먼저(많으면 너무 쉬움)
        // 세계 전체: 두 곳은 같은 대륙끼리(프랑스령 기아나 때문에 '벨기에·브라질 사이 = 프랑스'처럼 헷갈리는 짝이 나옴)
        const sameCont = (b) => M.id !== "world" || G.lv !== 3 || unitBy[a].g === unitBy[b].g;
        const cands = shuffle([...bfs2(gr, a)].filter((b) => ok(b) && n(b) < 2 && !pairs.has(a + "|" + b) && sameCont(b)))
          .map((b) => ({ b, all: [...gr.adj.get(a)].filter((n) => gr.adj.get(b).has(n)) }))
          .map((c) => ({ ...c, mid: c.all.filter(ok) }))
          // 다른 대륙 나라가 끼면(예: 수리남·브라질 사이 프랑스) 짝을 버림 — 정답에서 빼면 맞게 누른 걸 틀렸다고 함
          .filter((c) => c.mid.length >= 1 && c.mid.length <= 3 && c.mid.length === c.all.length && c.all.every(sameCont))
          .sort((x, y) => (x.mid.length > 2) - (y.mid.length > 2));
        if (!cands.length) continue;
        const { b, mid } = cands[0]; use.set(a, n(a) + 1); use.set(b, n(b) + 1); pairs.add(a + "|" + b); pairs.add(b + "|" + a);
        const A = gr.node[a], B = gr.node[b];
        out.push({ title: `${A.name} · ${B.name}`, sub: scopeSub(), groupLv: G.lv === 1, groups: mid.map((n) => gr.node[n].codes), answers: mid.map((n) => gr.node[n].name),
          label: mid.map((n) => gr.node[n].name).join(", "), key: `b${a}-${b}`, btw: { gr, a, b, mid },
          askText: `주황 A와 파랑 B에 모두 맞닿은 ${josa(word(), "을", "를")} 지도에서 눌러요.${mid.length > 1 ? ` (정답이 ${mid.length}곳이라 하나만 찾아도 돼요)` : ""}`,
          ex: mid.length > 1 ? `두 곳 모두와 맞닿은 곳은 ${mid.map((n) => gr.node[n].name).join(", ")} ${mid.length}곳이에요.` : `두 곳 모두와 맞닿은 곳은 ${josa(gr.node[mid[0]].name, "이에요", "예요")}.` });
      }
      return out;
    }
    function mark(q) {
      const { gr, a, b, mid } = q.btw, A = gr.node[a], B = gr.node[b];
      elsOf(A.codes).forEach((e) => e.classList.add("here")); elsOf(B.codes).forEach((e) => e.classList.add("bside"));
      tag("A " + A.name, A.x, A.y, ""); tag("B " + B.name, B.x, B.y, "");
      fitBox(boxOf(elsOf([A.codes, B.codes, ...mid.map((n) => gr.node[n].codes)].flat())), G.lv === 1 ? 0.2 : 0.45);
    }
    function ask(q) {
      offOutside(); mark(q);
      $("#pName").classList.add("mid");
    }
    function click(u, p) {
      const q = cur(), { gr, a, b } = q.btw, k = G.lv === 1 ? u.g : u.c;
      if (k === a || k === b) return fb(`그곳은 ${k === a ? "A" : "B"} ${josa(gr.node[k].name, "이에요", "예요")}. 두 곳 사이에 낀 곳을 찾아요.`, "no");
      if (G.lv === 2 && u.g !== curGrp()) return;
      const gi = q.groups.findIndex((g) => g.includes(u.c));
      if (gi >= 0) return answerHit(gi, p.x, p.y);
      answerMiss(u, p.x, p.y);
      if (!busy) { // 왜 아닌지: A·B 가운데 어느 쪽과 맞닿지 않았는지
        const nb = gr.adj.get(k), toA = nb && nb.has(a), toB = nb && nb.has(b), nm = gr.node[k] ? gr.node[k].name : placeName(u);
        fb(`${josa(nm, "은", "는")} ${toA ? "A와는 맞닿았지만 B와는 떨어져 있어요" : toB ? "B와는 맞닿았지만 A와는 떨어져 있어요" : "A·B 어느 쪽과도 맞닿지 않았어요"} (기회 ${3 - tries}번 남음).`, "no");
      }
    }
    function review(q) {
      clearMap(); mark(q);
      const { gr, mid } = q.btw; mid.forEach((n) => { elsOf(gr.node[n].codes).forEach((e) => e.classList.add("g1")); tag(gr.node[n].name, gr.node[n].x, gr.node[n].y, "ok"); });
    }
    return { rounds: 8, fresh: true, wait: true, unitWord: "문제", ready: () => true, pool, ask, click, review,
      lvs: () => (M.id === "world" ? [2, 3] : [1, 2, 3]), groupOk: (s) => RT().groupOk(s),
      legend: '<span><i class="k-here"></i>A</span><span><i class="k-b"></i>B</span>',
      how: "주황 A와 파랑 B 두 곳에 모두 경계를 맞댄 곳(두 곳 사이에 낀 곳)을 지도에서 눌러요. 정답이 여러 곳이면 하나만 찾아도 돼요. 한 문제에 기회는 세 번, 한 판에 여덟 문제예요." };
  })();

  // ───── 으뜸 찾기(가장 넓은·인구가 가장 많은 곳) ─────
  E.top = (() => {
    const WORDS = { "area-max": "가장 넓은", "area-min": "가장 좁은", "pop-max": "인구가 가장 많은", "pop-min": "인구가 가장 적은" };
    function scopes() {
      const out = [];
      if (M.id === "korea") {
        const K = KS(); if (!K.sido || !K.unit) return out;
        out.push({ key: "kr", name: "우리나라", wordU: "시도", groupLv: true, list: M.groups.filter(isQuiz).map((s) => ({ name: s.n, codes: unitsOf(s.c).map((u) => u.c), x: s.x, y: s.y, st: statsOf("group", s) })) });
        M.groups.filter(isQuiz).forEach((s) => out.push({ key: s.c, name: s.n, wordU: "시군구", groupLv: false, list: unitsOf(s.c).filter(isQuiz).map((u) => ({ name: dupLabel(u), codes: [u.c], x: u.x, y: u.y, st: statsOf("unit", u) })) }));
        return out.map((s) => ({ ...s, kinds: ["area-max", "area-min", "pop-max", "pop-min"] }));
      }
      if (M.id === "world") {
        const one = (u) => ({ name: u.n, codes: [u.c], x: u.x, y: u.y, st: statsOf("unit", u) });
        out.push({ key: "w", name: "세계", wordU: "나라", groupLv: false, list: M.units.filter(isQuiz).map(one) });
        // 대륙 안에서는 두 대륙에 걸친 나라(러시아·튀르키예 등, 어느 대륙일까와 같은 목록)를 빼고 견줌. '아시아에서 가장 넓은 나라'처럼 답이 갈리지 않게
        const split = window.CONT_SPLIT || new Set();
        M.groups.filter(isQuiz).forEach((s) => out.push({ key: s.c, name: s.n, wordU: "나라", groupLv: false, split: unitsOf(s.c).some((u) => split.has(u.c)), list: unitsOf(s.c).filter((u) => isQuiz(u) && !split.has(u.c)).map(one) }));
        // 세계는 가장 큰 쪽만(지도에 없는 아주 작은 나라가 있어 '가장 작은'은 내지 않음)
        return out.map((s) => ({ ...s, kinds: ["area-max", "pop-max"] }));
      }
      return out;
    }
    function pool() {
      const out = [];
      scopes().forEach((s) => s.kinds.forEach((kd) => {
        const [m, dir] = kd.split("-"), val = (i) => i.st && i.st[m];
        const ls = s.list.filter(val).sort((a, b) => (dir === "max" ? val(b) - val(a) : val(a) - val(b)));
        if (ls.length < 4) return;
        // 1·2위 차이가 작으면 내지 않음(자료 오차로 뒤바뀔 수 있음). 세계 넓이는 지도 경계로 잰 값(해외 영토 포함 등)이라 15%, 나머지는 5%
        if (Math.max(val(ls[0]), val(ls[1])) / Math.min(val(ls[0]), val(ls[1])) < (M.id === "world" && m === "area" ? 1.15 : 1.05)) return;
        const f = m === "pop" ? fmtP : fmtArea, w = ls[0];
        const note = M.id === "world" ? (m === "area" ? " (세계 나라 넓이는 지도 경계로 잰 값이라 공식 넓이와 조금 달라요)" : window.WP_NOTE ? ` (${WP_NOTE})` : "") : ` (${m === "pop" ? KS().asOf.pop : KS().asOf.area})`;
        out.push({ title: `${s.name}에서 ${WORDS[kd]} ${s.wordU}는?`, sub: m === "pop" ? "인구" : "넓이", groupLv: s.groupLv, groups: [w.codes], label: w.name, key: `t${s.key}${kd}`,
          ex: `${{ "area-max": "넓은", "area-min": "좁은", "pop-max": "인구가 많은", "pop-min": "인구가 적은" }[kd]} 차례로 ` + ls.slice(0, 3).map((i, n) => `${"①②③"[n]} ${i.name} ${f(val(i))}`).join(" ") + note,
          askText: s.key === "kr" || s.key === "w" ? "지도에서 정답인 곳을 눌러요." : `색칠된 범위 안에서 정답인 곳을 눌러요.${s.split ? " 두 대륙에 걸친 나라(러시아·튀르키예 등)는 빼고 견줘요." : ""}`,
          top: { scope: s.list.flatMap((i) => i.codes), list: s.list, m, f, all: s.key === "kr" || s.key === "w", scopeName: s.name, grp: s.key } });
      }));
      return out;
    }
    function ask(q) {
      const T = q.top, inS = new Set(T.scope);
      if (!T.all) M.units.forEach((u) => !inS.has(u.c) && u.el.classList.add("off"));
      fitBox(boxOf(elsOf(T.scope)), T.all ? 0.02 : 0.12);
      $("#pName").classList.add("long");
    }
    function click(u, p) {
      const q = cur(), T = q.top;
      if (!T.scope.includes(u.c)) return fb("색칠된 범위 안에서 골라요.", "no"); // 범위 밖은 보통 off라 본체 offHint→clickOff로 옴
      const gi = q.groups.findIndex((g) => g.includes(u.c));
      if (gi >= 0) return answerHit(gi, p.x, p.y);
      answerMiss(u, p.x, p.y);
      const it = itemOf(T.list, u);
      if (!busy && it && it.st && it.st[T.m]) fb(`${josa(it.name, "은", "는")} ${josa(T.f(it.st[T.m]), "이에요", "예요")}. 다시 찾아봐요 (기회 ${3 - tries}번 남음).`, "no");
    }
    function review(q) {
      clearMap(); ask(q); elsOf(q.groups[0]).forEach((e) => e.classList.add("g1"));
      const [x, y] = groupCenter(q.groups[0]); tag(q.label, x, y, "ok");
    }
    return { rounds: 10, fresh: true, wait: true, unitWord: "문제", ready: () => !!window.KSTATS, pool, ask, click, review,
      clickOff: (u) => { const T = cur().top, nm = josa(placeName(u), "은", "는");
        fb(u.g === T.grp && window.CONT_SPLIT && CONT_SPLIT.has(u.c) ? `${nm} 두 대륙에 걸친 나라라 이번 문제에서는 빼고 견줘요.` : `${nm} 색칠된 범위 밖이에요. ${T.scopeName} 안에서 골라요.`, "no"); },
      legend: '<span><i class="k-ok"></i>○ 한 번에</span><span><i class="k-mid"></i>△ 늦게</span><span><i class="k-miss"></i>✕ 놓침</span>',
      how: "우리나라·시도·대륙 안에서 가장 넓은 곳, 인구가 가장 많은(적은) 곳을 지도에서 찾아요. 틀리면 그곳의 넓이·인구를 알려 줘요. 지도에서 보이는 크기는 실제 넓이와 다를 수 있어요. 한 판에 열 문제예요." };
  })();

  // ───── 단서 모아 찾기 ─────
  E.twenty = (() => {
    const PTS = [100, 75, 50, 25];
    let st = null; // { list, t, clues, shown, tried }
    function cluesOf(t, list) {
      const out = [];
      // 1) 자리 — 늘 맞는 사실만 씀(시도·대륙 모양이 고르지 않아 '그 안의 어느 쪽'은 어긋나기 쉬움: 캐나다가 북아메리카의 '서쪽'으로 나오는 등)
      //   3단계: 어느 시도·대륙에 있는지. 두 대륙에 걸친 나라(어느 대륙일까와 같은 목록)는 그렇게 말함
      //   2단계: 시도청이 있는 곳(없으면 인구가 가장 많은 곳)에서 본 방위 · 세계는 나라 가운데 점의 위도·경도(10° 단위)
      //   1단계: 대전(대전이면 서울)에서 본 방위. 방위는 방위 맞히기처럼 두 곳의 가운데 점끼리 잰 8방위
      out.push(where(t, list));
      // 2) 넓이·인구
      const s = t.st || {};
      if (s.area || s.pop) out.push([s.area && `넓이 ${fmtArea(s.area)}`, s.pop && `인구 ${fmtP(s.pop)}`].filter(Boolean).join(" · "));
      // 3) 맞닿은 이웃(같은 범위 안)
      const nbs = list.filter((i) => i !== t && (G.lv === 1 ? t.nb.includes(i.key) : i.codes.some((c) => t.nb.includes(c))));
      if (nbs.length) { const two = shuffle(nbs.slice()).slice(0, 2).map((i) => i.name); const w = two.join(", ") + (nbs.length > 2 ? ` 등 ${nbs.length}곳` : ""); out.push(`${josa(w, "과", "와")} 맞닿아 있어요.`); }
      else out.push("이 범위 안에서는 다른 곳과 땅이 맞닿지 않았어요.");
      // 4) 첫 글자와 글자 수(같은 이름이 여럿이면 시도를 붙인 이름 말고 본래 이름)
      const nm = G.lv === 1 ? t.name : unitBy[t.codes[0]].n, len = nm.replace(/\s/g, "").length;
      out.push(`이름의 첫 글자는 '${nm[0]}', 모두 ${len}글자예요.`);
      return out;
    }
    const dir8 = (a, b) => DIRS[((Math.round((Math.atan2(a.y - b.y, b.x - a.x) * 180) / Math.PI / 45) % 8) + 8) % 8]; // a에서 본 b
    function ref(t, list) {
      if (G.lv === 1) { // 대륙(세계 1단계)은 없음
        const n = t.name === "대전광역시" ? "서울특별시" : "대전광역시"; return list.find((i) => i.name === n) || null;
      }
      const s = groupBy[curGrp()], others = list.filter((i) => i !== t);
      if (M.id === "korea") {
        const h = (KS().sido || {})[s.n], hu = h && h.hall && unitByLabel(h.hall), hall = hu && others.find((i) => i.codes[0] === hu.c);
        if (hall) return { ...hall, why: `${s.n}청이 있는 ` };
        const big = others.filter((i) => i.st && i.st.pop).sort((a, b) => b.st.pop - a.st.pop)[0];
        return big ? { ...big, why: "인구가 가장 많은 " } : null;
      }
      return null; // 세계 2단계는 위도·경도로(where)
    }
    // 화면 좌표 → 위도·경도(밀러 도법 되돌리기, 숨은 고장 찾기 hot.js와 같은 식)
    function latlonOf(x, y) {
      const g = M.geo, X = x / g.K + g.minx, Y = g.maxy - y / g.K;
      const lon = ((((g.lon0 + (X / g.R) * 180 / Math.PI) + 540) % 360) - 180), lat = (2.5 * Math.atan(Math.exp((0.8 * Y) / g.R)) - 0.625 * Math.PI) * 180 / Math.PI;
      return [lat, lon];
    }
    const deg = (v, pos, neg) => { const r = Math.round(Math.abs(v) / 10) * 10; return r === 0 ? (pos === "북위" ? "적도" : "본초 자오선") : `${v >= 0 ? pos : neg} 약 ${r}°`; };
    function where(t, list) {
      if (G.lv === 3) {
        const g = groupBy[t.grp];
        if (M.id === "world" && window.CONT_SPLIT && CONT_SPLIT.has(t.key)) return `두 대륙에 걸쳐 있거나, 어느 대륙으로 볼지 기준이 여러 가지인 나라예요. 이 지도에서는 ${josa(g.n, "으로", "로")} 묶었어요.`;
        return `${g.n}에 있어요.`;
      }
      if (M.id === "world") { // 세계 2단계: 나라 가운데 점의 위도·경도(10° 단위로 어림)
        const [la, lo] = latlonOf(t.x, t.y), A = deg(la, "북위", "남위"), B = deg(lo, "동경", "서경");
        return `${A === "적도" ? "적도 근처" : A}, ${B === "본초 자오선" ? "본초 자오선 근처" : B} 언저리에 있어요.`;
      }
      const r = ref(t, list);
      return r ? `${r.why || ""}${r.name}에서 보면 ${dir8(r, t)}쪽에 있어요.` : `${M.id === "world" ? "세계" : "우리나라"} 어딘가에 있어요.`;
    }
    function pool() {
      const list = items();
      return shuffle(list.slice()).map((t) => ({ title: `숨은 ${word()}`, sub: scopeSub(), groupLv: G.lv === 1, groups: [t.codes], label: t.name, key: "c" + t.key, tw: { t } }));
    }
    function paint() {
      const n = st.shown;
      panel(`<ol class="clue-list">${st.clues.slice(0, n).map((c, i) => `<li${i === n - 1 ? ' class="new"' : ""}><b>단서 ${i + 1}</b><span>${esc(c)}</span></li>`).join("")}</ol>`, "clue-box");
      $("#triesT").textContent = `단서 ${n}/${st.clues.length} · 지금 맞히면 ${PTS[n - 1]}점`;
      $("#skipBtn").textContent = n < st.clues.length ? "단서 더 보기" : "정답 보기";
    }
    function ask(q) {
      offOutside();
      const list = items();
      st = { list, t: list.find((i) => i.key === q.tw.t.key) || q.tw.t, shown: 1, tried: new Set() };
      st.clues = cluesOf(st.t, list);
      $("#pAsk").textContent = `단서를 보고 숨은 ${josa(word(), "을", "를")} 지도에서 눌러요. 틀리면 단서가 하나 더 열려요.`;
      paint();
    }
    function more(msg) {
      if (st.shown < st.clues.length) { st.shown++; paint(); fb(msg, "no"); return true; }
      return false;
    }
    function click(u, p) {
      const it = itemOf(st.list, u); if (!it) return;
      if (it.key === st.t.key) {
        sfx.ok(); elsOf(it.codes).forEach((e) => e.classList.add(st.shown === 1 ? "g1" : "g2")); tag(it.name, p.x, p.y, "ok");
        const pts = PTS[st.shown - 1];
        return endRound({ pts, ok: true, tries: st.shown - 1, badge: st.shown > 1 ? ["late", `△ 단서 ${st.shown}개`] : null,
          msg: `맞아요! 숨은 곳은 ${josa(it.name, "이에요", "예요")}. 단서 ${st.shown}개로 찾았어요. (+${pts}점)`, kind: "ok" });
      }
      if (st.tried.has(it.key)) return fb(`${josa(it.name, "은", "는")} 이미 눌러 본 곳이에요.`, "no");
      st.tried.add(it.key); sfx.no(); flash(it.codes); tag(it.name, p.x, p.y, "bad", 1300);
      if (!more(`${josa(it.name, "은", "는")} 아니에요. 새 단서를 봐요.`)) reveal(`아쉬워요. 숨은 곳은 깜빡이는 ${josa(st.t.name, "이에요", "예요")}.`);
    }
    function reveal(msg) {
      const t = st.t, els = elsOf(t.codes);
      st.shown = st.clues.length; paint();
      els.forEach((e) => e.classList.add("reveal")); tag(t.name, t.x, t.y, "");
      seeEls(els);
      later(() => els.forEach((e) => { e.classList.remove("reveal"); e.classList.add("g0"); }), 2000);
      sfx.no(); endRound({ pts: 0, ok: false, tries: st.clues.length, badge: ["miss", "✕ 못 찾음"], msg, kind: "no" });
    }
    function skip() { if (!more("단서를 하나 더 열었어요.")) reveal(`숨은 곳은 깜빡이는 ${josa(st.t.name, "이에요", "예요")}.`); }
    function review(q) { clearMap(); offOutside(); elsOf(q.groups[0]).forEach((e) => e.classList.add("here")); const [x, y] = groupCenter(q.groups[0]); tag(q.label, x, y, ""); }
    return { rounds: 5, free: true, fresh: true, wait: true, unitWord: "곳", ready: () => true, pool, ask, click, skip, review, skipText: "단서 더 보기",
      lvs: () => (M.id === "world" ? [2, 3] : [1, 2, 3]), groupOk: (s) => unitsOf(s.c).filter(isQuiz).length >= 4,
      legend: '<span><i class="k-ok"></i>단서 1개로</span><span><i class="k-mid"></i>단서 여러 개로</span><span><i class="k-miss"></i>✕ 못 찾음</span>',
      how: "단서(자리 → 넓이·인구 → 맞닿은 이웃 → 이름 첫 글자)를 보고 숨은 곳을 지도에서 찾아요. 틀리거나 '단서 더 보기'를 누르면 단서가 하나씩 더 열려요. 단서를 적게 보고 찾을수록 점수가 높아요(100·75·50·25점). 한 판에 다섯 곳이에요." };
  })();

  // ───── 기억해서 찾기 ─────
  E.memory = (() => {
    let st = null; // { list, ts(보여 준 차례), order(묻는 차례), k, found, miss, phase }
    const N = () => (G.lv === 1 ? 3 : 4);
    function pool() {
      const list = items(), out = [];
      if (list.length < N() + 2) return out;
      for (let r = 0; r < 8; r++) {
        // 서로 맞닿지 않은 곳끼리(헷갈리지 않게, 지도에 고루 퍼지게)
        const ts = [];
        for (const it of shuffle(list.slice())) {
          if (ts.length >= N()) break;
          if (ts.some((t) => (G.lv === 1 ? t.nb.includes(it.key) : t.codes.some((c) => it.nb.includes(c))))) continue;
          ts.push(it);
        }
        if (ts.length < N()) continue;
        out.push({ title: "잘 보고 기억해요", sub: scopeSub(), groupLv: G.lv === 1, groups: ts.map((t) => t.codes), answers: ts.map((t) => t.name), label: ts.map((t) => t.name).join(", "), key: "m" + ts.map((t) => t.key).join("-"), mem: { ts } });
      }
      return out;
    }
    function show(q, done) {
      q.mem.ts.forEach((t, i) => { elsOf(t.codes).forEach((e) => e.classList.add(done ? "g1" : "here")); tag(`${i + 1} ${t.name}`, t.x, t.y, done ? "ok" : ""); });
    }
    function paint() {
      $("#triesT").textContent = st.phase === "look" ? "외우는 시간은 마음껏" : `${st.ts.length}곳 중 ${st.found}곳 찾음 · 틀림 ${st.miss}/3`;
    }
    function ask(q) {
      offOutside();
      const list = items();
      st = { list, ts: q.mem.ts.map((t) => list.find((i) => i.key === t.key) || t), k: 0, found: 0, miss: 0, phase: "look" };
      st.order = shuffle(st.ts.slice());
      show(q, false);
      $("#pName").textContent = "잘 보고 기억해요";
      $("#pAsk").textContent = `칠한 ${st.ts.length}곳의 이름과 자리를 외워요. 다 외웠으면 아래 단추를 눌러요.`;
      panel('<button class="opt mem-go" type="button">다 외웠어요</button>', "opts1");
      $("#ansOpts").onclick = (e) => { if (e.target.closest(".mem-go") && G.on && !busy && st.phase === "look") go(); };
      setTimeout(() => { const b = $("#ansOpts .mem-go"); if (b) b.focus({ preventScroll: true }); }, 30);
      paint();
    }
    function go() {
      st.phase = "find";
      clearMap(); offOutside();
      $("#ansBox").hidden = true; $("#ansOpts").onclick = null; $("#ansOpts").innerHTML = "";
      $("#app").classList.remove("has-opts");
      step();
    }
    function step() {
      const t = st.order[st.k];
      $("#pName").textContent = t.name; $("#pName").classList.toggle("mid", t.name.length > 9);
      $("#pAsk").textContent = `방금 본 곳이에요. 어디였을까요? (${st.k + 1}/${st.order.length})`;
      paint();
    }
    function click(u, p) {
      if (st.phase !== "find") return fb("먼저 칠한 곳을 외우고 '다 외웠어요'를 눌러요.", "no");
      const it = itemOf(st.list, u); if (!it) return;
      const t = st.order[st.k];
      if (it.key === t.key) {
        sfx.ok(); st.found++; elsOf(it.codes).forEach((e) => e.classList.add("path")); tag(it.name, p.x, p.y, "ok");
        st.k++;
        if (st.k >= st.order.length) return end(true);
        fb(`맞아요! ${st.order.length - st.k}곳 더 찾아요.`, "ok"); return step();
      }
      if (st.order.slice(0, st.k).some((x) => x.key === it.key)) return fb(`${josa(it.name, "은", "는")} 이미 찾았어요.`, "no");
      st.miss++; sfx.no(); flash(it.codes); tag(it.name, p.x, p.y, "bad", 1300);
      if (st.miss >= 3) return end(false);
      const other = st.ts.find((x) => x.key === it.key);
      fb(other ? `거기는 ${josa(it.name, "이에요", "예요")}. 지금은 ${josa(t.name, "을", "를")} 찾아요 (틀림 ${st.miss}/3).` : `거기는 ${josa(it.name, "이에요", "예요")}. 다시 떠올려 봐요 (틀림 ${st.miss}/3).`, "no");
      paint();
    }
    function end(all) {
      const total = st.ts.length;
      if (st.phase === "look") { clearMap(); offOutside(); $("#ansOpts").querySelectorAll(".mem-go").forEach((b) => (b.disabled = true)); }
      if (!all) { const rest = st.order.slice(st.k); seeEls(rest.flatMap((t) => elsOf(t.codes))); rest.forEach((t) => { elsOf(t.codes).forEach((e) => e.classList.add("way")); tag(t.name, t.x, t.y, ""); }); }
      const pts = Math.max(0, Math.round((100 * st.found) / total) - 15 * st.miss);
      paint();
      endRound({ pts, ok: all, tries: st.miss, badge: all ? (st.miss ? ["late", `△ 틀림 ${st.miss}`] : null) : ["miss", `✕ ${st.found}/${total}곳`],
        msg: all ? `${total}곳을 모두 기억해 찾았어요! (+${pts}점)` : `노랗게 칠한 곳이 남은 곳이에요. (+${pts}점)`, kind: all ? "ok" : "no" });
    }
    function skip() { sfx.no(); end(false); } // 외우는 중에 눌러도 정답(외울 곳)을 보여 주고 끝냄
    function review(q) { clearMap(); offOutside(); show(q, true); fitHome(); }
    return { rounds: 5, free: true, fresh: true, wait: true, unitWord: "판", ready: () => true, pool, ask, click, skip, review, skipText: "정답 보기",
      lvs: () => (M.id === "world" ? [2, 3] : [1, 2, 3]), groupOk: (s) => unitsOf(s.c).filter(isQuiz).length >= 6,
      legend: '<span><i class="k-here"></i>외울 곳</span><span><i class="k-path"></i>찾은 곳</span><span><i class="k-goal" style="background:var(--mid)"></i>못 찾은 곳</span>',
      how: "지도에 칠한 몇 곳(1단계 세 곳, 나머지 네 곳)의 이름과 자리를 외운 뒤 '다 외웠어요'를 눌러요. 칠한 것이 사라지면 이름을 하나씩 보고 그 자리를 눌러요. 세 번 틀리면 남은 곳을 보여 줘요. 한 판에 다섯 번이에요." };
  })();
})();
