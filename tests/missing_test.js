// 빠진 이름 찾기(js/missing.js) 점검
//   · 문제 만들기: K곳 이름이 서로 다른지, 목록에 정답 이름이 없는지, 나머지가 모두 있는지, 목록이 가나다순인지(지도·단계마다 수백 문제)
//   · 화면: 답하기 전 지도에 이름표가 없는지, K곳이 화면 안에 있는지, 한 번에 맞히면 100점, 한 번 틀리고 맞히면 60점, 두 번 틀리고 30점,
//     세 번 틀리면 0점(정답 보임), 칠한 곳 밖을 눌러도 기회가 안 줄어드는지, 틀린 이름에 줄이 그어지는지, 모르겠어요, 끝난 뒤 누름 무시
//   · 결과·다시 보기, 다른 게임으로 바꾼 뒤 흔적
// 사용: (저장소 폴더에서) python3 -m http.server 8140 을 켠 뒤 node tests/missing_test.js <사진 저장 폴더>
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
    // 지금 보기 그대로 그 곳의 보이는 점을 누름(칠한 곳이 모두 화면 안에 있어야 함). 보이는 점이 없을 만큼 작은 곳(섬)은 이름표 자리(가운데점)를 누름
    const clickUnit = async (c) => {
      const pt = await p.evaluate((c) => { const e = unitBy[c].el, r = e.getBoundingClientRect(); for (let i = 0; i < 900; i++) { const x = r.left + Math.random() * r.width, y = r.top + Math.random() * r.height; if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) continue; if (document.elementFromPoint(x, y) === e) return [x, y]; } return null; }, c);
      if (!pt) { const c2 = await p.evaluate((c) => { const n = ENG().st.all.find((x) => x.codes.includes(c)), q = new DOMPoint(n.x, n.y).matrixTransform(svg.getScreenCTM()); return [q.x, q.y]; }, c); await p.mouse.click(c2[0], c2[1]); await p.waitForTimeout(120); return true; }
      await p.mouse.click(pt[0], pt[1]); await p.waitForTimeout(120); return true;
    };
    const fb = () => p.textContent("#feedback"), score = async () => +(await p.textContent("#score"));
    for (const h of ["#missing?atlas=korea&lv=1", "#missing?atlas=korea&lv=2&grp=11", "#missing?atlas=korea&lv=2&grp=47", "#missing?atlas=world&lv=2&grp=af", "#missing?atlas=world&lv=2&grp=oc"]) {
      await go(h);
      if (vw === 1280) {
        const bad = await p.evaluate(() => { const out = []; let n = 0; const E = ENG();
          for (let r = 0; r < 40; r++) for (const q of E.pool()) { n++; const { s, all, miss, names } = q.missing, K = Math.min(12, s.nodes.length);
            if (all.length !== K || new Set(all.map((x) => x.name)).size !== K) out.push("K곳 이름 " + all.map((x) => x.name));
            if (!all.includes(miss) || names.includes(miss.name)) out.push("정답이 목록에 있음 " + miss.name);
            if (names.length !== K - 1 || !all.filter((x) => x !== miss).every((x) => names.includes(x.name))) out.push("나머지가 다 있지 않음 " + q.label);
            if (names.join() !== names.slice().sort((a, b) => a.localeCompare(b, "ko")).join()) out.push("가나다순 아님");
            if (G.lv === 2 && !all.every((x) => x.codes.every((c) => unitBy[c].g === curGrp()))) out.push("고른 묶음 밖의 곳");
            // 가까이 모임: 칠한 곳 밖 어느 곳도 (가장 가까운 씨앗 기준)… 씨앗은 알 수 없으니, 칠한 곳 가운데 한 곳에서 본 K번째 가까운 곳이 모두 안에 드는지 확인
            if (!all.some((sd) => { const d = (x) => Math.hypot(x.x - sd.x, x.y - sd.y), far = Math.max(...all.map(d)); return s.nodes.every((x) => all.includes(x) || d(x) >= far - 1e-9 || s.nodes.filter((y) => y.name === x.name).length > 1 || all.some((y) => y.name === x.name)); })) out.push("가까이 모인 곳이 아님 " + q.label);
            if (/undefined|null/.test(q.label + q.sub + q.askText)) out.push("글 " + q.label); }
          return { out: [...new Set(out)].slice(0, 6), n }; });
        say(h, "만든 문제", bad.n); bad.out.forEach((x) => errs.push(`✗ ${h} ${x}`));
      }
      const n = await p.evaluate(() => Q.length); must(n === 5, `${h} 문제 수 ${n}`);
      let total = 0;
      for (let i = 0; i < n; i++) {
        const info = await p.evaluate(() => { const s = ENG().st, R = svg.getBoundingClientRect();
          const out = s.all.filter((x) => x.codes.every((c) => { const r = unitBy[c].el.getBoundingClientRect(); return r.right < R.left || r.left > R.right || r.bottom < R.top || r.top > R.bottom; })).length;
          const wrong = s.all.filter((x) => x !== s.gone).map((x) => x.codes[0]); // 틀린 곳으로 누를 곳
          const chips = [...document.querySelectorAll(".ms-chip")].map((c) => c.textContent);
          const outside = [...document.querySelectorAll(".u")].filter((e) => !e.classList.contains("ms-in") && !e.classList.contains("off")).map((e) => e.dataset.c);
          return { tags: document.querySelectorAll("#map .tag").length, out, ans: s.gone.codes[0], ansName: s.gone.name, wrong, chips, K: s.all.length, inN: document.querySelectorAll(".u.ms-in").length, outside, tries: document.querySelector("#triesT").textContent, nm: document.querySelector("#pName").textContent, ask: document.querySelector("#pAsk").textContent }; });
        must(info.tags === 0, `${h} ${i} 답하기 전 이름표 ${info.tags}`); must(info.out === 0, `${h} ${i} 화면 밖에 있는 곳 ${info.out}`);
        must(info.chips.length === info.K - 1 && !info.chips.includes(info.ansName), `${h} ${i} 목록 ${info.chips}`);
        must(info.inN > 0 && info.tries === "기회 3번", `${h} ${i} 처음 상태 ${info.inN} ${info.tries}`);
        must(info.nm === "이름이 빠진 곳은 어디일까요?" && /목록에 이름이 없는 한 곳/.test(info.ask), `${h} ${i} 제목 ${info.nm} / ${info.ask}`);
        if (i === 0 && h.includes("korea&lv=2&grp=47")) await p.screenshot({ path: `${OUT}/missing_${vw}_ask.png` });
        if (i === 0 && h.includes("world")) await p.screenshot({ path: `${OUT}/missing_${vw}_world_ask.png` });
        const before = await score(); let want;
        if (i === 0) { // 한 번에: 100점
          want = 100; await clickUnit(info.ans);
        } else if (i === 1) { // 칠한 곳 밖 누름(기회 그대로) → 한 번 틀림(줄 긋기) → 같은 곳 또 누름(한 번만) → 정답: 60점
          want = 60;
          const o = await p.evaluate(() => { const E = ENG(), s = E.st; const cand = M.units.filter((u) => !s.all.some((x) => x.codes.includes(u.c))); for (const u of cand) { const r = u.el.getBoundingClientRect(); for (let k = 0; k < 200; k++) { const x = r.left + Math.random() * r.width, y = r.top + Math.random() * r.height; if (x > 0 && y > 0 && x < innerWidth && y < innerHeight && document.elementFromPoint(x, y) === u.el) return [x, y]; } } return null; });
          if (o) { await p.mouse.click(o[0], o[1]); await p.waitForTimeout(150); must((await p.textContent("#triesT")) === "기회 3번" && /옅게 칠한 곳 가운데에서 골라요|./.test(await fb()), `${h} ${i} 칠한 곳 밖 누름`); }
          await clickUnit(info.wrong[0]);
          const w = await p.evaluate(() => ({ cut: [...document.querySelectorAll(".ms-chip.ms-cut")].map((c) => c.textContent), tags: document.querySelectorAll("#map .tag").length, tries: document.querySelector("#triesT").textContent, no: document.querySelectorAll(".u.ms-no").length }));
          must(w.cut.length === 1 && w.tags === 1 && w.tries === "기회 2번" && w.no >= 1 && /^여기는 .+ 목록에 있어요\.$/.test(await fb()), `${h} ${i} 한 번 틀림 ${JSON.stringify(w)} ${await fb()}`);
          await clickUnit(info.wrong[0]); must((await p.textContent("#triesT")) === "기회 2번", `${h} ${i} 같은 곳 또 누름`);
          await clickUnit(info.ans);
        } else if (i === 2) { // 세 번 틀리기: 0점, 정답 보임
          want = 0; for (let k = 0; k < 3; k++) await clickUnit(info.wrong[k]);
        } else if (i === 3) { // 모르겠어요
          want = 0; await p.click("#skipBtn"); await p.waitForTimeout(150);
        } else { // 두 번 틀리고 정답: 30점
          want = 30; await clickUnit(info.wrong[0]); await clickUnit(info.wrong[1]); await clickUnit(info.ans);
        }
        total += want; await p.waitForTimeout(100);
        const gain = (await score()) - before; must(gain === want, `${h} ${i} 점수 ${gain} (기대 ${want})`);
        const after = await p.evaluate(() => { const s = ENG().st; return { tags: document.querySelectorAll("#map .tag").length, K: s.all.length, here: document.querySelectorAll(".u.here").length, ansTag: [...document.querySelectorAll("#map .tag.ms-answer")].map((g) => g.textContent).join(), ans: s.gone.name }; });
        must(after.tags === after.K && after.here > 0 && after.ansTag.replace(/^[○✕] /, "") === after.ans, `${h} ${i} 답한 뒤 지도 ${JSON.stringify(after)}`);
        must(new RegExp(`빠진 곳은 ${info.ansName}(이에요|예요)\\.$`).test(await fb()), `${h} ${i} 결과 글 ${await fb()}`);
        if (i === 0 && h.includes("korea&lv=2&grp=47")) await p.screenshot({ path: `${OUT}/missing_${vw}_done.png` });
        await clickUnit(info.wrong[3] || info.wrong[0]); // 끝난 뒤 누름은 무시
        must((await score()) - before === want && (await p.evaluate(() => document.querySelectorAll("#map .tag").length)) === after.tags, `${h} ${i} 끝난 뒤 누름`);
        await next();
      }
      must(!(await p.isHidden("#result")), `${h} 결과 화면`);
      must((await p.textContent("#rScore")).trim() === String(total), `${h} 점수 ${await p.textContent("#rScore")} (기대 ${total})`);
      await p.waitForTimeout(900); await p.click("#review button"); await p.waitForTimeout(500); // 결과 화면이 자리 잡은 뒤(바로 누르면 연타 막기가 버림)
      must(await p.evaluate(() => { const s = ENG(); return document.querySelectorAll("#map .tag").length >= 6 && document.querySelectorAll(".u.here").length > 0; }), `${h} 다시 보기`);
    }
    // 다른 게임으로 바꾼 뒤 흔적
    await p.goto(U + "#find?atlas=korea&lv=1"); await p.waitForTimeout(900); await p.click("#goBtn"); await p.waitForTimeout(500);
    must(await p.evaluate(() => document.querySelectorAll(".u.ms-in, .u.ms-no, .ms-chip, .ms-list, .tag.ms-answer").length === 0 && !document.querySelector("#app").classList.contains("has-opts")), "다른 게임에 흔적");
    await p.close();
  }
  await b.close();
  console.log(errs.length ? "오류:\n" + errs.join("\n") : "오류 없음");
  process.exit(errs.length ? 1 : 0);
})();
