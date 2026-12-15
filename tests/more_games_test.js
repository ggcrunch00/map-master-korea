// 안 C 재편 뒤 게임 점검: 첫 화면 세 갈래·수업 코스, 읍면동 지도, 위도·경도, 이웃 모두, 넓이·인구 비교, 거리, 퍼즐, 기후, 국기·수도, 오늘의 문제, 두 팀 대결, 시도청 문제
// 사용: (저장소 폴더에서) python3 -m http.server 8140 을 켠 뒤 node tests/more_games_test.js [사진 폴더]
const { chromium } = require("playwright");
const PORT = process.env.MMK_PORT || 8140; // 다른 포트에서 돌릴 때: MMK_PORT=8141 node tests/…
const OUT = process.argv[2] || require('fs').mkdtempSync(require('path').join(require('os').tmpdir(), 'mmk-shots-')); // 사진 폴더를 안 주면 임시 폴더에
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1280, height: 800 } }); await require("./_page")(p); const errs = [];
  p.on("pageerror", (e) => errs.push(e.message)); p.on("requestfailed", (r) => errs.push("못 받음 " + r.url()));
  const open = async (h) => { await p.goto("about:blank"); await p.goto(`http://localhost:${PORT}/index.html#` + h); await p.waitForTimeout(1300); };
  const snap = async (n) => OUT && p.screenshot({ path: `${OUT}/${n}.png` });
  const clickUnit = async (c) => {
    const pt = await p.evaluate((c) => { fitBox(boxOf([unitBy[c].el]), 2); const e = unitBy[c].el, r = e.getBoundingClientRect(); for (let i = 0; i < 500; i++) { const x = r.left + Math.random() * r.width, y = r.top + Math.random() * r.height; if (document.elementFromPoint(x, y) === e) return [x, y]; } return null; }, c);
    if (!pt) throw new Error("누를 곳 없음 " + c); await p.mouse.click(pt[0], pt[1]);
  };
  const ok = (cond, msg) => { if (!cond) errs.push(msg); };

  // 첫 화면: 지도 탐험의 놀이 묶음, 준비 중 없음
  await open("");
  const kinds = await p.$$eval(".kind h3", (x) => x.map((e) => e.firstChild.textContent));
  const soon = await p.$$eval(".card:disabled b", (x) => x.map((e) => e.textContent));
  console.log("놀이 묶음", kinds.join(" · "), "| 준비 중", soon.length ? soon.join(",") : "없음"); ok(!soon.length, "준비 중 게임이 남음: " + soon);
  await snap("home");
  await p.click('.tab[data-t="course"]'); const steps = await p.$$eval(".step", (x) => x.length), dis = await p.$$eval(".step:disabled", (x) => x.length);
  console.log("수업 코스 단계", steps, "| 못 여는 단계", dis); ok(!dis, "열 수 없는 코스 단계가 있음");

  // 위도·경도: 정답 자리 누르기
  for (const a of ["korea", "world"]) {
    await open("latlon?atlas=" + a); await p.click("#goBtn"); await p.waitForTimeout(300);
    const pt = await p.evaluate(() => { const t = cur().ll.p, s = new DOMPoint(t[0], t[1]).matrixTransform(svg.getScreenCTM()); return [s.x, s.y]; });
    await p.mouse.click(pt[0], pt[1]); await p.waitForTimeout(200); const fb = await p.textContent("#feedback");
    console.log("위도·경도", a, fb); ok(/100점/.test(fb), "위도·경도 정답 자리를 눌렀는데 100점이 아님");
  }
  // 이웃 모두 찾기(읍면동 포함)
  for (const h of ["nbr?atlas=korea&lv=1", "nbr?atlas=world&lv=3", "nbr?atlas=dong11&lv=2"]) {
    await open(h); await p.click("#goBtn"); await p.waitForTimeout(300);
    const cs = await p.evaluate(() => { const { gr, k } = cur().nbr; return [...gr.adj.get(k)].map((n) => gr.node[n].codes[0]); });
    for (const c of cs) { await clickUnit(c); await p.waitForTimeout(60); }
    const fb = await p.textContent("#feedback"); console.log("이웃 모두", h, fb); ok(/모두 찾았어요/.test(fb), "이웃을 다 눌렀는데 끝나지 않음 " + h);
  }
  // 비교: 넓이(세계)·인구(우리나라 시군구), 정답 고르기
  for (const h of ["bigger?atlas=world&lv=3", "bigger?atlas=korea&lv=3&metric=pop"]) {
    await open(h); await p.click("#goBtn"); await p.waitForTimeout(300);
    const i = await p.evaluate(() => { const { a, b } = cur().big2; return a.val > b.val ? 0 : 1; });
    await p.click(`#ansOpts .opt[data-i="${i}"]`); await p.waitForTimeout(150);
    const fb = await p.textContent("#feedback"); console.log("비교", h, fb); ok(/^맞아요/.test(fb), "비교: 큰 쪽을 골랐는데 틀림");
  }
  // 거리: 정답 보기 고르기, 지구 반 바퀴보다 먼 보기 없음
  for (const a of ["korea", "world"]) {
    await open("dist?atlas=" + a); await p.click("#goBtn"); await p.waitForTimeout(300);
    const opts = await p.$$eval("#ansOpts .opt", (x) => x.map((e) => +e.textContent.replace(/[^0-9]/g, "")));
    ok(opts.every((v) => v <= 20000), "거리 보기가 2만 km를 넘음"); ok(opts.length === 4, "거리 보기가 4개가 아님");
    const d = await p.evaluate(() => cur().dist.d);
    const best = opts.reduce((bi, v, k) => (Math.abs(v - d) < Math.abs(opts[bi] - d) ? k : bi), 0);
    await p.click(`#ansOpts .opt[data-i="${best}"]`); await p.waitForTimeout(150);
    const fb = await p.textContent("#feedback"); console.log("거리", a, opts.join("/"), fb); ok(/^맞아요/.test(fb), "거리: 가장 가까운 보기를 골랐는데 틀림");
  }
  // 퍼즐: 조각을 모두 제자리로
  await open("puzzle?atlas=world&lv=1"); await p.click("#goBtn"); await p.waitForTimeout(300);
  const n = await p.$$eval("#ansOpts .opt", (x) => x.length);
  for (let i = 0; i < n; i++) {
    await p.click("#ansOpts .opt:not([disabled])"); await p.waitForTimeout(60);
    const r = await p.evaluate(() => { const pc = document.querySelector(".piece"), bb = pc.getBoundingClientRect(); for (let t = 0; t < 600; t++) { const x = bb.left + Math.random() * bb.width, y = bb.top + Math.random() * bb.height; const e = document.elementFromPoint(x, y); if (e && e.closest(".piece")) { const k = vb.w / svg.getBoundingClientRect().width, m = pc.getAttribute("transform").match(/translate\(([-\d.e]+) ([-\d.e]+)\)/); return { x, y, mx: -m[1] / k, my: -m[2] / k }; } } return null; });
    if (!r) { errs.push("퍼즐 조각을 잡지 못함"); break; }
    await p.mouse.move(r.x, r.y); await p.mouse.down(); await p.mouse.move(r.x + r.mx, r.y + r.my, { steps: 5 }); await p.mouse.up(); await p.waitForTimeout(60);
  }
  const pf = await p.textContent("#feedback"); console.log("퍼즐(대륙)", pf); ok(/완성/.test(pf), "퍼즐이 완성되지 않음");
  // 기후: 정답 도시 누르기
  for (const a of ["korea", "world"]) {
    await open("climate?atlas=" + a); await p.click("#goBtn"); await p.waitForTimeout(300);
    await clickUnit(await p.evaluate(() => cur().groups[0][0])); await p.waitForTimeout(200);
    const fb = await p.textContent("#feedback"); console.log("기후", a, fb.slice(0, 40)); ok(/맞아요/.test(fb), "기후: 정답 도시를 눌렀는데 틀림");
  }
  // 국기·수도(보기 고르기)
  for (const g of ["flag", "capital"]) {
    await open(`${g}?atlas=world&lv=3&ans=pick`); await p.click("#goBtn"); await p.waitForTimeout(300);
    await p.click(`#ansOpts .opt[data-i="${await p.evaluate(() => SH.ans)}"]`); await p.waitForTimeout(150);
    const fb = await p.textContent("#feedback"); console.log(g, fb); ok(/맞아요/.test(fb), g + ": 정답을 골랐는데 틀림");
  }
  // 문제로 찾기 · 국토 지리에 시도청 분야
  await open("quiz?theme=geo"); const cats = await p.$$eval("#catChips .chip", (x) => x.map((e) => e.textContent.trim()));
  console.log("국토 지리 분야", cats.join(" · ")); ok(cats.some((c) => c.startsWith("시도청")), "시도청 분야가 없음");
  // 오늘의 문제: 다시 열어도 같은 문제
  await open("daily"); await p.click("#goBtn"); await p.waitForTimeout(300); const q1 = await p.textContent("#pName");
  await open("daily"); await p.click("#goBtn"); await p.waitForTimeout(300); const q2 = await p.textContent("#pName");
  console.log("오늘의 문제 같은가", q1 === q2); ok(q1 === q2, "오늘의 문제가 열 때마다 다름");
  // 두 팀 대결
  await open("find?atlas=korea&lv=1"); await p.click('#teamSeg [data-m="1"]'); await p.click("#goBtn"); await p.waitForTimeout(300);
  const t1 = await p.textContent("#pSub"); await clickUnit(await p.evaluate(() => cur().groups[0][0])); await p.waitForTimeout(1000);
  const t2 = await p.textContent("#pSub"), sc = await p.textContent("#score");
  console.log("두 팀", t1, "→", t2, "|", sc); ok(/1팀/.test(t1) && /2팀/.test(t2) && sc === "100 : 0", "두 팀 차례·점수가 이상함");
  // 읍면동 지도에서 이름 찾기
  await open("find?atlas=dong47&lv=3"); const dong = await p.evaluate(() => [M.id, M.units.length, M.marks.map((m) => m.n).join()]);
  console.log("읍면동(경북)", dong.join(" · ")); ok(dong[2].includes("독도"), "경북 읍면동 지도에 독도 표시가 없음");

  console.log("오류:", errs.length ? "\n" + errs.join("\n") : "없음");
  await b.close(); process.exit(errs.length ? 1 : 0);
})();
