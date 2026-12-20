// 갈래 나누기(js/sort.js) 점검
//   · 문제 만들기: 두 묶음이 맞닿았는지, 8곳이 4곳씩인지, 겹치는 이름·두 대륙에 걸친 나라가 없는지(지도·단계마다 수백 문제)
//   · 화면: 처음에 시군구 이름표가 없고 묶음 이름표 둘만, 단추 색이 지도 색과 같음, 두 묶음이 화면 안에, 모두 맞히면 100점, 둘 틀리면 75점,
//     넘어가는 동안 누름 무시, 모르겠어요(맞힌 것만 점수·남은 곳 모두 보임), 끝난 뒤 누름 무시
//   · 결과·다시 보기, 다른 게임으로 바꾼 뒤 흔적
// 사용: (저장소 폴더에서) python3 -m http.server 8140 을 켠 뒤 node tests/sort_test.js <사진 저장 폴더>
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
    const fb = () => p.textContent("#feedback");
    const score = async () => +(await p.textContent("#score"));
    // 지금 이름을 풀기: 맞는 쪽(right)·틀린 쪽(wrong) 단추를 누르고, 다음 이름으로 넘어갈 때까지 기다림(마지막 이름이면 결과 쪽이 'busy' 가 될 때까지)
    let lastFb = "";
    const answer = async (right, last) => {
      const i = await p.evaluate(() => ENG().st.i), k = await p.evaluate((r) => { const s = ENG().st, it = s.q.sort.items[s.i]; return r ? it.g : (it.g === s.q.sort.a ? s.q.sort.b : s.q.sort.a); }, right);
      await p.click(`.so-btn[data-k="${k}"]`); lastFb = await fb();
      if (last) await p.waitForFunction(() => document.querySelector("#nextBtn") && !document.querySelector("#nextBtn").hidden, null, { timeout: 5000 });
      else await p.waitForFunction((i) => ENG().st && ENG().st.i > i, i, { timeout: 5000 });
    };
    const next = async () => { await p.waitForTimeout(300); await p.click("#nextBtn"); await p.waitForTimeout(500); };
    for (const h of ["#sort?atlas=korea&lv=2&grp=47", "#sort?atlas=korea&lv=3", "#sort?atlas=world&lv=2&grp=af", "#sort?atlas=world&lv=3"]) {
      await go(h);
      if (vw === 1280) {
        const bad = await p.evaluate(() => { const out = []; let n = 0; const E = ENG();
          for (let r = 0; r < 60; r++) for (const q of E.pool()) { n++; const { a, b, items } = q.sort;
            if (!groupNb(a).includes(b) || !groupNb(b).includes(a)) out.push("맞닿지 않음 " + q.label);
            if (G.lv === 2 && a !== curGrp()) out.push("2단계인데 A 가 고른 묶음이 아님 " + q.label);
            if (items.length !== 8 || items.filter((i) => i.g === a).length !== 4 || items.filter((i) => i.g === b).length !== 4) out.push("4곳씩이 아님 " + q.label);
            if (new Set(items.map((i) => i.u.c)).size !== 8) out.push("겹치는 곳 " + q.label);
            if (new Set(items.map((i) => i.u.n)).size !== 8) out.push("이름이 겹침 " + q.label);
            for (const i of items) { if (i.u.g !== i.g) out.push("묶음이 다름 " + i.u.n); if (nameCount[i.u.n] > 1) out.push("다른 묶음에도 있는 이름 " + i.u.n); if (!isQuiz(i.u)) out.push("문제 아닌 곳 " + i.u.n);
              if (M.id === "world" && ["RUS", "TUR", "KAZ", "AZE", "GEO", "ARM", "EGY", "CYP", "PAN", "TTO", "IDN", "TLS", "PNG"].includes(i.u.c)) out.push("걸친 나라 " + i.u.n); }
            if (/undefined|null/.test(q.label + q.sub + q.askText)) out.push("글 " + q.label); }
          return { out: [...new Set(out)].slice(0, 6), n }; });
        say(h, "만든 문제", bad.n); bad.out.forEach((x) => errs.push(`✗ ${h} ${x}`));
      }
      const n = await p.evaluate(() => Q.length); must(n === 3, `${h} 문제 수 ${n}`);
      let total = 0;
      for (let i = 0; i < n; i++) {
        const info = await p.evaluate(() => { const s = ENG().st, q = s.q.sort; const R = svg.getBoundingClientRect();
          const out = q.items.filter((it) => { const r = it.u.el.getBoundingClientRect(); return r.right < R.left || r.left > R.right || r.bottom < R.top || r.top > R.bottom; }).length;
          const col = (c) => getComputedStyle(unitBy[unitsOf(c)[0].c].el).fill;
          const dot = (k) => getComputedStyle(document.querySelector(`.so-btn[data-k="${k}"] .so-dot`)).backgroundColor;
          return { tags: [...document.querySelectorAll("#map .tag")].map((t) => t.textContent), ngr: [...document.querySelectorAll("#map .tag.so-g")].length,
            nm: document.querySelector("#pName").textContent, first: q.items[0].u.n, out, a: q.a, b: q.b, btns: [...document.querySelectorAll(".so-btn")].map((x) => x.textContent.trim()), names: [q.a, q.b].map((c) => groupBy[c].n),
            colA: col(q.a), colB: col(q.b), colsDiff: col(q.a) !== col(q.b), tries: document.querySelector("#triesT").textContent, nhit: document.querySelectorAll(".u.so-a, .u.so-b").length, hasOpts: document.querySelector("#app").classList.contains("has-opts") }; });
        must(info.tags.length === 2 && info.ngr === 2, `${h} ${i} 처음 이름표 ${info.tags}`);
        must(info.nm === info.first, `${h} ${i} 큰 제목 ${info.nm}`); must(info.btns.join() === info.names.join(), `${h} ${i} 단추 ${info.btns}`);
        must(info.out === 0, `${h} ${i} 화면 밖에 있는 곳 ${info.out}`); must(info.colsDiff && info.nhit > 0, `${h} ${i} 두 묶음 색`); must(info.hasOpts, `${h} ${i} 보기 칸 자리`);
        must(/^8개 중 1번째 · 맞힘 0개$/.test(info.tries), `${h} ${i} 진행 글 ${info.tries}`);
        if (i === 0 && h.includes("lv=3") && h.includes("korea")) await p.screenshot({ path: `${OUT}/sort_${vw}_ask.png` });
        if (i === 0 && h.includes("lv=2") && h.includes("world")) await p.screenshot({ path: `${OUT}/sort_${vw}_world_ask.png` });
        const before = await score();
        if (i === 0) { // 모두 맞히기: 100점. 첫 이름에서 넘어가는 동안 누름 무시도 살핌
          await p.evaluate(() => { const s = ENG().st, it = s.q.sort.items[0]; document.querySelector(`.so-btn[data-k="${it.g}"]`).click(); });
          const mid = await p.evaluate(() => { const s = ENG().st; document.querySelectorAll(".so-btn").forEach((b) => b.click()); document.querySelector("#map").dispatchEvent(new MouseEvent("click", { bubbles: true })); return { i: s.i, ok: s.ok, wrong: s.wrong, lock: s.lock, dis: [...document.querySelectorAll(".so-btn")].every((b) => b.disabled), right: document.querySelectorAll(".so-btn.right").length }; });
          must(mid.i === 0 && mid.ok === 1 && mid.wrong === 0 && mid.lock && mid.dis && mid.right === 1, `${h} ${i} 넘어가는 동안 누름 ${JSON.stringify(mid)}`);
          must(/^맞아요! .+에 있어요\.$/.test(await fb()), `${h} ${i} 맞음 글 ${await fb()}`);
          await p.waitForFunction(() => ENG().st.i === 1, null, { timeout: 4000 });
          for (let k = 1; k < 8; k++) await answer(true, k === 7);
          if (h.includes("lv=3") && h.includes("korea")) await p.screenshot({ path: `${OUT}/sort_${vw}_done.png` });
        } else if (i === 1) { // 두 개 틀리기: 75점
          await answer(false, false); must(/^아쉬워요\. .+에 있어요\.$/.test(lastFb), `${h} ${i} 틀림 글 ${lastFb}`);
          must(await p.evaluate(() => document.querySelectorAll(".u.so-no").length === 1 && document.querySelectorAll("#map .tag.bad").length === 1), `${h} ${i} 틀린 곳 표시`);
          await answer(true, false); await answer(false, false);
          for (let k = 3; k < 8; k++) await answer(true, k === 7);
        } else { // 셋을 맞히고 모르겠어요: 맞힌 것만 점수(38점)
          for (let k = 0; k < 3; k++) await answer(true, false);
          await p.click("#skipBtn"); await p.waitForTimeout(200);
          const sk = await p.evaluate(() => ({ hit: document.querySelectorAll(".u.so-hit-a, .u.so-hit-b").length, tags: document.querySelectorAll("#map .tag:not(.so-g)").length, st: ENG().st.done }));
          must(sk.hit === 8 && sk.tags === 8 && sk.st, `${h} ${i} 모르겠어요 뒤 지도 ${JSON.stringify(sk)}`);
        }
        const gain = (await score()) - before, want = i === 0 ? 100 : i === 1 ? 75 : 38; total += want;
        must(gain === want, `${h} ${i} 점수 ${gain} (기대 ${want})`);
        must(/^8곳 중 \d곳을 맞혔어요\.$/.test(await fb()), `${h} ${i} 결과 글 ${await fb()}`);
        const hits0 = await p.evaluate(() => ENG().st.i); // 끝난 뒤 누름은 무시
        await p.evaluate(() => document.querySelectorAll(".so-btn").forEach((b) => b.click()));
        must((await score()) - before === want && (await p.evaluate(() => ENG().st.i)) === hits0, `${h} ${i} 끝난 뒤 누름`);
        if (i === 0 && h.includes("lv=3") && h.includes("korea")) await p.screenshot({ path: `${OUT}/sort_${vw}_done.png` });
        await next();
      }
      must(!(await p.isHidden("#result")), `${h} 결과 화면`);
      must((await p.textContent("#rScore")).trim() === String(total), `${h} 점수 ${await p.textContent("#rScore")} (기대 ${total})`);
      await p.waitForTimeout(900); await p.click("#review button"); await p.waitForTimeout(500);
      must(await p.evaluate(() => document.querySelectorAll("#map .tag").length === 10 && document.querySelectorAll(".u.so-hit-a, .u.so-hit-b").length === 8), `${h} 다시 보기`);
    }
    // 다른 게임으로 바꾼 뒤 흔적
    await p.goto(U + "#find?atlas=korea&lv=1"); await p.waitForTimeout(900); await p.click("#goBtn"); await p.waitForTimeout(500);
    must(await p.evaluate(() => document.querySelectorAll(".u.so-a, .u.so-b, .u.so-hit-a, .u.so-hit-b, .u.so-no, .tag.so-g, .so-btn").length === 0 && !document.querySelector("#app").classList.contains("has-opts")), "다른 게임에 흔적");
    await p.close();
  }
  await b.close();
  console.log(errs.length ? "오류:\n" + errs.join("\n") : "오류 없음");
  process.exit(errs.length ? 1 : 0);
})();
