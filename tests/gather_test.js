// 인구 모으기(js/gather.js) 점검
//   · 문제 만들기: 목표 묶음이 서로 이어져 있는지, 합이 자료(시도·시군구·세계 인구)와 목표 어림수에 맞는지(단계마다 수백 문제)
//   · 화면: 목표 묶음을 그대로 누르면 100점, 한 곳만 두고 끝내면 점수가 깎임, 맞닿지 않은 곳은 안 모임, 모르겠어요, 여섯 곳 더 모으면 저절로 채점
//   · 결과·다시 보기, 다른 게임으로 바꾼 뒤 흔적
// 사용: (저장소 폴더에서) python3 -m http.server 8140 을 켠 뒤 node tests/gather_test.js <사진 저장 폴더>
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
    for (const h of ["#gather?atlas=korea&lv=1", "#gather?atlas=korea&lv=2&grp=47", "#gather?atlas=world&lv=2&grp=af"]) {
      await go(h);
      if (vw === 1280) {
        const bad = await p.evaluate(() => { const out = [], E = ENG(); let n = 0; const sz = {};
          const pops = (s) => Object.fromEntries(s.nodes.map((x) => [x.key, x.pop]));
          for (let r = 0; r < 40; r++) for (const q of E.pool()) { n++; const { s, start, set, sum, target } = q.gather; sz[set.length] = (sz[set.length] || 0) + 1;
            const keys = new Set(set.map((x) => x.key)); if (keys.size !== set.length) out.push("곳이 겹침 " + q.label);
            if (set.length < 3 || set.length > 5) out.push("묶음 크기 " + set.length);
            if (set[0] !== start) out.push("출발지가 묶음에 없음");
            // 이어져 있는지: 자료(M.units 의 nb)로 다시 셈
            const unitNb = (key) => { const us = s.groupLv ? unitsOf(key) : [unitBy[key]]; return new Set(us.flatMap((u) => u.nb.map((k) => (s.groupLv ? unitBy[k].g : k)))); };
            const seen = new Set([start.key]), todo = [start.key]; while (todo.length) { const k = todo.pop(); const nb = unitNb(k); for (const x of keys) if (!seen.has(x) && nb.has(x)) { seen.add(x); todo.push(x); } }
            if (seen.size !== keys.size) out.push("이어지지 않음 " + q.label);
            // 합이 자료와 맞는지
            const st = window.KSTATS, world = M.id === "world";
            const popOf = (x) => s.groupLv ? st.sido[groupBy[x.key].n].pop : world ? wpop(x.key) : st.unit[dupLabel(unitBy[x.key])].pop;
            const real = set.reduce((a, x) => a + popOf(x), 0); if (real !== sum) out.push(`합 어긋남 ${real} ${sum}`);
            if (Math.abs(sum - target) / target > 0.03) out.push("목표 어림수 차이 " + sum + " " + target);
            if (!(target >= 10000) || !/^\d{2}0*$/.test(String(target))) out.push("목표 어림수 꼴 " + target);
            if (!start.nb.length) out.push("이웃 없는 출발지");
            if (E.score(sum, target) !== 100) out.push("묶음 점수 " + E.score(sum, target)); }
          const S = E.score; if (S(100, 100) !== 100 || S(103, 100) !== 100 || S(110, 100) !== 80 || S(80, 100) !== 60 || S(65, 100) !== 30 || S(40, 100) !== 0 || S(300, 100) !== 0) out.push("점수 셈");
          return { out: out.slice(0, 6), n, sz }; });
        say(h, "만든 문제", bad.n, JSON.stringify(bad.sz)); bad.out.forEach((x) => errs.push(`✗ ${h} ${x}`)); must(bad.n >= 200, `${h} 문제가 너무 적음 ${bad.n}`);
      }
      const n = await p.evaluate(() => Q.length); must(n === 5, `${h} 문제 수 ${n}`);
      for (let i = 0; i < n; i++) {
        const info = await p.evaluate(() => { const s = ENG().st, g = s.q.gather;
          // 출발지부터 이어 붙인 차례
          const order = [s.start], rest = g.set.slice(1); while (rest.length) { const k = rest.findIndex((x) => order.some((o) => o.nbs.includes(x))); order.push(...rest.splice(k, 1)); }
          const lone = s.s.nodes.find((x) => !g.set.includes(x) && !x.nbs.some((y) => y === s.start) && x !== s.start);
          const sc = (sum) => ENG().score(sum, s.target);
          const vb = svg.getBoundingClientRect(); const out = [s.start].filter((x) => x.codes.every((c) => { const r = unitBy[c].el.getBoundingClientRect(); return r.right < vb.left || r.left > vb.right || r.bottom < vb.top || r.top > vb.bottom; })).length;
          return { order: order.map((x) => x.codes[0]), start: s.start.codes[0], startPop: s.start.pop, target: s.target, lone: lone && lone.codes[0], tags: document.querySelectorAll("#map .tag").length, out, title: $("#pName").textContent, doneOn: !!document.querySelector(".ga-done") && !document.querySelector("#ansBox").hidden && !document.querySelector(".ga-done").disabled, can: document.querySelectorAll(".u.land-can").length, here: document.querySelectorAll(".u.here").length, sc0: sc(s.start.pop), tt: $("#triesT").textContent, near: s.start.nbs.map((x) => x.codes[0]) }; });
        must(info.tags === 1 && info.out === 0 && info.doneOn && info.can > 0 && info.here >= 1 && /^인구 약 .* 만들기$/.test(info.title) && /^지금 합 약 .* · 목표 약 /.test(info.tt), `${h} ${i} 처음 모습 ${JSON.stringify(info)}`);
        const before = await score();
        if (i === 0 && h.includes("lv=1")) await p.screenshot({ path: `${OUT}/gather_${vw}_ask.png` });
        if (i === 1) { // 한 곳만 두고 끝냄 → 점수가 깎임
          await p.click(".ga-done"); await p.waitForTimeout(150);
          const want = info.sc0, got = (await score()) - before;
          must(got === want && want < 100 && /목표와 약 \d+% 차이예요/.test(await fb()), `${h} ${i} 한 곳만 ${got}/${want} ${await fb()}`);
          must(await p.evaluate(() => document.querySelectorAll(".u.ga-miss").length >= 1 && document.querySelectorAll(".tag.ga-miss").length >= 2), `${h} ${i} 안 고른 곳 표시`);
        } else if (i === 2) { // 맞닿지 않은 곳은 안 모임, 모은 곳 다시 누름 무시
          if (info.lone) { await clickUnit(info.lone); must(await p.evaluate(() => ENG().st.set.length === 1) && /맞닿은/.test(await fb()), `${h} ${i} 맞닿지 않은 곳 ${await fb()}`); }
          await clickUnit(info.order[1]); must(await p.evaluate(() => ENG().st.set.length === 2), `${h} ${i} 한 곳 모음`);
          must(await p.evaluate(() => document.querySelectorAll(".tag").length === 2 && document.querySelectorAll(".u.path").length >= 1), `${h} ${i} 모은 뒤 이름표`);
          await clickUnit(info.order[1]); must(await p.evaluate(() => ENG().st.set.length === 2) && /이미 모은/.test(await fb()), `${h} ${i} 다시 누름 ${await fb()}`);
          for (const c of info.order.slice(2)) must(await clickUnit(c), `${h} ${i} 누를 자리 없음`);
          await p.click(".ga-done"); await p.waitForTimeout(150);
          must((await score()) - before === 100 && (await p.evaluate(() => document.querySelectorAll(".u.ga-miss").length === 0)), `${h} ${i} 모은 뒤 100점 ${(await score()) - before}`);
        } else if (i === 3) { // 모르겠어요
          await clickUnit(info.order[1]); await p.click("#skipBtn"); await p.waitForTimeout(150);
          must((await score()) === before && /이런 묶음/.test(await fb()) && (await p.evaluate(() => document.querySelectorAll(".u.ga-miss").length >= 1)), `${h} ${i} 모르겠어요 ${await fb()}`);
        } else if (i === 4) { // 끝까지 모으기: 여섯 곳을 더 모으거나 더 모을 곳이 없으면 저절로 채점
          for (let k = 0; k < 8; k++) { const c = await p.evaluate(() => { const s = ENG().st; if (s.lock) return null; const f = [...new Set(s.set.flatMap((x) => x.nbs))].filter((x) => !s.set.includes(x)); return f.length ? f[0].codes[0] : null; }); if (!c) break; await clickUnit(c); }
          const res = await p.evaluate(() => { const s = ENG().st; return { lock: s.lock, n: s.set.length, sum: s.set.reduce((a, x) => a + x.pop, 0), target: s.target }; });
          const want = await p.evaluate((r) => ENG().score(r.sum, r.target), res);
          must(res.lock && (res.n === 7 || res.n < 7) && (await score()) - before === want, `${h} ${i} 저절로 채점 ${JSON.stringify(res)} ${(await score()) - before}/${want}`);
        } else { // 목표 묶음을 그대로 누르면 100점
          for (const c of info.order.slice(1)) must(await clickUnit(c), `${h} ${i} 누를 자리 없음`);
          must(!(await p.evaluate(() => ENG().st.lock)), `${h} ${i} 단추를 누르기 전에 끝남`);
          await p.click(".ga-done"); await p.waitForTimeout(150);
          must((await score()) - before === 100 && /목표와 약 \d+% 차이예요/.test(await fb()), `${h} ${i} 정답 ${await fb()}`);
          if (i === 0 && h.includes("lv=1")) await p.screenshot({ path: `${OUT}/gather_${vw}_done.png` });
        }
        must(await p.evaluate(() => ENG().st.lock), `${h} ${i} 끝난 뒤 잠김`);
        if (await p.isHidden("#nextBtn")) { errs.push(`✗ ${vw} ${h} ${i} 문제가 안 끝남`); await p.click("#skipBtn"); }
        const nTag = await p.evaluate(() => document.querySelectorAll("#map .tag").length);
        await clickUnit(info.near[0]); must(await p.evaluate((t) => document.querySelectorAll("#map .tag").length === t, nTag), `${h} ${i} 끝난 뒤 누름 무시`);
        await next();
      }
      must(!(await p.isHidden("#result")), `${h} 결과 화면`);
      await p.click("#review button"); await p.waitForTimeout(400);
      must(await p.evaluate(() => document.querySelectorAll(".u.here").length >= 1 && document.querySelectorAll(".u.path").length >= 2 && document.querySelectorAll("#map .tag").length >= 3), `${h} 다시 보기`);
    }
    await p.goto(U + "#find?atlas=korea&lv=1"); await p.waitForTimeout(900); await p.click("#goBtn"); await p.waitForTimeout(500);
    must(await p.evaluate(() => document.querySelectorAll(".u.ga-miss, .u.land-can, .u.path, .u.here, .ga-done").length === 0 && !document.querySelector("#app").classList.contains("has-opts")), "다른 게임에 흔적");
    await p.close();
  }
  await b.close();
  console.log(errs.length ? "오류:\n" + errs.join("\n") : "오류 없음");
  process.exit(errs.length ? 1 : 0);
})();
