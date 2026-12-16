// 세계 지도 자동 점검: 지명 찾기(대륙·전체 나라), 빈 지도(대륙 6, 흔히 쓰는 이름, 예전 이름 알림)
// 사용: python3 -m http.server 8140 을 켠 뒤 node tests/world_test.js <사진 저장 폴더> [가로] [세로]
const { chromium } = require("playwright");
const PORT = process.env.MMK_PORT || 8140; // 다른 포트에서 돌릴 때: MMK_PORT=8141 node tests/…
const [OUT = require('fs').mkdtempSync(require('path').join(require('os').tmpdir(), 'mmk-shots-')), VW = "1280", VH = "800"] = process.argv.slice(2); // 사진 폴더를 안 주면 임시 폴더에
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: +VW, height: +VH } }); await require("./_page")(p);
  const errs = [];
  p.on("pageerror", (e) => errs.push(e.message));
  p.on("console", (m) => m.type() === "error" && errs.push("console: " + m.text()));
  await p.goto(`http://localhost:${PORT}/index.html#find`);
  await p.waitForTimeout(600);
  await p.click('#atlasSeg [data-a="world"]'); await p.waitForTimeout(800);
  const atlas = await p.evaluate(() => ({ id: M.id, units: M.units.length, quiz: M.units.filter(isQuiz).length, groups: M.groups.filter(isQuiz).map((g) => g.n) }));
  await p.screenshot({ path: `${OUT}/world_setup_${VW}.png` });
  // 키보드: 화살표로 건너뛴 표시가 그 곳의 땅 안에 놓여 Enter가 그 곳을 누르는지. 이름표 자리가 바다·이웃 땅에 떨어지는 곳(베트남·노르웨이·소말리아)으로 봄
  //   본체의 landAt(u)이 정하는 자리예요. 예전에는 이름표 자리로 건너뛰어 Enter가 이웃 땅이나 바다를 눌렀어요
  const kbJump = (name) => p.evaluate((name) => {
    const u = M.units.find((v) => v.n === name); if (!u) return { name, none: true };
    fitBox(u.el.getBBox(), 1.5); const a = landAt(u), upp = vb.w / svg.clientWidth;
    kb = { x: a.x, y: a.y + 8 * upp }; // 그 자리 바로 아래 8px에서 위쪽 화살표 → 가장 가까운 자리는 이 곳
    svg.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowUp", bubbles: true }));
    const s = new DOMPoint(kb.x, kb.y).matrixTransform(svg.getScreenCTM()), hit = unitAt(s.x, s.y);
    return { name, jumped: Math.hypot(kb.x - a.x, kb.y - a.y) < upp, hit: hit ? hit.n : null, labelOnLand: u.el.isPointInFill(new DOMPoint(u.x, u.y)) && unitAtPoint(u.x, u.y) === u };
  }, name);
  for (const name of ["베트남", "노르웨이", "소말리아"]) { const k = await kbJump(name); console.log("키보드로 " + name + ":", JSON.stringify(k)); if (!k.jumped || k.hit !== name) errs.push(`키보드 화살표·Enter가 ${name}을(를) 못 누름: ` + JSON.stringify(k)); }
  await p.evaluate(() => fitHome());
  // 독도가 대한민국 안에 있는지: 독도 좌표 근처를 누르면 KOR
  const play = async (lv, n) => {
    await p.click(`.stage[data-lv="${lv}"]`);
    if (n) await p.click(`#countSeg [data-n="${n}"]`);
    await p.click("#goBtn");
    const total = await p.evaluate(() => Q.length);
    let off = 0;
    for (let i = 0; i < total; i++) {
      const pt = await p.evaluate(() => {
        const g = cur().groups[0];
        const c = g.slice().sort((a, b) => { const A = unitBy[a].el.getBBox(), B = unitBy[b].el.getBBox(); return B.width * B.height - A.width * A.height; })[0];
        fitBox(unitBy[c].el.getBBox(), 1.5);
        const u = unitBy[c], m = svg.getScreenCTM();
        const hits = (r) => { const h = document.elementFromPoint(r.x, r.y); return !!(h && h.closest("path.u") && g.includes(h.closest("path.u").dataset.c)); };
        const a = landAt(u); let r = new DOMPoint(a.x, a.y).matrixTransform(m); // 그 나라를 틀림없이 누를 수 있는 자리(본체의 landAt)
        // 그래도 다른 것에 걸리면(화면 위 단추 등) 상자 안을 훑어 나라 안의 점을 찾음
        if (!hits(r)) {
          const bb = u.el.getBBox();
          outer: for (let i = 1; i < 12; i++) for (let j = 1; j < 12; j++) {
            const q = new DOMPoint(bb.x + (bb.width * i) / 12, bb.y + (bb.height * j) / 12).matrixTransform(m);
            if (hits(q)) { r = q; break outer; }
          }
        }
        return { x: r.x, y: r.y, ok: hits(r), n: u.n };
      });
      if (!pt.ok) { off++; console.log("누를 점을 찾지 못함:", pt.n); }
      await p.mouse.click(pt.x, pt.y); await p.waitForTimeout(820);
      if (await p.evaluate(() => !G.on)) break;
    }
    await p.waitForTimeout(300);
    return { total, off, score: await p.evaluate(() => $("#rScore").textContent + "/" + $("#rMax").textContent) };
  };
  const r1 = await play(1);
  await p.click("#homeBtn"); await p.waitForTimeout(400); await p.click('.card[data-g="find"]'); await p.waitForTimeout(500);
  const r3 = await play(3, "10");
  await p.screenshot({ path: `${OUT}/world_find_result_${VW}.png` });
  // 빈 지도: 대륙
  await p.click("#homeBtn"); await p.waitForTimeout(400); await p.click('.card[data-g="fill"]'); await p.waitForTimeout(500);
  await p.click('#atlasSeg [data-a="world"]'); await p.waitForTimeout(500);
  await p.click('.stage[data-lv="1"]'); await p.click("#goBtn");
  const type = async (t, enter) => { await p.fill("#fInput", t); if (enter) await p.press("#fInput", "Enter"); await p.waitForTimeout(40); };
  for (const t of ["아시아", "유럽", "아프리카", "북미", "남아메리카", "오세아니아"]) await type(t, true);
  await p.waitForTimeout(300);
  const f1 = await p.evaluate(() => $("#rTitle").textContent + " " + $("#rScore").textContent + "/" + $("#rMax").textContent);
  await p.screenshot({ path: `${OUT}/world_fill_cont_${VW}.png` });
  // 빈 지도: 나라(흔히 쓰는 이름·예전 이름)
  await p.click("#homeBtn"); await p.waitForTimeout(400); await p.click('.card[data-g="fill"]'); await p.waitForTimeout(500);
  await p.click('.stage[data-lv="3"]'); await p.click("#goBtn");
  for (const t of ["대한민국", "북한", "호주", "남아공", "대만", "브라질", "튀르키예", "미국"]) await type(t, true);
  const filled = await p.evaluate(() => F.found);
  await type("터키", true); const oldMsg = await p.evaluate(() => $("#fFeedback").textContent);
  await p.screenshot({ path: `${OUT}/world_fill_play_${VW}.png` });
  console.log("세계 지도", atlas);
  console.log("대륙 찾기", r1, "| 나라 10문제", r3);
  console.log("빈 지도 대륙", f1, "| 나라 8개 써서 채운 수", filled, "| '터키'", oldMsg);
  console.log("오류:", errs.length ? errs : "없음");
  if (errs.length) process.exitCode = 1;
  await b.close();
})();
