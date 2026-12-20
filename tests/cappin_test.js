// 수도 콕 짚기(js/cappin.js) 점검
//   · 자료: 수도 자료가 있고 넓이 50,000㎢ 이상인 모든 나라를 훑어, 수도 좌표를 지도 좌표로 바꾼 점이 그 나라 땅 안(또는 아주 가까이)에 있는지.
//     안 맞아서 문제에서 빠지는 나라와 까닭을 적음. 문제로 나온 나라는 모두 조건(넓이·skip 아님·날짜 변경선 아님)을 지키는지
//   · 점수 셈: 허용 거리 T, 100·70·40·0점 경계
//   · 화면: 수도 자리를 누르면 100점, 1.5T 쯤 떨어진 곳 70점, 먼 곳 0점, 모르겠어요 0점, 끝난 뒤 누름 무시, 답하기 전 지도에 점·이름표가 없음, 수도가 화면 안
//   · 결과·다시 보기, 다른 게임으로 바꾼 뒤 흔적
// 사용: (저장소 폴더에서) python3 -m http.server 8140 을 켠 뒤 node tests/cappin_test.js <사진 저장 폴더>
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
    const fb = () => p.textContent("#feedback");
    const score = async () => +(await p.textContent("#score"));
    // 수도 자리를 화면에서 누름(지도를 옮기지 않고)
    const clickCap = async () => {
      const pt = await p.evaluate(() => { const e = ENG().st.e, m = svg.getScreenCTM(), q = new DOMPoint(e.p[0], e.p[1]).matrixTransform(m), r = svg.getBoundingClientRect(); return { x: q.x, y: q.y, inside: q.x > r.left + 4 && q.x < r.right - 4 && q.y > r.top + 4 && q.y < r.bottom - 4, top: document.elementFromPoint(q.x, q.y) === svg || !!(document.elementFromPoint(q.x, q.y) || {}).closest?.("#map") }; });
      if (!pt.inside) return false; await p.mouse.click(pt.x, pt.y); await p.waitForTimeout(150); return pt;
    };
    // 수도에서 동쪽으로 km 만큼 떨어진 지도 점을 직접 넘김(clickAny): 허용 거리의 몇 배인지로 고름
    const clickAway = (mult) => p.evaluate((mult) => { const E = ENG(), e = E.st.e, T = e.T; let dx = 0, km = 0; const H = window.ENGINES.hot.km;
      while (km < T * mult && dx < 400) { dx += 0.25; km = H({ x: e.p[0], y: e.p[1] }, { x: e.p[0] + dx, y: e.p[1] }); }
      E.clickAny({ x: (e.p[0] + dx) % M.w, y: e.p[1] }); return km / T; }, mult);
    for (const h of ["#cappin?atlas=world&lv=3", "#cappin?atlas=world&lv=2&grp=af", "#cappin?atlas=world&lv=2&grp=eu", "#cappin?atlas=world&lv=2&grp=oc"]) {
      await go(h);
      if (vw === 1280 && h.includes("lv=3")) {
        const r = await p.evaluate(() => { const E = ENG(), s = E.scan(), out = []; const caps = window.CAPITALS;
          const all = M.units.filter((u) => isQuiz(u) && caps[u.c] && !caps[u.c].skip && u.km2 >= 50000);
          for (let r = 0; r < 30; r++) for (const q of E.pool()) { const e = q.cappin, u = e.u;
            if (!(u.km2 >= 50000) || caps[u.c].skip) out.push("조건 " + u.n);
            if (boxOf([u.el]).width > M.w * 0.6) out.push("너비 " + u.n);
            if (!u.el.isPointInFill(new DOMPoint(e.p[0], e.p[1])) && !s.ok.includes(e)) out.push("땅 밖 " + u.n);
            if (q.title !== caps[u.c].cap || q.sub !== u.n || /undefined|null/.test(q.title + q.sub + q.label)) out.push("글 " + q.label);
            const T = Math.max(100, 0.25 * Math.sqrt(u.km2)); if (Math.abs(T - e.T) > 1e-6) out.push("T " + u.n);
            if (E.grade(T, T) !== 100 || E.grade(T + 1, T) !== 70 || E.grade(2 * T, T) !== 70 || E.grade(2 * T + 1, T) !== 40 || E.grade(4 * T, T) !== 40 || E.grade(4 * T + 1, T) !== 0) out.push("점수 경계 " + u.n); }
          // 수도 좌표를 다시 셈: 지도 좌표 ↔ 위도·경도가 맞는지(수도 점과 수도 점 사이 거리 0, 서울~도쿄 같은 알려진 거리)
          const seoul = window.ENGINES.latlon.project(37.57, 126.98), tokyo = window.ENGINES.latlon.project(35.68, 139.69), H = window.ENGINES.hot.km;
          const kmST = H({ x: seoul[0], y: seoul[1] }, { x: tokyo[0], y: tokyo[1] });
          return { n: s.ok.length, all: all.length, out: out.slice(0, 8), excluded: s.out, kmST }; });
        say(h, `문제로 낼 수 있는 나라 ${r.n}/${r.all}`, "빠진 나라:", r.excluded.map((x) => x.join(":")).join(", ") || "없음", "서울~도쿄(약 1160km)", Math.round(r.kmST));
        r.out.forEach((x) => errs.push(`✗ ${h} ${x}`)); must(Math.abs(r.kmST - 1160) < 60, `거리 셈 서울~도쿄 ${r.kmST}`); must(r.n >= 40, `문제 나라 수 ${r.n}`);
        must(r.n + r.excluded.length === r.all, `나라 수 ${r.n}+${r.excluded.length}!=${r.all}`);
      }
      const n = await p.evaluate(() => Q.length); const want = h.includes("grp=oc") ? null : 8; must(want ? n === want : n >= 3, `${h} 문제 수 ${n}`);
      let expect = 0;
      for (let i = 0; i < n; i++) {
        const info = await p.evaluate(() => { const e = ENG().st.e, q = svg.getScreenCTM(), c = new DOMPoint(e.p[0], e.p[1]).matrixTransform(q), r = svg.getBoundingClientRect(), b = e.box, tl = new DOMPoint(b.x, b.y).matrixTransform(q), br = new DOMPoint(b.x + b.width, b.y + b.height).matrixTransform(q);
          return { cap: e.cap, name: e.u.n, T: e.T, tags: document.querySelectorAll("#map .tag").length, pins: document.querySelectorAll("#map .pin").length, here: document.querySelectorAll(".u.here").length, lines: document.querySelectorAll("#map .ll-line").length,
            capIn: c.x > r.left && c.x < r.right && c.y > r.top && c.y < r.bottom, landIn: tl.x >= r.left - 1 && br.x <= r.right + 1 && tl.y >= r.top - 1 && br.y <= r.bottom + 1,
            title: document.querySelector("#pName").textContent, sub: document.querySelector("#pSub").textContent, ask: document.querySelector("#pAsk").textContent }; });
        must(info.tags === 0 && info.pins === 0 && info.lines === 0, `${h} ${i} 답하기 전에 지도에 표시가 있음 ${info.tags}/${info.pins}`);
        must(info.here === 1, `${h} ${i} 칠한 나라 ${info.here}`); must(info.capIn, `${h} ${i} 수도 자리가 화면 밖`); must(info.landIn, `${h} ${i} 나라가 화면에 다 안 들어옴`);
        must(info.title === info.cap && info.sub === info.name && info.ask === "수도가 있는 자리를 나라 안에서 콕 짚어요.", `${h} ${i} 글 ${info.title}|${info.sub}|${info.ask}`);
        if (i === 0 && h.includes("lv=3")) await p.screenshot({ path: `${OUT}/cappin_${vw}_ask.png` });
        const before = await score();
        if (i === 1) { await clickAway(1.5); must((await score()) - before === 70, `${h} ${i} 1.5T 점수 ${(await score()) - before}`); expect += 70; }
        else if (i === 2) { await clickAway(4.3); must((await score()) - before === 0 && /떨어진 곳을 짚었어요/.test(await fb()), `${h} ${i} 먼 곳 ${(await score()) - before} ${await fb()}`); }
        else if (i === 3) { await p.click("#skipBtn"); await p.waitForTimeout(150); must((await score()) === before && /초록 점/.test(await fb()), `${h} ${i} 모르겠어요 ${await fb()}`); must(await p.evaluate(() => document.querySelectorAll("#map .pin.ok").length === 1 && document.querySelectorAll("#map .pin.bad").length === 0), `${h} ${i} 모르겠어요 표시`); }
        else { must(await clickCap(), `${h} ${i} 수도 자리를 누를 수 없음`); must((await score()) - before === 100 && (await fb()).startsWith(`수도 ${info.cap}에서 약`), `${h} ${i} 정답 ${(await score()) - before} ${await fb()}`); expect += 100; }
        if (i !== 3) must(await p.evaluate(() => document.querySelectorAll("#map .tag").length === 2 && document.querySelectorAll("#map .pin").length === 2 && document.querySelectorAll("#map .ll-line").length === 1), `${h} ${i} 답한 뒤 표시`);
        if (i === 0 && h.includes("lv=3")) await p.screenshot({ path: `${OUT}/cappin_${vw}_done.png` });
        if (i === 2 && h.includes("lv=3")) await p.screenshot({ path: `${OUT}/cappin_${vw}_far.png` });
        const s2 = await score(); await p.mouse.click(vw / 2, vh / 3); await p.waitForTimeout(100); must((await score()) === s2, `${h} ${i} 끝난 뒤 누름이 점수에 들어감`);
        await next();
      }
      must(!(await p.isHidden("#result")), `${h} 결과 화면`);
      must((await p.textContent("#rScore")).trim() === String(expect), `${h} 점수 ${await p.textContent("#rScore")} / ${expect}`);
      await p.waitForTimeout(800); await p.click("#review button"); await p.waitForTimeout(400); // 「다음 문제」 직후의 연타 막기(0.7초)를 지나서
      must(await p.evaluate(() => document.querySelectorAll("#map .tag").length === 1 && document.querySelectorAll("#map .pin.ok").length === 1 && document.querySelectorAll(".u.here").length === 1), `${h} 다시 보기`);
    }
    await p.goto(U + "#find?atlas=korea&lv=1"); await p.waitForTimeout(900); await p.click("#goBtn"); await p.waitForTimeout(500);
    must(await p.evaluate(() => document.querySelectorAll(".u.here, .pin, .ll-line").length === 0), "다른 게임에 흔적");
    await p.close();
  }
  await b.close();
  console.log(errs.length ? "오류:\n" + errs.join("\n") : "오류 없음");
  process.exit(errs.length ? 1 : 0);
})();
