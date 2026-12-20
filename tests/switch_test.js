// 12-14 게임 바꿔 하기 점검: 지도를 누르는 게임들을 한 페이지 안에서(새로 불러오지 않고) 차례를 섞어 이어 하며
//   - 정답 자리를 실제 마우스로 눌렀을 때 맞음 처리가 되는지(다른 게임이 남긴 상태 때문에 막히지 않는지)
//   - 끝까지 가서 결과가 나오는지, 결과의 '다시 하기'·'틀린 곳만'이 되는지
//   - 그만두거나 다른 게임으로 옮긴 뒤 앞 게임의 시간 재기·이름표·색칠이 새 게임에 남지 않는지
// 사용: (저장소 폴더에서) python3 -m http.server 8140 을 켠 뒤 node tests/switch_test.js <사진 저장 폴더> [게임 꼴]
const { chromium } = require("playwright");
const PORT = process.env.MMK_PORT || 8140; // 다른 포트에서 돌릴 때: MMK_PORT=8141 node tests/…
const OUT = process.argv[2] || require('fs').mkdtempSync(require('path').join(require('os').tmpdir(), 'mmk-shots-')); // 사진 폴더를 안 주면 임시 폴더에
const ONLY = process.argv[3] ? new RegExp(process.argv[3]) : null;
const U = `http://localhost:${PORT}/index.html`;
// 게임 설정 · 푸는 방법(kind)
const GAMES = [
  ["#find?atlas=korea&lv=1", "grp"], ["#find?atlas=korea&lv=3", "grp"], ["#find?atlas=world&lv=1", "grp"], ["#find?atlas=world&lv=3", "grp"], ["#find?atlas=dong11&lv=2", "grp"],
  ["#quiz?theme=geo", "grp"], ["#quiz?theme=world", "grp"], ["#quiz?theme=hist", "grp"], ["#quiz?theme=product", "grp"], ["#daily", "grp"],
  ["#shape?atlas=korea&lv=1&ans=map", "grp"], ["#shape?atlas=world&lv=3&ans=map", "grp"], ["#flag?atlas=world&lv=2&ans=map", "grp"], // 칠한 곳 이름 맞히기는 지도로 답하는 방식이 없음(보기·쓰기만)
  ["#nbr?atlas=korea&lv=1", "nbr"], ["#nbr?atlas=world&lv=3", "nbr"],
  ["#climate?atlas=korea", "grp"], ["#climate?atlas=world", "grp"],
  ["#hot?atlas=korea&lv=3", "hot"], ["#hot?atlas=world&lv=3", "hot"],
  ["#route?atlas=korea&lv=1", "route"], ["#route?atlas=world&lv=3", "route"],
  ["#spot?atlas=korea", "spot"], ["#spot?atlas=world", "spot"],
  ["#latlon?atlas=korea", "ll"], ["#latlon?atlas=world", "ll"],
  ["#rush?atlas=korea&lv=1", "rush"],
  // 12-15 지도 탐험 새 놀이
  ["#cho?atlas=korea&lv=3&ans=map", "grp"], ["#cho?atlas=world&lv=3&ans=map", "grp"], ["#cho?atlas=dong41&lv=2&ans=map", "grp"],
  ["#between?atlas=korea&lv=1", "grp"], ["#between?atlas=korea&lv=3", "grp"], ["#between?atlas=world&lv=3", "grp"],
  ["#top?atlas=korea", "grp"], ["#top?atlas=world", "grp"],
  ["#twenty?atlas=korea&lv=3", "tw"], ["#twenty?atlas=world&lv=2", "tw"], ["#twenty?atlas=korea&lv=1", "tw"],
  ["#memory?atlas=korea&lv=1", "mem"], ["#memory?atlas=korea&lv=3", "mem"], ["#memory?atlas=world&lv=3", "mem"],
  // 12-15 이웃은 다른 색(칠·기호·팔레트를 남기는 게임이라 앞뒤 게임과 섞어 봄). 자세한 점검은 tests/color_test.js
  ["#color?atlas=korea&lv=3", "colr"], ["#color?atlas=world&lv=3", "colr"],
  // 12-18 이름표 붙이기(이름표 줄·칠·이름표를 남기는 게임). 자세한 점검은 tests/label_test.js
  ["#label?atlas=korea&lv=1", "lab"], ["#label?atlas=world&lv=2&grp=af", "lab"], ["#label?atlas=dong11&lv=1", "lab"],
  // 12-19 짝 맞추기(카드 칸·지도 칠을 남기는 게임). 자세한 점검은 tests/pair_test.js
  ["#pair?atlas=korea&lv=1", "pair"], ["#pair?atlas=world&with=flag&grp=eu", "pair"],
  // 12-19 지도 빙고·땅따먹기 대결(보기 칸·지도 칠·두 팀 표시를 남기는 게임). 자세한 점검은 tests/bingo_test.js·land_test.js
  ["#bingo?atlas=korea&lv=2&grp=41", "bingo"], ["#land?atlas=korea&lv=2&grp=43", "land"],
  // 12-19 OX 지리 퀴즈·지명 낱말 찾기. 자세한 점검은 tests/ox_test.js·words_test.js
  ["#ox?atlas=korea&lv=3", "ox"], ["#words?atlas=world&lv=2&grp=eu", "words"],
  // 12-20 바뀐 이름표 찾기·짧은 길 여행. 자세한 점검은 tests/swap_test.js·trip_test.js
  ["#swap?atlas=korea&lv=3", "swap"], ["#trip?atlas=korea&lv=1", "trip"],
  // 12-20 새 놀이 열 개. 자세한 점검은 tests/<이름>_test.js
  ["#cappin?atlas=world&lv=3", "cappin"], ["#edge?atlas=korea&lv=3", "optkey:st.q.edge.ans.key"], ["#gather?atlas=korea&lv=1", "gather"], ["#snake?atlas=korea&lv=1", "snake"],
  ["#sort?atlas=korea&lv=3", "sort"], ["#missing?atlas=korea&lv=1", "unit:st.gone.codes[0]"], ["#near?atlas=korea&lv=1", "optkey:st.B.key"], ["#arrive?atlas=korea&lv=3", "unit:st.B.codes[0]"],
  ["#jumble?atlas=korea&lv=1", "unit:st.n.codes[0]"], ["#cross?atlas=korea&lv=1", "optkey:st.m.right.key"],
];
const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
(async () => {
  const b = await chromium.launch(); const errs = []; const say = (...a) => console.log(...a);
  for (const [vw, vh] of [[1280, 800], [390, 844]]) {
    const p = await b.newPage({ viewport: { width: vw, height: vh }, hasTouch: vw < 500 }); await require("./_page")(p);
    p.on("pageerror", (e) => errs.push(`${vw} ${e.message}`)); p.on("console", (m) => m.type() === "error" && errs.push(`${vw} console ${m.text()}`));
    p.on("dialog", (d) => d.dismiss());
    await p.goto(U); await p.waitForTimeout(1500);
    const st = () => p.evaluate(() => ({ qi, on: G.on, busy, next: !$("#nextBtn").hidden, res: !$("#result").hidden }));
    // 단위(시군구·나라) 하나를 실제로 누름: 화면에서 그 단위가 맨 위에 보이는 점을 찾아 마우스로
    const clickUnit = async (c) => {
      for (let k = 0; k < 3; k++) {
        const pt = await p.evaluate(([c, k]) => { const e = unitBy[c].el; if (k) fitBox(boxOf([e]), 3 - k); const r = e.getBoundingClientRect(); for (let i = 0; i < 600; i++) { const x = r.left + Math.random() * r.width, y = r.top + Math.random() * r.height; if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) continue; const t = document.elementFromPoint(x, y); if (t === e || (t && t.tagName === "use" && t.getAttribute("href") === "#" + e.id)) return [x, y]; } return null; }, [c, k]);
        if (pt) { await p.mouse.click(pt[0], pt[1]); return true; }
        await p.waitForTimeout(60);
      }
      return false;
    };
    const clickPt = async (fn) => { // 지도 좌표 점(fn이 돌려줌)을 화면에 크게 보이게 한 뒤 누름
      const pt = await p.evaluate(`(() => { const q = (${fn})(); fitBox({ x: q[0] - 30, y: q[1] - 30, width: 60, height: 60 }, 0); const m = svg.getScreenCTM(), s = new DOMPoint(q[0], q[1]).matrixTransform(m); return [s.x, s.y]; })()`);
      await p.waitForTimeout(80); await p.mouse.click(pt[0], pt[1]);
    };
    const solve = async (kind) => {
      if (kind === "grp") {
        const gs = await p.evaluate(() => cur().groups.map((g, i) => (found.has(i) ? null : g[0])).filter(Boolean));
        for (const c of gs) { if (!(await clickUnit(c))) errs.push(`${vw} 누를 자리를 못 찾음 ${c}`); await p.waitForTimeout(90); }
      } else if (kind === "nbr") {
        const cs = await p.evaluate(() => { const { gr, k } = cur().nbr; return [...gr.adj.get(k)].map((n) => gr.node[n].codes[0]); });
        for (const c of cs) { await clickUnit(c); await p.waitForTimeout(90); }
      } else if (kind === "hot") {
        await clickUnit(await p.evaluate(() => cur().hot.t.key));
      } else if (kind === "route") {
        const way = await p.evaluate(() => { const R = cur().route, E = window.ENGINES.route, { prev } = E.bfs(R.gr, R.s), w = []; for (let k = R.t; k !== undefined; k = prev.get(k)) w.unshift(k); return w.slice(1).map((k) => R.gr.node[k].codes[0]); });
        for (const c of way) { await clickUnit(c); await p.waitForTimeout(90); }
      } else if (kind === "spot") {
        await clickPt(`() => { const s = cur().spot, ll = (s.line || s.pts || [s.pt])[0]; return window.ENGINES.spot.project(ll[0], ll[1]); }`);
      } else if (kind === "ll") {
        await clickPt(`() => cur().ll.p`);
      } else if (kind === "tw") {
        await clickUnit(await p.evaluate(() => cur().groups[0][0]));
      } else if (kind === "mem") {
        if (await p.isVisible("#ansOpts .mem-go")) { await p.click("#ansOpts .mem-go"); await p.waitForTimeout(150); }
        const cs = await p.evaluate(() => { const ts = cur().mem.ts; return ts.map((t) => t.codes[0]); });
        for (let k = 0; k < cs.length; k++) { const c = await p.evaluate(() => { const n = document.querySelector("#pName").textContent; const t = cur().mem.ts.find((x) => x.name === n); return t ? t.codes[0] : null; }); if (!c) break; await clickUnit(c); await p.waitForTimeout(120); }
      } else if (kind === "rush") {
        await clickUnit(await p.evaluate(() => cur().groups[0][0]));
      } else if (kind === "colr") { // 풀이기의 답대로 색을 고르고 곳마다 눌러 한 장을 다 칠함
        const plan = await p.evaluate(() => { const { s, k } = cur().colr, sol = window.ENGINES.color.solve(s, k); return s.nodes.map((n) => [n.codes[0], sol.get(n.key)]); });
        for (const [c, i] of plan) { await p.click(`#ansOpts .colr-btn[data-i="${i}"]`); await clickUnit(c); await p.waitForTimeout(40); }
      } else if (kind.startsWith("optkey:")) { // 보기 단추 놀이: 엔진 상태에서 정답 보기의 열쇠를 읽어 그 단추를 누름
        const k = await p.evaluate(`(() => { const st = ENG().st; return ${kind.slice(7)}; })()`); await p.click(`#ansOpts .opt[data-k="${k}"]`);
      } else if (kind.startsWith("unit:")) { // 지도에서 한 곳을 누르는 놀이: 엔진 상태에서 정답 곳의 코드를 읽어 누름
        await clickUnit(await p.evaluate(`(() => { const st = ENG().st; return ${kind.slice(5)}; })()`));
      } else if (kind === "cappin") { // 수도 자리를 누름
        const pt = await p.evaluate(() => { const e = ENG().st.e, q = new DOMPoint(e.p[0], e.p[1]).matrixTransform(svg.getScreenCTM()); return [q.x, q.y]; }); await p.mouse.click(pt[0], pt[1]);
      } else if (kind === "gather") { // 목표를 만든 묶음을 맞닿은 차례로 모으고 끝내기
        const cs = await p.evaluate(() => { const s = ENG().st, g = s.q.gather, order = [s.start], rest = g.set.slice(1); while (rest.length) { const k = rest.findIndex((x) => order.some((o) => o.nbs.includes(x))); order.push(...rest.splice(k < 0 ? 0 : k, 1)); } return order.slice(1).map((x) => x.codes[0]); });
        for (const c of cs) { await clickUnit(c); await p.waitForTimeout(60); } await p.click(".ga-done");
      } else if (kind === "snake") { // 컴퓨터가 찾은 길을 그대로
        for (const c of await p.evaluate(() => ENG().st.q.snake.best.slice(1).map((x) => x.codes[0]))) { await clickUnit(c); await p.waitForTimeout(60); }
        if (await p.evaluate(() => !ENG().st.lock)) await p.click(".sn-stop");
      } else if (kind === "sort") { // 이름 여덟 개를 차례로 제 묶음에
        for (let k = 0; k < 8; k++) { const key = await p.evaluate(() => { const s = ENG().st; return s.q.sort.items[s.i].g; }); await p.click(`.so-btn[data-k="${key}"]`); if (k < 7) await p.waitForFunction((i) => ENG().st.i > i, k, { timeout: 5000 }); }
      } else if (kind === "swap") { // 바뀐 두 곳을 누름
        for (const c of await p.evaluate(() => [cur().swap.a.codes[0], cur().swap.b.codes[0]])) { await clickUnit(c); await p.waitForTimeout(40); }
      } else if (kind === "trip") { // 가장 짧은 차례대로 누름
        for (const c of await p.evaluate(() => cur().trip.best.path.slice(1).map((n) => n.codes[0]))) { await clickUnit(c); await p.waitForTimeout(40); }
      } else if (kind === "ox") { // 맞는 쪽 단추
        await p.click((await p.evaluate(() => cur().ox.truth)) ? ".ox-btn.o" : ".ox-btn.x");
      } else if (kind === "words") { // 남은 이름마다 첫 글자·끝 글자
        const L = await p.evaluate(() => { const s = ENG().st; return s.items.filter((it) => !s.res.has(it.key)).map((it) => [s.pos[it.key][0], s.pos[it.key][s.pos[it.key].length - 1]]); });
        for (const [a, z] of L) { await p.click(`.ws-cell[data-i="${a}"]`); await p.click(`.ws-cell[data-i="${z}"]`); await p.waitForTimeout(40); }
      } else if (kind === "bingo") { // 불린 곳의 칸을 차례로 누름(빙고가 되면 끝)
        for (let k = 0; k < 400; k++) { const at = await p.evaluate(() => { const s = ENG().st; return busy || !s ? -2 : s.lock ? -1 : s.board.indexOf(s.calls[s.ci]); }); if (at === -2) break; if (at < 0) { await p.waitForTimeout(100); continue; } await p.click(`.bingo-cell[data-i="${at}"]`, { force: true }); await p.waitForTimeout(50); }
      } else if (kind === "land") { // 두 팀이 번갈아 고를 수 있는 땅을 지도에서 누르고 이름을 맞힘
        for (let k = 0; k < 600; k++) {
          const c = await p.evaluate(() => { const s = ENG().st; return busy || !s ? "" : s.lock ? "-" : ENG().canPick(s.t)[0].codes[0]; }); if (!c) break; if (c === "-") { await p.waitForTimeout(100); continue; }
          await p.evaluate(() => fitHome()); if (!(await clickUnit(c))) errs.push(`${vw} 누를 자리를 못 찾음 ${c}`); await p.waitForTimeout(60);
          const key = await p.evaluate(() => ENG().st.pick && ENG().st.pick.key); if (!key) { errs.push(`${vw} 땅이 안 골라짐 ${c}`); break; }
          await p.click(`#ansOpts .opt[data-k="${key}"]`); await p.waitForTimeout(60);
        }
      } else if (kind === "pair") { // 짝끼리 차례로 엶
        const by = await p.evaluate(() => { const o = {}; ENG().st.cards.forEach((c, i) => { if (!c.done) (o[c.k] = o[c.k] || []).push(i); }); return Object.values(o); });
        for (const [i, j] of by) { await p.click(`.pair-card[data-i="${i}"]`); await p.click(`.pair-card[data-i="${j}"]`); await p.waitForTimeout(40); }
      } else if (kind === "lab") { // 남은 이름표를 하나씩 골라 그 곳을 누름
        const ks = await p.evaluate(() => [...document.querySelectorAll("#ansOpts .lab-chip:not(:disabled)")].map((b) => [b.dataset.k, cur().lab.s.by[b.dataset.k].codes[0]]));
        for (const [k, c] of ks) { await p.click(`#ansOpts .lab-chip[data-k="${k}"]`); await clickUnit(c); await p.waitForTimeout(60); }
      }
    };
    let prev = "";
    for (const [h, kind] of shuffle(GAMES.filter(([g]) => !ONLY || ONLY.test(g)))) {
      if ((await st()).on) { await p.click("#quitBtn").catch(() => {}); await p.waitForTimeout(300); }
      await p.evaluate((h) => { location.hash = h; }, h); await p.waitForTimeout(h.includes("world") || h.includes("dong") ? 1500 : 800);
      if (!(await p.isVisible("#goBtn"))) { errs.push(`${vw} ${h}: 시작 단추 없음 (앞 게임 ${prev})`); continue; }
      await p.click("#goBtn"); await p.waitForTimeout(400);
      // 앞 게임이 남긴 것이 없는지: 이름표·오답 칠·보기
      const left = await p.evaluate(() => ({ tags: gTags.querySelectorAll("text").length, wrong: document.querySelectorAll(".u.wrong, .u.g1, .u.g2").length, fb: $("#feedback").textContent }));
      if (left.wrong || left.fb) errs.push(`${vw} ${h}: 시작하자마자 앞 게임 흔적 (칠 ${left.wrong}, 피드백 '${left.fb}') (앞 게임 ${prev})`);
      const n = await p.evaluate(() => Q.length); let okN = 0;
      const rounds = kind === "rush" ? 4 : Math.min(n, 4);
      for (let i = 0; i < rounds; i++) {
        const s0 = await st(); if (!s0.on) break;
        const sc0 = await p.textContent("#score");
        await solve(kind); await p.waitForTimeout(250);
        const fb = kind === "rush" ? ((await p.textContent("#score")) !== sc0 ? "맞아요(점수 오름)" : "점수 그대로") : await p.textContent("#feedback");
        if (/맞아요|딱 맞았|찾았어요|도착|100점|가까워요|모두 찾았어요|이겼어요|비겼어요|빙고!|가장 짧은 길이에요|수도 .+에서 약|모은 인구는 약|목표를 이뤘어요|8곳 중 8곳/.test(fb)) okN++; else { errs.push(`${vw} ${h} 문제 ${i + 1}: 정답을 눌렀는데 '${fb.slice(0, 50)}' (앞 게임 ${prev})`); await p.screenshot({ path: `${OUT}/sw_${vw}_${h.replace(/\W+/g, "_")}_${i}.png` }); }
        // 다음 문제로
        for (let t = 0; t < 30; t++) { const s = await st(); if (s.next) { await p.click("#nextBtn"); break; } if (s.qi !== s0.qi || !s.on) break; await p.waitForTimeout(120); }
        await p.waitForTimeout(150);
      }
      // 끝까지: 남은 문제는 넘기기(틀린 곳만 다시 하기가 생기도록)
      for (let t = 0; t < 140 && (await st()).on; t++) {
        const s = await st();
        if (s.next) { await p.click("#nextBtn"); await p.waitForTimeout(120); continue; }
        if (!(await p.isEnabled("#skipBtn"))) { await p.waitForTimeout(150); continue; }
        await p.click("#skipBtn", { timeout: 2000 }).catch(() => {}); await p.waitForTimeout(150);
      }
      await p.waitForTimeout(400);
      const r = await st();
      if (!r.res) { errs.push(`${vw} ${h}: 결과 화면이 안 나옴`); await p.screenshot({ path: `${OUT}/sw_nores_${vw}_${h.replace(/\W+/g, "_")}.png` }); prev = h; continue; }
      say(vw, h, `맞힘 ${okN}/${rounds}`, (await p.textContent("#rScore")).trim());
      // 틀린 곳만 → 한 문제 풀고 그만두기, 다시 하기 → 시작되는지
      await p.waitForTimeout(750); // 본체의 연타 막기: 직전에 누른 단추 자리의 다른 단추는 0.7초 안에는 버림(사람이 못 하는 빠르기로 잇지 않게)
      if (kind !== "rush" && (await p.isVisible("#retryWrongBtn"))) {
        await p.click("#retryWrongBtn"); await p.waitForTimeout(500);
        const s = await st(); if (!s.on) errs.push(`${vw} ${h}: 틀린 곳만 다시 하기가 시작되지 않음`);
        else { await solve(kind); await p.waitForTimeout(250); const fb = await p.textContent("#feedback"); if (!/맞아요|딱 맞았|찾았어요|도착|100점|가까워요|가장 짧은 길이에요|수도 .+에서 약|모은 인구는 약|목표를 이뤘어요|8곳 중/.test(fb)) errs.push(`${vw} ${h} 틀린 곳만: '${fb.slice(0, 50)}'`); }
        await p.click("#quitBtn").catch(() => {}); await p.waitForTimeout(400);
      }
      await p.waitForTimeout(750); if (await p.isVisible("#againBtn")) { await p.click("#againBtn"); await p.waitForTimeout(500); if (!(await st()).on) errs.push(`${vw} ${h}: 다시 하기가 시작되지 않음`); }
      prev = h;
    }
    // 빨리 찾기(60초)를 그만둔 뒤 시간 재기가 다른 게임에 남지 않는지
    if (!ONLY || ONLY.test("#rush")) {
      if ((await st()).on) { await p.click("#quitBtn").catch(() => {}); await p.waitForTimeout(300); }
      await p.evaluate(() => { location.hash = "#rush?atlas=korea&lv=1"; }); await p.waitForTimeout(800); await p.click("#goBtn"); await p.waitForTimeout(500);
      await p.click("#quitBtn"); await p.waitForTimeout(300);
      await p.evaluate(() => { location.hash = "#find?atlas=korea&lv=1"; }); await p.waitForTimeout(800); await p.click("#goBtn"); await p.waitForTimeout(300);
      const c0 = await p.textContent("#clock"); await p.waitForTimeout(2300); const c1 = await p.textContent("#clock");
      const q = await st(); if (!q.on || q.res) errs.push(`${vw} 빨리 찾기 뒤 이름 찾기가 저절로 끝남(시간 재기가 남음)`);
      say(vw, "빨리 찾기 뒤 이름 찾기 시계", c0, "→", c1);
    }
    await p.close();
  }
  say("오류:", errs.length ? errs : "없음"); await b.close(); process.exit(errs.length ? 1 : 0);
})();
