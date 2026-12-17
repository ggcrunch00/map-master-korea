// 12-13 자료 읽기 게임 자동 점검: 색깔 지도 읽기(choro, 우리나라·세계, 인구 밀도·인구), 계절과 날씨(season)
//   모든 문제를 정답으로 풀면 1000점, 한 판에 오류 없이 끝나는지. 계절과 날씨는 장마 지도 문제(mo1)가 나올 때까지 다시 시작해 지도 누르기도 점검
// 사용: (저장소 폴더에서) python3 -m http.server 8140 을 켠 뒤 node tests/data_games_test.js <사진 저장 폴더>
const { chromium } = require("playwright");
const PORT = process.env.MMK_PORT || 8140; // 다른 포트에서 돌릴 때: MMK_PORT=8141 node tests/…
const OUT = process.argv[2] || require('fs').mkdtempSync(require('path').join(require('os').tmpdir(), 'mmk-shots-')); // 사진 폴더를 안 주면 임시 폴더에
const U = `http://localhost:${PORT}/index.html`;
(async () => {
  const b = await chromium.launch(); const errs = []; const say = (...a) => console.log(...a);
  for (const [vw, vh] of [[1280, 800], [390, 844]]) {
    const p = await b.newPage({ viewport: { width: vw, height: vh }, hasTouch: vw < 500 }); await require("./_page")(p);
    p.on("pageerror", (e) => errs.push(`${vw} ${e.message}`)); p.on("console", (m) => m.type() === "error" && errs.push("console " + m.text()));
    const go = async (h) => { await p.goto("about:blank"); await p.goto(U + h); await p.waitForTimeout(1200); await p.click("#goBtn"); await p.waitForTimeout(500); };
    const must = (c, m) => { if (!c) errs.push(`${vw} ${m}`); };
    const fb = () => p.textContent("#feedback");
    // 색깔 지도 읽기: which는 범례 단추, pick·most는 정답 칸 누르기
    for (const h of ["#choro?atlas=korea&metric=dens", "#choro?atlas=korea&metric=pop", "#choro?atlas=world&metric=dens", "#choro?atlas=world&metric=pop"]) {
      await go(h); const n = await p.evaluate(() => Q.length);
      for (let i = 0; i < n; i++) {
        const k = await p.evaluate(() => cur().ch.kind);
        if (k === "which") await p.click(`.ch-k[data-k="${await p.evaluate(() => cur().ch.k)}"]`);
        else await p.evaluate(() => { const u = unitBy[cur().groups[0][0]]; ENG().click(u, { x: u.x, y: u.y }); });
        await p.waitForTimeout(200); must((await fb()).startsWith("맞아요"), `${h} ${i} ${k}`);
        await p.click("#nextBtn"); await p.waitForTimeout(800); // 본체의 연타 막기: 다음 문제 바로 뒤(0.7초 안) 같은 자리의 단추는 버림 → 사람이 못 하는 빠르기로 잇지 않게
      }
      await p.waitForTimeout(500); const sc = await p.textContent("#rScore").catch(() => "?"); must(sc.replace(/\D/g, "") === "1000", `${h} 결과 ${sc}`); say(vw, h, n, "문제", sc);
    }
    await p.screenshot({ path: `${OUT}/data_choro_result_${vw}.png` });
    // 계절과 날씨: 보기 단추(정답이 꼭 하나) + 장마 지도 문제
    let seen = false;
    for (let t = 0; t < 8 && !seen; t++) {
      await go(`#season?r=${t}`); const n = await p.evaluate(() => Q.length); must(n === 10, `계절 문제 수 ${n}`);
      for (let i = 0; i < n; i++) {
        const x = await p.evaluate(() => ({ k: cur().se.k, a: cur().se.a || "" }));
        if (x.k === "mo1") {
          seen = true;
          await p.evaluate(() => { const u = unitsOf("11")[0]; ENG().click(u, { x: u.x, y: u.y }); }); await p.waitForTimeout(200);
          must(/기회 2번/.test(await fb()), "장마 틀린 뒤 기회 2번");
          must(await p.evaluate(() => $("#ansBox").hidden), "장마 문제에 보기 단추 숨김");
          await p.evaluate(() => { const u = unitsOf("50")[0]; ENG().click(u, { x: u.x, y: u.y }); });
        } else {
          must((await p.$$eval("#ansOpts .opt", (bs, a) => bs.filter((y) => y.dataset.a === a).length, x.a)) === 1, `${x.k} 정답 단추 하나`);
          await p.click(`#ansOpts .opt[data-a="${x.a}"]`);
        }
        await p.waitForTimeout(200); must((await fb()).startsWith("맞아요"), `계절 ${i} ${x.k}`);
        await p.click("#nextBtn"); await p.waitForTimeout(800); // 본체의 연타 막기: 다음 문제 바로 뒤(0.7초 안) 같은 자리의 단추는 버림 → 사람이 못 하는 빠르기로 잇지 않게
      }
      await p.waitForTimeout(500); const sc = await p.textContent("#rScore").catch(() => "?");
      must(Number(sc.replace(/\D/g, "")) >= 950, `계절 결과 ${sc}`); say(vw, "#season", t, sc);
    }
    must(seen, "장마 지도 문제를 한 번도 못 만남");
    await p.screenshot({ path: `${OUT}/data_season_result_${vw}.png` });
    await p.close();
  }
  say("오류:", errs.length ? errs : "없음"); await b.close(); process.exit(errs.length ? 1 : 0);
})();
