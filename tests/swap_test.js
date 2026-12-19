// 바뀐 이름표 찾기(js/swap.js) 점검
//   · 문제 만들기: 여섯 곳의 이름이 서로 다르고, 바뀐 두 곳이 그 여섯 안에 있는지(지도·단계마다 수백 문제)
//   · 화면: 이름표 여섯 개 가운데 꼭 두 개만 제 이름이 아닌지, 두 곳을 누르면 100점·이름표가 제자리로, 한 번 틀리면 70점, 두 번 틀리면 끝, 모르겠어요 0점
//   · 결과·다시 보기·다시 하기, 다른 게임으로 바꾼 뒤 흔적
// 사용: (저장소 폴더에서) python3 -m http.server 8140 을 켠 뒤 node tests/swap_test.js <사진 저장 폴더>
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
    // 지금 보기 그대로(지도를 옮기지 않고) 그 곳의 보이는 점을 누름: 여섯 곳이 화면에 다 들어와 있어야 함
    const clickUnit = async (c) => {
      const pt = await p.evaluate((c) => { const e = unitBy[c].el, r = e.getBoundingClientRect(); for (let i = 0; i < 900; i++) { const x = r.left + Math.random() * r.width, y = r.top + Math.random() * r.height; if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) continue; if (document.elementFromPoint(x, y) === e) return [x, y]; } return null; }, c);
      if (!pt) { // 보이는 점이 없을 만큼 작은 곳(섬): 이름표 자리를 누름(엔진의 clickNone 이 받아 줌)
        const c2 = await p.evaluate((c) => { const u = unitBy[c], n = ENG().st && [ENG().st.start, ...(ENG().st.stops || []), ...(ENG().st.six || [])].find((x) => x && x.codes.includes(c)), m = svg.getScreenCTM(), q = new DOMPoint(n ? n.x : u.x, n ? n.y : u.y).matrixTransform(m); return [q.x, q.y]; }, c);
        await p.mouse.click(c2[0], c2[1]); await p.waitForTimeout(120); return true;
      }
      await p.mouse.click(pt[0], pt[1]); await p.waitForTimeout(120); return true;
    };
    const fb = () => p.textContent("#feedback");
    for (const h of ["#swap?atlas=korea&lv=1", "#swap?atlas=korea&lv=2&grp=47", "#swap?atlas=korea&lv=3", "#swap?atlas=world&lv=2&grp=af", "#swap?atlas=world&lv=3"]) {
      await go(h);
      if (vw === 1280) {
        const bad = await p.evaluate(() => { const out = []; let n = 0;
          for (let r = 0; r < 40; r++) for (const q of ENG().pool()) { n++; const { six, a, b } = q.swap;
            if (six.length !== 6 || new Set(six.map((x) => x.name)).size !== 6) out.push("여섯 곳 이름 " + six.map((x) => x.name));
            if (a === b || !six.includes(a) || !six.includes(b)) out.push("바뀐 두 곳 " + q.label);
            if (/undefined|null/.test(q.label + q.sub)) out.push("글 " + q.label); }
          return { out: out.slice(0, 6), n }; });
        say(h, "만든 문제", bad.n); bad.out.forEach((x) => errs.push(`✗ ${h} ${x}`));
      }
      const n = await p.evaluate(() => Q.length); must(n === 5, `${h} 문제 수 ${n}`);
      for (let i = 0; i < n; i++) {
        const info = await p.evaluate(() => { const s = ENG().st; const tags = [...document.querySelectorAll("#map .tag text")].map((t) => t.textContent);
          const vb = svg.getBoundingClientRect(); const out = s.six.filter((x) => x.codes.every((c) => { const r = unitBy[c].el.getBoundingClientRect(); return r.right < vb.left || r.left > vb.right || r.bottom < vb.top || r.top > vb.bottom; })).length;
          return { tags, names: s.six.map((x) => x.name), a: [s.a.name, s.a.codes[0]], b: [s.b.name, s.b.codes[0]], ok4: s.six.filter((x) => x !== s.a && x !== s.b).map((x) => x.codes[0]), out, inN: document.querySelectorAll(".u.sw-in").length }; });
        must(info.tags.length === 6 && info.tags.slice().sort().join() === info.names.slice().sort().join(), `${h} ${i} 이름표 ${info.tags}`);
        must(info.out === 0, `${h} ${i} 화면 밖에 있는 곳 ${info.out}`); must(info.inN > 0, `${h} ${i} 칠 없음`);
        if (i === 0 && h.includes("lv=3") && h.includes("korea")) await p.screenshot({ path: `${OUT}/swap_${vw}_ask.png` });
        if (i === 1) { // 한 번 틀리고 찾기: 70점
          const before = +(await p.textContent("#score"));
          must(await clickUnit(info.ok4[0]), `${h} ${i} 누를 자리 없음`); must(/맞아요\. 다른 곳/.test(await fb()), `${h} ${i} 틀린 누름 글 ${await fb()}`);
          await clickUnit(info.ok4[0]); // 같은 곳을 또 눌러도 한 번만 셈
          await clickUnit(info.a[1]); must(/하나 더/.test(await fb()), `${h} ${i} 하나 찾음 글 ${await fb()}`); await clickUnit(info.b[1]);
          must(+(await p.textContent("#score")) - before === 70, `${h} ${i} 한 번 틀림 점수 ${+(await p.textContent("#score")) - before}`);
        } else if (i === 2) { // 두 번 틀리면 끝: 찾은 곳마다 30점
          const before = +(await p.textContent("#score"));
          await clickUnit(info.a[1]); await clickUnit(info.ok4[0]); await clickUnit(info.ok4[1]);
          must(+(await p.textContent("#score")) - before === 30 && /아쉬워요/.test(await fb()), `${h} ${i} 두 번 틀림 ${await fb()}`);
          must(await p.evaluate(() => document.querySelectorAll(".u.sw-miss").length > 0), `${h} ${i} 놓친 곳 칠`);
        } else if (i === 3) { // 모르겠어요
          const before = +(await p.textContent("#score")); await p.click("#skipBtn"); await p.waitForTimeout(150);
          must(+(await p.textContent("#score")) === before && /바뀌어 있었어요/.test(await fb()), `${h} ${i} 모르겠어요 ${await fb()}`);
        } else {
          const before = +(await p.textContent("#score"));
          must(await clickUnit(info.a[1]), `${h} ${i} 누를 자리 없음`); await clickUnit(info.b[1]);
          must(+(await p.textContent("#score")) - before === 100 && (await fb()).startsWith("맞아요"), `${h} ${i} 정답 ${await fb()}`);
        }
        const after = await p.evaluate(() => { const s = ENG().st; return { tags: [...document.querySelectorAll("#map .tag")].map((g) => [g.querySelector("text").textContent, g.classList.contains("sw-fix")]), a: s.a.name, b: s.b.name }; });
        must(after.tags.filter((t) => t[1]).map((t) => t[0]).sort().join() === [after.a, after.b].sort().join(), `${h} ${i} 고친 이름표 ${JSON.stringify(after.tags)}`);
        if (i === 0 && h.includes("lv=3") && h.includes("korea")) await p.screenshot({ path: `${OUT}/swap_${vw}_done.png` });
        await clickUnit(info.ok4[2]); // 끝난 뒤 누름은 무시
        await next();
      }
      must(!(await p.isHidden("#result")), `${h} 결과 화면`);
      must((await p.textContent("#rScore")).trim() === "300", `${h} 점수 ${await p.textContent("#rScore")}`);
      await p.click("#review button"); await p.waitForTimeout(400);
      must(await p.evaluate(() => document.querySelectorAll("#map .tag").length === 6 && document.querySelectorAll("#map .tag.sw-fix").length === 2), `${h} 다시 보기`);
    }
    // 다른 게임으로 바꾼 뒤 흔적
    await p.goto(U + "#find?atlas=korea&lv=1"); await p.waitForTimeout(900); await p.click("#goBtn"); await p.waitForTimeout(500);
    must(await p.evaluate(() => document.querySelectorAll(".u.sw-in, .u.sw-ok, .u.sw-no, .u.sw-miss, .tag.sw-fix").length === 0), "다른 게임에 흔적");
    await p.close();
  }
  await b.close();
  console.log(errs.length ? "오류:\n" + errs.join("\n") : "오류 없음");
  process.exit(errs.length ? 1 : 0);
})();
