// 가장 북쪽은 어디(js/edge.js) 점검
//   · 문제 만들기: 수백 문제를 자료(가운데점)로 다시 셈 — 정답이 정말 그 방향 으뜸인지, 으뜸·둘째 차이가 범위 길이의 4% 이상인지,
//     네 곳 이름이 서로 다른지, 세계 지도에 동·서 문제가 없는지
//   · 화면: 답하기 전 지도에 칠·이름표·점·점선이 없고 보기 단추 4개가 자리에 있는지, 맞히면 100점·틀리면 0점·모르겠어요 0점,
//     답한 뒤 네 곳 칠·이름표·정답 곳을 지나는 점선(북·남은 가로, 동·서는 세로), 끝난 뒤 누름 무시
//   · 결과·다시 보기, 다른 게임으로 바꾼 뒤 흔적
// 사용: (저장소 폴더에서) python3 -m http.server 8140 을 켠 뒤 node tests/edge_test.js <사진 저장 폴더>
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
    const score = async () => +(await p.textContent("#score"));
    for (const h of ["#edge?atlas=korea&lv=1", "#edge?atlas=korea&lv=2&grp=47", "#edge?atlas=korea&lv=3", "#edge?atlas=world&lv=2&grp=af", "#edge?atlas=world&lv=3"]) {
      await go(h);
      if (vw === 1280) {
        const r = await p.evaluate(() => { const E = ENG(), out = []; let n = 0; const dirsSeen = {}, world = M.id === "world";
          for (let k = 0; k < 40; k++) for (const q of E.pool()) { n++; const { s, four, ans, d, span } = q.edge; dirsSeen[d] = (dirsSeen[d] || 0) + 1;
            if (four.length !== 4 || new Set(four.map((x) => x.full)).size !== 4) out.push("이름 " + q.label);
            if (!four.includes(ans)) out.push("정답이 네 곳 밖 " + q.label);
            if (world && (d === "e" || d === "w")) out.push("세계에 동·서 " + q.label);
            // 다시 셈: 방향 값
            const v = (x) => (d === "n" ? -x.y : d === "s" ? x.y : d === "e" ? x.x : -x.x), o = four.slice().sort((a, b) => v(b) - v(a));
            const len = d === "n" || d === "s" ? s.box.height : s.box.width;
            if (o[0] !== ans) out.push("정답이 으뜸 아님 " + q.label);
            if (v(o[0]) - v(o[1]) < 0.04 * len - 1e-9) out.push(`차이 ${((v(o[0]) - v(o[1])) / len).toFixed(3)} ${q.label}`);
            if (Math.abs(len - span) > 1e-6) out.push("길이 " + q.label);
            if (!/^가장 (북|남|동|서)쪽은 어디일까요\?$/.test(q.title) || /undefined|null/.test(q.label + q.sub + q.askText)) out.push("글 " + q.title); }
          return { out: out.slice(0, 6), n, dirsSeen }; });
        say(h, "만든 문제", r.n, JSON.stringify(r.dirsSeen)); r.out.forEach((x) => errs.push(`✗ ${h} ${x}`)); must(r.n >= 200, `${h} 문제 수 ${r.n}`);
      }
      const n = await p.evaluate(() => Q.length); must(n === 10, `${h} 문제 수 ${n}`);
      let expect = 0;
      for (let i = 0; i < n; i++) {
        const info = await p.evaluate(() => { const s = ENG().st, e = s.q.edge, bt = [...document.querySelectorAll("#ansOpts .opt")], ab = document.querySelector("#ansBox").getBoundingClientRect();
          return { names: e.four.map((x) => x.full), keys: e.four.map((x) => x.key), ans: e.ans.key, ansName: e.ans.full, d: e.d, btn: bt.map((x) => x.textContent), btnOk: bt.every((x) => x.getBoundingClientRect().height > 30 && x.getBoundingClientRect().bottom <= innerHeight + 1),
            tags: document.querySelectorAll("#map .tag").length, pins: document.querySelectorAll("#map .pin").length, lines: document.querySelectorAll("#map .ed-line").length, paint: document.querySelectorAll(".u.here, .u.ed-o").length,
            title: document.querySelector("#pName").textContent, ask: document.querySelector("#pAsk").textContent, opts: document.querySelector("#app").classList.contains("has-opts") }; });
        must(info.tags === 0 && info.pins === 0 && info.lines === 0 && info.paint === 0, `${h} ${i} 답하기 전에 지도에 표시 ${info.tags}/${info.pins}/${info.lines}/${info.paint}`);
        must(info.btn.length === 4 && info.btn.slice().sort().join() === info.names.slice().sort().join(), `${h} ${i} 보기 ${info.btn}`); must(info.btnOk, `${h} ${i} 보기 단추가 화면 밖`); must(info.opts, `${h} ${i} has-opts`);
        must(/^가장 (북|남|동|서)쪽은 어디일까요\?$/.test(info.title) && info.ask.startsWith("네 곳 가운데 가장"), `${h} ${i} 글 ${info.title}|${info.ask}`);
        if (i === 0 && h.includes("korea&lv=3")) await p.screenshot({ path: `${OUT}/edge_${vw}_ask.png` });
        const before = await score(), btns = p.locator("#ansOpts .opt");
        if (i === 1) { const wrong = info.keys.findIndex((k) => k !== info.ans); await btns.nth(wrong).click(); await p.waitForTimeout(150); must((await score()) === before && (await fb()).startsWith("아쉬워요"), `${h} ${i} 오답 ${await fb()}`);
          must(await p.evaluate(() => document.querySelectorAll("#ansOpts .opt.wrong").length === 1 && document.querySelectorAll("#ansOpts .opt.right").length === 1), `${h} ${i} 오답 표시`); }
        else if (i === 2) { await p.click("#skipBtn"); await p.waitForTimeout(150); must((await score()) === before && /가장 .쪽은/.test(await fb()), `${h} ${i} 모르겠어요 ${await fb()}`); }
        else { const right = info.keys.indexOf(info.ans); await btns.nth(right).click(); await p.waitForTimeout(150); must((await score()) - before === 100 && (await fb()).startsWith("맞아요"), `${h} ${i} 정답 ${(await score()) - before} ${await fb()}`); expect += 100; }
        // 답한 뒤: 네 곳 칠·이름표·점선
        const after = await p.evaluate(() => { const e = ENG().st.q.edge, ln = document.querySelector("#map .ed-line"), dd = ln ? ln.getAttribute("d").match(/-?[\d.]+/g).map(Number) : [];
          return { tags: [...document.querySelectorAll("#map .tag text")].map((t) => t.textContent).sort(), names: e.four.map((x) => x.full).sort(), here: document.querySelectorAll(".u.here").length, ao: document.querySelectorAll(".u.ed-o").length,
            lines: document.querySelectorAll("#map .ed-line").length, dd, d: e.d, ax: e.ans.x, ay: e.ans.y, dis: [...document.querySelectorAll("#ansOpts .opt")].every((x) => x.disabled), tries: document.querySelector("#triesT").textContent,
            wantHere: e.ans.codes.length, wantO: e.four.filter((x) => x !== e.ans).reduce((a, x) => a + x.codes.length, 0) }; });
        must(after.tags.join() === after.names.join(), `${h} ${i} 이름표 ${after.tags}`); must(after.here === after.wantHere && after.ao === after.wantO, `${h} ${i} 칠 ${after.here}/${after.ao}`);
        const horiz = after.d === "n" || after.d === "s";
        must(after.lines === 1 && after.dd.length === 4 && (horiz ? Math.abs(after.dd[1] - after.ay) < 1e-6 && Math.abs(after.dd[3] - after.ay) < 1e-6 && after.dd[0] !== after.dd[2] : Math.abs(after.dd[0] - after.ax) < 1e-6 && Math.abs(after.dd[2] - after.ax) < 1e-6 && after.dd[1] !== after.dd[3]), `${h} ${i} 점선 ${after.dd} ${after.d}`);
        must(after.dis && /곳의 가운데를 기준으로 견줘요/.test(after.tries), `${h} ${i} 단추 잠김·기준 글 ${after.tries}`);
        if (i === 0 && h.includes("korea&lv=3")) await p.screenshot({ path: `${OUT}/edge_${vw}_done.png` });
        if (i === 0 && h.includes("world&lv=3")) await p.screenshot({ path: `${OUT}/edge_${vw}_world.png` });
        const s2 = await score(); await btns.nth(0).click({ force: true }).catch(() => {}); await p.waitForTimeout(100); must((await score()) === s2, `${h} ${i} 끝난 뒤 누름이 점수에 들어감`);
        await next();
      }
      must(!(await p.isHidden("#result")), `${h} 결과 화면`);
      must((await p.textContent("#rScore")).trim() === String(expect), `${h} 점수 ${await p.textContent("#rScore")} / ${expect}`);
      await p.waitForTimeout(800); await p.click("#review button"); await p.waitForTimeout(400); // 「다음 문제」를 누른 직후의 연타 막기(0.7초)를 지나서
      must(await p.evaluate(() => document.querySelectorAll("#map .tag").length === 4 && document.querySelectorAll(".u.here").length > 0 && document.querySelectorAll("#map .ed-line").length === 1), `${h} 다시 보기`);
    }
    await p.goto(U + "#find?atlas=korea&lv=1"); await p.waitForTimeout(900); await p.click("#goBtn"); await p.waitForTimeout(500);
    must(await p.evaluate(() => document.querySelectorAll(".u.here, .u.ed-o, .ed-line, .pin, #ansOpts .opt").length === 0), "다른 게임에 흔적");
    await p.close();
  }
  await b.close();
  console.log(errs.length ? "오류:\n" + errs.join("\n") : "오류 없음");
  process.exit(errs.length ? 1 : 0);
})();
