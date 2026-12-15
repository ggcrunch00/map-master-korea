// 새 게임 자동 점검: 모양 보고 맞히기, 숨은 고장 찾기, 이웃 따라 여행(우리나라·세계), 우리 고장(문제 만들기 → 링크 → 다른 기기에서 풀기)
// 사용: (저장소 폴더에서) python3 -m http.server 8140 을 켠 뒤 node tests/games_test.js <사진 저장 폴더>
const { chromium } = require("playwright");
const PORT = process.env.MMK_PORT || 8140; // 다른 포트에서 돌릴 때: MMK_PORT=8141 node tests/…
const OUT = process.argv[2] || require('fs').mkdtempSync(require('path').join(require('os').tmpdir(), 'mmk-shots-')); // 사진 폴더를 안 주면 임시 폴더에
const U = `http://localhost:${PORT}/index.html`;
(async () => {
  const b = await chromium.launch(); const errs = [], log = (...a) => console.log(...a);
  const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } });
  await ctx.grantPermissions(["clipboard-read", "clipboard-write"], { origin: `http://localhost:${PORT}` });
  const p = await ctx.newPage(); await require("./_page")(p);
  p.on("pageerror", (e) => errs.push(e.message)); p.on("console", (m) => m.type() === "error" && errs.push("console " + m.text())); p.on("dialog", (d) => d.accept());
  // 단위(시군구·나라) 안쪽 한 점을 찾아 누름. 화면 밖이면 그곳으로 옮김(학생이 지도를 끌어 옮기는 것과 같음)
  const clickUnit = async (c) => {
    for (let k = 0; k < 2; k++) {
      const pt = await p.evaluate((c) => { const e = unitBy[c].el, r = e.getBoundingClientRect(); for (let i = 0; i < 400; i++) { const x = r.left + Math.random() * r.width, y = r.top + Math.random() * r.height; if (document.elementFromPoint(x, y) === e) return [x, y]; } return null; }, c);
      if (pt) return p.mouse.click(pt[0], pt[1]);
      await p.evaluate((c) => fitBox(boxOf([unitBy[c].el]), 3), c); await p.waitForTimeout(50);
    }
    throw new Error("누를 곳을 못 찾음 " + c);
  };
  const open = async (h) => { await p.goto("about:blank"); await p.goto(U + "#" + h); await p.waitForTimeout(700); };

  // 모양 보고 맞히기: 3문제 맞히기
  await open("shape"); await p.click("#goBtn"); await p.waitForTimeout(300);
  const sil = await p.$$eval("#pName svg.sil path", (x) => x.length); if (!sil) errs.push("모양 문제에 실루엣이 없음");
  for (let i = 0; i < 3; i++) { await clickUnit(await p.evaluate(() => cur().groups[0][0])); await p.waitForTimeout(900); }
  log("모양: 실루엣 조각", sil, "점수", await p.textContent("#score"));
  await p.screenshot({ path: `${OUT}/shape.png` });

  // 숨은 고장 찾기(전국 시군구): 세 번 틀리고 찾기 × 4, 마지막은 정답 보기
  await open("hot"); await p.click('#stages [data-lv="3"]'); await p.click("#goBtn"); await p.waitForTimeout(300);
  for (let r = 0; r < 5; r++) {
    const [t, others] = await p.evaluate(() => [cur().hot.t.key, cur().hot.all.filter((i) => i.key !== cur().hot.t.key).slice(0, 3).map((i) => i.key)]);
    for (const o of others) { await clickUnit(o); await p.waitForTimeout(120); }
    const styled = await p.evaluate((o) => !!unitBy[o].el.style.fill, others[0]); if (!styled) errs.push("숨은 고장: 누른 곳에 거리 색이 없음");
    if (r === 0) await p.screenshot({ path: `${OUT}/hot.png` });
    if (r === 4) await p.click("#skipBtn"); else await clickUnit(t);
    await p.waitForTimeout(250); await p.click("#nextBtn"); await p.waitForTimeout(250);
  }
  const hot = await p.textContent("#rScore"); log("숨은 고장 결과", hot, "/", await p.textContent("#rMax"));
  if (+hot !== 4 * 76) errs.push("숨은 고장 점수가 예상(304)과 다름: " + hot);

  // 이웃 따라 여행: 가장 짧은 길로(1·3단계), 중간에 맞닿지 않은 곳 한 번 누르기
  for (const [atlas, lv] of [["korea", 1], ["korea", 3], ["world", 3]]) {
    await open("route");
    if (atlas === "world") { await p.click('#atlasSeg [data-a="world"]'); await p.waitForTimeout(1200); }
    await p.click(`#stages [data-lv="${lv}"]`); await p.click("#goBtn"); await p.waitForTimeout(300);
    for (let r = 0; r < 5; r++) {
      const way = await p.evaluate(() => { const R = cur().route, E = window.ENGINES.route, { prev } = E.bfs(R.gr, R.s), w = []; for (let k = R.t; k !== undefined; k = prev.get(k)) w.unshift(k); return w.slice(1).map((k) => R.gr.node[k].codes[0]); });
      if (r === 1) {
        const far = await p.evaluate(() => { const R = cur().route, non = [...R.gr.adj.keys()].find((k) => k !== R.s && !R.gr.adj.get(R.s).has(k)); return R.gr.node[non].codes[0]; });
        await clickUnit(far); await p.waitForTimeout(150);
        if (!/맞닿아 있지 않아요/.test(await p.textContent("#feedback"))) errs.push("여행: 맞닿지 않은 곳 안내가 없음");
      }
      for (const c of way) { await clickUnit(c); await p.waitForTimeout(100); }
      if (r === 0) await p.screenshot({ path: `${OUT}/route_${atlas}${lv}.png` });
      await p.waitForTimeout(150); await p.click("#nextBtn"); await p.waitForTimeout(200);
    }
    const sc = await p.textContent("#rScore"); log(`여행 ${atlas} ${lv}단계`, sc, "/", await p.textContent("#rMax"));
    if (sc !== "500") errs.push(`여행 ${atlas} ${lv}단계: 가장 짧은 길로 갔는데 500점이 아님`);
  }

  // 우리 고장: 문제 만들기 → 링크 → 다른 기기에서 받아 풀기. 해설에 넣은 HTML이 실행되지 않는지도 확인
  await open("local");
  await p.click("#pkNew"); await p.waitForTimeout(300);
  await p.fill("#eTitle", "시험 꾸러미 <b>굵게</b>");
  const code = (l) => p.evaluate((l) => unitByLabel(l).c, l);
  await p.fill("#eQ", "김포공항이 있는 곳은?"); await clickUnit(await code("서울 강서구")); await p.fill("#eEx", "설명 <img src=x onerror=window.__xss=1>"); await p.click("#eSaveQ");
  await p.fill("#eQ", "두 곳을 모두 찾아요"); await clickUnit(await code("김포시")); await clickUnit(await code("제물포구")); await p.check("#eAll"); await p.click("#eSaveQ");
  await p.screenshot({ path: `${OUT}/local_edit.png` });
  await p.click("#eDone"); await p.waitForTimeout(800);
  const link = await p.inputValue("#pkLinkIn"); log("우리 고장 링크 길이", link.length);
  const p2 = await (await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true })).newPage(); await require("./_page")(p2);
  p2.on("pageerror", (e) => errs.push("받은 기기 " + e.message)); p2.on("dialog", (d) => { errs.push("받은 기기에 대화상자: " + d.message()); d.dismiss(); });
  await p2.goto(link); await p2.waitForTimeout(900);
  log("받은 기기:", await p2.textContent("#pkMsg"));
  await p2.click("#goBtn"); await p2.waitForTimeout(300);
  for (let i = 0; i < 2; i++) { await p2.click("#skipBtn"); await p2.waitForTimeout(300); await p2.click("#nextBtn"); await p2.waitForTimeout(300); }
  if (await p2.evaluate(() => window.__xss)) errs.push("링크로 받은 해설의 HTML이 실행됨");
  log("받은 기기 결과", await p2.textContent("#rScore"), "/", await p2.textContent("#rMax"));
  await p2.screenshot({ path: `${OUT}/local_result_phone.png` });

  log("오류:", errs.length ? "\n" + errs.join("\n") : "없음");
  await b.close(); process.exit(errs.length ? 1 : 0);
})();
