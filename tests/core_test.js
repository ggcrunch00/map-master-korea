// 본체(js/app.js) 공통 동작 자동 점검
//   1) 연타 막기(TAP_ARM): 화면이 바뀌는 단추를 같은 자리에서 두 번 두드려도 둘째 누름이 새 화면의 같은 자리 단추에 떨어지지 않는지
//      · 휴대폰(390×844): 시작하기·다시 하기·틀린 곳만(마우스, 터치 두드림)
//      · 컴퓨터(1280×800): 모르겠어요 두 번·다음 문제 두 번·그만하기 두 번
//      · 그대로 들어야 하는 것: 0.8초 뒤의 누름, 다른 자리의 누름, 키보드 Enter·Space
//      · 막히면 안 되는 정상 흐름: 지도의 곳 연달아 누르기, 보기 단추, 색 고르기 → 지도, 확대 단추 연타, 설정 화면 칩
//      · 결과 화면의 '게임 목록'(390·820·1280), 설정 화면의 뒤로(360×640), 빈 지도 채우기의 '그만하고 답 보기'(390×844): TAP_ARM 에서 빼면 샘
//   2) 휴대폰에서 진행판을 접은 채 다 풀면 '다음 문제' 단추가 보이게 판이 펴지는지
//   3) 잘못된 % 주소(#color?lv=%)로 열어도 로딩 화면이 걷히고 그 게임 설정 화면이 기본값으로 열리는지(처음 열기·hashchange)
//   4) 지도 다시 맞춤(refit): 진행판을 접었다 펴고 화면을 돌렸다 되돌려도 지도 보기 범위가 처음과 같은지
//   5) 주소 값 훑기: 모든 게임 × 주소가 읽는 모든 키 × zzz·%·빈 값·-1·99999 로 열어도 설정 화면이 기본값일 때와 같고, 시작하기로 첫 문제가 나오는지(모르는 값은 기본값)
// 사용: (저장소 폴더에서) 서버를 켠 뒤 MMK_PORT=포트 node tests/core_test.js   (실패가 있으면 exit 1)
//   일부 차례만: MMK_ONLY='주소 값' node tests/core_test.js  (차례 이름에 그 글이 든 것만 돎)
const { chromium } = require("playwright");
const PORT = process.env.MMK_PORT || 8140; // 다른 포트에서 돌릴 때: MMK_PORT=8141 node tests/…
const U = `http://localhost:${PORT}/index.html`;
(async () => {
  const errs = []; const say = (...a) => console.log(...a);
  const b = await chromium.launch();
  // 쪽 하나를 열어 돌려줌: 폭·높이, 터치 여부
  const mk = async (vw, vh, touch = false) => {
    const ctx = await b.newContext({ viewport: { width: vw, height: vh }, hasTouch: touch });
    const p = await ctx.newPage(); await require("./_page")(p);
    const tag = `${vw}×${vh}${touch ? " 터치" : ""}`;
    p.on("pageerror", (e) => errs.push(`${tag} 쪽 오류: ${e.message}`)); p.on("console", (m) => m.type() === "error" && errs.push(`${tag} console: ${m.text()}`));
    const must = (c, m) => { if (!c) errs.push(`✗ ${tag} ${m}`); return c; };
    const open = async (h, sel = "#goBtn") => { await p.goto("about:blank"); await p.goto(U + h); await p.waitForSelector(sel, { state: "visible" }); await p.waitForTimeout(700); };
    // 단추 안의 자리(가로 f 쯤, 세로 가운데). 그 자리의 좌표를 돌려줌
    const at = async (sel, f = 0.5) => { const r = await p.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; }, sel); return [r[0] + r[2] * f, r[1] + r[3] / 2]; };
    const st = () => p.evaluate(() => ({ on: G.on, qi, busy, tries, logN: log.length, res: !$("#result").hidden, screen: document.body.dataset.screen, next: !$("#nextBtn").hidden, fb: $("#feedback").textContent }));
    const S = (o) => `${o.screen} on=${o.on} qi=${o.qi} busy=${o.busy} tries=${o.tries} log=${o.logN} 결과=${o.res} 다음단추=${o.next}`;
    // 같은 자리를 두 번 누름(간격 gap ms). touch 면 터치 두드림
    const twice = async (x, y, gap, how = "mouse") => { const tap = how === "touch" ? () => p.touchscreen.tap(x, y) : () => p.mouse.click(x, y); await tap(); await p.waitForTimeout(gap); await tap(); await p.waitForTimeout(450); };
    return { p, ctx, tag, must, open, at, st, S, twice };
  };
  // 한 차례(구역)가 도중에 멈춰도(단추를 못 찾는 등) 다음 차례를 계속 돌리고 ✗ 로 적음
  const sect = async (name, fn) => { if (process.env.MMK_ONLY && !name.includes(process.env.MMK_ONLY)) return; try { await fn(); } catch (e) { errs.push(`✗ ${name} 차례가 도중에 멈춤: ${String(e.message).split("\n")[0]}`); } };
  // 새 판 첫 문제가 그대로인지(틀림·풀이 봄·판 끝남 없음)
  const fresh = (T, o, what) => T.must(o.screen === "play" && o.on && o.qi === 0 && !o.busy && o.tries === 0 && o.logN === 0 && !o.res && !o.next, `${what}: 새 판 첫 문제가 그대로여야 함 → ${T.S(o)}`);

  // ── 1-가) 휴대폰: 시작하기·다시 하기·틀린 곳만을 같은 자리에서 두 번 ──
  await sect("휴대폰 시작·다시 하기·틀린 곳만", async () => { for (const how of ["mouse", "touch"]) {
    const T = await mk(390, 844, how === "touch"); const { p, must } = T;
    for (const [i, f, gap] of [[0, 0.25, 90], [1, 0.75, 250]]) {
      // 시작하기
      await T.open("#find"); const [x, y] = await T.at("#goBtn", f);
      await T.twice(x, y, gap, how); fresh(T, await T.st(), `시작하기 두 번(${how}, ${f < 0.5 ? "왼쪽" : "오른쪽"}, ${gap}ms)`);
      if (i === 0 && how === "mouse") {
        // 한 문제 풀이 보고 그만둠 → 결과 화면의 다시 하기·틀린 곳만을 두 번
        for (const btn of ["#againBtn", "#retryWrongBtn"]) {
          await T.open("#find"); await p.click("#goBtn"); await p.waitForTimeout(800); await p.click("#skipBtn"); await p.waitForTimeout(300); await p.click("#quitBtn"); await p.waitForTimeout(800);
          if (!must(!(await p.isHidden(btn)), `${btn} 가 결과 화면에 보여야 함`)) continue;
          await p.locator(btn).scrollIntoViewIfNeeded(); const [bx, by] = await T.at(btn, 0.3); await T.twice(bx, by, 120, how); fresh(T, await T.st(), `${btn} 두 번`);
        }
      }
    }
    // 같은 자리를 0.8초 뒤에 다시 누르면 그대로 들음(시작하기 → 0.8초 뒤 그 자리의 모르겠어요)
    await T.open("#find"); { const [x, y] = await T.at("#goBtn", 0.25); await p.mouse.click(x, y); await p.waitForTimeout(800); await p.mouse.click(x, y); await p.waitForTimeout(300);
      const o = await T.st(); must(o.screen === "play" && o.on && o.logN === 1, `시작하기 0.8초 뒤 같은 자리(모르겠어요)는 들어야 함(${how}) → ${T.S(o)}`); }
    await T.ctx.close();
  } });

  // ── 1-나) 컴퓨터: 모르겠어요·다음 문제·그만하기를 두 번 ──
  // (이웃은 다른 색: 컴퓨터 화면에서는 '다음 문제'가 '모르겠어요' 자리에 나타나고 두 단추가 그 자리로 올라와 둘째 누름이 떨어지기 쉬워요)
  await sect("컴퓨터 연타와 정상 흐름", async () => {
    const T = await mk(1280, 800); const { p, must } = T;
    const begin = async () => { await T.open("#color?atlas=korea&lv=3"); await p.click("#goBtn"); await p.waitForTimeout(600); };
    // 모르겠어요 두 번 → 풀이가 보이는 채로 머묾(다음 문제로 안 넘어감)
    await begin(); { const [x, y] = await T.at("#skipBtn", 0.5); await T.twice(x, y, 110);
      const o = await T.st(); must(o.screen === "play" && o.on && o.qi === 0 && o.busy && o.next && !o.res, `모르겠어요 두 번: 풀이가 보이는 채로 머물러야 함 → ${T.S(o)}`); }
    // 다음 문제 두 번 → 한 문제만 넘어감, 새 문제가 그대로(모르겠어요·그만하기에 안 떨어짐)
    for (const f of [0.25, 0.75]) {
      await begin(); await p.click("#skipBtn"); await p.waitForTimeout(800); const [x, y] = await T.at("#nextBtn", f); await T.twice(x, y, 100);
      const o = await T.st(); must(o.screen === "play" && o.on && o.qi === 1 && !o.busy && !o.res && !o.next, `다음 문제 두 번(${f < 0.5 ? "왼쪽" : "오른쪽"}): 한 문제만 넘어가야 함 → ${T.S(o)}`);
    }
    // 그만하기 두 번 → 결과 화면에 머묾(첫 화면으로 안 감)
    await begin(); { const [x, y] = await T.at("#quitBtn", 0.5); await T.twice(x, y, 110);
      const o = await T.st(); must(o.screen === "result" && o.res, `그만하기 두 번: 결과 화면에 머물러야 함 → ${T.S(o)}`); }
    // 세 번 두드려도 셋째까지 버려짐(0.7초 안이면)
    await begin(); await p.click("#skipBtn"); await p.waitForTimeout(800); { const [x, y] = await T.at("#nextBtn", 0.75); await p.mouse.click(x, y); await p.waitForTimeout(80); await p.mouse.click(x, y); await p.waitForTimeout(80); await p.mouse.click(x, y); await p.waitForTimeout(400);
      const o = await T.st(); must(o.qi === 1 && !o.busy && !o.res && o.screen === "play", `다음 문제 세 번: 한 문제만 넘어가야 함 → ${T.S(o)}`); }
    // 그대로 들어야 하는 것 ① 0.8초 뒤의 누름
    await begin(); await p.click("#skipBtn"); await p.waitForTimeout(800); { const [x, y] = await T.at("#nextBtn", 0.25); await p.mouse.click(x, y); await p.waitForTimeout(800); await p.mouse.click(x, y); await p.waitForTimeout(300);
      const o = await T.st(); must(o.qi === 1 && o.busy && o.next, `다음 문제 0.8초 뒤 같은 자리(모르겠어요)는 들어야 함 → ${T.S(o)}`); }
    // ② 다른 자리의 누름(30px 넘게 떨어짐)
    await begin(); await p.click("#skipBtn"); await p.waitForTimeout(800); { const [x, y] = await T.at("#nextBtn", 0.1); await p.mouse.click(x, y); await p.waitForTimeout(120); const [x2, y2] = await T.at("#skipBtn", 0.5);
      must(Math.hypot(x - x2, y - y2) > 40, `시험 준비: 두 자리가 30px 넘게 떨어져야 함(${Math.round(Math.hypot(x - x2, y - y2))}px)`);
      await p.mouse.click(x2, y2); await p.waitForTimeout(300);
      const o = await T.st(); must(o.qi === 1 && o.busy && o.next, `다음 문제 뒤 다른 자리(모르겠어요)는 들어야 함 → ${T.S(o)}`); }
    // ③ 키보드 Enter·Space: 마우스로 누른 바로 뒤라도(좌표 없음) 막지 않음
    await begin(); await p.click("#skipBtn"); await p.waitForTimeout(800); { const [x, y] = await T.at("#nextBtn", 0.25); await p.mouse.click(x, y); await p.waitForTimeout(80);
      await p.focus("#skipBtn"); await p.keyboard.press("Enter"); await p.waitForTimeout(300);
      let o = await T.st(); must(o.qi === 1 && o.busy, `마우스 뒤 바로 키보드 Enter(모르겠어요)는 들어야 함 → ${T.S(o)}`);
      await p.focus("#nextBtn"); await p.keyboard.press("Space"); await p.waitForTimeout(300); o = await T.st(); must(o.qi === 2 && !o.busy, `키보드 Space(다음 문제)는 들어야 함 → ${T.S(o)}`);
      await p.focus("#skipBtn"); await p.keyboard.press("Space"); await p.waitForTimeout(100); await p.keyboard.press("Enter"); await p.waitForTimeout(300); o = await T.st(); must(o.screen === "result", `키보드 Space(모르겠어요) 뒤 Enter(결과 보기) → ${T.S(o)}`); }
    // el.click()(좌표 0,0)도 막지 않음
    await begin(); await p.click("#skipBtn"); await p.waitForTimeout(800); { const [x, y] = await T.at("#nextBtn", 0.25); await p.mouse.click(x, y); await p.evaluate(() => $("#skipBtn").click()); await p.waitForTimeout(300);
      const o = await T.st(); must(o.qi === 1 && o.busy, `el.click() 은 막지 않아야 함 → ${T.S(o)}`); }

    // 막히면 안 되는 정상 흐름
    // 지도의 곳 연달아 누르기(이름 찾기): 시작하기를 누른 바로 뒤에도, 같은 곳·다른 곳을 빠르게 이어 눌러도 모두 셈에 들어감
    await T.open("#find"); await p.click("#goBtn"); await p.waitForTimeout(500);
    { const pts = await p.evaluate(() => { const ans = new Set(cur().groups.flat()), out = []; for (const u of M.units) { if (ans.has(u.c)) continue; const r = u.el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2; if (x > 20 && y > 20 && x < innerWidth - 20 && y < innerHeight - 20 && document.elementFromPoint(x, y) === u.el) { out.push([x, y]); if (out.length === 2) break; } } return out; });
      if (must(pts.length === 2, "시험 준비: 틀린 곳 두 군데를 못 찾음")) { const t0 = (await T.st()).tries; await p.mouse.click(pts[0][0], pts[0][1]); await p.waitForTimeout(60); await p.mouse.click(pts[1][0], pts[1][1]); await p.waitForTimeout(250);
        const o = await T.st(); must(o.tries === t0 + 2 || o.busy, `지도의 곳 두 군데를 연달아 누르면 둘 다 셈에 들어가야 함(기회 ${t0} → ${o.tries}, busy=${o.busy})`); } }
    // 시작하기 바로 뒤에 (그 단추 자리가 아닌) 지도를 누름
    await T.open("#find"); { const [gx, gy] = await T.at("#goBtn", 0.5); await p.mouse.click(gx, gy); await p.waitForTimeout(100);
      const pt = await p.evaluate(() => { const r = $("#map").getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }); const t0 = (await T.st()).tries; await p.mouse.click(pt[0], pt[1]); await p.waitForTimeout(250);
      const o = await T.st(); must(o.tries > t0 || o.busy || o.logN > 0, `시작하기 바로 뒤 지도 누름이 들어야 함(기회 ${t0} → ${o.tries})`); }
    // 보기 단추: 다음 문제를 누르고 0.1초 뒤 보기를 누름(자리가 30px 넘게 다르면 들음)
    await T.open("#quiz?theme=geo"); await p.click('#countSeg [data-n="0"]'); await p.click("#goBtn"); await p.waitForTimeout(700); await p.click("#skipBtn"); await p.waitForTimeout(800); await p.click("#nextBtn"); await p.waitForTimeout(100);
    { const opt = p.locator("#ansOpts .opt").first(); if (await opt.count()) { const bb = await opt.boundingBox(), nb = await p.evaluate(() => { const r = $("#nextBtn").getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
      const far = Math.hypot(bb.x + bb.width / 2 - nb[0], bb.y + bb.height / 2 - nb[1]) > 40; await opt.click(); await p.waitForTimeout(300); const o = await T.st();
      if (far) must(o.busy || o.tries > 0 || o.logN > 1, `다음 문제 바로 뒤 보기 단추가 들어야 함 → ${T.S(o)}`); } }
    // 확대 단추 연타: 다섯 번 빠르게 → 보기 범위가 계속 줄어듦
    await T.open("#find"); await p.click("#goBtn"); await p.waitForTimeout(500);
    { const w0 = await p.evaluate(() => vb.w); for (let i = 0; i < 5; i++) { await p.click("#zIn"); await p.waitForTimeout(70); } await p.waitForTimeout(400); const w1 = await p.evaluate(() => vb.w);
      must(w1 < w0 * 0.3, `확대 단추 다섯 번이 모두 들어야 함(0.7^5≈0.17): ${w0.toFixed(1)} → ${w1.toFixed(1)}`); }
    // 설정 화면 칩: 문제 수 칩을 빠르게 이어 누름(이웃한 칩)
    await T.open("#quiz?theme=geo");
    { const ids = await p.evaluate(() => [...document.querySelectorAll("#countSeg [data-n]")].map((e) => e.dataset.n)); const got = [];
      for (const n of ids.slice(0, 3)) { await p.click(`#countSeg [data-n="${n}"]`); await p.waitForTimeout(40); got.push(await p.evaluate((n) => document.querySelector(`#countSeg [data-n="${n}"]`).getAttribute("aria-checked") || document.querySelector(`#countSeg [data-n="${n}"]`).className, n)); }
      must(ids.length >= 3 && (await p.evaluate(() => G.n)) === +ids[2], `설정 칩을 빠르게 이어 누르면 마지막 칩이 골라져야 함(G.n=${await p.evaluate(() => G.n)}, 마지막 칩 ${ids[2]})`); }
    // 색 고르기 → 지도: 색 단추를 누른 바로 뒤 지도를 누름
    await T.open("#color?atlas=korea&lv=3"); await p.click("#goBtn"); await p.waitForTimeout(450);
    { const pt = await p.evaluate(() => { const n = cur().colr.s.nodes[0], els = n.codes.map((c) => unitBy[c].el); for (const e of els) { const r = e.getBoundingClientRect(); for (let j = 0; j < 400; j++) { const x = r.left + Math.random() * r.width, y = r.top + Math.random() * r.height; if (x > 2 && y > 2 && x < innerWidth - 2 && y < innerHeight - 2 && document.elementFromPoint(x, y) === e) return [x, y]; } } return null; });
      if (must(pt, "시험 준비: 색칠할 자리를 못 찾음")) { await p.click('#ansOpts .colr-btn[data-i="1"]'); await p.waitForTimeout(60); await p.mouse.click(pt[0], pt[1]); await p.waitForTimeout(250);
        must((await p.evaluate(() => document.querySelectorAll("#map .colr-sym").length)) === 1, "색을 고른 바로 뒤 지도를 누르면 칠해져야 함"); } }
    await T.ctx.close();
  });

  // ── 1-다) 결과 화면의 '게임 목록'·설정 화면의 '게임 목록으로'(뒤로)·빈 지도 채우기의 '그만하고 답 보기'를 두 번 ──
  //   TAP_ARM 에서 이 단추를 빼면 새는 곳을 찾아 둔 것(12-17, 아래 크기·입력만 새요):
  //   · #homeBtn: 390×844·820×1180·1280×800(마우스·터치) — 첫 화면의 같은 자리 카드가 눌려 게임 설정 화면이 열림. 360×640 은 새지 않음
  //   · #backBtn: 360×640(마우스·터치) — 첫 화면의 같은 자리 '이어서 하기' 카드가 눌림. 390×844 이상은 카드가 아닌 곳에 떨어져 안 샘
  //   · #fGiveUp: 390×844 — 결과 화면 맨 아래의 '다시 볼 곳' 줄(단추)에 떨어져 그 줄이 눌린 표시가 됨(해롭지 않은 새기). 다른 크기는 단추가 없는 곳
  await sect("게임 목록·뒤로·그만하고 답 보기 두 번", async () => {
    const run = async (vw, vh, how, name, gaps, f, fn) => { const T = await mk(vw, vh, how === "touch"); for (const gap of gaps) { try { await fn(T, gap, how, f); } catch (e) { errs.push(`✗ ${T.tag} ${name} ${gap}ms 도중에 멈춤: ${String(e.message).split("\n")[0]}`); } } await T.ctx.close(); };
    const home = async (T, gap, how) => { // 한 문제 풀이 보고 그만둠 → 결과 화면의 '게임 목록'
      const { p } = T; await T.open("#find"); await p.click("#goBtn"); await p.waitForTimeout(800); await p.click("#skipBtn"); await p.waitForTimeout(300); await p.click("#quitBtn"); await p.waitForTimeout(800);
      await p.locator("#homeBtn").scrollIntoViewIfNeeded(); const [x, y] = await T.at("#homeBtn", 0.5); await T.twice(x, y, gap, how);
      const o = await p.evaluate(() => ({ screen: document.body.dataset.screen, game: G.game })); T.must(o.screen === "home" && !o.game, `결과 화면의 '게임 목록' 두 번(${how}, ${gap}ms): 첫 화면에 머물러야 함 → ${o.screen} ${o.game || ""}`);
    };
    const back = async (T, gap, how) => { // 설정 화면의 '게임 목록으로'
      const { p } = T; await T.open("#find"); const [x, y] = await T.at("#backBtn", 0.5); await T.twice(x, y, gap, how);
      const o = await p.evaluate(() => ({ screen: document.body.dataset.screen, game: G.game })); T.must(o.screen === "home" && !o.game, `설정 화면의 '게임 목록으로'(뒤로) 두 번(${how}, ${gap}ms): 첫 화면에 머물러야 함 → ${o.screen} ${o.game || ""}`);
    };
    const give = async (T, gap, how, f) => { // 빈 지도 채우기 '그만하고 답 보기' → 결과 화면. 단추의 왼쪽 가까이를 두드림
      const { p } = T; await T.open("#fill"); await p.click("#goBtn"); await p.waitForTimeout(700); const [x, y] = await T.at("#fGiveUp", f); await T.twice(x, y, gap, how);
      const o = await p.evaluate(() => ({ screen: document.body.dataset.screen, pressed: document.querySelectorAll("#review [aria-current]").length }));
      T.must(o.screen === "result" && o.pressed === 0, `'그만하고 답 보기' 두 번(${how}, ${gap}ms): 결과 화면에 머물고 '다시 볼 곳' 줄이 눌리면 안 됨 → ${o.screen}, 눌린 줄 ${o.pressed}`);
    };
    await run(390, 844, "touch", "게임 목록", [90, 200, 400], 0.5, home); await run(390, 844, "mouse", "게임 목록", [90], 0.5, home);
    await run(820, 1180, "touch", "게임 목록", [200], 0.5, home); await run(1280, 800, "mouse", "게임 목록", [90, 200, 400], 0.5, home);
    await run(360, 640, "touch", "뒤로", [90, 200, 400], 0.5, back); await run(360, 640, "mouse", "뒤로", [200], 0.5, back);
    await run(390, 844, "touch", "그만하고 답 보기", [90, 200], 0.15, give); await run(390, 844, "mouse", "그만하고 답 보기", [200], 0.15, give);
  });

  // ── 2) 휴대폰: 진행판을 접은 채 다 풀면 판이 펴져 '다음 문제'가 보임 ──
  await sect("접힌 판", async () => {
    const T = await mk(390, 844, true); const { p, must } = T;
    await T.open("#color?atlas=korea&lv=3"); await p.click("#goBtn"); await p.waitForTimeout(450);
    await p.tap("#sheetHandle"); await p.waitForTimeout(300);
    must(await p.evaluate(() => $("#app").classList.contains("sheet-min")), "시험 준비: 손잡이로 판이 접혀야 함");
    // 풀이기의 답대로 모두 칠함(접힌 채로)
    await p.evaluate(() => { const E = window.ENGINES.color, s = cur().colr.s, sol = E.solve(s, cur().colr.k); for (const n of s.nodes) { document.querySelector(`#ansOpts .colr-btn[data-i="${sol.get(n.key)}"]`).click(); E.click(unitBy[n.codes[0]]); } });
    await p.waitForTimeout(500);
    const o = await p.evaluate(() => ({ busy, folded: $("#app").classList.contains("sheet-min"), nextVis: !!$("#nextBtn").offsetParent && !$("#nextBtn").hidden, aria: $("#sheetHandle").getAttribute("aria-expanded") }));
    must(o.busy && !o.folded && o.nextVis && o.aria === "true", `접은 채 다 칠하면 판이 펴져 '다음 문제'가 보여야 함 → ${JSON.stringify(o)}`);
    // 접지 않고 푼 판은 그대로(펴진 채)
    await p.evaluate(() => $("#nextBtn").click()); await p.waitForTimeout(500);
    must(await p.evaluate(() => !$("#app").classList.contains("sheet-min")), "다음 장에서는 펴진 채로 시작해야 함");
    await T.ctx.close();
  });

  // ── 3) 잘못된 % 주소 ──
  await sect("잘못된 % 주소", async () => {
    const T = await mk(1280, 800); const { p, must } = T;
    const state = () => p.evaluate(() => ({ boot: !!document.querySelector("#boot"), screen: document.body.dataset.screen || null, title: $("#setTitle") ? $("#setTitle").textContent : null, go: !!($("#goBtn") && $("#goBtn").offsetParent), game: G.game, lv: window.ENGINES && ENGINES.color ? ENGINES.color.lv() : null, atlas: G.atlas }));
    await p.goto(U + "#color"); await p.waitForSelector("#goBtn", { state: "visible" }); await p.waitForTimeout(900); const base = await state();
    for (const h of ["#color?lv=%", "#color?atlas=world&lv=3%", "#color?lv=%E0%A4%A", "#find?atlas=%"]) {
      await p.goto("about:blank"); await p.goto(U + h);
      await p.waitForFunction(() => !document.querySelector("#boot"), null, { timeout: 5000 }).catch(() => {});
      await p.waitForTimeout(900); const s = await state();
      const isFind = h.startsWith("#find");
      must(!s.boot && s.screen === "setup" && s.go && s.game === (isFind ? "find" : "color") && (isFind || s.title === "이웃은 다른 색"), `${h} 로 열기: 로딩 화면이 걷히고 설정 화면이 열려야 함 → ${JSON.stringify(s)}`);
      if (!isFind && h === "#color?lv=%") must(s.lv === base.lv && s.atlas === base.atlas, `${h}: 기본값으로 열려야 함(단계 ${s.lv}/${base.lv}, 지도 ${s.atlas}/${base.atlas})`);
      if (h === "#color?atlas=world&lv=3%") must([1, 2, 3].includes(s.lv) && s.atlas === "world", `${h}: 지도는 세계, 단계는 1~3 안 → ${JSON.stringify(s)}`);
    }
    // hashchange 길: 이미 열린 쪽에서 같은 주소로 바꿈
    for (const h of ["#color?lv=%", "#color?atlas=world&lv=3%"]) {
      await p.goto("about:blank"); await p.goto(U); await p.waitForSelector(".card", { state: "visible" }); await p.waitForTimeout(700);
      await p.evaluate((h) => { location.hash = h; }, h); await p.waitForTimeout(900); const s = await state();
      must(s.screen === "setup" && s.game === "color" && s.go && s.title === "이웃은 다른 색" && [1, 2, 3].includes(s.lv), `hashchange ${h}: 설정 화면이 열려야 함 → ${JSON.stringify(s)}`);
    }
    await T.ctx.close();
  });

  // ── 4) 지도 다시 맞춤 회귀(휴대폰): 접었다 펴기·화면 돌리기 뒤에도 보기 범위가 같음 ──
  await sect("지도 다시 맞춤", async () => {
    const T = await mk(390, 844, true); const { p, must } = T;
    await T.open("#find"); await p.click("#goBtn"); await p.waitForTimeout(700);
    // 보기 범위: 바뀌는 중에 재지 않게, 두 번 연달아 같을 때까지(최대 4초) 기다린 값
    const V = async () => { const get = () => p.evaluate(() => ({ x: vb.x, y: vb.y, w: vb.w, h: vb.h })); let a = await get(); for (let i = 0; i < 26; i++) { await p.waitForTimeout(150); const c = await get(); if (JSON.stringify(a) === JSON.stringify(c)) return c; a = c; } return a; }, same = (a, c) => ["w", "h"].every((k) => Math.abs(a[k] - c[k]) <= a[k] * 0.01) && ["x", "y"].every((k) => Math.abs(a[k] - c[k]) <= a.w * 0.01);
    const v0 = await V();
    for (let i = 0; i < 5; i++) { await p.tap("#sheetHandle"); await p.waitForTimeout(250); await p.tap("#sheetHandle"); await p.waitForTimeout(250); }
    const v1 = await V(); must(same(v0, v1), `판을 접었다 펴기 5번 뒤 보기 범위가 처음과 같아야 함: ${JSON.stringify(v0)} → ${JSON.stringify(v1)}`);
    for (let i = 0; i < 2; i++) { await p.setViewportSize({ width: 844, height: 390 }); await p.waitForTimeout(500); await p.setViewportSize({ width: 390, height: 844 }); await p.waitForTimeout(500); }
    const v2 = await V(); must(same(v0, v2), `화면 돌렸다 되돌리기 2번 뒤 보기 범위가 처음과 같아야 함: ${JSON.stringify(v0)} → ${JSON.stringify(v2)}`);
    await T.ctx.close();
  });

  // ── 5) 주소 값 훑기: GAMES 의 모든 게임 × 주소가 읽는 모든 키(applyPreset 에서 읽음) × 이상한 값 ──
  //   DEVNOTES 1절의 규칙은 '모르는 값은 기본값으로'예요. 그래서 #게임?키=값 에 zzz·%·빈 값·-1·99999 를 넣어 열면
  //   ① 설정 화면이 열리고 ② 설정 화면의 눌린 칩 따위가 그 키를 안 넣었을 때와 같고 ③ '시작하기'를 누르면 판이 시작되어 첫 문제가 나오고 ④ 화면 오류가 없어야 해요.
  //   (#order?scope=% 는 설정 화면은 열리는데 시작하기가 안 먹었어요.) 새 키·새 게임은 코드에서 읽어 오므로 따로 더할 것이 없어요.
  //   값 가짓수는 줄이지 않았어요(게임 36 × 키 18 × 값 5 + 묶음 주소). 대신 시간을 줄이려고:
  //   · 게임마다 쪽을 새로 열고 그 안에서는 설정(G)을 처음 상태로 되돌려 가며 evaluate 한 번에 한 주소씩 열어요(쪽을 새로 여는 것보다 훨씬 빨라요)
  //   · 설정 화면의 모습과 판을 시작하기 전의 설정 값(G·상품 모드·엔진 단계)이 키 없이 연 것과 똑같으면 '시작하기'는 건너뛰어요(같은 설정이면 같은 판). 다르면 시작해서 문제 수까지 견줘요
  //   · 게임을 세 쪽에 나눠 한꺼번에 돌려요
  await sect("주소 값 훑기", async () => {
    const T = await mk(1280, 800); const { p, must } = T;
    const VALS = ["zzz", "%", "", "-1", "99999"];
    await p.goto(U); await p.waitForSelector(".card", { state: "visible" }); await p.waitForTimeout(800);
    const info = await p.evaluate(() => ({ games: GAMES.map((g) => g.id),
      keys: [...new Set([...applyPreset.toString().matchAll(/\bp\.(\w+)/g)].map((m) => m[1]).concat(typeof PRESET_OK === "undefined" ? [] : Object.keys(PRESET_OK)))] }));
    must(info.games.length >= 30 && info.keys.length >= 15, `시험 준비: 게임 ${info.games.length}개·키 ${info.keys.length}개를 읽어야 함(키: ${info.keys.join(",")})`);
    // [기준 주소 앞부분, 키]: 키 하나씩, 그리고 단계 2에서 시도를 고르는 묶음(grp)
    const cases = [...info.keys.map((k) => ["", k]), ["lv=2", "grp"], ["atlas=world&lv=2", "grp"]];
    const bad = [], games = info.games.filter((id) => !process.env.MMK_GAME || process.env.MMK_GAME.split(",").includes(id)); // MMK_GAME=daily,order: 디버깅용
    const shard = async (mine) => {
      const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } }), q = await ctx.newPage(), perr = []; await require("./_page")(q);
      q.on("pageerror", (e) => perr.push(`쪽 오류: ${e.message}`)); q.on("console", (m) => m.type() === "error" && perr.push(`console: ${m.text()}`));
      for (const id of mine) {
        await q.goto("about:blank"); await q.goto(U); await q.waitForSelector(".card", { state: "visible" }); await q.waitForTimeout(500);
        await q.evaluate(() => { window.__snap = JSON.stringify(G); });
        // 한 주소를 열어 보고 모습을 돌려줌. sig: 설정 화면의 모습, st: 시작 전 설정 값 전부, start: 시작한 뒤 모습(문제 수 등)
        const probe = async (h, base) => {
          perr.length = 0;
          const r = await q.evaluate(async ({ id, h, base }) => {
            const snap = JSON.parse(window.__snap); for (const k of Object.keys(G)) delete G[k]; Object.assign(G, snap); prodMode = null;
            const out = { h }, vis = (e) => !!e.offsetParent;
            try {
              const [gid, pr] = parseHash(h); await openGame(gid, pr);
              out.setup = document.body.dataset.screen === "setup" && G.game === id && vis($("#goBtn"));
              out.sig = JSON.stringify([G.atlas, G.lv, $("#setTitle").textContent, $("#goBtn").disabled, [...document.querySelectorAll("#setup [aria-pressed]")].filter(vis).map((b) => b.textContent.trim() + ":" + b.getAttribute("aria-pressed"))]);
              out.st = JSON.stringify([G, prodMode, ENG().lv ? ENG().lv() : null]);
              if (out.setup && base && base.started && base.sig === out.sig && base.st === out.st) { out.same = true; out.started = true; return out; }
              if (!out.setup) return out;
              $("#goBtn").click();
              for (let i = 0; i < 100 && !((G.on || F.on) && document.body.dataset.screen !== "setup"); i++) await new Promise((r) => setTimeout(r, 20));
              out.started = (G.on || F.on) && document.body.dataset.screen !== "setup";
              out.start = JSON.stringify([document.body.dataset.screen, G.on ? Q.length : F.items.length, $("#pName").textContent.length > 0 || F.on]);
              try { if (F.on) fillEnd("quit"); else if (G.on) finish(true); await goHome(); } catch (e) { out.err = "끝내기: " + e.message; }
            } catch (e) { out.err = e.message; }
            return out;
          }, { id, h, base });
          r.errs = [...new Set(perr)].slice(0, 2);
          return r;
        };
        const bases = {}; // 키 없는 기준은 게임마다(그리고 묶음 주소의 앞부분마다) 한 번만
        for (const [pre, key] of cases) {
          const base = bases[pre] || (bases[pre] = await probe(`${id}${pre ? "?" + pre : ""}`));
          if (base.err || !base.setup || !base.started || base.errs.length) { bad.push(`#${base.h}(키 없이): ${base.err || base.errs[0] || (base.setup ? "시작이 안 됨" : "설정 화면이 안 열림")}`); continue; }
          for (const v of VALS) {
            const r = await probe(`${id}?${pre}${pre ? "&" : ""}${key}=${v}`, base);
            const why = r.err ? "오류 " + r.err : !r.setup ? "설정 화면이 안 열림" : r.errs.length ? "화면 오류 " + r.errs[0] : r.sig !== base.sig ? "설정 화면이 기본값일 때와 다름 " + r.sig.slice(0, 200) : !r.started ? "시작하기를 눌러도 판이 안 시작됨" : !r.same && r.start !== base.start ? `첫 문제가 기본값일 때와 다름 ${r.start} ≠ ${base.start}` : "";
            if (why) bad.push(`#${r.h}: ${why}`);
          }
        }
      }
      await ctx.close();
    };
    await Promise.all([0, 1, 2].map((k) => shard(games.filter((_, i) => i % 3 === k))));
    must(!bad.length, `주소 값 훑기에서 어긋난 것 ${bad.length}건:\n    ${bad.slice(0, 40).join("\n    ")}${bad.length > 40 ? `\n    … 외 ${bad.length - 40}건` : ""}`);
    // 실제 주소로 새로 열기·이미 열린 쪽에서 주소만 바꾸기(hashchange) — 검토에서 나온 #order?scope=% / zzz
    for (const h of ["#order?scope=%", "#order?scope=zzz", "#dir?scope=zzz", "#shape?ans=zzz", "#find?n=zzz"]) {
      const id = h.slice(1).split("?")[0];
      await p.goto("about:blank"); await p.goto(U + h); await p.waitForSelector("#goBtn", { state: "visible" }); await p.waitForTimeout(700); await p.click("#goBtn"); await p.waitForTimeout(700);
      let o = await T.st(); must(o.screen === "play" && o.on, `${h} 처음 열기: 시작하기를 누르면 판이 시작되어야 함 → ${T.S(o)}`);
      await p.goto("about:blank"); await p.goto(U); await p.waitForSelector(".card", { state: "visible" }); await p.waitForTimeout(700);
      await p.evaluate((h) => { location.hash = h; }, h); await p.waitForSelector("#goBtn", { state: "visible" }); await p.waitForTimeout(700); await p.click("#goBtn"); await p.waitForTimeout(700);
      o = await T.st(); must(o.screen === "play" && o.on && o.logN === 0, `${h} hashchange: 시작하기를 누르면 판이 시작되어야 함 → ${T.S(o)}`);
      must(await p.evaluate(() => $("#pName").innerHTML.length > 0 && Q.length > 0), `${h}: 첫 문제가 나와야 함(${id})`);
    }
    await T.ctx.close();
  });

  await b.close();
  say(errs.length ? "오류:\n" + errs.join("\n") : "오류: 없음");
  if (errs.length) process.exitCode = 1;
})();
