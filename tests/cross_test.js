// 곧은 길이 지나는 곳(js/cross.js) 점검
//   · 문제 만들기: 시험 화면 안에서 unitAtPoint 로 다시 셈 — 정답이 정말 선 위(점의 8% 이상)에 있는지, 오답 셋이 선·양옆 평행선에 안 걸리는지,
//     보기 넷 가운데 선이 지나는 곳이 딱 하나인지, A·B 가 맞닿지 않는지, 이름이 서로 다른지(수백 문제). 문제 만드는 데 걸린 시간
//   · 화면: 답하기 전에 선·보기 칠·보기 이름표가 없는지, A·B 이름표만 있는지, 정답 100점·오답 0점·모르겠어요 0점, 답한 뒤 선·초록 칠·이름표 여섯
//   · 눌러야 할 곳(A·B·보기 네 곳)이 화면 안에 있는지, 결과·다시 보기, 다른 게임으로 바꾼 뒤 흔적
// 사용: (저장소 폴더에서) python3 -m http.server 8140 을 켠 뒤 node tests/cross_test.js <사진 저장 폴더>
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
    const fb = () => p.textContent("#feedback");
    for (const h of ["#cross?atlas=korea&lv=1", "#cross?atlas=korea&lv=2&grp=47", "#cross?atlas=korea&lv=3"]) {
      await go(h);
      if (vw === 1280) {
        const r = await p.evaluate(() => {
          const out = []; let n = 0, tmax = 0, tsum = 0, runs = 0; const E = ENG(), s0 = E.range();
          // 독립 셈: 선(off 만큼 옆으로 옮긴)에 점 200개를 찍어 들어 있는 곳(범위 안)의 점 수
          const count = (a, b, off) => { const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy), m = new Map();
            for (let i = 0; i < 200; i++) { const t = (i + 0.5) / 200, u = unitAtPoint(a.x + dx * t - (dy / len) * off, a.y + dy * t + (dx / len) * off); if (!u) continue; const k = s0.groupLv ? u.g : u.c; m.set(k, (m.get(k) || 0) + 1); } return m; };
          for (let r = 0; r < 12; r++) {
            const t0 = performance.now(), P = E.pool(), dt = performance.now() - t0; tmax = Math.max(tmax, dt); tsum += dt; runs++;
            if (P.length < 8) out.push("문제 수 " + P.length);
            for (const q of P) { n++; const { a, b, right, opts, pass } = q.cross, d = Math.hypot(a.x - b.x, a.y - b.y);
              const main = count(a, b, 0), l1 = count(a, b, d * 0.03), l2 = count(a, b, -d * 0.03);
              const need = (k) => (main.get(k) || 0) >= 16 && k !== a.key && k !== b.key;
              if (!need(right.key)) out.push(`정답이 선 위에 없음 ${q.label} ${right.name} ${main.get(right.key)}`);
              const good = opts.filter((o) => need(o.key));
              if (good.length !== 1 || good[0] !== right) out.push(`선이 지나는 보기 ${good.length} ${q.label}`);
              opts.filter((o) => o !== right).forEach((o) => { if (main.has(o.key) || l1.has(o.key) || l2.has(o.key)) out.push(`오답이 선에 걸림 ${q.label} ${o.name}`); });
              if (opts.length !== 4 || new Set(opts.map((o) => o.name)).size !== 4) out.push("보기 이름 " + q.label);
              if (a.nb.includes(b.key)) out.push("A·B 맞닿음 " + q.label);
              if (opts.some((o) => o === a || o === b)) out.push("보기에 A·B " + q.label);
              if (a.name === b.name || opts.some((o) => o.name === a.name || o.name === b.name)) out.push("A·B 이름 겹침 " + q.label);
              if (!pass.includes(right) || pass.some((x) => !need(x.key))) out.push("지나는 곳 목록 " + q.label);
              if (!/^지나는 곳: /.test(q.ex) || q.ex.split(" → ").length !== pass.length) out.push("해설 " + q.ex);
              if (s0.lv === 3 && (d < s0.diag * 0.12 - 1e-6 || d > s0.diag * 0.45 + 1e-6)) out.push("거리 " + q.label);
              if (/undefined|null/.test(q.title + q.ex)) out.push("글 " + q.title); }
          }
          return { out: out.slice(0, 8), n, avg: tsum / runs, tmax }; });
        say(h, "만든 문제", r.n, "한 판 문제 만드는 데 평균", Math.round(r.avg), "ms, 가장 오래", Math.round(r.tmax), "ms");
        if (r.tmax / 2 > 2000) errs.push(`✗ ${h} 문제 만들기가 느림 ${Math.round(r.tmax)}ms (한 판 pool 기준)`);
        r.out.forEach((x) => errs.push(`✗ ${h} ${x}`));
      }
      const n = await p.evaluate(() => Q.length); must(n === 8, `${h} 문제 수 ${n}`);
      for (let i = 0; i < n; i++) {
        const info = await p.evaluate(() => { const s = ENG().st, m = s.m, rb = document.querySelector("#reportBtn").getBoundingClientRect(), pn = document.querySelector("#panel").getBoundingClientRect(), mm = svg.getScreenCTM();
          const hid = [m.a, m.b, ...m.opts].filter((n) => { const q = new DOMPoint(n.x, n.y).matrixTransform(mm); const inR = (r, pad) => q.x > r.left - pad && q.x < r.right + pad && q.y > r.top - pad && q.y < r.bottom + pad; return q.x < 0 || q.y < 0 || q.x > innerWidth || q.y > innerHeight || inR(pn, 0) || inR(rb, 0); }).map((n) => n.name);
          return { tags: [...document.querySelectorAll("#map .tag text")].map((t) => t.textContent), names: [m.a.name, m.b.name], line: document.querySelectorAll(".cr-line").length, pass: document.querySelectorAll(".u.cr-pass").length,
            here: document.querySelectorAll(".u.here").length, bside: document.querySelectorAll(".u.bside").length, opts: [...document.querySelectorAll("#ansOpts .opt")].map((x) => x.textContent), right: m.right.key, rightName: m.right.name, wrongKey: m.opts.find((o) => o !== m.right).key, hid, title: document.querySelector("#pName").textContent, optBox: !document.querySelector("#ansBox").hidden }; });
        must(info.line === 0 && info.pass === 0, `${h} ${i} 답하기 전에 선·칠 ${info.line} ${info.pass}`);
        must(info.tags.slice().sort().join() === info.names.slice().sort().join(), `${h} ${i} 답하기 전 이름표 ${info.tags}`);
        must(info.here > 0 && info.bside > 0 && info.opts.length === 4 && info.optBox, `${h} ${i} A·B 칠·보기 ${info.here} ${info.bside} ${info.opts}`);
        must(/에서 .+까지 곧게 가면$/.test(info.title), `${h} ${i} 제목 ${info.title}`);
        must(info.hid.length === 0, `${h} ${i} 화면 밖·단추에 가려진 곳 ${info.hid}`);
        if (i === 0 && h.includes("lv=3")) await p.screenshot({ path: `${OUT}/cross_${vw}_ask.png` });
        const before = +(await p.textContent("#score")), gain = async () => +(await p.textContent("#score")) - before;
        let want = 100;
        if (i === 1) { await p.click(`#ansOpts .opt[data-k="${info.wrongKey}"]`); want = 0; must(/^아쉬워요\. 곧은 길은 /.test(await fb()), `${h} ${i} 오답 글 ${await fb()}`); must(await p.evaluate(() => document.querySelectorAll("#ansOpts .opt.wrong").length === 1 && document.querySelectorAll("#ansOpts .opt.right").length === 1), `${h} ${i} 보기 표시`); }
        else if (i === 2) { await p.click("#skipBtn"); want = 0; must(/^곧은 길은 /.test(await fb()), `${h} ${i} 모르겠어요 글 ${await fb()}`); }
        else { await p.click(`#ansOpts .opt[data-k="${info.right}"]`); must(/^맞아요! 곧은 길은 /.test(await fb()), `${h} ${i} 정답 글 ${await fb()}`); }
        await p.waitForTimeout(150);
        must((await gain()) === want, `${h} ${i} 점수 ${await gain()} (바라는 값 ${want})`);
        const after = await p.evaluate(() => ({ tags: document.querySelectorAll("#map .tag").length, line: document.querySelectorAll(".cr-line").length, pass: document.querySelectorAll(".u.cr-pass").length, ex: document.querySelector("#feedback .ex") && document.querySelector("#feedback .ex").textContent, dis: [...document.querySelectorAll("#ansOpts .opt")].every((x) => x.disabled) }));
        must(after.tags === 6 && after.line === 1 && after.pass >= 1 && /^지나는 곳: /.test(after.ex || "") && after.dis, `${h} ${i} 답한 뒤 ${JSON.stringify(after)}`);
        must(after.ex && after.ex.includes(info.rightName), `${h} ${i} 해설에 정답 ${after.ex}`);
        if (i === 0 && h.includes("lv=3")) await p.screenshot({ path: `${OUT}/cross_${vw}_done.png` });
        const sc = await p.textContent("#score"); await p.evaluate((k) => document.querySelector(`#ansOpts .opt[data-k="${k}"]`).click(), info.right); must((await p.textContent("#score")) === sc, `${h} ${i} 끝난 뒤 누름이 셈됨`); // 끝난 뒤 누름은 무시
        await next();
      }
      must(!(await p.isHidden("#result")), `${h} 결과 화면`);
      must((await p.textContent("#rScore")).trim() === "600", `${h} 점수 ${await p.textContent("#rScore")}`);
      await p.click("#review button"); await p.waitForTimeout(400);
      must(await p.evaluate(() => document.querySelectorAll("#map .tag").length === 6 && document.querySelectorAll(".cr-line").length === 1 && document.querySelectorAll(".u.cr-pass").length >= 1), `${h} 다시 보기`);
    }
    // 다른 게임으로 바꾼 뒤 흔적
    await p.goto(U + "#find?atlas=korea&lv=1"); await p.waitForTimeout(900); await p.click("#goBtn"); await p.waitForTimeout(500);
    must(await p.evaluate(() => document.querySelectorAll(".u.cr-pass, .cr-line, .u.bside, .tag.cr-right, #ansOpts .opt").length === 0 && !document.querySelector("#app").classList.contains("has-opts")), "다른 게임에 흔적");
    await p.close();
  }
  await b.close();
  console.log(errs.length ? "오류:\n" + errs.join("\n") : "오류 없음");
  process.exit(errs.length ? 1 : 0);
})();
