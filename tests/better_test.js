// 12-19 결과 화면의 '지난번보다' 점검(js/progress.js better, js/app.js finish·fillEnd)
//   - 같은 놀이·같은 설정의 바로 앞 판과 견줘 "지난번보다 N문제 더 맞혔어요"·"지난번에 놓친 ○○를 이번엔 맞혔어요"
//   - 첫 판이면 안 보임 · 같거나 줄었으면 맞힌 수 줄은 숨기고 놓쳤다 맞힌 것만 · 나빠졌다는 말은 없음
//   - 그만둔 판·틀린 곳만 다시·두 팀 대결·오늘의 문제는 견주지도 저장하지도 않고 앞 판의 글이 남지 않음
//   - 문제 수가 다르면 맞힌 수는 견주지 않음 · 저장은 기기 키(lastg.<계정>)라 서버 묶음에 안 실리고 계정마다 따로
//   - 빈 지도 채우기도 같은 방식("곳 더 채웠어요")
// 사용: (저장소 폴더에서) python3 -m http.server 8140 을 켠 뒤 node tests/better_test.js
const { chromium } = require("playwright");
const PORT = process.env.MMK_PORT || 8140;
(async () => {
  const b = await chromium.launch(); const bad = [], errs = [];
  const ok = (c, m) => { if (!c) { bad.push(m); console.log("  ✗", m); } else console.log("  ✓", m); };
  const p = await b.newPage({ viewport: { width: 1280, height: 800 } }); await require("./_page")(p);
  p.on("pageerror", (e) => errs.push("pageerror " + e.message)); p.on("console", (m) => m.type() === "error" && errs.push("console " + m.text()));
  p.on("dialog", (d) => d.accept());
  await p.goto(`http://localhost:${PORT}/index.html`); await p.waitForTimeout(1200);
  const box = () => p.evaluate(() => { const e = document.querySelector("#rBetter"); return e ? { hidden: e.hidden, text: e.textContent.replace(/\s+/g, " ").trim() } : null; });
  const last = () => p.evaluate(() => store.get("lastg.guest", {}));
  const click = (sel) => p.evaluate((s) => document.querySelector(s).click(), sel); // el.click() 은 연타 막기(TAP_ARM)에 안 걸려요
  const home = async () => { if (await p.evaluate(() => !document.querySelector("#result").hidden)) await click("#homeBtn"); await p.waitForTimeout(450); };
  // 이름 찾기(시도 17곳 모두 G.n = 0)를 시작해요
  const open = async (o = {}) => {
    await home();
    await click('.card[data-g="find"]'); await p.waitForTimeout(250); await click('.stage[data-lv="1"]');
    await p.evaluate((o) => { G.n = o.n == null ? 0 : o.n; G.team = !!o.team; }, o);
    await click("#goBtn"); await p.waitForTimeout(300);
  };
  // 지금 판을 풀어요. miss: 놓칠(모르겠어요) 이름, quitAt: 그 문제 수만큼 풀고 그만둠
  const solve = async (miss, quitAt) => {
    const total = await p.evaluate(() => Q.length);
    for (let i = 0; i < (quitAt == null ? total : quitAt); i++) {
      const lab = await p.evaluate(() => cur().label);
      if (miss.has(lab)) await click("#skipBtn");
      else {
        const pt = await p.evaluate(() => { const q = cur(), c = q.groups[0].slice().sort((a, b) => { const A = unitBy[a].el.getBBox(), B = unitBy[b].el.getBBox(); return B.width * B.height - A.width * A.height; })[0], u = unitBy[c], r = new DOMPoint(u.x, u.y).matrixTransform(svg.getScreenCTM()); return { x: r.x, y: r.y }; });
        await p.mouse.click(pt.x, pt.y);
      }
      await p.waitForTimeout(30);
      await p.evaluate(() => { if (G.on && busy) $("#nextBtn").click(); }); // 저절로 넘어가기를 기다리지 않고 바로 다음 문제(남은 타이머는 번호표가 바뀌어 일하지 않음)
      await p.waitForTimeout(30);
    }
    if (quitAt != null) await click("#quitBtn");
    await p.waitForFunction(() => !G.on, null, { timeout: 8000 }); await p.waitForTimeout(250);
    return total;
  };
  const labels = () => p.evaluate(() => { G.n = 0; return pool().map((q) => q.label); });

  // ── 1. 첫 판: 아무것도 안 보임 ──
  await open(); const [A, B, C, D, E] = await labels();
  let total = await solve(new Set([A, B]));
  let r = await box();
  ok(r && r.hidden && r.text === "", "첫 판에는 '지난번보다'가 안 보임(" + JSON.stringify(r) + ")");
  let L = await last(); const key = Object.keys(L)[0];
  ok(Object.keys(L).length === 1 && /^best\.korea\./.test(key) && L[key].n === total && L[key].ok === total - 2 && L[key].miss.length === 2 && L[key].miss.includes(A), "첫 판을 지난 판으로 저장(" + key + " " + JSON.stringify(L[key]) + ")");
  // ── 2. 모두 맞힘(다시 하기): 2문제 더 + 놓쳤다 맞힌 둘 ──
  await click("#againBtn"); await p.waitForTimeout(300); total = await solve(new Set());
  r = await box();
  ok(r && !r.hidden && /지난번보다 2문제 더 맞혔어요/.test(r.text) && r.text.includes(`‘${A}’`) && r.text.includes(`‘${B}’`) && /이번엔 맞혔어요/.test(r.text), "나아졌으면 두 줄: " + (r && r.text));
  ok(r && !/못했|틀렸|줄었|나빠|떨어/.test(r.text), "깎아내리는 말이 없음");
  // ── 3. 줄었을 때(셋 놓침): 아무 줄도 안 보임. 이번 판이 지난 판이 됨 ──
  await click("#againBtn"); await p.waitForTimeout(300); await solve(new Set([C, D, E]));
  r = await box(); ok(r && r.hidden && r.text === "", "맞힌 수가 줄고 놓쳤다 맞힌 것도 없으면 아무것도 안 보임(" + JSON.stringify(r) + ")");
  L = await last(); ok(L[key].ok === total - 3 && L[key].miss.length === 3, "줄어도 이번 판이 지난 판으로 저장됨");
  // ── 4. 늘고 일부만 다시 맞힘: C 만 놓침 → 2문제 더 + D·E ──
  await click("#againBtn"); await p.waitForTimeout(300); await solve(new Set([C]));
  r = await box();
  ok(r && !r.hidden && /지난번보다 2문제 더 맞혔어요/.test(r.text) && r.text.includes(`‘${D}’`) && r.text.includes(`‘${E}’`) && !r.text.includes(`‘${C}’`), "늘었으면 늘어난 수와 이번에 맞힌 것만: " + (r && r.text));
  // ── 5. 같음(C 또 놓침): 맞힌 수 줄 숨김, 다시 맞힌 것도 없으니 아무것도 안 보임 ──
  await click("#againBtn"); await p.waitForTimeout(300); await solve(new Set([C]));
  r = await box(); ok(r && r.hidden && r.text === "", "같으면 맞힌 수 줄을 숨김(" + JSON.stringify(r) + ")");
  // ── 6. 같은 수지만 지난번에 놓친 C 를 맞힘, 대신 D 를 놓침: 맞힌 수 줄은 없고 C 줄만 ──
  await click("#againBtn"); await p.waitForTimeout(300); await solve(new Set([D]));
  r = await box(); ok(r && !r.hidden && !/더 맞혔어요/.test(r.text) && r.text.includes(`‘${C}’`) && /이번엔 맞혔어요/.test(r.text), "같은 수여도 놓쳤다 맞힌 줄만 보임: " + (r && r.text));
  const before = JSON.stringify(await last());
  // ── 7. 그만둔 판: 견주지도 저장하지도 않음, 앞 글이 남지 않음 ──
  await open(); await solve(new Set(), 3);
  r = await box(); ok(r && r.hidden && r.text === "", "그만둔 판에는 안 보이고 앞 판의 글도 안 남음(" + JSON.stringify(r) + ")");
  ok(JSON.stringify(await last()) === before, "그만둔 판은 지난 판을 바꾸지 않음");
  // ── 8. 틀린 곳만 다시: 견주지도 저장하지도 않음 ──
  await open(); await solve(new Set([A, B])); // A·B 놓침(앞 판 D 와 견줌: 맞힌 수 줄고 C·D 다시 맞힘 여부는 상관없음)
  const afterMiss = JSON.stringify(await last());
  await click("#retryWrongBtn"); await p.waitForTimeout(300); await solve(new Set());
  r = await box(); ok(r && r.hidden && r.text === "", "틀린 곳만 다시 한 판에는 안 보임(" + JSON.stringify(r) + ")");
  ok(JSON.stringify(await last()) === afterMiss, "틀린 곳만 다시는 지난 판을 바꾸지 않음");
  // ── 9. 두 팀 대결: 견주지도 저장하지도 않음 ──
  await open({ team: true }); await solve(new Set());
  r = await box(); ok(r && r.hidden && r.text === "", "두 팀 대결에는 안 보임(" + JSON.stringify(r) + ")");
  ok(JSON.stringify(await last()) === afterMiss, "두 팀 대결은 지난 판을 바꾸지 않음");
  await p.evaluate(() => { G.team = false; });
  // ── 10. 문제 수가 다르면(5문제) 맞힌 수는 견주지 않음. 설정 키는 같음 ──
  await open({ n: 5 }); const t5 = await solve(new Set());
  r = await box(); ok(t5 === 5 && r && !/더 맞혔어요/.test(r.text), "문제 수가 다르면 '더 맞혔어요'를 말하지 않음(" + JSON.stringify(r) + ")");
  // ── 11. 오늘의 문제: 견주지도 저장하지도 않음 ──
  const keys0 = Object.keys(await last()).sort().join("|");
  await home(); await click('.card[data-g="daily"]'); await p.waitForTimeout(500);
  if (await p.isVisible("#goBtn")) await click("#goBtn"); await p.waitForTimeout(300);
  await p.evaluate(() => { log = Q.slice(0, 3).map((q) => ({ q, tries: 0, ok: true })); finish(false); }); await p.waitForTimeout(250);
  r = await box(); ok(r && r.hidden && r.text === "", "오늘의 문제에는 안 보임");
  ok(Object.keys(await last()).sort().join("|") === keys0, "오늘의 문제는 저장하지 않음");
  // ── 12. 빈 지도 채우기: '곳 더 채웠어요' ──
  await home(); await click('.card[data-g="fill"]'); await p.waitForTimeout(300);
  await click('.stage[data-lv="1"]'); await p.waitForTimeout(100); await click("#goBtn"); await p.waitForTimeout(500);
  const fillRound = async (names) => { // names: 채울 이름들(시도). 나머지는 포기
    for (const nm of names) { await p.evaluate((nm) => { $("#fInput").value = nm; tryFill(); }, nm); await p.waitForTimeout(40); }
    await click("#fGiveUp"); await p.waitForTimeout(300);
  };
  const fNames = await p.evaluate(() => F.items.map((it) => it.name));
  await fillRound(fNames.slice(0, 4));
  r = await box(); ok(r && r.hidden, "빈 지도 첫 판(그만두기)에는 안 보임");
  ok(Object.keys(await last()).sort().join("|") === keys0, "빈 지도를 그만두면 저장하지 않음");
  // 그만두지 않고 시간·전부로 끝내기: 몇 곳 채우고 끝내려면 fillEnd("time")
  await home(); await click('.card[data-g="fill"]'); await p.waitForTimeout(300); await click('.stage[data-lv="1"]'); await click("#goBtn"); await p.waitForTimeout(400);
  const fn2 = await p.evaluate(() => F.items.map((it) => it.name));
  for (const nm of fn2.slice(0, 4)) { await p.evaluate((nm) => { $("#fInput").value = nm; tryFill(); }, nm); await p.waitForTimeout(40); }
  await p.evaluate(() => fillEnd("time")); await p.waitForTimeout(300);
  r = await box(); ok(r && r.hidden, "빈 지도 첫 판(시간 끝)에는 안 보임");
  await home(); await click('.card[data-g="fill"]'); await p.waitForTimeout(300); await click('.stage[data-lv="1"]'); await click("#goBtn"); await p.waitForTimeout(400);
  const fn3 = await p.evaluate(() => F.items.map((it) => it.name));
  for (const nm of fn3.slice(0, 7)) { await p.evaluate((nm) => { $("#fInput").value = nm; tryFill(); }, nm); await p.waitForTimeout(40); }
  await p.evaluate(() => fillEnd("time")); await p.waitForTimeout(300);
  r = await box(); ok(r && !r.hidden && /지난번보다 3곳 더 채웠어요/.test(r.text) && /지난번에 못 채운/.test(r.text) && /이번엔 채웠어요/.test(r.text), "빈 지도: " + (r && r.text));
  // ── 13. 계정마다 따로 · 서버 묶음에 안 실림 ──
  const iso = await p.evaluate(async () => {
    const B = ACCOUNT.backend; const c = await B.createClass({ school: null, grade: "5", name: "1", size: 3 }); await ACCOUNT.login(c.cls.code, 1, c.pins[1]);
    const first = PROG.better("k.test", { n: 5, ok: 2, unit: "문제", okNames: [], missNames: ["가", "나"] }), uid = ACCOUNT.me.uid;
    const stored = Object.keys(localStorage).filter((k) => k.includes("lastg."));
    const bundle = JSON.stringify(ACCOUNT.guestBundle ? ACCOUNT.guestBundle() : {}) + JSON.stringify(Object.keys(B.bundleKeys ? B.bundleKeys() : {}));
    const second = PROG.better("k.test", { n: 5, ok: 4, unit: "문제", okNames: ["가", "나", "다", "라"], missNames: [] });
    await ACCOUNT.logout();
    const guestAfter = PROG.better("k.test", { n: 5, ok: 3, unit: "문제", okNames: ["가"], missNames: [] }); // 손님 칸에는 'k.test' 가 없음 → 첫 판
    return { first, second, guestAfter, stored, uid, inBundle: bundle.includes("lastg") };
  });
  ok(iso.first.length === 0 && iso.second.length === 2 && /2문제 더/.test(iso.second[0]) && /‘가’·‘나’를 이번엔 맞혔어요/.test(iso.second[1]), "계정으로도 같게 견줌: " + JSON.stringify(iso.second));
  ok(iso.guestAfter.length === 0 && iso.stored.some((k) => k === "mmk.lastg." + iso.uid) && iso.stored.includes("mmk.lastg.guest"), "계정(" + iso.uid + ")과 손님은 따로 저장: " + iso.stored.join(","));
  ok(!iso.inBundle, "지난 판 기록은 서버로 올라가는 내 기록 묶음에 없음");
  console.log("오류:", errs.length ? errs : "없음", bad.length ? "/ 실패 " + bad.length + "건" : "");
  await b.close(); process.exit(errs.length || bad.length ? 1 : 0);
})();
