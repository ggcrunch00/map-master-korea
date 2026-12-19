// 짝 맞추기(js/pair.js) 점검
//   · 지도(우리나라 1·2단계, 세계 국기·수도·땅 모양)마다 짝을 아는 대로 끝까지: 장마다 100점, 결과의 '맞힘'이 짝 수
//   · 뒤집어 둔 카드에는 답(이름·그림)이 문서 안에 없는지, 이름 카드를 열면 지도에 칠해지는지
//   · 처음 여는 카드끼리 안 맞으면 안 깎이고, 본 카드를 다시 틀리면 8점 깎이는지. 안 맞은 두 장이 덮이는지(기다리기·바로 다른 카드 열기)
//   · 모두 열기·그만하기·다시 하기·틀린 곳만·결과에서 다시 보기, 다른 게임으로 넘어간 뒤 흔적, 키보드
//   · 휴대폰(360×640·390×844, 글자 가장 크게)에서 카드가 44px 이상이고 판 밖으로 안 넘치는지
// 사용: (저장소 폴더에서) python3 -m http.server 8140 을 켠 뒤 node tests/pair_test.js <사진 저장 폴더>
const { chromium } = require("playwright");
const PORT = process.env.MMK_PORT || 8140;
const OUT = process.argv[2] || require("fs").mkdtempSync(require("path").join(require("os").tmpdir(), "mmk-shots-"));
const U = `http://localhost:${PORT}/index.html`;
(async () => {
  const b = await chromium.launch(); const errs = []; const say = (...a) => console.log(...a);
  const SIZES = [[1280, 800], [390, 844], [360, 640], [820, 1180]];
  for (const [vw, vh] of SIZES) {
    const p = await b.newPage({ viewport: { width: vw, height: vh }, hasTouch: vw < 500 }); await require("./_page")(p);
    p.on("pageerror", (e) => errs.push(`${vw} ${e.message}`)); p.on("console", (m) => m.type() === "error" && errs.push(`${vw} console ${m.text()}`));
    const must = (c, m) => { if (!c) errs.push(`✗ ${vw}×${vh} ${m}`); };
    const go = async (h) => { await p.goto("about:blank"); await p.goto(U + h); await p.waitForTimeout(1300); await p.click("#goBtn"); await p.waitForTimeout(500); };
    const cards = () => p.evaluate(() => ENG().st.cards.map((c, i) => ({ i, k: c.k, side: c.side, done: !!c.done })));
    const tap = async (i) => { await p.click(`.pair-card[data-i="${i}"]`, { force: true }); await p.waitForTimeout(60); };
    // 한 장을 아는 대로 풂
    const solve = async () => {
      const C = await cards(), by = {};
      C.filter((c) => !c.done).forEach((c) => (by[c.k] = by[c.k] || []).push(c.i));
      for (const k of Object.keys(by)) { await tap(by[k][0]); await tap(by[k][1]); }
    };
    const next = async () => { await p.waitForTimeout(750); await p.click("#nextBtn"); await p.waitForTimeout(500); };

    for (const h of ["#pair?atlas=korea&lv=1", "#pair?atlas=korea&lv=2&grp=41", "#pair?atlas=world&with=flag&grp=eu", "#pair?atlas=world&with=capital&grp=as", "#pair?atlas=world&with=shape&grp=af"]) {
      await go(h);
      const n = await p.evaluate(() => Q.length); must(n >= 1 && n <= 3, `${h} 장 수 ${n}`);
      // 뒤집어 둔 동안 문서에 답이 없음
      const leak = await p.evaluate(() => { const g = document.querySelector(".pair-grid"); return g.querySelectorAll("img, svg, .pair-name, .pair-cap").length + (/[가-힣]{2,}/.test(g.textContent) ? 1 : 0); });
      must(leak === 0, `${h} 뒤집힌 카드에 답이 보임`);
      const lab = await p.getAttribute('.pair-card[data-i="0"]', "aria-label"); must(/뒤집혀/.test(lab), `${h} 읽어 줄 이름 ${lab}`);
      let pairs = 0;
      for (let i = 0; i < n; i++) {
        if (i === 0) { // 이름 카드를 열면 지도에 칠해짐
          const C = await cards(), nm = C.find((c) => c.side === "b"); await tap(nm.i);
          must(await p.evaluate(() => document.querySelectorAll(".u.here").length > 0), `${h} 이름 카드를 열어도 지도에 안 칠해짐`);
          const mate = C.find((c) => c.k === nm.k && c.side === "a"); await tap(mate.i);
          must(await p.evaluate(() => document.querySelectorAll(".u.here").length === 0 && document.querySelectorAll(".u.g1").length > 0), `${h} 짝을 찾은 곳이 초록이 아님`);
          if (i === 0 && h.endsWith("lv=1")) await p.screenshot({ path: `${OUT}/pair-${vw}-play.png` });
        }
        await solve();
        pairs += await p.evaluate(() => ENG().st.items.length);
        must(/모두 찾았어요|놓치지 않고/.test(await p.textContent("#feedback")), `${h} ${i + 1}장 끝 글: ${await p.textContent("#feedback")}`);
        must((await p.textContent("#score")) === String((i + 1) * 100), `${h} ${i + 1}장 점수 ${await p.textContent("#score")}`);
        if (i === 0 && /flag|capital|shape/.test(h)) await p.screenshot({ path: `${OUT}/pair-${vw}-${h.match(/with=(\w+)/)[1]}.png` });
        await next();
      }
      must(await p.evaluate(() => document.body.dataset.screen === "result"), `${h} 결과 화면이 아님`);
      const okN = await p.evaluate(() => { const T = tally(log); return [T.ok, T.n]; }).catch(() => null);
      if (okN) must(okN[0] === pairs && okN[1] === pairs, `${h} 맞힘 ${okN} ≠ 짝 ${pairs}`);
      must(await p.evaluate(() => document.querySelectorAll(".pair-card").length === 0), `${h} 끝난 뒤 카드가 남음`);
    }

    // 깎이는 규칙: 처음 보는 두 장은 0, 본 카드를 다시 틀리면 −8
    await go("#pair?atlas=korea&lv=1");
    {
      const C = await cards(), A = C.filter((c) => c.side === "a"), B = C.filter((c) => c.side === "b");
      const a0 = A[0], bx = B.find((c) => c.k !== a0.k), by = B.find((c) => c.k !== a0.k && c.i !== bx.i);
      await tap(a0.i); await tap(bx.i);
      must(await p.evaluate(() => ENG().st.miss === 0), "처음 보는 두 장인데 깎임");
      must(await p.evaluate(() => document.querySelectorAll(".pair-card.up:not(.done)").length === 2), "안 맞은 두 장이 잠깐 열려 있어야 함");
      await p.waitForTimeout(1600);
      must(await p.evaluate(() => document.querySelectorAll(".pair-card.up:not(.done)").length === 0 && document.querySelectorAll(".u.here").length === 0), "안 맞은 두 장이 안 덮임(지도 칠 포함)");
      await tap(a0.i); await tap(by.i); // a0 는 본 카드
      must(await p.evaluate(() => ENG().st.miss === 1), "본 카드를 다시 틀렸는데 안 깎임");
      await tap(C.find((c) => c.k === a0.k && c.side === "b").i); // 덮이기 전에 다른 카드: 두 장은 바로 덮이고 새 카드만 열림
      must(await p.evaluate(() => document.querySelectorAll(".pair-card.up:not(.done)").length === 1), "덮이기 전에 연 카드 처리");
      await tap(a0.i);
      must(await p.evaluate(() => ENG().st.res.size === 1 && [...ENG().st.res.values()][0].late === true), "늦게 찾은 짝 표시");
      await solve();
      must((await p.textContent("#score")) === "92", `한 번 놓친 장 점수 ${await p.textContent("#score")}`);
      // 다 찾은 뒤 카드를 눌러도 아무 일 없음
      await tap(0); must((await p.textContent("#score")) === "92", "끝난 장의 카드가 눌림");
      await next();
      // 둘째 장: 한 쌍 찾고 모두 열기
      const n2 = await p.evaluate(() => ENG().st.items.length); const C2 = await cards(), k = C2[0].k;
      for (const c of C2.filter((c) => c.k === k)) await tap(c.i);
      await p.waitForTimeout(750); await p.click("#skipBtn"); await p.waitForTimeout(300);
      must((await p.textContent("#score")) === String(92 + Math.round(100 / n2)), `모두 열기 점수 ${await p.textContent("#score")} (짝 ${n2})`);
      must(await p.evaluate(() => document.querySelectorAll(".pair-card.shown").length) === (n2 - 1) * 2, "모두 열기 뒤 카드 표시");
      must(await p.evaluate(() => document.querySelectorAll(".u.pair-miss").length > 0), "보여 준 곳 지도 칠");
      if (vw === 390) await p.screenshot({ path: `${OUT}/pair-${vw}-shown.png` });
      await next();
      // 셋째 장: 그만하기
      await p.waitForTimeout(750); await p.click("#quitBtn"); await p.waitForTimeout(600);
      must(await p.evaluate(() => document.body.dataset.screen === "result"), "그만하기 뒤 결과");
      must(await p.evaluate(() => document.querySelectorAll(".u.here, .u.pair-miss, .u.g1, .u.g2").length === 0), "결과에서 지도 칠이 남음");
      await p.screenshot({ path: `${OUT}/pair-${vw}-result.png` });
      // 결과에서 다시 보기
      const rows = await p.$$("#review button"); must(rows.length === 2, `다시 볼 곳 ${rows.length}줄`);
      if (rows.length) { await rows[rows.length - 1].click(); await p.waitForTimeout(300); must(await p.evaluate(() => document.querySelectorAll(".u.pair-miss").length > 0), "다시 보기에 보여 준 곳이 없음"); }
      // 틀린 곳만 다시 → 풀고 → 다시 하기
      if (await p.isVisible("#retryWrongBtn")) {
        await p.waitForTimeout(750); await p.click("#retryWrongBtn"); await p.waitForTimeout(600);
        must(await p.evaluate(() => document.querySelectorAll(".pair-card").length >= 6), "틀린 곳만 다시: 카드 없음");
        await p.waitForTimeout(750); await p.click("#quitBtn"); await p.waitForTimeout(600);
      }
      await p.waitForTimeout(750); await p.click("#againBtn"); await p.waitForTimeout(600);
      must(await p.evaluate(() => G.on && document.querySelectorAll(".pair-card").length >= 6 && document.querySelectorAll(".pair-card.up, .pair-card.done").length === 0), "다시 하기: 새 판이 아님 " + await p.evaluate(() => JSON.stringify([G.on, document.body.dataset.screen, document.querySelectorAll(".pair-card").length, document.querySelectorAll(".pair-card.up, .pair-card.done").length, G.retry])));
      // 키보드: 화살표로 옮기고 Enter 로 열기
      if (vw > 1000) {
        await p.focus('.pair-card[data-i="0"]'); await p.keyboard.press("ArrowRight"); await p.keyboard.press("ArrowDown");
        const f = await p.evaluate(() => +document.activeElement.dataset.i); must(f === 5, `화살표 뒤 초점 ${f}`);
        await p.keyboard.press("Enter"); await p.waitForTimeout(100);
        must(await p.evaluate(() => document.querySelector('.pair-card[data-i="5"]').classList.contains("up")), "Enter 로 안 열림");
        must((await p.evaluate(() => document.activeElement.dataset.i)) === "5", "연 뒤 초점이 달아남");
      }
      // 크기: 카드 44px 이상, 판 안
      await p.waitForTimeout(400); // 카드가 열리는 움직임이 끝난 뒤에 잼
      for (const z of vw < 500 ? ["1", "1.4"] : ["1"]) {
        await p.evaluate((z) => { document.documentElement.style.setProperty("--ui-zoom", z); }, z);
        const m = await p.evaluate(() => { const P = document.querySelector("#panel").getBoundingClientRect(); const R = [...document.querySelectorAll(".pair-card")].map((e) => e.getBoundingClientRect());
          return { minH: Math.min(...R.map((r) => r.height)), minW: Math.min(...R.map((r) => r.width)), out: R.filter((r) => r.left < P.left - 1 || r.right > P.right + 1).length, bottom: Math.max(...R.map((r) => r.bottom)), vh: innerHeight }; });
        must(m.minH >= 44 && m.minW >= 44, `글자 ${z}: 카드 크기 ${m.minW.toFixed(0)}×${m.minH.toFixed(0)}`);
        must(m.out === 0, `글자 ${z}: 판 밖으로 넘친 카드 ${m.out}`);
      }
      await p.evaluate(() => document.documentElement.style.removeProperty("--ui-zoom"));
    }
    // 다른 게임으로 넘어간 뒤 흔적
    await go("#find?atlas=korea&lv=1");
    must(await p.evaluate(() => document.querySelectorAll(".pair-card, .pair-grid").length === 0 && document.querySelectorAll(".u.off, .u.here, .u.pair-miss").length === 0), "이름 찾기로 넘어간 뒤 흔적");
    // 설정 화면: 세계 지도에서만 짝 고르기, 우리나라는 없음
    await p.goto("about:blank"); await p.goto(U + "#pair?atlas=world"); await p.waitForTimeout(1300);
    must(await p.evaluate(() => document.querySelectorAll("#pairSeg button").length === 3 && document.querySelector('#pairSeg [aria-pressed="true"]')), "세계 설정에 짝 고르기");
    if (vw === 1280) await p.screenshot({ path: `${OUT}/pair-${vw}-menu.png` });
    await p.click('#pairSeg [data-w="capital"]'); await p.waitForTimeout(200); await p.click("#goBtn"); await p.waitForTimeout(500);
    must(await p.evaluate(() => ENG().st.s.w === "capital"), "설정에서 고른 수도 짝");
    await p.goto("about:blank"); await p.goto(U + "#pair?atlas=korea&with=zzz"); await p.waitForTimeout(1300);
    must(await p.evaluate(() => !document.querySelector("#pairSeg")), "우리나라 설정에 짝 고르기가 보임");
    await p.close();
    say(`${vw}×${vh} 끝`);
  }
  await b.close();
  say(errs.length ? "오류:\n" + errs.join("\n") : "오류 없음"); say("사진:", OUT);
  process.exit(errs.length ? 1 : 0);
})();
