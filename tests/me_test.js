// 12-19 내 기록 창 점검(js/progress.js sheet·bindSheet): 요약 · 도전 과제 · 놀이별 기록 세 칸, 곧 이룰 3개, '연속' 없애기(디자인 제안 11·18)
//   - 탭: role=tablist·tab·tabpanel, aria-selected, 화살표·Home·End, 칸마다 길이(휴대폰·노트북)
//   - 도전 과제: 곧 이룰 3개(못 이룬 것 가운데 달성률 높은 순), 나머지는 묶음별(겹치지 않음), 서른네 개가 모두 한 번씩
//   - 연속 없애기: days3 = 한 주(월~일)에 3일, days7 = 7일 하기, days20 = 20일 하기(이어지지 않아도 됨). 예전 규칙으로 받은 것은 그대로 남음
//   - '연속으로 한 날'이 '이번 주에 한 날'로 바뀜(내 기록 어디에도 '연속' 글자가 없음. 놀이 중 '번 연속 한 번에' 띠는 다른 것)
// 사용: (저장소 폴더에서) python3 -m http.server 8140 을 켠 뒤 node tests/me_test.js
const { chromium } = require("playwright");
const PORT = process.env.MMK_PORT || 8140, U = `http://localhost:${PORT}/index.html`;
(async () => {
  const b = await chromium.launch(); const bad = [], errs = [];
  const ok = (c, m) => { if (!c) { bad.push(m); console.log("  ✗", m); } else console.log("  ✓", m); };
  const page = async (w, h, prog, rec) => {
    const p = await b.newPage({ viewport: { width: w, height: h } }); await require("./_page")(p);
    p.on("pageerror", (e) => errs.push("pageerror " + e.message)); p.on("console", (m) => m.type() === "error" && errs.push("console " + m.text()));
    await p.addInitScript(([prog, rec]) => { try { if (prog) localStorage.setItem("mmk.prog", JSON.stringify(prog)); if (rec) localStorage.setItem("mmk.rec", JSON.stringify(rec)); } catch (e) {} }, [prog, rec]);
    await p.goto(U); await p.waitForTimeout(1200); return p;
  };
  const dstr = (n) => { const x = new Date(); x.setDate(x.getDate() + n); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`; };
  const mon = () => { const x = new Date(); return -((x.getDay() + 6) % 7); }; // 이번 주 월요일이 오늘에서 며칠 전인지(음수)
  const state = (o) => ({ v: 1, xp: 0, plays: 0, firsts: 0, perfect: 0, days: {}, today: { d: "", n: {} }, tried: {}, atl: {}, hist: 0, team: 0, fillAll: 0, daily: 0,
    found: { korea: { g: {}, u: {} }, world: { g: {}, u: {} }, dong: { u: {} } }, tot: {}, ach: {}, ...o });

  // ── 1. 날 세기(연속 없음) ──
  { const p = await page(1280, 800);
    const D = (o) => p.evaluate((o) => PROG.dayStats(o), o);
    // 2026-12-14(월)~20(일)이 한 주. 월·수·금 = 한 주에 3일(이어지지 않음)
    let r = await D({ "2026-12-14": 1, "2026-12-16": 2, "2026-12-18": 1 }); ok(r.bestWeek === 3 && r.total === 3, "월·수·금(이어지지 않아도) 한 주 3일: " + JSON.stringify(r));
    // 토·일·월: 사흘 이어졌지만 한 주 안에는 이틀과 하루(예전 규칙으로는 '사흘 연속')
    r = await D({ "2026-12-12": 1, "2026-12-13": 1, "2026-12-14": 1 }); ok(r.bestWeek === 2 && r.total === 3, "토·일·월은 한 주에 최대 2일(한 주 3일이 아님): " + JSON.stringify(r));
    // 일요일 → 다음 월요일: 다른 주
    r = await D({ "2026-12-20": 1, "2026-12-21": 1, "2026-12-22": 1 }); ok(r.bestWeek === 2, "일요일과 월요일은 다른 주");
    // 판 수 0·꼴이 틀린 키는 안 셈
    r = await D({ "2026-12-14": 0, "x": 5, "2026-12-15": 1 }); ok(r.total === 1 && r.bestWeek === 1, "판 수 0 인 날·이상한 키는 안 셈");
    // 이어지지 않는 7일·20일(3~4일 간격으로 흩어 놓음)
    const sc = (n, gap) => Object.fromEntries([...Array(n)].map((_, i) => [dstr(-(i * gap + 1)), 1]));
    r = await D(sc(7, 3)); ok(r.total === 7, "이어지지 않아도 7일이면 7일 하기: " + r.total);
    r = await D(sc(20, 3)); ok(r.total === 20, "이어지지 않아도 20일이면 20일 하기: " + r.total);
    const a = await p.evaluate(() => Object.fromEntries(PROG.ACH.filter((x) => /^days/.test(x.id)).map((x) => [x.id, [x.t, x.d, x.n]])));
    ok(a.days3[0] === "한 주에 3일" && a.days7[0] === "7일 하기" && a.days20[0] === "20일 하기" && a.days3[2] === 3 && a.days7[2] === 7 && a.days20[2] === 20, "도전 과제 이름·목표: " + JSON.stringify(a));
    ok(!JSON.stringify(a).includes("연속"), "도전 과제 설명에 '연속'이 없음");
    ok(await p.evaluate(() => PROG.ACH.length === 34 && new Set(PROG.ACH.map((x) => x.id)).size === 34 && ["days3", "days7", "days20"].every((i) => PROG.ACH.some((x) => x.id === i))), "id 는 그대로(34개, days3·days7·days20)");
    // 한 판 끝내면(오늘 + 이번 주의 다른 두 날) days3 를 받음. 연속이 아니어도
    await p.evaluate(([a, c]) => { const s = PROG.load(); s.days = { [a]: 1, [c]: 1 }; store.set("prog", s); }, (() => { const o = [0, 1, 2, 3, 4, 5, 6].map((i) => mon() + i).filter((i) => i !== 0); return [dstr(o[0]), dstr(o[3])]; })());
    const g = await p.evaluate(() => PROG.game({ game: "find", kind: "pos", atlas: "korea", lv: 1, ms: 30000, n: 10, ok: 5, first: 3, quit: false, retry: false, team: false, daily: false }).ach.map((x) => x.id));
    ok(g.includes("days3"), "이번 주에 이틀 한 뒤 오늘 한 판을 끝내면 '한 주에 3일'을 받음(이어지지 않아도): " + g);
    await p.close(); }

  // ── 2. 예전 규칙으로 받은 것은 새 규칙에서도 남음 ──
  { const old = state({ days: { "2026-12-12": 1, "2026-12-13": 1, "2026-12-14": 1 }, plays: 3, ach: { first: 1, days3: 1700000000000 } }); // 토·일·월: 예전엔 사흘 연속, 새 규칙으로는 아님
    const p = await page(390, 844, old);
    await p.evaluate(() => ME.openMe()); await p.waitForTimeout(400); await p.click("#meTab-ach");
    const txt = await p.evaluate(() => { const li = [...document.querySelectorAll("#mePanel-ach .ach")].find((x) => /한 주에 3일/.test(x.textContent)); return li ? { on: li.classList.contains("on"), t: li.textContent.replace(/\s+/g, " ") } : null; });
    ok(txt && txt.on && /이뤘어요/.test(txt.t), "예전 규칙으로 받은 '사흘 연속'(id days3)은 '한 주에 3일'로 이름만 바뀌고 이뤘어요로 남음: " + JSON.stringify(txt));
    ok(await p.evaluate(() => { const s = PROG.load(); return s.ach.days3 === 1700000000000; }), "받은 때(기록)가 그대로");
    // 한 판 더 해도 이미 받은 것을 또 주지 않음
    const again = await p.evaluate(() => PROG.game({ game: "find", kind: "pos", atlas: "korea", lv: 1, ms: 30000, n: 10, ok: 5, first: 3 }).ach.map((x) => x.id));
    ok(!again.includes("days3"), "이미 받은 days3 를 다시 주지 않음");
    await p.close(); }

  // ── 3. 세 칸(탭) · 곧 이룰 3개 · 키보드 ──
  { // plays50 98%, kinds10 90%(쉬움), firsts500 90%(보통)가 앞에 와야 해요. 이미 넘은 것은 ach 에 넣어 둠
    const prog = state({ xp: 3000, plays: 49, firsts: 450, tried: Object.fromEntries("find quiz latlon spot fill memory nbr shape where".split(" ").map((g) => [g, 5])), ach: { first: 1, plays10: 1, firsts100: 1 } });
    const p = await page(390, 844, prog, { find: { stars: 3, plays: 5, at: Date.now() }, quiz: { stars: 1, plays: 5, at: Date.now() } });
    await p.evaluate(() => ME.openMe()); await p.waitForTimeout(400);
    const t0 = await p.evaluate(() => { const l = document.querySelector("#meBody [role=tablist]"); const tabs = [...l.querySelectorAll("[role=tab]")]; return { n: tabs.length, names: tabs.map((x) => x.textContent), sel: tabs.map((x) => x.getAttribute("aria-selected")), tab: tabs.map((x) => x.tabIndex), ctl: tabs.every((x) => document.getElementById(x.getAttribute("aria-controls")).getAttribute("aria-labelledby") === x.id), vis: [...document.querySelectorAll("#meBody [role=tabpanel]")].map((x) => !x.hidden), label: l.getAttribute("aria-label") }; });
    ok(t0.n === 3 && t0.names.join("|") === "요약|도전 과제|놀이별 기록" && t0.sel.join() === "true,false,false" && t0.tab.join() === "0,-1,-1" && t0.ctl && t0.vis.join() === "true,false,false" && !!t0.label, "탭 셋(요약·도전 과제·놀이별 기록), 처음엔 요약: " + JSON.stringify(t0));
    ok(await p.evaluate(() => ![...document.querySelectorAll("#mePanel-sum, #mePanel-ach, #mePanel-games")].some((e) => /연속/.test(e.textContent)) && /이번 주에 한 날/.test(document.querySelector("#mePanel-sum").textContent)), "'연속으로 한 날'이 '이번 주에 한 날'로 바뀌고 '연속'이 없음");
    // 화살표
    await p.focus("#meTab-sum"); await p.keyboard.press("ArrowRight");
    let k = await p.evaluate(() => ({ f: document.activeElement.id, vis: [...document.querySelectorAll("#meBody [role=tabpanel]")].map((x) => !x.hidden).join(), sel: document.querySelector("#meTab-ach").getAttribute("aria-selected") }));
    ok(k.f === "meTab-ach" && k.vis === "false,true,false" && k.sel === "true", "→ 로 도전 과제 탭(초점도 따라감)");
    await p.keyboard.press("ArrowRight"); await p.keyboard.press("ArrowRight");
    k = await p.evaluate(() => ({ f: document.activeElement.id, vis: [...document.querySelectorAll("#meBody [role=tabpanel]")].map((x) => !x.hidden).join() }));
    ok(k.f === "meTab-sum" && k.vis === "true,false,false", "→ 를 끝까지 가면 처음으로 돌아옴");
    await p.keyboard.press("ArrowLeft"); k = await p.evaluate(() => document.activeElement.id); ok(k === "meTab-games", "← 로 처음에서 맨 끝으로");
    await p.keyboard.press("Home"); k = await p.evaluate(() => document.activeElement.id); ok(k === "meTab-sum", "Home");
    await p.keyboard.press("End"); k = await p.evaluate(() => document.activeElement.id); ok(k === "meTab-games", "End");
    await p.click("#meTab-ach"); await p.waitForTimeout(100);
    // 곧 이룰 3개
    const soon = await p.evaluate(() => [...document.querySelectorAll("#mePanel-ach .ach-soon .ach b")].map((x) => x.textContent));
    ok(soon.join("|") === "쉰 판|열 가지 놀이|한 번에 500문제", "곧 이룰 3개는 못 이룬 것 가운데 달성률 높은 순(같으면 쉬운 것): " + soon);
    const all = await p.evaluate(() => { const names = [...document.querySelectorAll("#mePanel-ach .ach b")].map((x) => x.textContent); return { n: names.length, uniq: new Set(names).size, groups: document.querySelectorAll("#mePanel-ach details.ach-grp").length, open: [...document.querySelectorAll("#mePanel-ach details")].filter((d) => d.open).length, head: document.querySelector("#mePanel-ach .me-h").textContent.replace(/\s+/g, " ") }; });
    ok(all.n === 34 && all.uniq === 34, "곧 이룰 3개 + 묶음별 나머지 = 서른네 개가 한 번씩(겹치지 않음): " + JSON.stringify(all));
    ok(all.groups === 4 && all.open === 0 && /3 \/ 34/.test(all.head), "묶음 넷은 접혀 있고 머리글에 이룬 수: " + all.head);
    // 접힌 묶음은 키보드(Enter)로 펼침
    await p.focus("#mePanel-ach details.ach-grp summary"); await p.keyboard.press("Enter");
    ok(await p.evaluate(() => document.querySelector("#mePanel-ach details.ach-grp").open), "묶음 제목을 Enter 로 펼침");
    // 놀이별 기록
    await p.click("#meTab-games"); await p.waitForTimeout(100);
    const gm = await p.evaluate(() => ({ rows: [...document.querySelectorAll("#mePanel-games .gr-row")].map((r) => r.textContent.replace(/\s+/g, " ").trim()), none: (document.querySelector("#mePanel-games .gr-none summary") || {}).textContent, stars: [...document.querySelectorAll("#mePanel-games .gr-row .starrow")].map((s) => s.getAttribute("aria-label")) }));
    ok(gm.rows.length === 9 && gm.stars.includes("별 3개") && gm.stars.includes("별 1개") && /안 해 본 놀이/.test(gm.none || ""), "놀이별 기록: 해 본 9가지(별 포함) + 아직 안 해 본 놀이: " + gm.rows.length + " " + gm.none);
    // 창을 닫았다 다시 열면 요약으로
    await p.evaluate(() => { document.querySelector("#meBox").close(); ME.openMe(); }); await p.waitForTimeout(300);
    ok(await p.evaluate(() => document.querySelector("#meTab-sum").getAttribute("aria-selected") === "true"), "창을 다시 열면 요약 칸");
    // 열려 있는 채로 다시 그려도(다른 탭에서 로그인이 바뀜 등) 보던 칸을 지킴
    await p.click("#meTab-games"); await p.evaluate(() => ME.openMe()); await p.waitForTimeout(200);
    ok(await p.evaluate(() => document.querySelector("#meTab-games").getAttribute("aria-selected") === "true"), "열린 채로 다시 그려도 보던 칸 그대로");
    await p.close(); }

  // ── 4. 칸마다 길이(휴대폰·노트북) · 옆으로 넘치지 않음 ──
  for (const [w, h] of [[390, 844], [1280, 800]]) {
    const d = (n) => dstr(-n), days = Object.fromEntries([0, 1, 3, 4, 9, 12, 13, 20, 30].map((n) => [d(n), 2]));
    const prog = state({ xp: 2600, plays: 37, firsts: 310, perfect: 3, days, tried: { find: 12, quiz: 8, latlon: 3, spot: 4, fill: 5, memory: 2, nbr: 3 }, atl: { korea: 1, world: 1 }, hist: 4, team: 1, daily: 3, ach: { first: 1, plays10: 1, days3: 1, perfect: 1, firsts100: 1 } });
    const p = await page(w, h, prog, { find: { stars: 3, plays: 12, at: Date.now() }, quiz: { stars: 2, plays: 8, at: Date.now() } });
    await p.evaluate(() => ME.openMe()); await p.waitForTimeout(400);
    const len = {};
    for (const t of ["sum", "ach", "games"]) { await p.click("#meTab-" + t); await p.waitForTimeout(300); len[t] = await p.evaluate(() => { const e = document.querySelector("#meBody"); return { screens: +(e.scrollHeight / innerHeight).toFixed(2), px: e.scrollHeight, over: e.scrollWidth - e.clientWidth }; }); }
    console.log(`  ${w}×${h} 칸마다 길이(화면 높이의 몇 배):`, JSON.stringify(len));
    ok(Object.values(len).every((x) => x.screens <= 1.6 && x.over <= 1), `${w}×${h}: 각 칸이 1.6 화면 이내이고 옆으로 안 넘침`);
    await p.click("#meTab-ach"); await p.evaluate(() => document.querySelectorAll("#mePanel-ach details").forEach((x) => (x.open = true))); await p.waitForTimeout(100);
    console.log(`  ${w}×${h} 도전 과제 묶음을 모두 편 최대 길이:`, (await p.evaluate(() => +(document.querySelector("#meBody").scrollHeight / innerHeight).toFixed(2))) + " 화면");
    // 눌러 보는 것의 높이
    const hs = await p.evaluate(() => ["#meTab-sum", "#meTab-ach", "#meTab-games", "#acctBtn", "#boardOpen"].map((s) => Math.round(document.querySelector(s).getBoundingClientRect().height)));
    await p.click("#meTab-sum"); const hs2 = await p.evaluate(() => [document.querySelector("#boardOpen").getBoundingClientRect().height]);
    ok(hs.slice(0, 3).every((x) => x >= 44) && hs2[0] >= 44, `${w}×${h}: 탭·순위표 단추 높이 44px 이상: ` + hs + " " + hs2);
    await p.screenshot({ path: `/tmp/ra/me_test_${w}.png` });
    await p.close();
  }
  console.log("오류:", errs.length ? errs : "없음", bad.length ? "/ 실패 " + bad.length + "건" : "");
  await b.close(); process.exit(errs.length || bad.length ? 1 : 0);
})();
