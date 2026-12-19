// 땅따먹기 대결(js/land.js) 점검
//   · 지도(우리나라 1·2단계, 세계 대륙)마다 두 팀이 번갈아 끝까지: 차례가 바뀌는지, 맞히면 그 팀 땅, 빈 땅이 없으면 끝, 결과에 이긴 팀과 땅 지도
//   · 고를 수 있는 땅 규칙(첫 땅은 아무 데나·그 뒤는 맞닿은 빈 땅·섬은 언제나·맞닿은 빈 땅이 없으면 아무 데나), 못 고르는 땅·남의 땅을 누르면 알림만
//   · 틀리면 빈 땅으로 남고 차례가 넘어가는지, 차례 넘기기, 차례 수가 다 되면 끝, 채점 뒤 바로 누른 것은 버리는지
//   · 기록에 안 들어가는지(두 팀 대결), 그만하기, 다시 하기, 다른 게임 뒤 흔적(두 팀 표시 포함), 보기 단추 크기
// 사용: (저장소 폴더에서) python3 -m http.server 8140 을 켠 뒤 node tests/land_test.js <사진 저장 폴더>
const { chromium } = require("playwright");
const PORT = process.env.MMK_PORT || 8140;
const OUT = process.argv[2] || require("fs").mkdtempSync(require("path").join(require("os").tmpdir(), "mmk-shots-"));
const U = `http://localhost:${PORT}/index.html`;
(async () => {
  const b = await chromium.launch(); const errs = []; const say = (...a) => console.log(...a);
  for (const [vw, vh] of [[1280, 800], [390, 844], [360, 640], [820, 1180]].filter(([w]) => !process.env.MMK_W || +process.env.MMK_W === w)) {
    const p = await b.newPage({ viewport: { width: vw, height: vh }, hasTouch: vw < 500 }); await require("./_page")(p);
    p.on("pageerror", (e) => errs.push(`${vw} ${e.message}`)); p.on("console", (m) => m.type() === "error" && errs.push(`${vw} console ${m.text()}`));
    const must = (c, m) => { if (!c) errs.push(`✗ ${vw}×${vh} ${m}`); };
    const go = async (h) => { await p.goto("about:blank"); await p.goto(U + h); await p.waitForTimeout(1300); await p.click("#goBtn"); await p.waitForTimeout(500); };
    const ready = async () => { for (let k = 0; k < 60; k++) { if (await p.evaluate(() => busy || (ENG().st && !ENG().st.lock))) return; await p.waitForTimeout(100); } };
    // 고를 수 있는 땅 하나를 엔진의 click 으로 고름(지도 누르기 자체는 switch_test 가 봄)
    const pick = (key) => p.evaluate((key) => { const s = ENG().st, n = key ? s.s.by[key] : ENG().canPick(s.t)[0], u = unitBy[n.codes[0]]; ENG().click(u, { x: u.x, y: u.y }); return n.key; }, key);
    const answer = async (ok) => { const k = await p.evaluate(() => ENG().st.pick.key); const sel = ok ? `#ansOpts .opt[data-k="${k}"]` : `#ansOpts .opt:not([data-k="${k}"])`; await p.click(sel); await p.waitForTimeout(60); };

    for (const h of ["#land?atlas=korea&lv=1", "#land?atlas=korea&lv=2&grp=43", "#land?atlas=world&grp=sa"]) {
      await go(h);
      must(await p.evaluate(() => G.team && Q.length === 1 && $("#scoreL").textContent.includes("1팀")), `${h} 두 팀 표시`);
      const total = await p.evaluate(() => ENG().st.s.nodes.length);
      let turn = 0;
      for (;;) {
        await ready(); if (await p.evaluate(() => busy)) break;
        const t = await p.evaluate(() => ENG().st.t); must(t === turn % 2, `${h} ${turn}번째 차례 팀 ${t}`);
        must((await p.textContent("#pSub")).includes(`${t + 1}팀 차례`), `${h} 차례 글 ${await p.textContent("#pSub")}`);
        await pick(); await p.waitForTimeout(40);
        must(await p.evaluate(() => document.querySelectorAll("#ansOpts .opt").length === 4 && new Set([...document.querySelectorAll("#ansOpts .opt")].map((e) => e.textContent)).size === 4 && document.querySelectorAll(".u.here").length > 0), `${h} 보기 4개·칠`);
        if (turn === 2) await p.screenshot({ path: `${OUT}/land-${vw}-${h.replace(/[^a-z0-9]+/g, "-")}-ask.png` });
        await answer(true); turn++;
        if (turn === 1) { // 채점 뒤 바로 누른 지도·보기는 버림
          await p.evaluate(() => { const s = ENG().st, n = s.s.nodes.find((x) => s.own[x.key] == null), u = unitBy[n.codes[0]]; ENG().click(u, { x: u.x, y: u.y }); });
          must(await p.evaluate(() => !ENG().st.pick), `${h} 채점 뒤 바로 누른 것이 먹힘`);
        }
        if (turn === 6) await p.screenshot({ path: `${OUT}/land-${vw}-${h.replace(/[^a-z0-9]+/g, "-")}.png` });
      }
      must(turn === total, `${h} 차례 ${turn} ≠ 땅 ${total}`);
      const sc = await p.textContent("#score"); must(sc === `${Math.ceil(total / 2)} : ${Math.floor(total / 2)}`, `${h} 점수 ${sc}`);
      must(/이겼어요|비겼어요/.test(await p.textContent("#feedback")), `${h} 끝 글`);
      await p.waitForTimeout(750); await p.click("#nextBtn"); await p.waitForTimeout(600);
      must(await p.evaluate(() => document.body.dataset.screen === "result"), `${h} 결과 화면`);
      must(/이겼어요|비겼어요/.test(await p.textContent("#rTitle")) && (await p.textContent("#rUnit")).startsWith("곳"), `${h} 결과 제목 ${await p.textContent("#rTitle")} ${await p.textContent("#rUnit")}`);
      must(await p.evaluate(() => document.querySelectorAll(".u.land-t1").length > 0 && document.querySelectorAll(".u.land-t2").length > 0 && document.querySelectorAll(".tag.land1, .tag.land2").length > 0), `${h} 결과 지도에 땅이 없음`);
      must(await p.evaluate(() => !store.get(bestKey(), null)), `${h} 기록에 들어감`);
      if (h.endsWith("lv=1")) await p.screenshot({ path: `${OUT}/land-${vw}-result.png` });
    }

    // 규칙
    await go("#land?atlas=korea&lv=1");
    {
      const K = await p.evaluate(() => { const s = ENG().st.s; return { all: s.nodes.map((n) => n.key), isle: s.nodes.filter((n) => !n.nb.length).map((n) => n.key), nb: Object.fromEntries(s.nodes.map((n) => [n.key, n.nb])) }; });
      must(await p.evaluate(() => ENG().canPick(0).length === ENG().st.s.nodes.length), "첫 땅은 아무 데나");
      must(K.isle.length >= 1, "섬(이웃 없는 곳)이 있어야 함: " + K.isle);
      const a = K.all.find((k) => K.nb[k].length >= 2); await pick(a); await answer(true); await ready(); // 1팀: a
      const far = K.all.find((k) => k !== a && !K.nb[a].includes(k) && K.nb[k].length && !K.isle.includes(k)); await pick(far); await answer(false); // 2팀: 틀림
      must(await p.evaluate((far) => ENG().st.own[far] == null && ENG().st.t === 0, far), "틀리면 빈 땅으로 남고 차례가 넘어감");
      must(/빈 땅으로 남아요/.test(await p.textContent("#feedback")), "틀린 뒤 글");
      await ready();
      const can = await p.evaluate(() => ENG().canPick(0).map((n) => n.key));
      must(can.every((k) => K.nb[a].includes(k) || K.isle.includes(k)) && K.isle.every((k) => can.includes(k)) && K.nb[a].every((k) => can.includes(k)), `1팀이 고를 수 있는 땅 ${can}`);
      await pick(far); // 못 고르는 땅
      must(await p.evaluate(() => !ENG().st.pick) && /맞닿은 빈 땅/.test(await p.textContent("#feedback")), "못 고르는 땅을 누름");
      await pick(a); must(await p.evaluate(() => !ENG().st.pick) && /이미 우리 팀/.test(await p.textContent("#feedback")), "우리 땅을 누름");
      must(await p.evaluate(() => document.querySelectorAll(".u.land-can").length > 0), "고를 수 있는 땅 표시");
      await p.click("#skipBtn"); await p.waitForTimeout(100);
      must(await p.evaluate(() => ENG().st.t === 1 && ENG().st.turn === 3), "차례 넘기기");
      await pick(a); must(/상대 팀 땅/.test(await p.textContent("#feedback")), "상대 땅을 누름");
      // 차례 수가 다 되면 끝
      for (;;) { await ready(); if (await p.evaluate(() => busy)) break; await p.click("#skipBtn"); await p.waitForTimeout(30); }
      must(await p.evaluate(() => TEAM[0] === 1 && TEAM[1] === 0) && /1팀이 이겼어요/.test(await p.textContent("#feedback")), `차례가 다 되어 끝: ${await p.textContent("#feedback")}`);
      await p.waitForTimeout(750); await p.click("#nextBtn"); await p.waitForTimeout(500);
      await p.waitForTimeout(750); await p.click("#againBtn"); await p.waitForTimeout(600);
      must(await p.evaluate(() => G.on && ENG().st.turn === 0 && document.querySelectorAll(".u.land-t1, .u.land-t2").length === 0 && $("#score").textContent === "0 : 0"), "다시 하기: 새 판이 아님");
      await pick(); await p.waitForTimeout(200);
      for (const z of vw < 500 ? ["1", "1.4"] : ["1"]) {
        await p.evaluate((z) => document.documentElement.style.setProperty("--ui-zoom", z), z); await p.waitForTimeout(300);
        const m = await p.evaluate(() => { const R = [...document.querySelectorAll("#ansOpts .opt")].map((e) => e.getBoundingClientRect()); return { minH: Math.min(...R.map((r) => r.height)), bottom: Math.max(...R.map((r) => r.bottom)), vh: innerHeight, here: (() => { const e = document.querySelector(".u.here"); return !!e; })() }; });
        must(m.minH >= 44 && m.bottom <= m.vh + 1, `글자 ${z}: 보기 ${m.minH.toFixed(0)}px, 아래 ${m.bottom.toFixed(0)}/${m.vh}`);
        if (z === "1.4") await p.screenshot({ path: `${OUT}/land-${vw}-big.png` });
      }
      await p.evaluate(() => document.documentElement.style.removeProperty("--ui-zoom"));
      await answer(true); await ready();
      await p.waitForTimeout(750); await p.click("#quitBtn"); await p.waitForTimeout(600);
      must(await p.evaluate(() => document.body.dataset.screen === "result" && document.querySelectorAll(".u.land-t1").length > 0) && /1팀이 이겼어요/.test(await p.textContent("#rTitle")), "그만하기 뒤 결과");
    }
    await go("#find?atlas=korea&lv=1");
    must(await p.evaluate(() => !G.team && $("#scoreL").textContent === "점수" && document.querySelectorAll(".u.land-t1, .u.land-t2, .u.land-can, .u.here, .u.off, .tag.land1").length === 0 && document.querySelectorAll("#ansOpts .opt").length === 0), "이름 찾기로 넘어간 뒤 흔적");
    await p.close(); say(`${vw}×${vh} 끝`);
  }
  await b.close();
  say(errs.length ? "오류:\n" + errs.join("\n") : "오류 없음"); say("사진:", OUT);
  process.exit(errs.length ? 1 : 0);
})();
