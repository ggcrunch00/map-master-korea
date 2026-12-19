// 지명 낱말 찾기(js/words.js) 점검
//   · 글자판 만들기: 찾을 이름이 가로·세로로 꼭 한 번씩 있고, 서로 품는 이름(양주시·남양주시)이 한 장에 함께 없고, 이름은 2~6글자(범위마다 여러 번 만들어 봄)
//   · 지도·단계별로 첫 글자·끝 글자를 눌러 모두 찾기(장마다 100점, 맞힘이 이름 수), 찾을 곳이 지도에 칠해지고 찾으면 초록
//   · 끌어서 고르기, 틀린 고르기(−5·알림), 줄이 다른 두 칸, 같은 칸 두 번(지우기), 이미 찾은 이름, 모르겠어요(남은 이름 보여 줌), 그만하기·다시 보기·다시 하기, 화살표 키, 다른 게임 뒤 흔적
//   · 화면 크기마다 칸이 44px 이상이고 글자판이 화면 안에 다 보이는지(휴대폰은 글자 1.4배도)
// 사용: (저장소 폴더에서) python3 -m http.server 8140 을 켠 뒤 node tests/words_test.js <사진 저장 폴더>
const { chromium } = require("playwright");
const PORT = process.env.MMK_PORT || 8140;
const OUT = process.argv[2] || require("fs").mkdtempSync(require("path").join(require("os").tmpdir(), "mmk-shots-"));
const U = `http://localhost:${PORT}/index.html`;
(async () => {
  const b = await chromium.launch(); const errs = []; const say = (...a) => console.log(...a);
  for (const [vw, vh] of [[1280, 800], [390, 844], [360, 640], [820, 1180]].filter(([w]) => !process.env.MMK_W || +process.env.MMK_W === w)) {
    const p = await b.newPage({ viewport: { width: vw, height: vh }, hasTouch: vw < 500 }); await require("./_page")(p);
    p.on("pageerror", (e) => errs.push(`${vw} ${e.message}`)); p.on("console", (m) => m.type() === "error" && errs.push(`${vw} console ${m.text()}`));
    const must = (c, m) => { if (!c) errs.push(`✗ ${vw}×${vh} ${m}`); };
    const go = async (h) => { await p.goto("about:blank"); await p.goto(U + h); await p.waitForTimeout(1300); await p.click("#goBtn"); await p.waitForTimeout(500); };
    const next = async () => { await p.waitForTimeout(750); await p.click("#nextBtn"); await p.waitForTimeout(500); };
    const tap = async (i) => { await p.click(`.ws-cell[data-i="${i}"]`); await p.waitForTimeout(50); };
    const left = () => p.evaluate(() => { const s = ENG().st; return s.items.filter((it) => !s.res.has(it.key)).map((it) => [it.key, s.pos[it.key][0], s.pos[it.key][s.pos[it.key].length - 1]]); });
    const solve = async () => { for (const [, a, z] of await left()) { await tap(a); await tap(z); } };

    for (const h of ["#words?atlas=korea&lv=2&grp=41", "#words?atlas=korea&lv=2&grp=50", "#words?atlas=korea&lv=3", "#words?atlas=world&lv=2&grp=sa", "#words?atlas=world&lv=3"]) {
      await go(h);
      if (vw === 1280) {
        const bad = await p.evaluate(() => {
          const out = [], E = ENG(), N = E.SIZE;
          for (let r = 0; r < 60; r++) for (const q of E.pool()) {
            const W = q.words, B = E.build(W.items, W.fillers); if (!B) { out.push("글자판을 못 만듦 " + W.items.map((i) => i.name)); continue; }
            const lines = []; for (let i = 0; i < N; i++) { lines.push(B.g.slice(i * N, i * N + N).join("")); lines.push([...Array(N)].map((_, k) => B.g[k * N + i]).join("")); }
            for (const it of W.items) {
              if (!/^[가-힣]{2,6}$/.test(it.name)) out.push("이름 꼴 " + it.name);
              const c = lines.reduce((a, l) => a + l.split(it.name).length - 1, 0); if (c !== 1) out.push(`${it.name} ${c}번`);
              if (B.pos[it.key].map((i) => B.g[i]).join("") !== it.name) out.push("자리 어긋남 " + it.name);
              if (W.items.some((x) => x !== it && x.name.includes(it.name))) out.push("서로 품는 이름 " + it.name);
            }
            if (B.g.length !== N * N || B.g.some((ch) => !/^[가-힣]$/.test(ch))) out.push("글자판 칸");
            if (W.items.length < 3) out.push("이름 수 " + W.items.length);
          }
          return out.slice(0, 6);
        });
        bad.forEach((x) => errs.push(`✗ ${h} ${x}`));
      }
      const n = await p.evaluate(() => Q.length); must(n >= 1 && n <= 2, `${h} 장 수 ${n}`);
      let names = 0;
      for (let i = 0; i < n; i++) {
        const k = await p.evaluate(() => ENG().st.items.length); names += k;
        must(await p.evaluate((k) => document.querySelectorAll(".u.here").length === k && document.querySelectorAll(".where-pin").length === k && document.querySelectorAll(".ws-cell").length === 36, k), `${h} 찾을 곳 칠·글자판`);
        must(await p.evaluate(() => { const R = svg.getBoundingClientRect(); return [...document.querySelectorAll(".where-pin")].every((e) => { const r = e.getBoundingClientRect(); return r.left >= R.left && r.right <= R.right && r.top >= R.top && r.bottom <= R.bottom; }); }), `${h} 찾을 곳이 지도 칸 밖`);
        if (i === 0) { const [[, a, z]] = await left(); await tap(a); must(await p.evaluate(() => document.querySelectorAll(".ws-cell.sel").length === 1), `${h} 첫 글자 표시`); await tap(z);
          must(await p.evaluate(() => document.querySelectorAll(".u.g1").length === 1 && document.querySelectorAll(".ws-cell.found").length >= 2 && document.querySelectorAll(".ws-cell.sel").length === 0), `${h} 찾은 뒤 표시`);
          await p.screenshot({ path: `${OUT}/words-${vw}-${h.replace(/[^a-z0-9]+/g, "-")}.png` }); }
        await solve();
        must(/한 번도 틀리지 않고/.test(await p.textContent("#feedback")) && (await p.textContent("#score")) === String((i + 1) * 100), `${h} ${i + 1}장 끝: ${await p.textContent("#feedback")} ${await p.textContent("#score")}`);
        await next();
      }
      must(await p.evaluate(() => document.body.dataset.screen === "result"), `${h} 결과 화면`);
      const T = await p.evaluate(() => { const T = tally(log); return [T.ok, T.n]; }); must(T[0] === names && T[1] === names, `${h} 맞힘 ${T} ≠ 이름 ${names}`);
      must(await p.evaluate(() => document.querySelectorAll(".ws-cell, .where-pin").length === 0 && document.querySelectorAll(".u.here, .u.g1, .u.ws-miss, .u.off").length === 0), `${h} 끝난 뒤 흔적`);
    }

    await go("#words?atlas=korea&lv=2&grp=41");
    {
      const L = await left(), [, a, z] = L[0], g = await p.evaluate(() => ENG().st.g.length);
      // 줄이 다른 두 칸
      const other = [...Array(g).keys()].find((i) => i % 6 !== a % 6 && ((i / 6) | 0) !== ((a / 6) | 0));
      await tap(a); await tap(other);
      must(/왼쪽에서 오른쪽/.test(await p.textContent("#feedback")) && await p.evaluate(() => ENG().st.miss === 0 && ENG().st.from == null), "줄이 다른 두 칸");
      await tap(a); await tap(a); must(await p.evaluate(() => ENG().st.from == null) && /지웠어요/.test(await p.textContent("#feedback")), "같은 칸 두 번");
      // 틀린 고르기: 같은 줄의 두 칸이지만 이름이 아님
      const pos0 = await p.evaluate((k) => ENG().st.pos[k], L[0][0]), down = pos0[1] - pos0[0] === 6;
      const wa = down ? (a % 6 < 5 ? a : a - 1) : (a < 30 ? a : a - 6), wz = down ? wa + 1 : wa + 6; // 이름과 엇갈린 방향으로 두 칸
      await tap(wa); await tap(wz);
      must(await p.evaluate(() => ENG().st.miss === 1) && /이름이 아니에요/.test(await p.textContent("#feedback")), `틀린 고르기: ${await p.textContent("#feedback")}`);
      // 끌어서 고르기
      const A = await (await p.$(`.ws-cell[data-i="${a}"]`)).boundingBox(), Z = await (await p.$(`.ws-cell[data-i="${z}"]`)).boundingBox();
      if (vw > 500) { await p.mouse.move(A.x + A.width / 2, A.y + A.height / 2); await p.mouse.down(); await p.mouse.move(Z.x + Z.width / 2, Z.y + Z.height / 2, { steps: 5 }); await p.mouse.up(); await p.waitForTimeout(100);
        must(await p.evaluate(() => ENG().st.res.size === 1 && ENG().st.from == null), "끌어서 고르기"); }
      else { await tap(a); await tap(z); }
      await tap(a); await tap(z); must(/이미 찾았어요/.test(await p.textContent("#feedback")) && await p.evaluate(() => ENG().st.miss === 2), `이미 찾은 이름: ${await p.textContent("#feedback")}`);
      await p.waitForTimeout(750); await p.click("#skipBtn"); await p.waitForTimeout(200);
      const k = await p.evaluate(() => ENG().st.items.length);
      must(await p.evaluate(() => busy && document.querySelectorAll(".ws-cell.shown").length > 0 && document.querySelectorAll(".u.ws-miss").length > 0 && document.querySelectorAll(".u.here").length === 0), "모르겠어요");
      must((await p.textContent("#score")) === String(Math.round((90 * 1) / k)), `모르겠어요 점수 ${await p.textContent("#score")} (이름 ${k})`);
      await p.screenshot({ path: `${OUT}/words-${vw}-shown.png` });
      await next(); await p.waitForTimeout(750); await p.click("#quitBtn"); await p.waitForTimeout(600);
      const rows = await p.$$("#review button"); must(rows.length === 1, `다시 볼 곳 ${rows.length}`);
      if (rows.length) { await rows[0].click(); await p.waitForTimeout(300); must(await p.evaluate(() => document.querySelectorAll(".u.ws-miss").length > 0 && document.querySelectorAll(".u.g1").length === 1), "다시 보기"); }
      await p.waitForTimeout(750); await p.click("#againBtn"); await p.waitForTimeout(600);
      must(await p.evaluate(() => G.on && document.querySelectorAll(".ws-cell").length === 36 && document.querySelectorAll(".ws-cell.found, .ws-cell.shown, .ws-cell.sel").length === 0), "다시 하기");
      if (vw > 1000) { await p.focus('.ws-cell[data-i="0"]'); await p.keyboard.press("ArrowRight"); await p.keyboard.press("ArrowDown"); must((await p.evaluate(() => document.activeElement.dataset.i)) === "7", "화살표 뒤 초점");
        await p.keyboard.press("Enter"); await p.waitForTimeout(80); must(await p.evaluate(() => ENG().st.from === 7), "Enter 로 첫 글자"); await p.keyboard.press("Enter"); await p.waitForTimeout(80); }
      for (const zz of vw < 500 ? ["1", "1.4"] : ["1"]) {
        await p.evaluate((z) => document.documentElement.style.setProperty("--ui-zoom", z), zz); await p.waitForTimeout(350);
        const m = await p.evaluate(() => { const P = document.querySelector("#panel").getBoundingClientRect(); const R = [...document.querySelectorAll(".ws-cell")].map((e) => e.getBoundingClientRect());
          return { minH: Math.min(...R.map((r) => r.height)), minW: Math.min(...R.map((r) => r.width)), out: R.filter((r) => r.left < P.left - 1 || r.right > P.right + 1).length, top: Math.min(...R.map((r) => r.top)), bottom: Math.max(...R.map((r) => r.bottom)), vh: innerHeight, map: svg.getBoundingClientRect().height, ptop: P.top }; });
        must(m.minH >= 44 && m.minW >= 40, `글자 ${zz}: 칸 ${m.minW.toFixed(0)}×${m.minH.toFixed(0)}`);
        must(m.out === 0, `글자 ${zz}: 넘친 칸 ${m.out}`);
        say(`  ${vw} 글자 ${zz}: 글자판 ${m.top.toFixed(0)}~${m.bottom.toFixed(0)} / 화면 ${m.vh}, 판 위 ${m.ptop.toFixed(0)}`);
        if (zz === "1.4" || vw === 360) await p.screenshot({ path: `${OUT}/words-${vw}-z${zz}.png` });
      }
      await p.evaluate(() => document.documentElement.style.removeProperty("--ui-zoom"));
      await p.waitForTimeout(750); await p.click("#quitBtn"); await p.waitForTimeout(500);
    }
    await go("#find?atlas=korea&lv=1");
    must(await p.evaluate(() => document.querySelectorAll(".ws-cell, .ws-grid, .where-pin").length === 0 && document.querySelectorAll(".u.off, .u.here, .u.ws-miss").length === 0), "이름 찾기로 넘어간 뒤 흔적");
    await p.close(); say(`${vw}×${vh} 끝`);
  }
  await b.close();
  say(errs.length ? "오류:\n" + errs.join("\n") : "오류 없음"); say("사진:", OUT);
  process.exit(errs.length ? 1 : 0);
})();
