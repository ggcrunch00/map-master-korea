// 화면 짜임 점검(2026-12-11 재구성): 로딩 화면, 첫 화면(허브), 별 기록, 교과서 탐구 코스의 모든 단계, 키보드로 지도 고르기, 지형 지도
// 사용: (저장소 폴더에서) python3 -m http.server 8140 을 켠 뒤 node tests/shell_test.js <사진 저장 폴더>
const { chromium } = require("playwright");
const PORT = process.env.MMK_PORT || 8140; // 다른 포트에서 돌릴 때: MMK_PORT=8141 node tests/…
const OUT = process.argv[2] || require('fs').mkdtempSync(require('path').join(require('os').tmpdir(), 'mmk-shots-')); // 사진 폴더를 안 주면 임시 폴더에
const U = `http://localhost:${PORT}/index.html`;
(async () => {
  const b = await chromium.launch();
  const errs = [];
  const must = (ok, msg) => { if (!ok) errs.push(msg); };
  const page = async (vw, vh) => {
    const p = await b.newPage({ viewport: { width: vw, height: vh } }); await require("./_page")(p);
    p.on("pageerror", (e) => errs.push("pageerror " + e.message));
    p.on("console", (m) => m.type() === "error" && errs.push("console " + m.text()));
    p.on("response", (r) => r.status() >= 400 && errs.push("못 불러옴 " + r.url()));
    p.on("dialog", (d) => d.accept());
    return p;
  };

  // 1) 로딩 화면: 지도가 늦게 오면 로딩 화면과 팁이 보이고, 다 오면 사라짐
  {
    const p = await page(390, 844);
    await p.route("**/data/korea.js", async (r) => { await new Promise((x) => setTimeout(x, 1500)); r.continue(); });
    p.goto(U).catch(() => {});
    await p.waitForTimeout(900);
    must(await p.isVisible("#boot"), "로딩 화면이 안 보임");
    must(((await p.textContent("#bootTip")) || "").trim().length > 8, "로딩 화면에 팁이 없음");
    await p.screenshot({ path: `${OUT}/shell_boot.png` });
    await p.waitForTimeout(3200);
    must(!(await p.$("#boot")), "지도를 다 불러왔는데 로딩 화면이 남아 있음");
    await p.close();
  }

  // 2) 첫 화면: 오늘의 문제·이어서 하기·팁, 탭 3개, 게임 타일(아이콘·별)
  for (const [vw, vh] of [[390, 844], [1280, 800]]) {
    const p = await page(vw, vh);
    await p.goto(U); await p.waitForTimeout(1200);
    const hub = await p.evaluate(() => ({
      tiles: document.querySelectorAll("#groups .gtile").length, icons: [...document.querySelectorAll("#groups .gtile .gicon use")].filter((u) => document.querySelector(u.getAttribute("href"))).length,
      daily: !!document.querySelector('#hero .daily[data-g="daily"]'), resume: !!document.querySelector("#hero .resume"), tip: (document.querySelector("#hubTip") || {}).textContent || "",
      tabs: document.querySelectorAll("#tabs .tab").length, side: document.documentElement.scrollWidth > innerWidth + 1,
    }));
    must(hub.tiles >= 20 && hub.icons === hub.tiles, `${vw} 첫 화면 타일·아이콘 ${hub.icons}/${hub.tiles}`);
    must(hub.daily && hub.resume && hub.tip.length > 8 && hub.tabs === 3, `${vw} 첫 화면 맨 위 세 칸·탭`);
    must(!hub.side, `${vw} 첫 화면이 옆으로 넘침`);
    const t0 = await p.textContent("#hubTip"); await p.click("#tipMore"); must((await p.textContent("#hubTip")) !== t0, "'다른 것 보기'를 눌러도 팁이 그대로");
    await p.screenshot({ path: `${OUT}/shell_hub_${vw}.png` });

    // 3) 게임을 끝까지 하면 별이 기록되고 첫 화면에 보임. 진행 점·이어서 하기도 확인
    await p.click('.gtile[data-g="find"]'); await p.waitForTimeout(400);
    must(await p.isVisible("#goBtn"), `${vw} 시작 단추가 화면에 안 보임`);
    await p.click("#goBtn"); await p.waitForTimeout(400);
    must((await p.$$eval("#pips i", (x) => x.length)) === 10, `${vw} 진행 점이 10개가 아님`);
    for (let i = 0; i < 40 && !(await p.isVisible("#result")); i++) {
      if (await p.isVisible("#nextBtn")) { await p.click("#nextBtn"); await p.waitForTimeout(120); continue; }
      const pt = await p.evaluate(() => { const q = cur(); const c = q.groups[0].slice().sort((a, b) => { const A = unitBy[a].el.getBBox(), B = unitBy[b].el.getBBox(); return B.width * B.height - A.width * A.height; })[0]; const u = unitBy[c]; const r = new DOMPoint(u.x, u.y).matrixTransform(svg.getScreenCTM()); return [r.x, r.y]; });
      await p.mouse.click(pt[0], pt[1]); await p.waitForTimeout(380);
    }
    await p.waitForTimeout(600);
    const stars = await p.$$eval("#rStars .rstar.on", (x) => x.length);
    must(stars === 3, `${vw} 모두 맞혔는데 별이 ${stars}개`);
    await p.screenshot({ path: `${OUT}/shell_result_${vw}.png` });
    await p.click("#homeBtn"); await p.waitForTimeout(300);
    const after = await p.evaluate(() => ({ got: +document.querySelector("#hubStars b").textContent, tile: document.querySelectorAll('.gtile[data-g="find"] .starrow .on').length, resume: document.querySelector("#hero .resume").dataset.g }));
    must(after.got === 3 && after.tile === 3 && after.resume === "find", `${vw} 첫 화면 별·이어서 하기 ${JSON.stringify(after)}`);
    await p.close();
  }

  // 4) 교과서 탐구: 모든 단계(더 해 보기 포함)가 열리고 문제가 나옴. 코스가 고른 분야·묶음이 그대로 적용됨
  {
    const p = await page(1280, 800);
    await p.goto(U); await p.waitForTimeout(1200);
    const list = await p.evaluate(() => COURSES.flatMap((c) => [...c.steps.map((s, i) => [c.id, "i", i, s]), ...(c.more || []).map((s, i) => [c.id, "m", i, s])]));
    must(await p.evaluate(() => COURSES.every((c) => c.unit && c.grade && c.steps.length)), "코스에 단원(unit)·학기(grade)가 빠짐");
    let n = 0;
    for (const [c, k, i, s] of list) {
      await p.evaluate(() => goHome("course")); await p.waitForTimeout(80);
      await p.click(`.step[data-c="${c}"][data-${k}="${i}"]`); await p.waitForTimeout(s.p && String(s.p.atlas).match(/dong|world/) ? 900 : 350);
      if (await p.evaluate(() => document.querySelector("#goBtn").disabled)) { errs.push(`코스 ${c} ${s.t}: 시작할 수 없음`); continue; }
      await p.click("#goBtn"); await p.waitForTimeout(300);
      const r = await p.evaluate(() => ({ n: Q.length, on: G.on || G.mode === "fill", atlas: M.id, cat: G.mode === "spot" ? G.spotCat : G.cat, tag: G.tag }));
      must(r.on && r.n > 0, `코스 ${c} ${s.t}: 문제가 안 나옴`);
      if (s.p && s.p.atlas) must(r.atlas.startsWith(s.p.atlas), `코스 ${c} ${s.t}: 지도가 ${r.atlas}`);
      if (s.p && s.p.cat) must(r.cat === s.p.cat, `코스 ${c} ${s.t}: 분야가 ${r.cat}`);
      if (s.p && s.p.tag) must(r.tag === s.p.tag, `코스 ${c} ${s.t}: 묶음이 ${r.tag}`);
      n++;
    }
    console.log("교과서 탐구 단계", n, "/", list.length, "열림");
    await p.evaluate(() => goHome("course")); await p.waitForTimeout(200);
    await p.screenshot({ path: `${OUT}/shell_course.png` });

    // 5) 지형 지도: 자연 지형 찾기에서만 지형 그림을 불러옴. 백지도를 고르면 뺌
    await p.goto("about:blank"); await p.goto(U + "#spot?atlas=korea&cat=전체"); await p.waitForTimeout(900);
    must(await p.evaluate(() => !!document.querySelector("#map .relief image") && svg.classList.contains("terrain")), "자연 지형 찾기에 지형 그림이 없음");
    await p.screenshot({ path: `${OUT}/shell_relief.png` });
    await p.click('#spotMap [data-v="1"]').catch(() => errs.push("백지도 단추가 없음")); await p.waitForTimeout(200);
    must(await p.evaluate(() => !document.querySelector("#map .relief")), "백지도를 골랐는데 지형 그림이 남음");
    await p.goto("about:blank"); await p.goto(U + "#find"); await p.waitForTimeout(700);
    must(await p.evaluate(() => !document.querySelector("#map .relief")), "이름 찾기에 지형 그림이 있음");

    // 6) 키보드만으로 지도 고르기: 지도에 초점 → 화살표로 옮김 → Enter
    await p.click("#goBtn"); await p.waitForTimeout(300);
    await p.evaluate(() => svg.focus({ focusVisible: true })); await p.keyboard.press("ArrowUp"); await p.keyboard.press("ArrowDown");
    must(await p.evaluate(() => !document.querySelector(".kbcur").hidden), "키보드 표시가 안 보임");
    for (let i = 0; i < 80; i++) {
      const d = await p.evaluate(() => { const g = cur().groups[0], us = g.map((c) => unitBy[c]); let best = us[0]; us.forEach((u) => { if (Math.hypot(u.x - kb.x, u.y - kb.y) < Math.hypot(best.x - kb.x, best.y - kb.y)) best = u; });
        const s = new DOMPoint(kb.x, kb.y).matrixTransform(svg.getScreenCTM()), u = unitAt(s.x, s.y); if (u && g.includes(u.c)) return "ok";
        const dx = best.x - kb.x, dy = best.y - kb.y; return Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "ArrowRight" : "ArrowLeft") : dy > 0 ? "ArrowDown" : "ArrowUp"; });
      if (d === "ok") break; await p.keyboard.press(d);
    }
    await p.keyboard.press("Enter"); await p.waitForTimeout(200);
    must(/맞아요/.test(await p.textContent("#feedback")), "키보드로 고른 답이 채점되지 않음");
    await p.close();
  }

  // 7) 글자를 키운 휴대폰: 보기 단추가 판 밖으로 잘리지 않음(두 칸에 안 들어가면 한 줄에 하나, js/app.js fitOpts),
  //    지도를 보고 보기를 고르는 놀이에서 판이 화면의 80%를 넘지 않음, 보통 크기에서는 두 칸 그대로(2026-12-16)
  {
    const p = await page(390, 844);
    const open = async (hash, z) => {
      await p.goto("about:blank"); await p.goto(U + "#" + hash); await p.waitForFunction(() => typeof M !== "undefined" && M && document.getElementById("loading").hidden);
      await p.evaluate((z) => document.querySelector(`#sizeOpts [data-z="${z}"]`).click(), z);
      await p.click("#goBtn"); await p.waitForTimeout(500);
      return p.evaluate(() => { const ao = document.querySelector("#ansOpts"), pn = document.querySelector("#panel").getBoundingClientRect(), bs = [...ao.querySelectorAll("button")];
        return { n: bs.length, one: ao.classList.contains("one"), out: bs.filter((x) => x.getBoundingClientRect().right > Math.min(pn.right, innerWidth) + 0.5).length, cut: bs.filter((x) => x.scrollWidth > x.clientWidth + 1).length, top: pn.top / innerHeight, cols: new Set(bs.map((x) => Math.round(x.getBoundingClientRect().left))).size }; });
    };
    for (const z of [1.4, 1.25]) for (const g of ["shape?atlas=korea&lv=1&ans=pick", "where"]) {
      const r = await open(g, z);
      must(r.n === 4 && !r.out && !r.cut, `글자 ${z}배 ${g}: 보기 단추가 잘림 ${JSON.stringify(r)}`);
      if (g === "where") must(r.top >= 0.195, `글자 ${z}배 칠한 곳 이름 맞히기: 판이 화면의 80%를 넘어 지도가 가려짐(판 위쪽 ${(r.top * 100).toFixed(1)}%)`);
    }
    await p.screenshot({ path: `${OUT}/shell_opts_z14_390.png` });
    const r1 = await open("shape?atlas=korea&lv=1&ans=pick", 1);
    must(r1.n === 4 && !r1.one && r1.cols === 2 && !r1.out, `보통 글자에서는 보기가 두 칸이어야 함 ${JSON.stringify(r1)}`);
    // 8) 문제 꾸러미 만들기 제목이 한 줄(아이콘 없는 머리에서 제목이 52px 칸에 끼여 5줄로 꺾이던 것)
    await p.goto("about:blank"); await p.goto(U + "#quiz?theme=local"); await p.waitForFunction(() => typeof M !== "undefined" && M && document.getElementById("loading").hidden);
    await p.click("#pkNew"); await p.waitForTimeout(500);
    const h2 = await p.evaluate(() => { const e = document.querySelector("#edit .setup-head h2"), r = e.getBoundingClientRect(); return { w: Math.round(r.width), lines: Math.round(r.height / parseFloat(getComputedStyle(e).lineHeight)) }; });
    must(h2.lines === 1 && h2.w > 200, `문제 꾸러미 만들기 제목이 한 줄이 아님 ${JSON.stringify(h2)}`);
    await p.screenshot({ path: `${OUT}/shell_edit_title_390.png` });
    await p.evaluate(() => document.querySelector('#sizeOpts [data-z="1"]').click());
    await p.close();
  }

  console.log("오류:", errs.length ? errs : "없음");
  await b.close();
  process.exit(errs.length ? 1 : 0);
})();
