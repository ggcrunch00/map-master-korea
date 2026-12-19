// 지도 빙고(js/bingo.js) 점검
//   · 지도·단계별로 불린 곳을 모두 맞혀 끝까지: 장마다 100점, 빙고(4×4 는 3줄·3×3 은 2줄)에서 끝나는지, 결과의 '맞힘'이 불린 곳 수
//   · 불린 곳이 지도에 칠해지는지, 틀린 칸을 누르면 불린 곳의 칸이 ✕ 로 막히는지, 모르겠어요, 채점 뒤 다음 곳이 나오기 전의 누름은 버리는지
//   · 모두 틀려 빙고 없이 끝나는 장, 그만하기·다시 보기·틀린 곳만·다시 하기, 화살표 키, 다른 게임 뒤 흔적
//   · 화면 크기마다 칸이 44px 이상이고 판 밖으로 안 넘치는지(휴대폰은 글자 1.4배도)
// 사용: (저장소 폴더에서) python3 -m http.server 8140 을 켠 뒤 node tests/bingo_test.js <사진 저장 폴더>
const { chromium } = require("playwright");
const PORT = process.env.MMK_PORT || 8140;
const OUT = process.argv[2] || require("fs").mkdtempSync(require("path").join(require("os").tmpdir(), "mmk-shots-"));
const U = `http://localhost:${PORT}/index.html`;
(async () => {
  const b = await chromium.launch(); const errs = []; const say = (...a) => console.log(...a);
  for (const [vw, vh] of [[1280, 800], [390, 844], [360, 640], [820, 1180]].filter(([w]) => !process.env.MMK_W || +process.env.MMK_W === w)) { // MMK_W=390 처럼 한 크기만
    const p = await b.newPage({ viewport: { width: vw, height: vh }, hasTouch: vw < 500 }); await require("./_page")(p);
    p.on("pageerror", (e) => errs.push(`${vw} ${e.message}`)); p.on("console", (m) => m.type() === "error" && errs.push(`${vw} console ${m.text()}`));
    const must = (c, m) => { if (!c) errs.push(`✗ ${vw}×${vh} ${m}`); };
    const go = async (h) => { await p.goto("about:blank"); await p.goto(U + h); await p.waitForTimeout(1300); await p.click("#goBtn"); await p.waitForTimeout(500); };
    const S = () => p.evaluate(() => { const s = ENG().st; return s && { at: s.board.indexOf(s.calls[s.ci]), ci: s.ci, n: s.calls.length, lock: s.lock, N: s.N, need: s.need, mark: s.mark.slice() }; });
    const tap = (i) => p.click(`.bingo-cell[data-i="${i}"]`, { force: true });
    const waitCall = async () => { for (let k = 0; k < 60; k++) { if (await p.evaluate(() => busy || !ENG().st.lock)) return; await p.waitForTimeout(100); } };
    const next = async () => { await p.waitForTimeout(750); await p.click("#nextBtn"); await p.waitForTimeout(500); };
    const solve = async () => { for (;;) { await waitCall(); if (await p.evaluate(() => busy)) return; const s = await S(); await tap(s.at); await p.waitForTimeout(50); } };

    for (const h of ["#bingo?atlas=korea&lv=1", "#bingo?atlas=korea&lv=2&grp=41", "#bingo?atlas=korea&lv=2&grp=30x", "#bingo?atlas=korea&lv=3", "#bingo?atlas=world&lv=2&grp=eu", "#bingo?atlas=world&lv=3"]) {
      await go(h);
      const n = await p.evaluate(() => Q.length); must(n === 2, `${h} 장 수 ${n}`);
      let asked = 0;
      for (let i = 0; i < n; i++) {
        const s0 = await S();
        must(await p.evaluate(() => document.querySelectorAll(".u.here").length > 0), `${h} 불린 곳이 지도에 안 칠해짐`);
        must(await p.evaluate((N) => document.querySelectorAll(".bingo-cell").length === N * N && new Set([...document.querySelectorAll(".bingo-cell")].map((e) => e.textContent)).size === N * N, s0.N), `${h} 판 칸 수·같은 이름`);
        if (i === 0) { await tap(s0.at); await p.waitForTimeout(80); await tap((s0.at + 1) % (s0.N * s0.N)); await p.waitForTimeout(80); // 채점 바로 뒤의 누름은 버림
          must(await p.evaluate(() => ENG().st.res.length === 1 && ENG().st.res[0].ok), `${h} 채점 뒤 바로 누른 것이 먹힘`); }
        await solve();
        const s = await p.evaluate(() => { const s = ENG().st; return { res: s.res.length, ok: s.res.filter((r) => r.ok).length, got: s.got, need: s.need, N: s.N }; });
        asked += s.res;
        must(s.got >= s.need && s.ok === s.res && s.res <= s.N * s.N, `${h} ${i + 1}장 ${JSON.stringify(s)}`);
        must(/^빙고!/.test(await p.textContent("#feedback")), `${h} 끝 글 ${await p.textContent("#feedback")}`);
        must((await p.textContent("#score")) === String((i + 1) * 100), `${h} 점수 ${await p.textContent("#score")}`);
        must(await p.evaluate((need) => document.querySelectorAll(".bingo-cell.line").length >= need * 2, s.need), `${h} 완성한 줄 표시`);
        if (i === 0) await p.screenshot({ path: `${OUT}/bingo-${vw}-${h.replace(/[^a-z0-9]+/g, "-")}.png` });
        await next();
      }
      must(await p.evaluate(() => document.body.dataset.screen === "result"), `${h} 결과 화면이 아님`);
      const T = await p.evaluate(() => { const T = tally(log); return [T.ok, T.n]; });
      must(T[0] === asked && T[1] === asked, `${h} 맞힘 ${T} ≠ 불린 곳 ${asked}`);
      must(await p.evaluate(() => document.querySelectorAll(".bingo-cell, .where-pin").length === 0 && document.querySelectorAll(".u.here, .u.g1, .u.bingo-miss, .u.off").length === 0), `${h} 끝난 뒤 흔적`);
    }

    // 틀리기·모르겠어요·빙고 없이 끝남
    await go("#bingo?atlas=korea&lv=1");
    {
      let s = await S(); const wrong = (s.at + 1) % 16;
      await tap(wrong); await p.waitForTimeout(100);
      must(await p.evaluate(([at, w]) => { const c = (i) => document.querySelector(`.bingo-cell[data-i="${i}"]`); return c(at).classList.contains("miss") && !c(w).classList.contains("miss") && !c(w).classList.contains("hit"); }, [s.at, wrong]), "틀린 칸: 불린 곳의 칸만 ✕");
      must(/칠한 곳은 .+(이에요|예요)/.test(await p.textContent("#feedback")), "틀린 뒤 알려 주는 글");
      must(await p.evaluate(() => document.querySelectorAll(".u.bingo-miss").length > 0 && document.querySelectorAll(".u.here").length === 0), "놓친 곳 지도 칠");
      await waitCall(); s = await S();
      must(await p.evaluate(() => document.querySelectorAll(".u.here").length > 0), "다음 곳이 안 나옴");
      await tap(s.mark.findIndex((m) => m === "no")); await p.waitForTimeout(80); // 막힌 칸은 안 눌림
      must(await p.evaluate(() => ENG().st.res.length === 1), "막힌 칸이 눌림");
      await p.click("#skipBtn"); await p.waitForTimeout(100);
      must(await p.evaluate(() => ENG().st.res.length === 2 && !ENG().st.res[1].ok), "모르겠어요");
      await p.screenshot({ path: `${OUT}/bingo-${vw}-miss.png` });
      for (;;) { await waitCall(); if (await p.evaluate(() => busy)) break; await p.click("#skipBtn"); await p.waitForTimeout(60); }
      must(/모든 곳이 불렸어요/.test(await p.textContent("#feedback")) && (await p.textContent("#score")) === "0", `빙고 없이 끝: ${await p.textContent("#feedback")}`);
      await next();
      await solve(); await next(); // 둘째 장은 빙고
      must(await p.evaluate(() => document.body.dataset.screen === "result"), "결과 화면");
      await p.screenshot({ path: `${OUT}/bingo-${vw}-result.png` });
      const rows = await p.$$("#review button"); must(rows.length === 1, `다시 볼 곳 ${rows.length}줄`);
      if (rows.length) { await rows[0].click(); await p.waitForTimeout(300); must(await p.evaluate(() => document.querySelectorAll(".u.bingo-miss").length >= 16 && document.querySelectorAll(".u.g1").length === 0), "다시 보기: 놓친 곳"); }
      if (await p.isVisible("#retryWrongBtn")) { await p.waitForTimeout(750); await p.click("#retryWrongBtn"); await p.waitForTimeout(600); must(await p.evaluate(() => document.querySelectorAll(".bingo-cell").length === 16 && Q.length === 1), "틀린 곳만"); await p.waitForTimeout(750); await p.click("#quitBtn"); await p.waitForTimeout(600); }
      await p.waitForTimeout(750); await p.click("#againBtn"); await p.waitForTimeout(600);
      must(await p.evaluate(() => G.on && document.querySelectorAll(".bingo-cell").length === 16 && document.querySelectorAll(".bingo-cell.hit, .bingo-cell.miss").length === 0), "다시 하기: 새 판이 아님");
      if (vw > 1000) {
        await p.focus('.bingo-cell[data-i="0"]'); await p.keyboard.press("ArrowRight"); await p.keyboard.press("ArrowDown");
        must((await p.evaluate(() => document.activeElement.dataset.i)) === "5", "화살표 뒤 초점");
      }
      for (const z of vw < 500 ? ["1", "1.4"] : ["1"]) {
        await p.evaluate((z) => document.documentElement.style.setProperty("--ui-zoom", z), z); await p.waitForTimeout(300);
        const m = await p.evaluate(() => { const P = document.querySelector("#panel").getBoundingClientRect(); const R = [...document.querySelectorAll(".bingo-cell")].map((e) => e.getBoundingClientRect());
          return { minH: Math.min(...R.map((r) => r.height)), minW: Math.min(...R.map((r) => r.width)), out: R.filter((r) => r.left < P.left - 1 || r.right > P.right + 1).length, clip: [...document.querySelectorAll(".bingo-cell")].filter((e) => e.scrollWidth > e.clientWidth + 1).length }; });
        must(m.minH >= 44 && m.minW >= 44, `글자 ${z}: 칸 크기 ${m.minW.toFixed(0)}×${m.minH.toFixed(0)}`);
        must(m.out === 0 && m.clip === 0, `글자 ${z}: 넘친 칸 ${m.out}·잘린 글 ${m.clip}`);
        if (z === "1.4") await p.screenshot({ path: `${OUT}/bingo-${vw}-big.png` });
      }
      await p.evaluate(() => document.documentElement.style.removeProperty("--ui-zoom"));
      await p.waitForTimeout(750); await p.click("#quitBtn"); await p.waitForTimeout(500);
    }
    await go("#find?atlas=korea&lv=1");
    must(await p.evaluate(() => document.querySelectorAll(".bingo-cell, .bingo-grid, .where-pin").length === 0 && document.querySelectorAll(".u.off, .u.here, .u.bingo-miss").length === 0), "이름 찾기로 넘어간 뒤 흔적");
    await p.close(); say(`${vw}×${vh} 끝`);
  }
  await b.close();
  say(errs.length ? "오류:\n" + errs.join("\n") : "오류 없음"); say("사진:", OUT);
  process.exit(errs.length ? 1 : 0);
})();
