// 한 번씩만 지나기(js/snake.js) 점검
//   · 문제 만들기: 컴퓨터가 찾은 길이 맞닿은 곳만 지나고 겹치지 않는지(자료의 이웃으로 다시 셈), 목표가 길이의 80%(올림, 적어도 4)인지(단계마다 수백 문제)
//   · 화면: 그 길을 그대로 누르면 100점, 맞닿지 않은 곳·간 곳은 안 감, 물리기 3번 제한, 막다른 곳(물리기 남음: 알림, 없음: 저절로 끝), 멈추기, 모르겠어요
//   · 결과·다시 보기, 다른 게임으로 바꾼 뒤 흔적
// 사용: (저장소 폴더에서) python3 -m http.server 8140 을 켠 뒤 node tests/snake_test.js <사진 저장 폴더>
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
    const clickUnit = async (c) => {
      const pt = await p.evaluate((c) => { const e = unitBy[c].el, r = e.getBoundingClientRect(); for (let i = 0; i < 900; i++) { const x = r.left + Math.random() * r.width, y = r.top + Math.random() * r.height; if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) continue; if (document.elementFromPoint(x, y) === e) return [x, y]; } return null; }, c);
      if (!pt) { // 보이는 점이 없을 만큼 작은 곳(섬): 가운데 자리를 누름(엔진의 clickNone 이 받아 줌)
        const c2 = await p.evaluate((c) => { const n = ENG().st.s.nodes.find((x) => x.codes.includes(c)), m = svg.getScreenCTM(), q = new DOMPoint(n.x, n.y).matrixTransform(m); return [q.x, q.y]; }, c);
        await p.mouse.click(c2[0], c2[1]); await p.waitForTimeout(120); return true;
      }
      await p.mouse.click(pt[0], pt[1]); await p.waitForTimeout(120); return true;
    };
    const fb = () => p.textContent("#feedback"), score = async () => +(await p.textContent("#score"));
    const len = () => p.evaluate(() => ENG().st.path.length);
    // 지금 갈 수 있는 곳 가운데 첫째(없으면 null)
    const step = () => p.evaluate(() => { const s = ENG().st; if (s.lock) return null; const m = s.path[s.path.length - 1].nbs.filter((x) => !s.path.includes(x)); return m.length ? m[0].codes[0] : null; });
    for (const h of ["#snake?atlas=korea&lv=1", "#snake?atlas=korea&lv=2&grp=47", "#snake?atlas=world&lv=2&grp=af"]) {
      await go(h);
      if (vw === 1280) {
        const bad = await p.evaluate(() => { const out = [], E = ENG(); let n = 0, tot = 0;
          for (let r = 0; r < 30; r++) for (const q of E.pool()) { n++; const { s, start, best, goal } = q.snake; tot += best.length / s.nodes.length;
            const keys = best.map((x) => x.key); if (new Set(keys).size !== keys.length) out.push("겹침 " + q.label);
            if (best[0] !== start) out.push("출발지가 길 첫머리가 아님");
            if (s.nodes.length < 8) out.push("범위가 8곳 미만");
            if (start.nb.length < 2) out.push("이웃 2곳 미만 출발지");
            if (best.length < 5) out.push("길이 너무 짧음 " + best.length);
            const nbOf = (key) => { const us = s.groupLv ? unitsOf(key) : [unitBy[key]]; return new Set(us.flatMap((u) => u.nb.map((k) => (s.groupLv ? unitBy[k].g : k)))); };
            for (let i = 1; i < keys.length; i++) if (!nbOf(keys[i - 1]).has(keys[i])) out.push(`맞닿지 않음 ${q.label} ${keys[i - 1]}→${keys[i]}`);
            if (goal !== Math.max(4, Math.ceil(best.length * 0.8)) || goal > best.length) out.push(`목표 ${goal}/${best.length}`);
            if (E.score(best.length, goal) !== 100) out.push("길 점수 " + E.score(best.length, goal)); }
          const S = E.score; if (S(5, 10) !== 50 || S(10, 10) !== 100 || S(12, 10) !== 100 || S(1, 3) !== 33 || S(0, 4) !== 0) out.push("점수 셈");
          const sm = E.pool.toString(); return { out: out.slice(0, 6), n, avg: Math.round((100 * tot) / n) }; });
        say(h, "만든 문제", bad.n, "평균 길이 비율", bad.avg + "%"); bad.out.forEach((x) => errs.push(`✗ ${h} ${x}`)); must(bad.n >= 100, `${h} 문제가 너무 적음 ${bad.n}`);
      }
      const n = await p.evaluate(() => Q.length); must(n === 3, `${h} 문제 수 ${n}`);
      for (let i = 0; i < n; i++) {
        const info = await p.evaluate(() => { const s = ENG().st, g = s.q.snake;
          const vb = svg.getBoundingClientRect(); const out = s.path.filter((x) => x.codes.every((c) => { const r = unitBy[c].el.getBoundingClientRect(); return r.right < vb.left || r.left > vb.right || r.bottom < vb.top || r.top > vb.bottom; })).length;
          const far = s.s.nodes.find((x) => x !== s.path[0] && !s.path[0].nbs.includes(x));
          return { best: g.best.map((x) => x.codes[0]), goal: g.goal, len: g.best.length, start: s.path[0].codes[0], far: far && far.codes[0], out, tags: document.querySelectorAll("#map .tag").length, back: document.querySelector(".sn-back").disabled, stopOn: !document.querySelector(".sn-stop").disabled && !document.querySelector("#ansBox").hidden, can: document.querySelectorAll(".u.land-can").length, tt: $("#triesT").textContent, title: $("#pName").textContent, backTxt: document.querySelector(".sn-back").textContent }; });
        must(info.tags === 1 && info.out === 0 && info.back && info.stopOn && info.can >= 2 && /^.+에서 출발해요$/.test(info.title) && info.tt === `지금 1곳 · 목표 ${info.goal}곳 · 물리기 3번` && /물리기 3번/.test(info.backTxt), `${h} ${i} 처음 모습 ${JSON.stringify(info)}`);
        const before = await score();
        if (i === 0 && h.includes("lv=1")) await p.screenshot({ path: `${OUT}/snake_${vw}_ask.png` });
        if (i === 0) { // 약속 확인 + 컴퓨터가 찾은 길 그대로 누르기
          if (info.far) { await clickUnit(info.far); must((await len()) === 1 && /맞닿은/.test(await fb()), `${h} ${i} 맞닿지 않은 곳 ${await fb()}`); }
          await clickUnit(info.start); must((await len()) === 1 && /지금 있는 곳/.test(await fb()), `${h} ${i} 지금 있는 곳 ${await fb()}`);
          for (const c of info.best.slice(1, 5)) await clickUnit(c);
          must((await len()) === 5, `${h} ${i} 네 걸음 ${await len()}`);
          await clickUnit(info.best[0]); must((await len()) === 5 && /이미 지나온/.test(await fb()), `${h} ${i} 간 곳 ${await fb()}`);
          for (let k = 0; k < 3; k++) { await p.click(".sn-back"); await p.waitForTimeout(100); }
          const r = await p.evaluate(() => ({ n: ENG().st.path.length, back: ENG().st.back, dis: document.querySelector(".sn-back").disabled, txt: document.querySelector(".sn-back").textContent, tt: $("#triesT").textContent, tags: document.querySelectorAll("#map .tag").length, lines: document.querySelectorAll(".sn-line").length }));
          must(r.n === 2 && r.back === 0 && r.dis && /물리기 0번/.test(r.txt) && /물리기 0번/.test(r.tt) && r.tags === 2 && r.lines === 1, `${h} ${i} 물리기 세 번 ${JSON.stringify(r)}`);
          await p.evaluate(() => document.querySelector(".sn-back").click()); must((await len()) === 2, `${h} ${i} 물리기 네 번째가 먹힘`);
          for (const c of info.best.slice(2)) must(await clickUnit(c), `${h} ${i} 누를 자리 없음`);
          if (await p.evaluate(() => !ENG().st.lock)) await p.click(".sn-stop");
          await p.waitForTimeout(150);
          must((await score()) - before === 100 && /목표를 이뤘어요/.test(await fb()) && new RegExp(`${info.len}곳을 지나갔어요`).test(await fb()), `${h} ${i} 컴퓨터 길 ${(await score()) - before} ${await fb()}`);
          if (h.includes("lv=1")) await p.screenshot({ path: `${OUT}/snake_${vw}_done.png` });
        } else if (i === 1) { // 막다른 곳(물리기 남음: 끝나지 않고 알림) → 한 걸음 물리기 → 모르겠어요
          let c, k = 0; while ((c = await step()) && k++ < 80) await clickUnit(c);
          const r = await p.evaluate(() => ({ lock: ENG().st.lock, n: ENG().st.path.length, all: ENG().st.s.nodes.length }));
          if (r.n < r.all) must(!r.lock && /막혔어요/.test(await fb()), `${h} ${i} 막다른 곳 ${JSON.stringify(r)} ${await fb()}`);
          if (!r.lock) { await p.click(".sn-back"); await p.waitForTimeout(120); must((await len()) === r.n - 1 && (await p.evaluate(() => ENG().st.back)) === 2, `${h} ${i} 물리기`); }
          await p.click("#skipBtn"); await p.waitForTimeout(150);
          must((await score()) === before && /이렇게 \d+곳을 지날 수 있어요/.test(await fb()) && (await p.evaluate(() => document.querySelectorAll(".sn-line.best").length === 1 && document.querySelectorAll("#map .tag").length === ENG().st.best.length)), `${h} ${i} 모르겠어요 ${await fb()}`);
        } else { // 물리기를 다 쓴 뒤 막다른 곳 → 저절로 끝, 점수는 지나간 곳 수로
          await p.evaluate(() => { ENG().st.back = 0; });
          let c, k = 0; while ((c = await step()) && k++ < 80) await clickUnit(c);
          const r = await p.evaluate(() => ({ lock: ENG().st.lock, n: ENG().st.path.length, goal: ENG().st.goal }));
          const want = Math.min(100, Math.round((100 * r.n) / r.goal)), got = (await score()) - before;
          must(r.lock && got === want, `${h} ${i} 저절로 끝 ${JSON.stringify(r)} ${got}/${want} ${await fb()}`);
          must(new RegExp(`${r.n}곳을 지나갔어요`).test(await fb()) && /가장 긴 길은 \d+곳/.test(await fb()), `${h} ${i} 결과 글 ${await fb()}`);
        }
        must(await p.evaluate(() => ENG().st.lock), `${h} ${i} 끝난 뒤 잠김`);
        if (await p.isHidden("#nextBtn")) { errs.push(`✗ ${vw} ${h} ${i} 문제가 안 끝남`); await p.click("#skipBtn"); }
        const nTag = await p.evaluate(() => document.querySelectorAll("#map .tag").length);
        await clickUnit(info.best[1]); must(await p.evaluate((t) => document.querySelectorAll("#map .tag").length === t, nTag), `${h} ${i} 끝난 뒤 누름 무시`);
        await next();
      }
      must(!(await p.isHidden("#result")), `${h} 결과 화면`);
      await p.click("#review button"); await p.waitForTimeout(400);
      must(await p.evaluate(() => document.querySelectorAll(".sn-line.best").length === 1 && document.querySelectorAll("#map .tag").length >= 5 && document.querySelectorAll(".u.here").length >= 1), `${h} 다시 보기`);
    }
    await p.goto(U + "#find?atlas=korea&lv=1"); await p.waitForTimeout(900); await p.click("#goBtn"); await p.waitForTimeout(500);
    must(await p.evaluate(() => document.querySelectorAll(".u.land-can, .u.path, .u.here, .sn-line, .sn-pin, .sn-back, .sn-stop").length === 0 && !document.querySelector("#app").classList.contains("has-opts")), "다른 게임에 흔적");
    await p.close();
  }
  await b.close();
  console.log(errs.length ? "오류:\n" + errs.join("\n") : "오류 없음");
  process.exit(errs.length ? 1 : 0);
})();
