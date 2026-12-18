// 「이름표 붙이기」(js/label.js) 자동 점검
//   1) 지도(우리나라·세계·읍면동) × 단계(1·2)마다 정답대로 끝까지: 장 수·이름표 수, 점수, 결과의 '한 번에 맞힘'·'맞힘'이 이름표 수로 세어지는지(본체 endRound 의 sub)
//   2) 틀린 자리 세 번(100·50·20·0점), 이번 장의 다른 이름표 자리를 누르면 이름을 알려 주지 않고, 이번 장에 없는 곳은 이름만 알려 주고 기회는 그대로
//   3) 아주 작게 보이는 곳(휴대폰의 세종)은 둘레를 눌러도 붙고, 멀리 누르면 안 붙음
//   4) 끌어다 놓기(마우스·손가락), 키보드(이름표 단추에서 Enter → 지도에서 화살표·Enter)
//   5) 모르겠어요·그만하기, 결과에서 다시 보기, 틀린 곳만(틀린 이름표만 다시)·다시 하기, '다음 문제' 두 번 두드림
//   6) 다른 게임으로 넘어간 뒤 흔적(이름표 줄·칠·끌던 이름표·카드 감춤·누름 처리)이 남지 않는지
//   7) 밝은·어두운·선명한 화면에서 이름표 단추 글자가 읽히는지(명도 대비 4.5:1), 붙일 곳의 칠이 땅과 다른지
//   8) 화면 크기(360×640·390×844·820×1180·1280×800, 글자 「가장 크게」 포함)마다 이름표 줄·단추가 화면 안에 있고, 붙일 자리가 지도 위 단추·진행판에 가리지 않는지
// 사용: (저장소 폴더에서) python3 -m http.server 8140 을 켠 뒤 node tests/label_test.js <사진 저장 폴더>. MMK_ONLY='키보드'처럼 차례 이름 일부로 골라 돌릴 수 있어요
const { chromium } = require("playwright");
const PORT = process.env.MMK_PORT || 8140; // 다른 포트에서 돌릴 때: MMK_PORT=8141 node tests/…
const OUT = process.argv[2] || require("fs").mkdtempSync(require("path").join(require("os").tmpdir(), "mmk-shots-")); // 사진 폴더를 안 주면 임시 폴더에
const U = `http://localhost:${PORT}/index.html`;
(async () => {
  const errs = []; const say = (...a) => console.log(...a);
  const b = await chromium.launch();
  const mk = async (vw, vh, touch, opt = {}) => {
    const ctx = await b.newContext({ viewport: { width: vw, height: vh }, hasTouch: touch, ...opt }); const p = await ctx.newPage(); await require("./_page")(p);
    p.on("pageerror", (e) => errs.push(`${vw} ${e.message}`)); p.on("console", (m) => m.type() === "error" && errs.push(`${vw} console ${m.text()}`));
    p.on("dialog", (d) => d.dismiss());
    return { ctx, p };
  };
  let p = null, VW = 0, TOUCH = false;
  const must = (c, m) => { if (!c) errs.push(`${VW} ${m}`); return c; };
  const txt = (sel) => p.textContent(sel);
  const open = async (h) => { await p.goto("about:blank"); await p.goto(U + h); await p.waitForSelector("#goBtn", { state: "visible" }); await p.waitForTimeout(600); };
  const go = async (h) => { await open(h); await p.click("#goBtn"); await p.waitForTimeout(500); };
  // 지금 장: 이름표(곳)마다 이름·화면 자리(px)·화면 크기, 고른 이름표, 붙인 것
  const sheet = () => p.evaluate(() => {
    const E = window.ENGINES.label, L = cur().lab, sel = document.querySelector('.lab-chip[aria-pressed="true"]'), m = svg.getScreenCTM(), upp = vb.w / svg.clientWidth;
    const items = [...document.querySelectorAll(".lab-chip")].map((b) => { const it = L.s.by[b.dataset.k], a = E.pt(it), s = new DOMPoint(a.x, a.y).matrixTransform(m), r = boxOf(it.codes.map((c) => unitBy[c].el));
      return { k: it.key, name: it.name, x: s.x, y: s.y, size: Math.max(r.width, r.height) / upp, done: b.disabled, cls: b.className }; });
    return { items, sel: sel ? sel.dataset.k : null, n: items.length, fb: $("#feedback").textContent, tries: $("#triesT").textContent, score: $("#score").textContent, next: !$("#nextBtn").hidden, res: !$("#result").hidden, on: G.on };
  });
  const tapAt = (x, y) => (TOUCH ? p.touchscreen.tap(x, y) : p.mouse.click(x, y));
  const chip = (k) => (TOUCH ? p.tap(`.lab-chip[data-k="${k}"]`) : p.click(`.lab-chip[data-k="${k}"]`));
  // 지금 장을 정답대로 다 붙임(이름표를 하나씩 고르고 제자리를 누름)
  const solve = async () => {
    const S = await sheet();
    for (const it of S.items.filter((x) => !x.done)) {
      await chip(it.k); await p.waitForTimeout(60);
      const s = await sheet(), me = s.items.find((x) => x.k === it.k); await tapAt(me.x, me.y); await p.waitForTimeout(90);
      const s2 = await sheet(); must(s2.items.find((x) => x.k === it.k).done, `${it.name}: 제자리를 눌렀는데 안 붙음 (${s2.fb})`);
    }
    return S.n;
  };
  const next = async () => { await p.waitForTimeout(200); if (!must(await p.isVisible("#nextBtn"), `다음 문제 단추가 없음: '${await txt("#feedback")}'`)) throw new Error("다음 문제 없음"); await (TOUCH ? p.tap("#nextBtn") : p.click("#nextBtn")); await p.waitForTimeout(450); };
  // 차례마다 멈춰도 다음 차례는 이어 감(멈춘 까닭은 오류 줄에)
  const part = async (name, fn) => { if (process.env.MMK_ONLY && !name.includes(process.env.MMK_ONLY)) return; try { await fn(); } catch (e) { errs.push(`${name} 도중에 멈춤: ${String(e.message).split("\n")[0]}`); } };
  const traces = () => p.evaluate(() => ({ chips: document.querySelectorAll(".lab-chip, .lab-tray").length, to: document.querySelectorAll(".u.lab-to, .u.lab-miss").length, ghost: document.querySelectorAll(".lab-ghost").length,
    tight: document.querySelectorAll(".lab-tight").length, keyed: document.querySelectorAll("#map .tag[data-k]").length, ptr: document.querySelector("#ansOpts").onpointerdown === null && document.querySelector("#ansOpts").onpointerup === null }));

  // ── 1) 지도 × 단계: 정답대로 끝까지 ──
  await part("1) 끝까지", async () => {
  for (const [vw, vh, touch] of [[1280, 800, false], [390, 844, true]]) {
    const T = await mk(vw, vh, touch); p = T.p; VW = vw; TOUCH = touch;
    const HS = vw > 500 ? ["#label?atlas=korea&lv=1", "#label?atlas=korea&lv=2&grp=41", "#label?atlas=world&lv=1", "#label?atlas=world&lv=2&grp=af", "#label?atlas=dong11&lv=1", "#label?atlas=dong41&lv=2&grp=41110"]
      : ["#label?atlas=korea&lv=1", "#label?atlas=world&lv=2&grp=eu", "#label?atlas=dong11&lv=2&grp=11680"];
    for (const h of HS) {
      await open(h);
      must((await txt("#setTitle")) === "이름표 붙이기" && !(await p.isHidden("#lvOpts")), `${h} 설정 화면`);
      await p.evaluate(() => store.set(bestKey(), null));
      await p.click("#goBtn"); await p.waitForTimeout(500);
      const info = await p.evaluate(() => ({ Q: Q.length, want: Math.min(3, Math.ceil(Math.min(window.ENGINES.label.range().nodes.length, 18) / 6)), n: Q.map((q) => q.lab.items.length), all: window.ENGINES.label.range().nodes.length }));
      must(info.Q === info.want && info.n.every((x) => x >= 1 && x <= 6), `${h} 장 수·이름표 수 ${JSON.stringify(info)}`);
      let N = 0;
      for (let i = 0; i < info.Q; i++) {
        const s0 = await sheet();
        must(s0.items.every((x) => !x.done) && s0.sel && s0.tries.startsWith(`이름표 ${s0.n}개 중 0개`), `${h} ${i + 1}장 시작 상태 ${s0.tries}`);
        N += await solve();
        const s1 = await sheet();
        must(s1.next && s1.fb.includes("모두 한 번에") && s1.score === String(100 * (i + 1)), `${h} ${i + 1}장 끝: ${s1.fb} 점수 ${s1.score}`);
        if (i === 0 && vw > 500 && h.includes("korea&lv=1")) await p.screenshot({ path: `${OUT}/label_end_${vw}.png` });
        await next();
      }
      await p.waitForTimeout(300);
      const r = await p.evaluate(() => ({ res: !$("#result").hidden, score: $("#rScore").textContent, max: $("#rMax").textContent, first: $("#rFirst").textContent, ok: $("#rOk").textContent, best: $("#rBest").textContent, xp: document.querySelector("#rXp, .xp-line, .rxp") ? 1 : 0 }));
      must(r.res && r.score === String(100 * info.Q) && r.max === String(100 * info.Q) && r.first === `${N} / ${N}` && r.ok === `${N} / ${N}`, `${h} 결과 ${JSON.stringify(r)} (이름표 ${N}개)`);
      say(vw, h, `장 ${info.Q} · 이름표 ${N}개 · 결과 ${r.score}/${r.max} · 한 번에 ${r.first}`);
    }
    // 흔적: 다른 게임으로 넘어가 시작
    await p.evaluate(() => { location.hash = "#find?atlas=korea&lv=1"; }); await p.waitForTimeout(900); await p.click("#goBtn"); await p.waitForTimeout(400);
    const tr = await traces();
    must(!tr.chips && !tr.to && !tr.ghost && !tr.tight && !tr.keyed && tr.ptr, `결과 뒤 이름 찾기에 흔적 ${JSON.stringify(tr)}`);
    await T.ctx.close();
  }
  });

  // ── 2) 틀린 자리·다른 이름표 자리·범위 안 다른 곳 / 3) 작은 곳 / 5) 모르겠어요·그만하기·틀린 곳만·다시 하기 ──
  await part("2) 틀린 자리·작은 곳·모르겠어요", async () => {
  for (const [vw, vh, touch] of [[1280, 800, false], [390, 844, true]]) {
    const T = await mk(vw, vh, touch); p = T.p; VW = vw; TOUCH = touch;
    // 장을 정해서 시작: 전국 시도에서 세종·대전·충남·충북·경기·서울(세종이 작게 보이고 이웃이 이번 장에 있음)
    const custom = async (keys) => {
      await open("#label?atlas=korea&lv=1");
      await p.evaluate((keys) => { const s = window.ENGINES.label.range(); start([{ title: s.name, sub: "이름표 6개", groupLv: true, groups: [[]], label: s.name + " 1장", key: "labt", askText: "", lab: { s, items: keys.map((k) => s.by[k]) } }]); }, keys);
      await p.waitForTimeout(500);
    };
    await custom(["36", "30", "44", "43", "41", "11"]);
    let S = await sheet(); const by = (k) => S.items.find((x) => x.k === k);
    // 첫 이름표(세종): 다른 이름표 자리(대전) 세 번 → 이름을 알려 주지 않고, 세 번째에 세종 자리를 보여 줌
    await chip("36"); await p.waitForTimeout(60);
    for (let t = 1; t <= 3; t++) {
      S = await sheet(); await tapAt(by("44").x, by("44").y); await p.waitForTimeout(120); S = await sheet();
      if (t < 3) must(S.fb.includes("다른 이름표의 자리") && !S.fb.includes("충청남도") && S.tries.includes(`기회 ${3 - t}번`), `틀림 ${t}: '${S.fb}' / '${S.tries}'`);
    }
    must(S.items.find((x) => x.k === "36").cls.includes("miss") && S.fb.includes("기회를 다 썼어요") && (await p.evaluate(() => unitBy["36110"].el.classList.contains("lab-miss"))), `세 번 틀린 뒤 보여 주기: ${S.fb}`);
    must(!S.items.find((x) => x.k === "44").done, "틀린 자리였던 충남은 그대로");
    // 범위 안의 다른 곳(이번 장에 없음): 이름은 알려 주고 기회는 그대로
    await chip("30"); await p.waitForTimeout(60);
    const outPt = await p.evaluate(() => { const u = unitsOf("47")[0], a = landAt(u), s = new DOMPoint(a.x, a.y).matrixTransform(svg.getScreenCTM()); return [s.x, s.y]; });
    await tapAt(outPt[0], outPt[1]); await p.waitForTimeout(120); S = await sheet();
    must(S.fb.includes("경상북도") && S.tries.includes("기회 3번"), `이번 장에 없는 곳: '${S.fb}' '${S.tries}'`);
    // 대전: 한 번 틀리고 맞힘(50점), 충남: 두 번 틀리고 맞힘(20점)
    await tapAt(by("41").x, by("41").y); await p.waitForTimeout(100); await tapAt(by("30").x, by("30").y); await p.waitForTimeout(120);
    await chip("44"); await p.waitForTimeout(60);
    await tapAt(by("11").x, by("11").y); await p.waitForTimeout(100); await tapAt(by("43").x, by("43").y); await p.waitForTimeout(100); await tapAt(by("44").x, by("44").y); await p.waitForTimeout(120);
    S = await sheet(); must(S.items.find((x) => x.k === "30").done && S.items.find((x) => x.k === "44").done, `늦게 맞힘: ${S.fb}`);
    must(await p.evaluate(() => unitBy["30110"].el.classList.contains("g2") && unitsOf("44").every((u) => u.el.classList.contains("g2"))), "늦게 맞힌 곳은 g2");
    // 나머지 셋은 한 번에(100점씩) → 장 점수 (0 + 50 + 20 + 300) / 6 = 62
    await solve(); S = await sheet();
    must(S.next && S.score === "62" && S.fb.includes("6개 가운데 5개"), `점수 100·50·20·0: '${S.score}' '${S.fb}'`);
    await next(); await p.waitForTimeout(300);
    must((await txt("#rFirst")) === "3 / 6" && (await txt("#rOk")) === "5 / 6", `결과 이름표 수: ${await txt("#rFirst")} · ${await txt("#rOk")}`);
    // 결과에서 다시 보기: 그 장의 칠·이름표
    if (await p.isVisible("#review button")) { await p.click("#review button"); await p.waitForTimeout(400); const rv = await p.evaluate(() => ({ tags: document.querySelectorAll("#map .tag[data-k]").length, miss: document.querySelectorAll(".u.lab-miss").length, g1: document.querySelectorAll(".u.g1").length })); must(rv.tags === 6 && rv.miss >= 1 && rv.g1 >= 3, `다시 보기 ${JSON.stringify(rv)}`); }
    else must(false, "결과의 다시 볼 곳 줄이 없음");

    // 3) 작은 곳: 휴대폰 크기에서 세종이 24px 보다 작으면 둘레(12px 안)를 눌러도 붙고, 40px 밖은 안 붙음
    if (vw < 500) {
      await custom(["36", "11", "26", "50", "47", "51"]);
      if ((await sheet()).items.find((x) => x.k === "36").size >= 24) { await p.tap("#zOut"); await p.waitForTimeout(200); } // 이 크기에서 세종이 24px 넘게 보이면 한 번 줄여서
      S = await sheet();
      const sj = S.items.find((x) => x.k === "36"); must(sj.size < 24, `세종 화면 크기 ${sj.size.toFixed(1)}px (작은 곳이어야 시험이 뜻이 있음)`);
      await chip("36"); await p.waitForTimeout(60);
      await tapAt(sj.x + sj.size / 2 + 40, sj.y); await p.waitForTimeout(120); S = await sheet();
      must(!S.items.find((x) => x.k === "36").done, `세종 40px 밖을 눌렀는데 붙음`);
      await tapAt(sj.x + sj.size / 2 + 9, sj.y + 3); await p.waitForTimeout(120); S = await sheet();
      must(S.items.find((x) => x.k === "36").done, `세종 둘레를 눌렀는데 안 붙음: '${S.fb}'`);
    }

    // 5) 모르겠어요·그만하기
    await go("#label?atlas=korea&lv=1");
    S = await sheet(); const k0 = S.sel;
    await (TOUCH ? p.tap("#skipBtn") : p.click("#skipBtn")); await p.waitForTimeout(150); S = await sheet();
    must(S.items.find((x) => x.k === k0).cls.includes("miss") && S.sel && S.sel !== k0 && S.fb.includes("보여 줬어요"), `모르겠어요: '${S.fb}'`);
    for (let i = 0; i < 6 && !(await sheet()).next; i++) { await p.waitForTimeout(760); await (TOUCH ? p.tap("#skipBtn") : p.click("#skipBtn")); await p.waitForTimeout(120); }
    S = await sheet(); must(S.next && S.score === "0", `모두 모르겠어요: 점수 ${S.score}`);
    // '다음 문제' 두 번 두드림: 둘째 누름이 새 장의 모르겠어요·그만하기에 떨어지지 않게(본체 TAP_ARM)
    await p.waitForTimeout(760); // 바로 앞 '모르겠어요' 누름의 연타 막기(0.7초)가 끝난 뒤
    const nb = await p.evaluate(() => { const r = $("#nextBtn").getBoundingClientRect(); return [r.left + r.width * 0.3, r.top + r.height / 2]; });
    await tapAt(nb[0], nb[1]); await p.waitForTimeout(200); await tapAt(nb[0], nb[1]); await p.waitForTimeout(300); S = await sheet();
    must(S.on && !S.res && S.items.every((x) => !x.done), `다음 문제 두 번: 새 장이 그대로가 아님 ${S.tries} ${S.fb}`);
    await p.waitForTimeout(760); await (TOUCH ? p.tap("#quitBtn") : p.click("#quitBtn")); await p.waitForTimeout(400);
    must((await txt("#rTitle")).includes("그만한 곳까지") && (await p.evaluate(() => store.get(bestKey(), null))) === null, "그만하기: 결과 제목·최고 기록 안 남김");
    // 틀린 곳만: 첫 장의 틀린 이름표만 다시
    await p.waitForTimeout(760);
    must(await p.isVisible("#retryWrongBtn"), "틀린 곳만 단추");
    await (TOUCH ? p.tap("#retryWrongBtn") : p.click("#retryWrongBtn")); await p.waitForTimeout(500); S = await sheet();
    const want = await p.evaluate(() => cur().lab.bad.length);
    must(S.on && S.n === want && S.n >= 1, `틀린 곳만: 이름표 ${S.n}개(틀린 것 ${want}개)`);
    await solve(); S = await sheet(); must(S.next, "틀린 곳만: 다 붙이면 다음");
    await p.waitForTimeout(760); await (TOUCH ? p.tap("#quitBtn") : p.click("#quitBtn")); await p.waitForTimeout(400);
    await p.waitForTimeout(760); await (TOUCH ? p.tap("#againBtn") : p.click("#againBtn")); await p.waitForTimeout(500); S = await sheet();
    must(S.on && S.items.every((x) => !x.done) && (await p.evaluate(() => !G.retry)), "다시 하기");
    // 6) 그만두고 다른 게임(이웃은 다른 색·지도 퍼즐) → 흔적 없음, 다시 이름표 붙이기
    await (TOUCH ? p.tap("#quitBtn") : p.click("#quitBtn")); await p.waitForTimeout(300);
    for (const h of ["#color?atlas=korea&lv=1", "#puzzle?atlas=korea&lv=1"]) {
      await p.evaluate((h) => { location.hash = h; }, h); await p.waitForTimeout(900); await p.click("#goBtn"); await p.waitForTimeout(400);
      const tr = await traces(); must(!tr.chips && !tr.to && !tr.ghost && !tr.tight && !tr.keyed && tr.ptr, `${h} 에 흔적 ${JSON.stringify(tr)}`);
      await p.click("#quitBtn"); await p.waitForTimeout(300);
    }
    await go("#label?atlas=world&lv=1"); await solve(); must((await sheet()).next, "다른 게임 뒤 다시 이름표 붙이기");
    await T.ctx.close();
  }
  });

  // ── 4) 끌어다 놓기·키보드 ──
  await part("4) 끌기·키보드", async () => {
  {
    let T = await mk(1280, 800, false); p = T.p; VW = 1280; TOUCH = false;
    await go("#label?atlas=world&lv=2&grp=as");
    let S = await sheet(); const it = S.items[2];
    const cb = await p.evaluate((k) => { const r = document.querySelector(`.lab-chip[data-k="${k}"]`).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, it.k);
    await p.mouse.move(cb[0], cb[1]); await p.mouse.down(); await p.mouse.move(cb[0] + 30, cb[1], { steps: 3 });
    must((await p.evaluate(() => document.querySelectorAll(".lab-ghost").length)) === 1, "끌 때 따라오는 이름표");
    await p.mouse.move(it.x, it.y, { steps: 12 }); await p.mouse.up(); await p.waitForTimeout(150);
    S = await sheet(); must(S.items.find((x) => x.k === it.k).done && !(await p.evaluate(() => document.querySelectorAll(".lab-ghost").length)), `마우스로 끌어다 놓기: '${S.fb}'`);
    // 지도 밖(진행판)에 놓으면 안 붙고 안내
    const it2 = S.items.find((x) => !x.done), cb2 = await p.evaluate((k) => { const r = document.querySelector(`.lab-chip[data-k="${k}"]`).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, it2.k);
    await p.mouse.move(cb2[0], cb2[1]); await p.mouse.down(); await p.mouse.move(cb2[0], cb2[1] - 60, { steps: 5 }); await p.mouse.up(); await p.waitForTimeout(120);
    S = await sheet(); must(!S.items.find((x) => x.k === it2.k).done && S.sel === it2.k && S.fb.includes("지도의 제자리"), `진행판에 놓음: '${S.fb}'`);
    // 키보드: 이름표 단추에 초점 → Enter 로 고르기 → 지도에서 화살표로 그 곳에 가서 Enter
    const it3 = S.items.find((x) => !x.done && x.k !== S.sel) || it2;
    await p.focus(`.lab-chip[data-k="${it3.k}"]`); await p.keyboard.press("Enter"); await p.waitForTimeout(80);
    S = await sheet(); must(S.sel === it3.k && S.fb.includes("골랐어요"), `키보드로 이름표 고르기: '${S.fb}'`);
    await p.keyboard.press("Tab"); // 지도에 초점이 가는 길은 화면마다 달라서, 지도에 직접 초점을 두고 키보드 표시를 그 곳 아래에서 시작
    await p.evaluate((k) => { const a = window.ENGINES.label.pt(cur().lab.s.by[k]), upp = vb.w / svg.clientWidth; svg.focus(); kb = { x: a.x + upp, y: a.y + 8 * upp }; }, it3.k);
    await p.keyboard.press("ArrowUp"); await p.waitForTimeout(60);
    const kbOn = await p.evaluate((k) => { const a = window.ENGINES.label.pt(cur().lab.s.by[k]); return Math.hypot(kb.x - a.x, kb.y - a.y) < 1e-6; }, it3.k);
    must(kbOn, "화살표가 이름표 자리로 건너뜀");
    await p.keyboard.press("Enter"); await p.waitForTimeout(150);
    S = await sheet(); must(S.items.find((x) => x.k === it3.k).done, `키보드로 붙이기: '${S.fb}'`);
    // 키보드만으로 나머지: 단추 Enter + 지도 Enter
    for (const x of S.items.filter((y) => !y.done)) {
      await p.focus(`.lab-chip[data-k="${x.k}"]`); await p.keyboard.press(" ");
      await p.evaluate((k) => { const a = window.ENGINES.label.pt(cur().lab.s.by[k]); svg.focus(); kb = { x: a.x, y: a.y }; }, x.k);
      await p.keyboard.press("Enter"); await p.waitForTimeout(100);
    }
    S = await sheet(); must(S.next, `키보드로 한 장 끝: ${S.tries}`);
    await p.keyboard.press("Enter"); await p.waitForTimeout(400); must((await sheet()).items.every((x) => !x.done), "Enter 로 다음 장");
    await T.ctx.close();
    // 손가락으로 끌기(휴대폰): 이름표 줄은 옆으로 밀리고, 위로 끌면 지도에 놓임
    T = await mk(390, 844, true); p = T.p; VW = 390; TOUCH = true;
    await go("#label?atlas=korea&lv=1");
    S = await sheet(); const ti = S.items[S.items.length - 1];
    await p.evaluate((k) => document.querySelector(`.lab-chip[data-k="${k}"]`).scrollIntoView({ inline: "center", block: "nearest" }), ti.k); await p.waitForTimeout(150);
    const tb = await p.evaluate((k) => { const r = document.querySelector(`.lab-chip[data-k="${k}"]`).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, ti.k);
    S = await sheet(); const tt = S.items.find((x) => x.k === ti.k);
    const cdp = await p.context().newCDPSession(p);
    const touch = (type, x, y) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y, id: 1 }] });
    await touch("touchStart", tb[0], tb[1]);
    for (let i = 1; i <= 14; i++) { await touch("touchMove", tb[0] + ((tt.x - tb[0]) * i) / 14, tb[1] + ((tt.y - tb[1]) * i) / 14); await p.waitForTimeout(16); }
    await touch("touchEnd"); await p.waitForTimeout(200);
    S = await sheet(); must(S.items.find((x) => x.k === ti.k).done, `손가락으로 끌어다 놓기: '${S.fb}'`);
    // 이름표 줄을 옆으로 민 바로 뒤의 누름도 고르기가 됨(pointerup 에서 고름)
    const row = await p.evaluate(() => { const r = document.querySelector(".lab-tray").getBoundingClientRect(); return [r.left + 40, r.right - 40, r.top + r.height / 2]; });
    await touch("touchStart", row[1], row[2]); for (let i = 1; i <= 6; i++) { await touch("touchMove", row[1] - i * 30, row[2]); await p.waitForTimeout(16); } await touch("touchEnd"); await p.waitForTimeout(60);
    const pickMe = await p.evaluate(() => { const b = [...document.querySelectorAll(".lab-chip:not(:disabled)")].find((x) => x.getAttribute("aria-pressed") === "false"); if (!b) return null; const r = b.getBoundingClientRect(); return r.right > 0 && r.left < innerWidth ? [b.dataset.k, r.left + r.width / 2, r.top + r.height / 2] : null; });
    if (pickMe) { await p.touchscreen.tap(pickMe[1], pickMe[2]); await p.waitForTimeout(100); must((await sheet()).sel === pickMe[0], "옆으로 민 뒤 누른 이름표가 골라짐"); }
    await T.ctx.close();
  }
  });

  // ── 7) 화면 모드: 이름표 단추 글자 대비·붙일 곳 칠 ──
  await part("7) 화면 모드", async () => {
  for (const [scheme, contrast] of [["light", "normal"], ["dark", "normal"], ["dark", "high"]]) {
    const T = await mk(390, 844, true, { colorScheme: scheme }); p = T.p; VW = `390 ${scheme}/${contrast}`;
    await open("#label?atlas=korea&lv=1");
    await p.evaluate((c) => { view.c = c; store.set("contrast", c); paintView(); }, contrast);
    await p.click("#goBtn"); await p.waitForTimeout(500);
    await p.evaluate(() => { const E = window.ENGINES.label, L = cur().lab; const b = document.querySelectorAll(".lab-chip"); b[1].click(); const it = L.s.by[b[1].dataset.k]; const a = E.pt(it), s = new DOMPoint(a.x, a.y).matrixTransform(svg.getScreenCTM()); clickAt(s.x, s.y); });
    await p.evaluate(() => { const b = document.querySelectorAll(".lab-chip"); b[2].click(); $("#skipBtn").click(); });
    const cs = await p.evaluate(() => {
      const rgb = (s) => (s.match(/[\d.]+/g) || []).slice(0, 3).map(Number), lum = (c) => { const [r, g, b] = c.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
      const ratio = (a, b) => { const x = lum(rgb(a)), y = lum(rgb(b)); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
      const out = {}; document.querySelectorAll(".lab-chip").forEach((b) => { const s = getComputedStyle(b), k = b.disabled ? (b.classList.contains("done") ? "done" : "miss") : b.getAttribute("aria-pressed") === "true" ? "sel" : "chip"; out[k] = Math.min(out[k] || 99, ratio(s.color, s.backgroundColor)); });
      const to = document.querySelector(".u.lab-to"), land = M.units.find((u) => u.el.getAttribute("class") === "u");
      out.toLand = to && land ? ratio(getComputedStyle(to).fill, getComputedStyle(land.el).fill) : 0; return out;
    });
    for (const k of ["chip", "sel", "done", "miss"]) must(cs[k] >= 4.5, `이름표 단추(${k}) 글자 대비 ${cs[k] && cs[k].toFixed(2)}`);
    must(cs.toLand >= 1.3, `붙일 곳 칠과 땅의 대비 ${cs.toLand.toFixed(2)}`);
    say(VW, "대비", Object.entries(cs).map(([k, v]) => `${k} ${v.toFixed(2)}`).join(" · "));
    await T.ctx.close();
  }
  });

  // ── 8) 화면 크기마다: 이름표 줄·단추가 화면 안, 붙일 자리가 단추·진행판에 가리지 않음 ──
  await part("8) 화면 크기", async () => {
  const SIZES = [[360, 640, true, 1], [390, 844, true, 1], [390, 844, true, 1.4], [820, 1180, true, 1], [1280, 800, false, 1]];
  const SCOPES = ["#label?atlas=korea&lv=1", "#label?atlas=korea&lv=2&grp=47", "#label?atlas=world&lv=1", "#label?atlas=world&lv=2&grp=af", "#label?atlas=world&lv=2&grp=eu", "#label?atlas=dong11&lv=1"];
  for (const [vw, vh, touch, z] of SIZES) {
    const T = await mk(vw, vh, touch); p = T.p; VW = `${vw}×${vh}${z > 1 ? " 글자" + z : ""}`; TOUCH = touch;
    if (z > 1) { await p.goto(U); await p.waitForTimeout(500); await p.evaluate((z) => { view.z = z; store.set("zoom", z); paintView(); }, z); }
    let bad = 0, seen = 0;
    for (const h of SCOPES) {
      await go(h);
      for (let i = 0; i < 3; i++) {
        const c = await p.evaluate(() => {
          const R = svg.getBoundingClientRect(), cov = mapCovers(), m = svg.getScreenCTM(), E = window.ENGINES.label, L = cur().lab, out = { hid: [], ui: [] };
          [...document.querySelectorAll(".lab-chip")].forEach((b) => { const it = L.s.by[b.dataset.k], a = E.pt(it); let { x, y } = new DOMPoint(a.x, a.y).matrixTransform(m);
            if (x < R.left || x > R.right || y < R.top || y > R.bottom || cov.some((c) => x > c[0] && x < c[2] && y > c[1] && y < c[3])) out.hid.push(it.name); });
          const vis = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.top >= 0 && r.bottom <= innerHeight + 0.5 && r.left >= -0.5 && r.right <= innerWidth + 0.5; };
          ["#skipBtn", "#quitBtn", ".lab-tray"].forEach((s) => { if (!vis(document.querySelector(s))) out.ui.push(s); });
          const first = document.querySelector(".lab-chip"); if (!vis(first)) out.ui.push("첫 이름표");
          out.n = L.items.length; out.tight = document.querySelector("#play .prompt").classList.contains("lab-tight"); out.map = Math.round(R.height);
          return out;
        });
        seen += c.n; bad += c.hid.length;
        must(!c.hid.length, `${h} ${i + 1}장: 단추에 가린 자리 ${c.hid.join("·")}`);
        must(!c.ui.length, `${h} ${i + 1}장: 화면 밖 ${c.ui.join("·")}`);
        if (vw === 390 && z === 1 && i === 0 && h.includes("world&lv=2&grp=af")) await p.screenshot({ path: `${OUT}/label_af_${vw}.png` });
        // 장을 끝까지(모르겠어요로) → 끝난 지도도 이름표가 지도 칸 안에
        const n = await p.evaluate(() => cur().lab.items.length);
        for (let k = 0; k < n; k++) await p.evaluate(() => $("#skipBtn").click());
        await p.waitForTimeout(150);
        const tg = await p.evaluate(() => { const R = svg.getBoundingClientRect(), W = WRAP / (vb.w / svg.clientWidth); return [...document.querySelectorAll("#map .tag[data-k] text")].filter((t) => { let r = t.getBoundingClientRect(); if (WRAP && (r.right < R.left || r.left > R.right)) { const k = r.right < R.left ? W : -W; r = { left: r.left + k, right: r.right + k, top: r.top, bottom: r.bottom }; } /* 세계 지도: 보이는 복사본 */ return r.left < R.left - 1 || r.right > R.right + 1 || r.top < R.top - 1 || r.bottom > R.bottom + 1; }).map((t) => t.textContent); });
        must(!tg.length, `${h} ${i + 1}장 끝: 지도 칸 밖으로 잘린 이름표 ${tg.join("·")}`);
        if (!(await p.evaluate(() => !$("#nextBtn").hidden && qi + 1 < Q.length))) break;
        await p.evaluate(() => $("#nextBtn").click()); await p.waitForTimeout(350);
      }
      await p.evaluate(() => G.on && finish(true)); await p.waitForTimeout(150);
    }
    say(VW, `붙일 자리 ${seen}곳 가운데 가린 것 ${bad}`);
    await T.ctx.close();
  }
  });

  say("오류:", errs.length ? errs : "없음"); await b.close(); process.exit(errs.length ? 1 : 0);
})();
