// 12-10 새 게임 자동 점검: 방위 맞히기, 순서대로 놓기, 어느 대륙일까·어느 시도일까, 칠한 곳 이름 맞히기, 국기 고르기,
//   60초 빨리 찾기, 연표 놓기, 어느 시대일까, 자연 지형 찾기(자료가 있으면)
// 사용: (저장소 폴더에서) python3 -m http.server 8140 을 켠 뒤 node tests/new_games_test.js <사진 저장 폴더>
const { chromium } = require("playwright");
const PORT = process.env.MMK_PORT || 8140; // 다른 포트에서 돌릴 때: MMK_PORT=8141 node tests/…
const OUT = process.argv[2] || require('fs').mkdtempSync(require('path').join(require('os').tmpdir(), 'mmk-shots-')); // 사진 폴더를 안 주면 임시 폴더에
const U = `http://localhost:${PORT}/index.html`;
(async () => {
  const b = await chromium.launch(); const errs = []; const say = (...a) => console.log(...a);
  for (const [vw, vh] of [[1280, 800], [390, 844]]) {
    const p = await b.newPage({ viewport: { width: vw, height: vh }, hasTouch: vw < 500 }); await require("./_page")(p);
    p.on("pageerror", (e) => errs.push(`${vw} ${e.message}`)); p.on("console", (m) => m.type() === "error" && errs.push("console " + m.text()));
    const go = async (h) => { await p.goto("about:blank"); await p.goto(U + h); await p.waitForTimeout(1100); await p.click("#goBtn"); await p.waitForTimeout(500); };
    const fb = () => p.textContent("#feedback");
    const must = (c, m) => { if (!c) errs.push(`${vw} ${m}`); };
    // 방위: 정답을 고르면 맞음
    for (const a of ["korea", "world"]) {
      await go(`#dir?atlas=${a}&dirs=8`); const d = await p.evaluate(() => cur().dir.dir);
      await p.click(`#ansOpts .opt[data-d="${d}"]`); await p.waitForTimeout(250); must((await fb()).startsWith("맞아요"), `방위 ${a}`);
    }
    await go("#dir?atlas=korea&dirs=4"); must((await p.$$eval("#ansOpts .opt:not([disabled])", (x) => x.length)) === 4, "4방위 단추 4개");
    // 순서대로 놓기·연표 놓기: 바른 차례로 누르면 100점
    for (const [h, k] of [["#order?atlas=korea&metric=pop", "ord"], ["#order?atlas=world", "ord"], ["#timeline", "tl"], ["#timeline?era=조선", "tl"]]) {
      await go(h); const o = await p.evaluate((k) => cur()[k].sorted.map((x) => cur()[k].four.indexOf(x)), k);
      for (const i of o) await p.click(`#ansOpts .ord[data-i="${i}"]`); await p.waitForTimeout(250);
      must((await p.textContent("#score")) === "100", `${h} 점수`); say(vw, h, (await fb()).slice(0, 60));
    }
    // 대륙·시도·시대·국기: 정답 단추
    for (const [h, sel] of [["#cont?atlas=world", (q) => `[data-c="${q.ct.g}"]`], ["#belong", (q) => `[data-c="${q.ct.g}"]`], ["#flagpick?atlas=world", (q) => `[data-c="${q.fp.c}"]`], ["#hemi?atlas=world&hemi=1", (q) => `[data-v="${q.hm.h.ns}"]`], ["#hemi?atlas=world&hemi=2", (q) => `[data-v="${q.hm.h.ns + q.hm.h.ew}"]`]]) {
      await go(h); const s = await p.evaluate(`(${sel.toString()})(cur())`); await p.click("#ansOpts .opt" + s); await p.waitForTimeout(250); must((await fb()).startsWith("맞아요"), h);
    }
    await go("#hemi?atlas=world&hemi=2"); { const h = await p.evaluate(() => cur().hm.h); const half = (h.ns === "N" ? "S" : "N") + h.ew; await p.click(`#ansOpts .opt[data-v="${half}"]`); await p.waitForTimeout(250); must((await p.textContent("#score")) === "50", "반구 반만 맞음 50점"); }
    await go("#odd"); { const r = await p.evaluate(() => cur().od.four.indexOf(cur().od.one)); await p.click(`#ansOpts .ord[data-i="${r}"]`); await p.waitForTimeout(250); must((await fb()).startsWith("맞아요"), "시대가 다른 하나"); }
    await go("#era"); const era = await p.evaluate(() => cur().er.era); await p.click(`#ansOpts .opt:has-text("${era}")`); await p.waitForTimeout(250); must((await fb()).startsWith("맞아요"), "어느 시대일까");
    // 칠한 곳 이름 맞히기(보기)
    await go("#where?atlas=korea&lv=1&ans=pick"); const nm = await p.evaluate(() => SH.items[SH.ans].name);
    must((await p.$$("#app .u.here")).length > 0, "칠한 곳 표시"); await p.click(`#ansOpts .opt:has-text("${nm}")`); await p.waitForTimeout(250); must((await fb()).startsWith("맞아요"), "칠한 곳 이름");
    // 60초 빨리 찾기: 다섯 곳 찾고 시간이 다 되면 결과
    await go("#rush?atlas=korea&lv=1");
    for (let i = 0; i < 5; i++) { const c = await p.evaluate(() => cur().groups[0][0]); const pt = await p.evaluate((c) => { const e = unitBy[c].el, r = e.getBoundingClientRect(); for (let k = 0; k < 400; k++) { const x = r.left + Math.random() * r.width, y = r.top + Math.random() * r.height; if (document.elementFromPoint(x, y) === e) return [x, y]; } }, c); if (pt) await p.mouse.click(pt[0], pt[1]); await p.waitForTimeout(120); }
    await p.evaluate(() => { t0 -= 61000; }); await p.waitForTimeout(700);
    must(await p.isVisible("#rScore"), "빨리 찾기 결과"); say(vw, "빨리 찾기", await p.textContent("#rScore"), await p.textContent("#rNote"));
    // 자연 지형 찾기: 정답 자리를 누르면 100점 가까이
    const spots = await p.evaluate(() => ({ k: (window.SPOTS.korea || []).length, w: (window.SPOTS.world || []).length }));
    for (const a of ["korea", "world"]) {
      if (!spots[a === "korea" ? "k" : "w"]) continue;
      await go(`#spot?atlas=${a}`);
      const pt = await p.evaluate(() => { const s = cur().spot, ll = (s.line || s.pts || [s.pt])[0], q = window.ENGINES.spot.project(ll[0], ll[1]); fitBox({ x: q[0] - 30, y: q[1] - 30, width: 60, height: 60 }, 0); const m = svg.getScreenCTM(); let x = q[0]; if (WRAP) { while (x < vb.x) x += WRAP; while (x > vb.x + vb.w) x -= WRAP; } /* 세계 지도 이음매 근처(대서양 등)는 복사본 쪽이 화면에 보임 */ const P = svg.createSVGPoint(); P.x = x; P.y = q[1]; const r = P.matrixTransform(gMain.getScreenCTM()); return [r.x, r.y, s.n]; });
      await p.mouse.click(pt[0], pt[1]); await p.waitForTimeout(300); say(vw, "지형", a, pt[2], (await fb()).slice(0, 50));
      must(+(await p.textContent("#score")) >= 90, `지형 ${a} ${pt[2]} 점수`); await p.screenshot({ path: `${OUT}/spot_${a}_${vw}.png` });
    }
    await p.close();
  }
  console.log(errs.length ? "오류:\n" + errs.join("\n") : "오류: 없음"); await b.close();
})();
