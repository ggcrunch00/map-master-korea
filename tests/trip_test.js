// 짧은 길 여행(js/trip.js) 점검
//   · 문제 만들기: 가장 짧은 길을 24가지 차례로 다시 셈해 맞는지, 둘째로 짧은 길과 3% 넘게 차이 나는지, 곳이 겹치지 않는지(단계마다 수백 문제)
//   · 화면: 가장 짧은 차례로 누르면 100점, 가장 긴 차례면 깎인 점수와 초록 점선(가장 짧은 길), 처음부터 다시 고르기, 들른 곳·출발지 다시 누르기, 모르겠어요
//   · 결과·다시 보기, 다른 게임으로 바꾼 뒤 흔적
// 사용: (저장소 폴더에서) python3 -m http.server 8140 을 켠 뒤 node tests/trip_test.js <사진 저장 폴더>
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
      if (!pt) { // 보이는 점이 없을 만큼 작은 곳(섬): 이름표 자리를 누름(엔진의 clickNone 이 받아 줌)
        const c2 = await p.evaluate((c) => { const u = unitBy[c], n = ENG().st && [ENG().st.start, ...(ENG().st.stops || []), ...(ENG().st.six || [])].find((x) => x && x.codes.includes(c)), m = svg.getScreenCTM(), q = new DOMPoint(n ? n.x : u.x, n ? n.y : u.y).matrixTransform(m); return [q.x, q.y]; }, c);
        await p.mouse.click(c2[0], c2[1]); await p.waitForTimeout(120); return true;
      }
      await p.mouse.click(pt[0], pt[1]); await p.waitForTimeout(120); return true;
    };
    const fb = () => p.textContent("#feedback"), score = async () => +(await p.textContent("#score"));
    for (const h of ["#trip?atlas=korea&lv=1", "#trip?atlas=korea&lv=2&grp=47", "#trip?atlas=korea&lv=3"]) {
      await go(h);
      if (vw === 1280) {
        const bad = await p.evaluate(() => { const out = [], E = ENG(); let n = 0;
          const km = (a, c) => Math.hypot(a.x - c.x, a.y - c.y) * M.geo.km;
          const perms = (a) => (a.length <= 1 ? [a] : a.flatMap((x, i) => perms([...a.slice(0, i), ...a.slice(i + 1)]).map((q) => [x, ...q])));
          for (let r = 0; r < 30; r++) for (const q of E.pool()) { n++; const { start, stops, best } = q.trip;
            const all = perms(stops).map((pp) => [start, ...pp].reduce((s, x, i, arr) => (i ? s + km(arr[i - 1], x) : 0), 0)).sort((x, y) => x - y);
            if (Math.abs(all[0] - best.d) > 0.01) out.push(`가장 짧은 길 어긋남 ${q.label} ${all[0]} ${best.d}`);
            if (all[1] / all[0] < 1.03) out.push("둘째 길과 너무 비슷 " + q.label);
            if (new Set([start, ...stops].map((x) => x.key)).size !== 5 || new Set([start, ...stops].map((x) => x.name)).size !== 5) out.push("곳이 겹침 " + q.label);
            if (best.path[0] !== start || best.path.length !== 5) out.push("길 꼴 " + q.label); }
          const S = E.score; if (S(1) !== 100 || S(1.02) !== 100 || S(1.1) !== 80 || S(1.5) !== 20 || S(3) !== 20) out.push("점수 셈 " + [S(1), S(1.02), S(1.1), S(1.5), S(3)]);
          return { out: out.slice(0, 6), n }; });
        say(h, "만든 문제", bad.n); bad.out.forEach((x) => errs.push(`✗ ${h} ${x}`));
      }
      const n = await p.evaluate(() => Q.length); must(n === 5, `${h} 문제 수 ${n}`);
      for (let i = 0; i < n; i++) {
        const info = await p.evaluate(() => { const s = ENG().st, all = ENG().solve(s.start, s.stops); const code = (x) => x.codes[0];
          const vb = svg.getBoundingClientRect(); const out = [s.start, ...s.stops].filter((x) => x.codes.every((c) => { const r = unitBy[c].el.getBoundingClientRect(); return r.right < vb.left || r.left > vb.right || r.bottom < vb.top || r.top > vb.bottom; })).length;
          return { start: code(s.start), best: s.best.path.slice(1).map(code), worst: all[all.length - 1].path.slice(1).map(code), ratio: all[all.length - 1].d / all[0].d, out, tags: document.querySelectorAll("#map .tag").length, resetOff: !document.querySelector("#ansBox").hidden && document.querySelector(".trip-reset").disabled }; });
        must(info.tags === 5 && info.out === 0 && info.resetOff, `${h} ${i} 처음 모습 ${JSON.stringify(info)}`);
        const before = await score();
        if (i === 0 && h.includes("lv=1")) await p.screenshot({ path: `${OUT}/trip_${vw}_ask.png` });
        if (i === 1) { // 가장 긴 차례: 깎인 점수와 가장 짧은 길 선
          for (const c of info.worst) must(await clickUnit(c), `${h} ${i} 누를 자리 없음`);
          const want = Math.max(20, Math.round(100 - (info.ratio - 1) * 200)), got = (await score()) - before;
          must(got === want && /내 길은 약 .*km, 가장 짧은 길은 약 .*km/.test(await fb()), `${h} ${i} 긴 길 점수 ${got}/${want} ${await fb()}`);
          must(await p.evaluate(() => document.querySelectorAll(".trip-line.best").length === 1 && document.querySelectorAll(".tag.trip-no").length === 4), `${h} ${i} 가장 짧은 길 표시`);
          if (h.includes("lv=1")) await p.screenshot({ path: `${OUT}/trip_${vw}_long.png` });
        } else if (i === 2) { // 두 곳 누르고 처음부터 다시 → 가장 짧은 차례
          must((await clickUnit(info.worst[0])) && (await clickUnit(info.worst[1])), `${h} ${i} 누를 자리 없음`);
          must(await p.evaluate(() => !document.querySelector(".trip-reset").disabled && ENG().st.path.length === 3 && document.querySelectorAll(".trip-line").length === 1), `${h} ${i} 두 곳 누른 뒤`);
          await clickUnit(info.worst[0]); must(/이미 들른/.test(await fb()), `${h} ${i} 들른 곳 다시 ${await fb()}`);
          await clickUnit(info.start); must(/출발지/.test(await fb()), `${h} ${i} 출발지 누름 ${await fb()}`);
          await p.click(".trip-reset"); await p.waitForTimeout(150);
          must(await p.evaluate(() => ENG().st.path.length === 1 && document.querySelectorAll(".trip-line").length === 0 && document.querySelectorAll(".u.path").length === 0), `${h} ${i} 다시 고르기`);
          for (const c of info.best) must(await clickUnit(c), `${h} ${i} 누를 자리 없음(다시)`);
          must((await score()) - before === 100, `${h} ${i} 다시 고른 뒤 점수`);
        } else if (i === 3) { // 모르겠어요
          await clickUnit(info.best[0]); await p.click("#skipBtn"); await p.waitForTimeout(150);
          must((await score()) === before && /가장 짧은 길은 약/.test(await fb()) && (await p.evaluate(() => document.querySelectorAll(".trip-line.best").length === 1)), `${h} ${i} 모르겠어요 ${await fb()}`);
        } else {
          for (const c of info.best) must(await clickUnit(c), `${h} ${i} 누를 자리 없음`);
          must((await score()) - before === 100 && /가장 짧은 길이에요/.test(await fb()), `${h} ${i} 정답 ${await fb()}`);
          must(await p.evaluate(() => document.querySelectorAll(".trip-line.best").length === 0 && document.querySelector("#ansBox").hidden), `${h} ${i} 정답 뒤 모습`);
          if (i === 0 && h.includes("lv=1")) await p.screenshot({ path: `${OUT}/trip_${vw}_done.png` });
        }
        must(await p.evaluate(() => ENG().st.lock), `${h} ${i} 끝난 뒤 잠김`); // 안 잠겼으면(누름이 안 먹었으면) 여기서 알림
        if (await p.isHidden("#nextBtn")) { errs.push(`✗ ${vw} ${h} ${i} 문제가 안 끝남`); await p.click("#skipBtn"); }
        await clickUnit(info.best[1]); // 끝난 뒤 누름은 무시
        await next();
      }
      must(!(await p.isHidden("#result")), `${h} 결과 화면`);
      await p.click("#review button"); await p.waitForTimeout(400);
      must(await p.evaluate(() => document.querySelectorAll(".trip-line.best").length === 1 && document.querySelectorAll("#map .tag").length === 9), `${h} 다시 보기`);
    }
    await p.goto(U + "#find?atlas=korea&lv=1"); await p.waitForTimeout(900); await p.click("#goBtn"); await p.waitForTimeout(500);
    must(await p.evaluate(() => document.querySelectorAll(".u.trip-stop, .u.path, .trip-line, .trip-pin, .trip-reset").length === 0 && !document.querySelector("#app").classList.contains("has-opts")), "다른 게임에 흔적");
    await p.close();
  }
  await b.close();
  console.log(errs.length ? "오류:\n" + errs.join("\n") : "오류 없음");
  process.exit(errs.length ? 1 : 0);
})();
