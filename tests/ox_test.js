// OX 지리 퀴즈(js/ox.js) 점검
//   · 만든 문장을 자료로 다시 셈해 참·거짓이 맞는지(넓이·인구·이웃·방위·소속, 지도·단계마다 문장 수백 개), 값 차이 1.2배 이상, 두 대륙에 걸친 나라는 소속 문장에 없음
//   · 한 판을 정답으로 끝까지(1000점), 답하기 전에는 지도에 칠이 없고 답하면 두 곳이 칠해지는지, 틀리기·모르겠어요, 두 팀 대결, 결과·다시 보기·다시 하기, 다른 게임 뒤 흔적
// 사용: (저장소 폴더에서) python3 -m http.server 8140 을 켠 뒤 node tests/ox_test.js <사진 저장 폴더>
const { chromium } = require("playwright");
const PORT = process.env.MMK_PORT || 8140;
const OUT = process.argv[2] || require("fs").mkdtempSync(require("path").join(require("os").tmpdir(), "mmk-shots-"));
const U = `http://localhost:${PORT}/index.html`;
(async () => {
  const b = await chromium.launch(); const errs = []; const say = (...a) => console.log(...a);
  for (const [vw, vh] of [[1280, 800], [390, 844], [360, 640]].filter(([w]) => !process.env.MMK_W || +process.env.MMK_W === w)) {
    const p = await b.newPage({ viewport: { width: vw, height: vh }, hasTouch: vw < 500 }); await require("./_page")(p);
    p.on("pageerror", (e) => errs.push(`${vw} ${e.message}`)); p.on("console", (m) => m.type() === "error" && errs.push(`${vw} console ${m.text()}`));
    const must = (c, m) => { if (!c) errs.push(`✗ ${vw}×${vh} ${m}`); };
    const go = async (h, team) => { await p.goto("about:blank"); await p.goto(U + h); await p.waitForTimeout(1300); if (team) await p.click('#teamSeg [data-m="1"]'); await p.click("#goBtn"); await p.waitForTimeout(500); };
    const next = async () => { await p.waitForTimeout(750); await p.click("#nextBtn"); await p.waitForTimeout(450); };
    for (const h of ["#ox?atlas=korea&lv=1", "#ox?atlas=korea&lv=3", "#ox?atlas=world&lv=2&grp=af", "#ox?atlas=world&lv=3"]) {
      await go(h);
      if (vw === 1280) { // 문장을 많이 만들어 자료로 다시 셈
        const bad = await p.evaluate(() => {
          const out = [], E = ENG(), SPLIT = ["RUS", "TUR", "KAZ", "AZE", "GEO", "ARM", "EGY", "CYP", "PAN", "TTO", "IDN", "TLS", "PNG"]; let n = 0; const kinds = {};
          for (let r = 0; r < 40; r++) for (const q of E.pool()) {
            const m = q.ox, a = m.a, b = m.b; n++; kinds[m.cat] = (kinds[m.cat] || 0) + 1; let t;
            if (m.cat === "넓이" || m.cat === "인구") { const k = m.cat === "넓이" ? "area" : "pop"; t = a[k] > b[k]; const r2 = Math.max(a[k], b[k]) / Math.min(a[k], b[k]); if (r2 < 1.2) out.push("차이가 작음 " + q.title); }
            else if (m.cat === "이웃") { t = a.nb.includes(b.key); if (t !== b.nb.includes(a.key)) out.push("이웃 자료가 한쪽만 " + q.title); }
            else if (m.cat === "방위") { const w = q.title.match(/의 (.)쪽에/)[1], dx = a.x - b.x, dy = a.y - b.y; t = { 북: dy < 0, 남: dy > 0, 동: dx > 0, 서: dx < 0 }[w]; }
            else { t = q.title.includes(groupBy[a.g].n + "에 있어요"); if (SPLIT.includes(a.key)) out.push("걸친 나라 " + q.title); }
            if (t !== m.truth) out.push(`참·거짓 어긋남(${m.truth}) ${q.title}`);
            if (!/[.]$/.test(q.title) || /undefined|NaN|null/.test(q.title + q.ex)) out.push("글 이상 " + q.title + " // " + q.ex);
            if (b && a.key === b.key) out.push("같은 곳 " + q.title);
          }
          const all = []; for (let r = 0; r < 20; r++) all.push(...E.pool().map((q) => q.ox.truth)); const ratio = all.filter(Boolean).length / all.length;
          if (ratio < 0.4 || ratio > 0.6) out.push("참인 문장 비율 " + ratio.toFixed(2));
          return { out: out.slice(0, 8), n, kinds };
        });
        say(h, bad.n, JSON.stringify(bad.kinds)); bad.out.forEach((x) => errs.push(`✗ ${h} ${x}`));
        must(Object.keys(bad.kinds).length >= (h.includes("world") && h.includes("lv=2") ? 3 : 4), `${h} 문장 종류 ${Object.keys(bad.kinds)}`);
      }
      const n = await p.evaluate(() => Q.length); must(n === 10, `${h} 문제 수 ${n}`);
      for (let i = 0; i < n; i++) {
        must(await p.evaluate(() => document.querySelectorAll(".u.here, .u.bside").length === 0 && document.querySelectorAll(".tag").length === 0), `${h} ${i} 답하기 전에 지도에 칠`);
        const t = await p.evaluate(() => cur().ox.truth);
        await p.click(t ? ".ox-btn.o" : ".ox-btn.x"); await p.waitForTimeout(150);
        must((await p.textContent("#feedback")).startsWith("맞아요"), `${h} ${i} ${await p.textContent("#feedback")}`);
        must(await p.evaluate(() => document.querySelectorAll(".u.here").length > 0 && document.querySelectorAll(".tag").length >= 1 && document.querySelectorAll(".ox-btn.right").length === 1), `${h} ${i} 답한 뒤 지도·단추 표시`);
        must(await p.evaluate(() => { const R = svg.getBoundingClientRect(), v = svg.viewBox.baseVal; return isFinite(v.width) && v.width > 0 && R.width > 0; }), `${h} ${i} 지도 보기 범위`);
        if (i === 1) await p.screenshot({ path: `${OUT}/ox-${vw}-${h.replace(/[^a-z0-9]+/g, "-")}.png` });
        await next();
      }
      must(await p.evaluate(() => document.body.dataset.screen === "result") && (await p.textContent("#rScore")) === "1000", `${h} 결과 ${await p.textContent("#rScore")}`);
    }
    // 틀리기·모르겠어요·다시 보기
    await go("#ox?atlas=korea&lv=1");
    {
      await p.screenshot({ path: `${OUT}/ox-${vw}-ask.png` });
      const m = await p.evaluate(() => { const R = [...document.querySelectorAll(".ox-btn")].map((e) => e.getBoundingClientRect()); return { h: Math.min(...R.map((r) => r.height)), w: Math.min(...R.map((r) => r.width)), bottom: Math.max(...R.map((r) => r.bottom)), vh: innerHeight }; });
      must(m.h >= 44 && m.w >= 100 && m.bottom <= m.vh, `단추 크기 ${JSON.stringify(m)}`);
      const t = await p.evaluate(() => cur().ox.truth); await p.click(t ? ".ox-btn.x" : ".ox-btn.o"); await p.waitForTimeout(150);
      must((await p.textContent("#feedback")).startsWith("아쉬워요") && (await p.textContent("#score")) === "0" && await p.evaluate(() => document.querySelectorAll(".ox-btn.wrong").length === 1 && document.querySelectorAll(".ox-btn.right").length === 1), "틀린 답");
      must((await p.textContent("#feedback")).length > 25, "해설이 없음");
      await p.screenshot({ path: `${OUT}/ox-${vw}-wrong.png` });
      await p.click(".ox-btn.o", { force: true }).catch(() => {}); must((await p.textContent("#qNum")).startsWith("1/"), "답한 뒤 단추가 또 눌림");
      await next(); await p.waitForTimeout(750); await p.click("#skipBtn"); await p.waitForTimeout(150);
      must(await p.evaluate(() => busy && document.querySelectorAll(".ox-btn.right").length === 1 && document.querySelectorAll(".u.here").length > 0), "모르겠어요");
      await next(); await p.waitForTimeout(750); await p.click("#quitBtn"); await p.waitForTimeout(600);
      const rows = await p.$$("#review button"); must(rows.length === 2, `다시 볼 곳 ${rows.length}`);
      if (rows.length) { await rows[0].click(); await p.waitForTimeout(300); must(await p.evaluate(() => document.querySelectorAll(".u.look").length > 0 && $("#reviewEx").textContent.length > 10), "다시 보기"); }
      await p.waitForTimeout(750); await p.click("#againBtn"); await p.waitForTimeout(600);
      must(await p.evaluate(() => G.on && document.querySelectorAll(".ox-btn:not(:disabled)").length === 2 && document.querySelectorAll(".u.here, .u.bside, .u.look").length === 0), "다시 하기");
      await p.waitForTimeout(750); await p.click("#quitBtn"); await p.waitForTimeout(500);
    }
    // 두 팀 대결
    await go("#ox?atlas=korea&lv=1", true);
    for (let i = 0; i < 3; i++) { must((await p.textContent("#pSub")).includes(`${(i % 2) + 1}팀 차례`), `두 팀 차례 ${i}`); const t = await p.evaluate(() => cur().ox.truth); await p.click(t ? ".ox-btn.o" : ".ox-btn.x"); await next(); }
    must((await p.textContent("#score")) === "200 : 100", `두 팀 점수 ${await p.textContent("#score")}`);
    await p.waitForTimeout(750); await p.click("#quitBtn"); await p.waitForTimeout(500);
    await go("#find?atlas=korea&lv=1");
    must(await p.evaluate(() => document.querySelectorAll(".ox-btn").length === 0 && document.querySelectorAll(".u.here, .u.bside").length === 0 && !$("#pName").classList.contains("long")), "이름 찾기로 넘어간 뒤 흔적");
    await p.close(); say(`${vw}×${vh} 끝`);
  }
  await b.close();
  say(errs.length ? "오류:\n" + errs.join("\n") : "오류 없음"); say("사진:", OUT);
  process.exit(errs.length ? 1 : 0);
})();
