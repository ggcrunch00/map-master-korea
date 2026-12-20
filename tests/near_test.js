// 가장 가까운 곳(js/near.js) 점검
//   · 문제 만들기: 수백 문제를 가운데점 거리로 다시 셈(가장 가까운 곳이 둘째의 85% 이하, 가장 먼 보기가 4배 이하, 이름 겹침 없음, 세계는 가로 거리 45% 넘는 짝 없음, 맞닿지 않은 정답이 섞임)
//   · 화면: 답하기 전에는 기준 곳 말고 칠·이름표·선이 없음, 정답은 100점·오답은 0점·모르겠어요 0점, 답한 뒤 네 곳 칠·이름표("이름 · 약 N km")·선 다섯 개(정답 굵게)
//   · 끝난 뒤 누름 무시, 결과·다시 보기, 다른 게임으로 바꾼 뒤 흔적
// 사용: (저장소 폴더에서) python3 -m http.server 8140 을 켠 뒤 node tests/near_test.js <사진 저장 폴더>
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
    const fb = () => p.textContent("#feedback"), score = async () => +(await p.textContent("#score"));
    for (const h of ["#near?atlas=korea&lv=1", "#near?atlas=korea&lv=2&grp=47", "#near?atlas=korea&lv=3", "#near?atlas=world&lv=2&grp=af", "#near?atlas=world&lv=3"]) {
      await go(h);
      const world = h.includes("world"), lv1 = h.includes("lv=1");
      if (vw === 1280) {
        const bad = await p.evaluate(() => { const out = [], E = ENG(); let n = 0, far = 0;
          const km = (a, c) => (M.id === "world" ? window.ENGINES.hot.km(a, c) : Math.hypot(a.x - c.x, a.y - c.y) * M.geo.km);
          for (let r = 0; r < 40; r++) for (const q of E.pool()) { n++; const { A, B, opts } = q.near;
            const ds = opts.map((o) => km(A, o)).sort((x, y) => x - y), dB = km(A, B);
            if (opts.length !== 4 || !opts.includes(B)) out.push("보기 꼴 " + q.label);
            if (Math.abs(ds[0] - dB) > 1e-6) out.push("정답이 가장 가깝지 않음 " + q.label);
            if (!(ds[0] <= 0.85 * ds[1])) out.push(`둘째와 너무 비슷 ${q.label} ${ds}`);
            if (!(ds[3] <= 4 * ds[0])) out.push(`가장 먼 보기가 4배 넘음 ${q.label} ${ds}`);
            const names = [A, ...opts].map((o) => o.name); if (new Set(names).size !== 5) out.push("이름 겹침 " + names);
            if (opts.some((o) => o === A || o.key === A.key)) out.push("보기에 기준 곳 " + q.label);
            if (M.id === "world" && opts.some((o) => Math.abs(o.x - A.x) > M.w * 0.45)) out.push("날짜 변경선 건너 짝 " + q.label);
            if (!A.nb.includes(B.key)) far++; }
          return { out: out.slice(0, 6), n, far }; });
        say(h, "만든 문제", bad.n, "정답이 맞닿지 않은 곳", bad.far); bad.out.forEach((x) => errs.push(`✗ ${h} ${x}`));
        must(bad.n >= 100, `${h} 만든 문제가 적음 ${bad.n}`);
        if (!lv1 || true) must(bad.far / bad.n >= 0.25, `${h} 맞닿지 않은 정답이 적음 ${bad.far}/${bad.n}`);
      }
      const n = await p.evaluate(() => Q.length); must(n === 10, `${h} 문제 수 ${n}`);
      for (let i = 0; i < n; i++) {
        const info = await p.evaluate(() => { const s = ENG().st, q = s.q, hereN = document.querySelectorAll(".u.here").length, A = s.A;
          const r = svg.getBoundingClientRect(), m = svg.getScreenCTM(), pt = new DOMPoint(A.x, A.y).matrixTransform(m);
          return { title: document.querySelector("#pName").textContent, name: A.name, right: s.B.key, rightName: s.B.name, wrong: s.opts.filter((o) => o !== s.B).map((o) => o.key), opts: document.querySelectorAll("#ansOpts .opt").length,
            painted: document.querySelectorAll(".u.near-ok, .u.near-opt").length, lines: document.querySelectorAll(".near-line").length, tags: document.querySelectorAll("#map .tag").length, hereN, hereOk: A.codes.length === hereN,
            sub: document.querySelector("#triesT").textContent, inView: pt.x > r.left && pt.x < r.right && pt.y > r.top && pt.y < r.bottom,
            dist: s.opts.map((o) => Math.round(ENG().km(A, o))), keys: s.opts.map((o) => o.key) }; });
        must(info.painted === 0 && info.lines === 0 && info.tags === 1 && info.hereOk, `${h} ${i} 답하기 전에 칠·이름표가 보임 ${JSON.stringify(info)}`);
        must(info.opts === 4 && info.title === `${info.name}에서 가장 가까운 곳은?` && /곳의 가운데끼리 잰 직선거리예요/.test(info.sub) && info.inView, `${h} ${i} 처음 모습 ${JSON.stringify(info)}`);
        const before = await score();
        if (i === 0 && !world && !h.includes("lv=2")) await p.screenshot({ path: `${OUT}/near_${vw}_ask${lv1 ? "" : "3"}.png` });
        if (i === 0 && lv1) await p.screenshot({ path: `${OUT}/near_${vw}_ask.png` });
        if (i === 0 && world && h.includes("lv=3")) await p.screenshot({ path: `${OUT}/near_${vw}_askW.png` });
        if (i === 1) { // 오답: 0점
          await p.click(`#ansOpts .opt[data-k="${info.wrong[0]}"]`); await p.waitForTimeout(250);
          must((await score()) === before && /아쉬워요\. 가장 가까운 곳은 .*\(약 .*km\)이에요/.test(await fb()), `${h} ${i} 오답 ${await fb()}`);
        } else if (i === 2) { // 모르겠어요
          await p.click("#skipBtn"); await p.waitForTimeout(250);
          must((await score()) === before && /가장 가까운 곳은 .*이에요/.test(await fb()), `${h} ${i} 모르겠어요 ${await fb()}`);
        } else { // 정답: 100점
          await p.click(`#ansOpts .opt[data-k="${info.right}"]`); await p.waitForTimeout(250);
          must((await score()) - before === 100 && /^맞아요! 가장 가까운 곳은 .*\(약 [\d,]+km\)이에요\.$/.test(await fb()), `${h} ${i} 정답 ${before} ${await fb()}`);
        }
        const after = await p.evaluate(() => { const s = ENG().st, A = s.A, r = svg.getBoundingClientRect(), m = svg.getScreenCTM();
          const inside = [A, ...s.opts].filter((n) => { const q = new DOMPoint(n.x, n.y).matrixTransform(m); return q.x > r.left && q.x < r.right && q.y > r.top && q.y < r.bottom; }).length;
          return { ok: document.querySelectorAll(".u.near-ok").length, opt: document.querySelectorAll(".u.near-opt").length, best: document.querySelectorAll(".near-line.best").length, lines: document.querySelectorAll(".near-line").length,
            tags: [...document.querySelectorAll("#map .tag text")].map((t) => t.textContent), inside, lock: s.lock, right: document.querySelectorAll("#ansOpts .opt.right").length, dis: [...document.querySelectorAll("#ansOpts .opt")].every((x) => x.disabled) }; });
        must(after.ok >= 1 && after.opt >= 3, `${h} ${i} 칠한 곳 ${after.ok}/${after.opt}`);
        must(after.best === 1 && after.lines === 4 && after.tags.length === 5 && after.tags.filter((t) => / · 약 [\d,]+km$/.test(t)).length === 4 && after.right === 1 && after.dis && after.lock, `${h} ${i} 답한 뒤 모습 ${JSON.stringify(after)}`);
        must(after.inside === 5, `${h} ${i} 다섯 곳이 화면 밖 ${after.inside}`);
        if (i === 0 && lv1) await p.screenshot({ path: `${OUT}/near_${vw}_done.png` });
        if (i === 3 && !lv1 && !world) await p.screenshot({ path: `${OUT}/near_${vw}_done3.png` });
        if (i === 3 && world && h.includes("lv=3")) await p.screenshot({ path: `${OUT}/near_${vw}_doneW.png` });
        await p.evaluate((k) => document.querySelector(`#ansOpts .opt[data-k="${k}"]`) && document.querySelector(`#ansOpts .opt[data-k="${k}"]`).click(), info.wrong[1]); // 끝난 뒤 누름은 무시(단추가 잠김)
        if (await p.isHidden("#nextBtn")) { errs.push(`✗ ${vw} ${h} ${i} 문제가 안 끝남`); await p.click("#skipBtn"); }
        const sc2 = await score(); await p.waitForTimeout(100); must(sc2 === (await score()), `${h} ${i} 끝난 뒤 점수 바뀜`);
        await next();
      }
      must(!(await p.isHidden("#result")), `${h} 결과 화면`);
      await p.waitForTimeout(900); await p.click("#review button"); await p.waitForTimeout(500);
      must(await p.evaluate(() => document.querySelectorAll(".near-line.best").length === 1 && document.querySelectorAll(".near-line").length === 4 && document.querySelectorAll("#map .tag").length === 5 && document.querySelectorAll(".u.near-ok").length >= 1), `${h} 다시 보기`);
    }
    await p.goto(U + "#find?atlas=korea&lv=1"); await p.waitForTimeout(900); await p.click("#goBtn"); await p.waitForTimeout(500);
    must(await p.evaluate(() => document.querySelectorAll(".u.near-ok, .u.near-opt, .u.here, .near-line").length === 0 && !document.querySelector("#app").classList.contains("has-opts") && document.querySelectorAll("#ansOpts .opt").length === 0), "다른 게임에 흔적");
    await p.close();
  }
  await b.close();
  console.log(errs.length ? "오류:\n" + errs.join("\n") : "오류 없음");
  process.exit(errs.length ? 1 : 0);
})();
