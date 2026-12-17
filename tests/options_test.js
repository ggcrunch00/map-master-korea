// 12-14 보기 고르기 점검: 보기 단추를 쓰는 모든 게임을 한 페이지 안에서 차례를 섞어 이어 하며(새로 불러오지 않음)
//   보기를 누를 때마다 화면이 반응하는지(피드백·단추 상태가 바뀌는지), 다른 것에 가려 눌리지 않는 단추는 없는지, 끝까지 가서 결과가 나오는지 확인
//   (12-14 고친 오류: 국기 고르기·어느 대륙일까를 한 뒤 국기·수도·모양 보기를 누르면 아무 반응이 없던 것 — 보기 칸 누름 처리를 앞 게임이 덮어씀)
// 사용: (저장소 폴더에서) python3 -m http.server 8140 을 켠 뒤 node tests/options_test.js <사진 저장 폴더> [돌릴 횟수=1] [게임 꼴]
//   한 번에 약 15분(게임 46가지 × PC·휴대폰)
const { chromium } = require("playwright");
const PORT = process.env.MMK_PORT || 8140; // 다른 포트에서 돌릴 때: MMK_PORT=8141 node tests/…
const OUT = process.argv[2] || require('fs').mkdtempSync(require('path').join(require('os').tmpdir(), 'mmk-shots-')); // 사진 폴더를 안 주면 임시 폴더에
const RUNS = +(process.argv[3] || 1);
const ONLY = process.argv[4] ? new RegExp(process.argv[4]) : null; // 다섯째 인자: 이 꼴에 맞는 게임만(예: "choro|flag")
const U = `http://localhost:${PORT}/index.html`;
const GAMES = [
  ...["korea", "world"].flatMap((a) => (a === "korea" ? [1, 2, 3] : [2, 3]).flatMap((lv) => ["shape", "where"].map((g) => `#${g}?atlas=${a}&lv=${lv}&ans=pick`))),
  "#shape?atlas=dong&grp=50&lv=2&ans=pick", "#where?atlas=dong&grp=50&lv=2&ans=pick",
  "#cho?atlas=korea&lv=1&ans=pick", "#cho?atlas=korea&lv=3&ans=pick", "#cho?atlas=world&lv=3&ans=pick", "#cho?atlas=dong&grp=41&lv=2&ans=pick",
  "#flag?atlas=world&lv=2&ans=pick", "#flag?atlas=world&lv=3&ans=pick", "#capital?atlas=world&lv=2&ans=pick", "#capital?atlas=world&lv=3&ans=pick",
  "#flagpick?atlas=world", "#cont?atlas=world&hide=0", "#cont?atlas=world&hide=1", "#belong?hide=0", "#belong?hide=1",
  "#hemi?atlas=world&hemi=1", "#hemi?atlas=world&hemi=2", "#dir?atlas=korea&dirs=4", "#dir?atlas=world&dirs=8",
  "#order?atlas=korea&metric=pop&scope=sido", "#order?atlas=korea&metric=area&scope=unit", "#order?atlas=world&metric=pop", "#timeline", "#timeline?era=조선",
  "#era", "#odd", "#photo?ask=name", "#photo?ask=era", "#bigger?atlas=korea&metric=area", "#bigger?atlas=world&metric=pop", "#dist?atlas=korea", "#dist?atlas=world",
  "#choro?atlas=korea&metric=dens", "#choro?atlas=world&metric=pop", "#season",
  "#color?atlas=korea&lv=3", // 이웃은 다른 색: 보기 칸에 색 팔레트를 그림(팔레트만 눌러서는 안 끝나니 장마다 건너뛰기로 넘어감)
];
const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
(async () => {
  const b = await chromium.launch(); const errs = []; const say = (...a) => console.log(...a);
  for (const [vw, vh] of [[1280, 800], [390, 844]]) for (let run = 0; run < RUNS; run++) {
    const p = await b.newPage({ viewport: { width: vw, height: vh }, hasTouch: vw < 500 }); await require("./_page")(p);
    p.on("pageerror", (e) => errs.push(`${vw} ${e.message}`)); p.on("console", (m) => m.type() === "error" && errs.push(`${vw} console ${m.text()}`));
    await p.goto(U); await p.waitForTimeout(1500);
    const snap = () => p.evaluate(() => $("#feedback").textContent + "|" + [...$("#ansOpts").querySelectorAll("button")].map((x) => x.className + x.disabled + (x.getAttribute("aria-pressed") || "") + (x.querySelector(".rank") ? x.querySelector(".rank").textContent : "")).join(","));
    for (const h of shuffle(GAMES.filter((g) => !ONLY || ONLY.test(g)))) {
      if (await p.evaluate(() => G.on)) { await p.waitForTimeout(750); await p.click("#quitBtn").catch(() => {}); await p.waitForTimeout(300); } // 본체의 연타 막기(0.7초 안에 같은 자리의 다른 단추는 버림): 사람이 못 하는 빠르기로 잇지 않게 0.75초 기다림
      await p.evaluate((h) => { location.hash = h; }, h); await p.waitForTimeout(700);
      if (!(await p.isVisible("#goBtn"))) { errs.push(`${vw} ${h}: 시작 단추 없음`); continue; }
      await p.click("#goBtn"); await p.waitForTimeout(800); // 시작하기 바로 뒤 같은 자리의 보기는 연타로 보고 버림 → 0.75초 이상 기다림
      const n = await p.evaluate(() => Q.length); let clicks = 0;
      const where = () => p.evaluate(() => ({ qi: typeof qi === "number" ? qi : -1, on: G.on, next: !$("#nextBtn").hidden }));
      // 한 문제가 끝났는지: 다음 문제 단추가 나오거나(누르고 넘어감), 저절로 다음 문제·결과로 넘어감(이름 게임은 맞히면 잠시 뒤 넘어감)
      const settle = async (q0) => { for (let t = 0; t < 25; t++) { const w = await where(); if (w.next) { await p.click("#nextBtn"); await p.waitForTimeout(800); return true; } if (w.qi !== q0 || !w.on) return true; await p.waitForTimeout(120); } return false; };
      for (let i = 0; i < n; i++) {
        const q0 = (await where()).qi; if (!(await where()).on) break;
        let ok = false;
        for (let k = 0; k < 8 && !ok; k++) {
          const w = await where(); if (w.next || w.qi !== q0 || !w.on) { ok = await settle(q0); break; }
          if (await p.evaluate(() => !!((cur().se && cur().se.map) || (cur().ch && cur().ch.kind !== "which")))) { await p.click("#skipBtn"); ok = await settle(q0); break; } // 지도에서 누르는 문제(장마, 색깔 지도의 찾기)는 보기가 없음
          const opts = await p.$$('#ansOpts button:not([disabled]):not([aria-pressed="true"])');
          if (!opts.length) { if (await settle(q0)) { ok = true; break; } errs.push(`${vw} ${h} 문제 ${i + 1}: 누를 수 있는 보기가 없음`); await p.screenshot({ path: `${OUT}/opt_none_${vw}_${h.replace(/\W+/g, "_")}.png` }); break; }
          const before = await snap();
          const pick = opts[(Math.random() * opts.length) | 0];
          try { await pick.click({ timeout: 1500 }); } catch (e) { errs.push(`${vw} ${h} 문제 ${i + 1}: 보기가 가려져 눌리지 않음 (${(await pick.textContent()).trim().slice(0, 20)})`); await p.screenshot({ path: `${OUT}/opt_blocked_${vw}_${h.replace(/\W+/g, "_")}.png` }); await pick.click({ force: true }); }
          clicks++; await p.waitForTimeout(160);
          const w2 = await where();
          if ((await snap()) === before && w2.qi === q0 && w2.on) { errs.push(`${vw} ${h} 문제 ${i + 1}: 보기를 눌러도 반응 없음`); await p.screenshot({ path: `${OUT}/opt_dead_${vw}_${h.replace(/\W+/g, "_")}.png` }); break; }
        }
        if (!ok && !(await settle(q0))) { await p.click("#skipBtn").catch(() => {}); if (!(await settle(q0))) { errs.push(`${vw} ${h} 문제 ${i + 1}: 다음 문제로 안 넘어감`); break; } }
      }
      await p.waitForTimeout(500);
      const res = await p.isVisible("#rScore"); if (!res) errs.push(`${vw} ${h}: 결과 화면이 안 나옴`);
      say(vw, run, h, `문제 ${n}, 누름 ${clicks}`, res ? await p.textContent("#rScore") : "결과 없음");
    }
    // 지도 퍼즐: 조각 보기 단추를 누르면 그 조각이 나옴
    if (await p.evaluate(() => G.on)) { await p.click("#quitBtn").catch(() => {}); await p.waitForTimeout(300); }
    await p.evaluate(() => { location.hash = "#puzzle?atlas=korea&lv=1"; }); await p.waitForTimeout(700); await p.click("#goBtn"); await p.waitForTimeout(400);
    const pb = await p.$("#ansOpts .opt:not([disabled])"); const s0 = await snap(); await pb.click({ timeout: 1500 }); await p.waitForTimeout(200);
    if ((await snap()) === s0 && !(await p.evaluate(() => !!document.querySelector(".piece, .pz-piece, [data-piece]")))) errs.push(`${vw} 퍼즐 조각 단추 반응 없음`);
    // 12-16 고친 오류: 세계 지도 게임을 한 뒤에는 「사진으로 보는 역사」가 첫 화면에서 '준비 중'으로 잠기고 주소로도 안 열리던 것
    //   (준비됐는지 볼 때 지금 떠 있는 지도에서 자리를 찾았음) → 어떤 지도가 떠 있어도 첫 화면 카드의 잠김이 같고, 주소로도 열려야 함
    const locked = () => p.evaluate(async () => { const out = []; for (const t of TABS) { await goHome(t.id); document.querySelectorAll("#home .card").forEach((c) => { if (c.disabled) out.push(t.id + ":" + (c.dataset.g || c.textContent.trim().slice(0, 12))); }); } return M.id + " → " + out.sort().join(","); });
    const lockBy = {};
    for (const [nm, h] of [["시군구", "#season"], ["세계", "#flagpick?atlas=world"], ["읍면동", "#cho?atlas=dong&grp=41&lv=2&ans=pick"]]) {
      if (await p.evaluate(() => G.on)) { await p.click("#quitBtn").catch(() => {}); await p.waitForTimeout(300); }
      await p.evaluate((h) => { location.hash = h; }, h); await p.waitForTimeout(900); await p.click("#goBtn"); await p.waitForTimeout(400); await p.click("#quitBtn").catch(() => {}); await p.waitForTimeout(300);
      lockBy[nm] = await locked(); await p.waitForTimeout(200);
      await p.evaluate(() => { location.hash = "#photo?ask=name"; }); await p.waitForTimeout(900);
      if (!(await p.isVisible("#goBtn"))) errs.push(`${vw} ${nm} 지도 게임 뒤에 #photo 가 주소로 안 열림`);
    }
    say(vw, "첫 화면 카드 잠김(떠 있던 지도 → 잠긴 카드):", JSON.stringify(lockBy));
    if (new Set(Object.values(lockBy).map((x) => x.split(" → ")[1])).size !== 1) errs.push(`${vw} 떠 있는 지도에 따라 첫 화면 카드의 잠김이 달라짐: ${JSON.stringify(lockBy)}`);
    await p.close();
  }
  say("오류:", errs.length ? errs : "없음"); await b.close(); process.exit(errs.length ? 1 : 0);
})();
