// 섞인 글자 이름(js/jumble.js) 점검
//   · 문제 만들기: 섞은 글자를 가나다순으로 놓으면 정답 이름의 글자와 같은지, 원래 이름과 다른지, 범위 안에 같은 글자 구성의 다른 이름이 없는지(수백 문제)
//   · 화면: 답하기 전에 지도·글에 바른 이름이 없는지, 정답 100점·한 번 틀림 60점·두 번 틀림 30점(첫 글자 도움말)·세 번 틀림 0점·모르겠어요 0점
//   · 결과·다시 보기, 다른 게임으로 바꾼 뒤 흔적
// 사용: (저장소 폴더에서) python3 -m http.server 8140 을 켠 뒤 node tests/jumble_test.js <사진 저장 폴더>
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
    // 그 곳의 보이는 점을 누름(없을 만큼 작은 섬이면 엔진의 click 을 직접 부름: 지도를 확대해 누르는 일을 대신)
    const clickUnit = async (c) => {
      const pt = await p.evaluate((c) => { const e = unitBy[c].el, r = e.getBoundingClientRect(); for (let i = 0; i < 900; i++) { const x = r.left + Math.random() * r.width, y = r.top + Math.random() * r.height; if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) continue; if (document.elementFromPoint(x, y) === e) return [x, y]; } return null; }, c);
      if (!pt) { await p.evaluate((c) => ENG().click(unitBy[c]), c); await p.waitForTimeout(100); return "direct"; }
      await p.mouse.click(pt[0], pt[1]); await p.waitForTimeout(120); return "mouse";
    };
    const fb = () => p.textContent("#feedback");
    const wrongCode = (i) => p.evaluate((i) => { const s = ENG().st; const cands = s.s.nodes.filter((n) => n !== s.n && !s.bad.includes(n)); return cands[(i * 7 + s.miss * 3) % cands.length].codes[0]; }, i);
    let direct = 0;
    for (const h of ["#jumble?atlas=korea&lv=1", "#jumble?atlas=korea&lv=2&grp=47", "#jumble?atlas=korea&lv=3", "#jumble?atlas=world&lv=2&grp=af", "#jumble?atlas=world&lv=3"]) {
      await go(h);
      if (vw === 1280) {
        const bad = await p.evaluate(() => { const out = []; let n = 0; const E = ENG();
          for (let r = 0; r < 25; r++) for (const q of E.pool()) { n++; const { s, n: node, mixed } = q.jumble;
            const L = E.lettersOf(node.name);
            if (mixed.split(" ").sort().join("") !== L.slice().sort().join("")) out.push("글자 구성 " + node.name + " " + mixed);
            if (mixed === L.join(" ")) out.push("원래와 같음 " + node.name);
            if (L.length < 3) out.push("짧은 이름 " + node.name);
            if (s.nodes.filter((x) => x !== node && E.keyOf(x.name) === E.keyOf(node.name)).length) out.push("같은 글자 구성 " + node.name);
            if (s.lv === 3 && nameCount[node.name] > 1) out.push("겹치는 이름 " + node.name);
            if (q.title.replace(/ /g, "") === node.name || q.title.includes(node.name) || q.sub) out.push("답이 드러남 " + node.name);
            if (!q.groups[0].every((c) => node.codes.includes(c))) out.push("정답 곳 " + node.name); }
          return { out: out.slice(0, 6), n, cnt: ENG().range().ok.length }; });
        say(h, "만든 문제", bad.n, "낼 수 있는 이름", bad.cnt); bad.out.forEach((x) => errs.push(`✗ ${h} ${x}`));
      }
      const n = await p.evaluate(() => Q.length); must(n === 10, `${h} 문제 수 ${n}`);
      for (let i = 0; i < n; i++) {
        const info = await p.evaluate(() => { const s = ENG().st; return { name: s.n.name, code: s.n.codes[0], title: document.querySelector("#pName").textContent, sub: document.querySelector("#pSub").textContent, tags: document.querySelectorAll("#map .tag").length, ok: document.querySelectorAll(".u.jm-ok").length, tries: document.querySelector("#triesT").textContent, ask: document.querySelector("#pAsk").textContent }; });
        must(info.tags === 0 && info.ok === 0, `${h} ${i} 답하기 전에 이름표·칠 ${info.tags} ${info.ok}`);
        must(info.sub === "" && !info.title.includes(info.name), `${h} ${i} 답하기 전에 바른 이름이 보임 ${info.title} / ${info.sub}`);
        must(info.tries === "기회 3번" && /글자를 바로잡으면/.test(info.ask), `${h} ${i} 기회·안내 ${info.tries} ${info.ask}`);
        if (i === 0 && h.includes("lv=3") && h.includes("korea")) await p.screenshot({ path: `${OUT}/jumble_${vw}_ask.png` });
        const before = +(await p.textContent("#score")), gain = () => p.textContent("#score").then((t) => +t - before);
        let want = 100;
        if (i === 1) { // 한 번 틀리고 맞힘: 60점
          direct += (await clickUnit(await wrongCode(i))) === "direct";
          must(/^여기는 .+(이에요|예요)\.$/.test(await fb()) && (await p.textContent("#triesT")) === "기회 2번", `${h} ${i} 한 번 틀림 글 ${await fb()} / ${await p.textContent("#triesT")}`);
          must(await p.evaluate(() => document.querySelectorAll(".u.wrong").length >= 1), `${h} ${i} 붉은 칠`);
          want = 60;
        } else if (i === 2) { // 두 번 틀리고 맞힘: 30점, 도움말
          direct += (await clickUnit(await wrongCode(i))) === "direct"; direct += (await clickUnit(await wrongCode(i))) === "direct";
          const f = await fb(), first = info.name.replace(/[^가-힣]/g, "")[0];
          must(f.includes(`첫 글자는 '${first}'예요.`), `${h} ${i} 도움말 ${f}`);
          want = 30;
        } else if (i === 3) { // 세 번 틀림: 0점, 정답 보여 줌
          for (let k = 0; k < 3; k++) direct += (await clickUnit(await wrongCode(i))) === "direct";
          must(/^정답은 /.test(await fb()), `${h} ${i} 세 번 틀림 글 ${await fb()}`); want = 0;
        } else if (i === 4) { // 모르겠어요
          await p.click("#skipBtn"); await p.waitForTimeout(150); must(/^정답은 /.test(await fb()), `${h} ${i} 모르겠어요 ${await fb()}`); want = 0;
        }
        if (i !== 3 && i !== 4) { direct += (await clickUnit(info.code)) === "direct"; must(/^맞아요! /.test(await fb()), `${h} ${i} 정답 글 ${await fb()}`); }
        must((await gain()) === want, `${h} ${i} 점수 ${await gain()} (바라는 값 ${want})`);
        const after = await p.evaluate(() => ({ tags: [...document.querySelectorAll("#map .tag text")].map((t) => t.textContent), sub: document.querySelector("#pSub").textContent, ok: document.querySelectorAll(".u.jm-ok").length }));
        must(after.tags.length === 1 && after.tags[0] === info.name && after.sub === info.name && after.ok >= 1, `${h} ${i} 답한 뒤 ${JSON.stringify(after)}`);
        must(/(이에요|예요)\./.test(await fb()), `${h} ${i} 결과 글 ${await fb()}`);
        if (i === 0 && h.includes("lv=3") && h.includes("korea")) await p.screenshot({ path: `${OUT}/jumble_${vw}_done.png` });
        const sc = await p.textContent("#score"); await clickUnit(await wrongCode(i)); must((await p.textContent("#score")) === sc, `${h} ${i} 끝난 뒤 누름이 셈됨`); // 끝난 뒤 누름은 무시
        await next();
      }
      must(!(await p.isHidden("#result")), `${h} 결과 화면`);
      must((await p.textContent("#rScore")).trim() === "690", `${h} 점수 ${await p.textContent("#rScore")}`);
      await p.click("#review button"); await p.waitForTimeout(400);
      must(await p.evaluate(() => document.querySelectorAll("#map .tag").length === 1 && document.querySelectorAll(".u.jm-ok").length >= 1), `${h} 다시 보기`);
    }
    if (direct) say(vw, "작은 곳을 직접 누른 횟수", direct);
    // 다른 게임으로 바꾼 뒤 흔적
    await p.goto(U + "#find?atlas=korea&lv=1"); await p.waitForTimeout(900); await p.click("#goBtn"); await p.waitForTimeout(500);
    must(await p.evaluate(() => document.querySelectorAll(".u.jm-ok, .u.wrong, .tag.jm-tag").length === 0), "다른 게임에 흔적");
    await p.close();
  }
  await b.close();
  console.log(errs.length ? "오류:\n" + errs.join("\n") : "오류 없음");
  process.exit(errs.length ? 1 : 0);
})();
