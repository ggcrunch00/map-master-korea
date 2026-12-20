// 방위와 거리로 찾기(js/arrive.js) 점검
//   · 문제 만들기: 수백 문제를 가운데점으로 다시 셈(방위 각도 ±12° 안, 어림한 거리, 맞닿지 않음, 같은 방위·비슷한 거리에 겹치는 답 없음)
//   · 화면: 답하기 전에 B 가 칠해지지 않음, 축척 막대의 길이(지도 좌표)가 글의 km 와 맞음, B 가 화면 안(패널에 안 가림)
//   · 채점: B 100점·이웃 50점·먼 곳 0점, 출발지 누름은 점수 없음, 모르겠어요 0점, 끝난 뒤 누름 무시
//   · 결과·다시 보기, 다른 게임으로 바꾼 뒤 흔적
// 사용: (저장소 폴더에서) python3 -m http.server 8140 을 켠 뒤 node tests/arrive_test.js <사진 저장 폴더>
const { chromium } = require("playwright");
const PORT = process.env.MMK_PORT || 8140;
const OUT = process.argv[2] || require("fs").mkdtempSync(require("path").join(require("os").tmpdir(), "mmk-shots-"));
const U = `http://localhost:${PORT}/index.html`;
(async () => {
  const b = await chromium.launch(); const errs = []; const say = (...a) => console.log(...a);
  for (const [vw, vh] of [[1280, 800], [820, 1180], [390, 844], [360, 640]].filter(([w]) => !process.env.MMK_W || +process.env.MMK_W === w)) {
    const p = await b.newPage({ viewport: { width: vw, height: vh }, hasTouch: vw < 500 }); await require("./_page")(p);
    p.on("pageerror", (e) => errs.push(`${vw} ${e.message}`)); p.on("console", (m) => m.type() === "error" && errs.push(`${vw} console ${m.text()}`));
    const must = (c, m) => { if (!c) errs.push(`✗ ${vw}×${vh} ${m}`); };
    const go = async (h) => { await p.goto("about:blank"); await p.goto(U + h); await p.waitForTimeout(1300); await p.click("#goBtn"); await p.waitForTimeout(600); };
    const next = async () => { await p.waitForTimeout(750); await p.click("#nextBtn"); await p.waitForTimeout(500); };
    const fb = () => p.textContent("#feedback"), score = async () => +(await p.textContent("#score"));
    const clickUnit = async (c) => {
      const pt = await p.evaluate((c) => { const e = unitBy[c].el, r = e.getBoundingClientRect(), pn = document.querySelector("#panel").getBoundingClientRect(); for (let i = 0; i < 1500; i++) { const x = r.left + Math.random() * r.width, y = r.top + Math.random() * r.height; if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) continue; if (x > pn.left && x < pn.right && y > pn.top && y < pn.bottom) continue; if (document.elementFromPoint(x, y) === e) return [x, y]; } return null; }, c);
      if (!pt) { // 보이는 점이 없을 만큼 작은 곳(섬): 가운데 자리를 누름(엔진의 clickNone 이 받아 줌)
        const c2 = await p.evaluate((c) => { const n = ENG().st.s.nodes.find((x) => x.codes.includes(c)), q = new DOMPoint(n.x, n.y).matrixTransform(svg.getScreenCTM()); return [q.x, q.y]; }, c);
        await p.mouse.click(c2[0], c2[1]); await p.waitForTimeout(120); return true;
      }
      await p.mouse.click(pt[0], pt[1]); await p.waitForTimeout(120); return true;
    };
    for (const h of ["#arrive?atlas=korea&lv=2&grp=47", "#arrive?atlas=korea&lv=3", "#arrive?atlas=korea&lv=2&grp=11"]) {
      await go(h);
      const lv3 = h.includes("lv=3");
      if (vw === 1280) {
        const bad = await p.evaluate((lv3) => { const out = [], E = ENG(); let n = 0; const DIRS = ["북", "북동", "동", "남동", "남", "남서", "서", "북서"];
          const gap = (a, c) => Math.abs(((a - c + 540) % 360) - 180), ang = (A, B) => ((Math.atan2(B.x - A.x, A.y - B.y) * 180) / Math.PI + 360) % 360, kmx = (a, c) => Math.hypot(a.x - c.x, a.y - c.y) * M.geo.km;
          const groups = lv3 ? [null] : M.groups.filter((g) => isQuiz(g) && unitsOf(g.c).filter(isQuiz).length > 1 && E.groupOk(g)).map((g) => g.c);
          const dirCount = Array(8).fill(0), minGroup = [];
          for (const gc of groups) { if (gc) G.grp.korea = gc;
            let cnt = 0;
            for (let r = 0; r < (lv3 ? 30 : 12); r++) { const P = E.pool(); if (r === 0) minGroup.push([gc, P.length]); for (const q of P) { n++; cnt++; const { s, A, B, k, r: rr, d } = q.arrive;
              const a = ang(A, B), dd = kmx(A, B);
              if (DIRS[k] + "쪽" !== q.title.split(" ")[0].split("에서 ")[1] && !q.title.includes(`${DIRS[k]}쪽으로`)) out.push("제목 방위 " + q.title);
              if (gap(a, k * 45) > 12) out.push(`각도 ${q.label} ${a}`);
              if (rr % s.step !== 0 || Math.abs(dd - rr) > s.step / 2 + 0.01) out.push(`어림 거리 ${q.label} ${dd} ${rr}`);
              if (!q.title.endsWith(`약 ${rr}km`)) out.push("제목 거리 " + q.title);
              if (A.nb.includes(B.key) || A === B) out.push("맞닿음 " + q.label);
              if (s.nodes.some((C) => C !== A && C !== B && gap(ang(A, C), k * 45) <= 22.5 && kmx(A, C) >= 0.85 * rr && kmx(A, C) <= 1.15 * rr)) out.push("겹치는 답 " + q.label);
              dirCount[k]++; } } }
          return { out: out.slice(0, 6), n, dirCount, minGroup: minGroup.filter((x) => x[1] < 8) }; }, lv3);
        say(h, "만든 문제", bad.n, "방위별", bad.dirCount.join(","), "문제가 8개 미만인 묶음", JSON.stringify(bad.minGroup)); bad.out.forEach((x) => errs.push(`✗ ${h} ${x}`));
        must(bad.n >= 100 && bad.minGroup.length === 0, `${h} 문제가 적음 ${bad.n} ${JSON.stringify(bad.minGroup)}`);
        await p.evaluate(() => { G.grp.korea = "47"; });
        await go(h);
      }
      const n = await p.evaluate(() => Q.length); must(n === 8, `${h} 문제 수 ${n}`);
      for (let i = 0; i < n; i++) {
        const info = await p.evaluate(() => { const s = ENG().st, A = s.A, B = s.B, m = svg.getScreenCTM(), r = svg.getBoundingClientRect(), pn = document.querySelector("#panel").getBoundingClientRect();
          const sp = (n) => { const q = new DOMPoint(n.x, n.y).matrixTransform(m); return q; };
          const b = sp(B), a = sp(A), bar = document.querySelector(".arrive-bar"), sc = document.querySelector(".arrive-scale text"), tx = (sc.textContent.match(/^(\d+)km$/) || [])[1];
          const inView = (q) => q.x > r.left && q.x < r.right && q.y > r.top && q.y < r.bottom;
          const under = (q) => q.x > pn.left && q.x < pn.right && q.y > pn.top && q.y < pn.bottom;
          const bx = bar.getBoundingClientRect(); const bm = [new DOMPoint(+bar.getAttribute("x"), +bar.getAttribute("y")).matrixTransform(m), new DOMPoint(+bar.getAttribute("x") + +bar.getAttribute("width"), +bar.getAttribute("y")).matrixTransform(m)];
          const inS = s.s.nodes, nbIn = B.nb.filter((k) => inS.some((x) => x.key === k)), far = inS.filter((x) => x !== A && x !== B && !B.nb.includes(x.key) && inView(sp(x)) && !under(sp(x)));
          return { title: document.querySelector("#pName").textContent, ask: document.querySelector("#pAsk").textContent, A: A.codes[0], B: B.codes[0], nb: nbIn.length ? nbIn[0] : null, far: far.map((x) => ({ c: x.codes[0], d: Math.hypot(x.x - B.x, x.y - B.y) })).sort((x, y) => y.d - x.d).slice(0, 3).map((x) => x.c),
            painted: document.querySelectorAll(".u.arrive-ok, .u.arrive-bad").length, lines: document.querySelectorAll(".arrive-line").length, tags: document.querySelectorAll("#map .tag").length, hereN: document.querySelectorAll(".u.here").length,
            bView: inView(b) && !under(b), aView: inView(a) && !under(a), barKm: +bar.getAttribute("width") * M.geo.km, txKm: +tx, barDataKm: +bar.dataset.km, barView: inView(bm[0]) && inView(bm[1]) && !under(bm[0]) && !under(bm[1]),
            ax: (a.x - r.left) / r.width, ay: (a.y - r.top) / r.height, ansHidden: document.querySelector("#ansBox").hidden, ansOpts: document.querySelectorAll("#ansOpts .opt").length }; });
        must(info.painted === 0 && info.lines === 0 && info.tags === 2 && info.hereN === 1, `${h} ${i} 답하기 전 모습 ${JSON.stringify(info)}`);
        must(/^.+에서 (북|북동|동|남동|남|남서|서|북서)쪽으로 약 \d+km$/.test(info.title) && /지도의 위쪽이 북쪽이에요/.test(info.ask), `${h} ${i} 제목 ${info.title} / ${info.ask}`);
        must(info.bView && info.aView && info.barView, `${h} ${i} 화면 밖이거나 가림 ${JSON.stringify({ b: info.bView, a: info.aView, bar: info.barView })}`);
        must(Math.abs(info.barKm - info.txKm) < 0.01 && info.txKm === info.barDataKm && [5, 10, 20, 50, 100].includes(info.txKm), `${h} ${i} 축척 막대 ${info.barKm} / ${info.txKm}`);
        must(info.ansOpts === 0, `${h} ${i} 보기 단추가 있음`);
        const before = await score();
        if (i === 0 && vw !== 820 && !lv3 && h.includes("47")) await p.screenshot({ path: `${OUT}/arrive_${vw}_ask.png` });
        if (i === 0 && lv3) await p.screenshot({ path: `${OUT}/arrive_${vw}_ask3.png` });
        const lockOf = () => p.evaluate(() => ENG().st.lock);
        if (i === 0) { await clickUnit(info.A); must(/출발지예요/.test(await fb()) && !(await lockOf()) && (await score()) === before, `${h} ${i} 출발지 누름 ${await fb()}`); }
        if (i === 1 && info.nb) { // 이웃: 50점
          await clickUnit(info.nb); must((await score()) - before === 50 && /^아깝게 옆이에요\. 닿는 곳은 .+/.test(await fb()), `${h} ${i} 이웃 ${(await score()) - before} ${await fb()}`);
          must(await p.evaluate(() => document.querySelectorAll(".u.arrive-bad").length === 1 && document.querySelectorAll(".u.arrive-ok").length === 1), `${h} ${i} 이웃 칠`);
        } else if (i === 2) { // 먼 곳: 0점
          await clickUnit(info.far[0]); must((await score()) === before && /^아쉬워요\. 닿는 곳은 .+/.test(await fb()), `${h} ${i} 먼 곳 ${await fb()}`);
          must(await p.evaluate(() => document.querySelectorAll(".u.arrive-bad").length === 1 && document.querySelectorAll(".arrive-line").length === 1 && document.querySelectorAll("#map .tag").length === 5), `${h} ${i} 먼 곳 표시`);
          if (lv3 || h.includes("47")) await p.screenshot({ path: `${OUT}/arrive_${vw}_wrong${lv3 ? "3" : ""}.png` });
        } else if (i === 3) { // 모르겠어요
          await p.click("#skipBtn"); await p.waitForTimeout(150);
          must((await score()) === before && /^닿는 곳은 .+/.test(await fb()) && (await p.evaluate(() => document.querySelectorAll(".u.arrive-ok").length === 1 && document.querySelectorAll(".u.arrive-bad").length === 0)), `${h} ${i} 모르겠어요 ${await fb()}`);
        } else { // 정답
          await clickUnit(info.B); must((await score()) - before === 100 && /^맞아요! 닿는 곳은 .+/.test(await fb()), `${h} ${i} 정답 ${(await score()) - before} ${await fb()}`);
          must(await p.evaluate(() => document.querySelectorAll(".u.arrive-ok").length === 1 && document.querySelectorAll(".u.arrive-bad").length === 0 && document.querySelectorAll(".arrive-line").length === 1), `${h} ${i} 정답 뒤 모습`);
          if (i === 4 && (lv3 || h.includes("47"))) await p.screenshot({ path: `${OUT}/arrive_${vw}_done${lv3 ? "3" : ""}.png` });
        }
        if (await p.isHidden("#nextBtn")) { // 이웃이 없어 50점 차례를 못 한 경우 등: 정답으로 끝냄
          if (!(await lockOf())) await clickUnit(info.B);
          if (await p.isHidden("#nextBtn")) { errs.push(`✗ ${vw} ${h} ${i} 문제가 안 끝남`); await p.click("#skipBtn"); }
        }
        const sc2 = await score(); await clickUnit(info.far[1]); await p.waitForTimeout(150); must(sc2 === (await score()), `${h} ${i} 끝난 뒤 누름이 점수를 바꿈`);
        await next();
      }
      must(!(await p.isHidden("#result")), `${h} 결과 화면`);
      await p.waitForTimeout(900); await p.click("#review button"); await p.waitForTimeout(500);
      must(await p.evaluate(() => document.querySelectorAll(".arrive-line").length === 1 && document.querySelectorAll(".u.arrive-ok").length === 1 && document.querySelectorAll(".arrive-bar").length === 1), `${h} 다시 보기`);
    }
    await p.goto(U + "#find?atlas=korea&lv=1"); await p.waitForTimeout(900); await p.click("#goBtn"); await p.waitForTimeout(500);
    must(await p.evaluate(() => document.querySelectorAll(".u.arrive-ok, .u.arrive-bad, .u.here, .arrive-line, .arrive-bar").length === 0), "다른 게임에 흔적");
    await p.close();
  }
  await b.close();
  console.log(errs.length ? "오류:\n" + errs.join("\n") : "오류 없음");
  process.exit(errs.length ? 1 : 0);
})();
