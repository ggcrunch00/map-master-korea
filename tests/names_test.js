// 이름 알아듣기·모양 보고 이름 맞히기·세계 지도 좌우 이어 붙이기 점검
// 사용: (저장소 폴더에서) python3 -m http.server 8140 을 켠 뒤 node tests/names_test.js
const { chromium } = require("playwright");
const PORT = process.env.MMK_PORT || 8140; // 다른 포트에서 돌릴 때: MMK_PORT=8141 node tests/…
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1280, height: 800 } }); await require("./_page")(p); const errs = [];
  p.on("pageerror", (e) => errs.push(e.message));
  await p.goto(`http://localhost:${PORT}/index.html#fill`); await p.waitForTimeout(700);
  const find = (atlas, lv, words) => p.evaluate(async ([atlas, lv, words]) => {
    await useAtlas(atlas); G.lv = lv;
    const items = lv === 1 ? M.groups.filter(isQuiz).map((s) => ({ name: s.n, keys: groupKeys(s) })) : M.units.filter(isQuiz).map((u) => ({ name: lv === 3 ? dupLabel(u) : u.n, keys: unitKeys(u) }));
    const ix = nameIndex(items);
    return Object.fromEntries(words.map((w) => { const r = ix.find(w); return [w, r ? r.idx.map((i) => items[i].name).join("/") : null]; }));
  }, [atlas, lv, words]);
  // 기대: 이름(그대로·영어·다른 이름), 작은 오타는 알아듣고, 비슷한 곳이 둘 이상이면 모르는 척(null)
  const expect = {
    world: { 아랍에미리트연합: "아랍에미리트", UAE: "아랍에미리트", USA: "미국", "united states": "미국", 니카과라: "니카라과", moroco: "모로코", Morroco: "모로코",
      "Cote d Ivoire": "코트디부아르", 일번: "일본", 브러질: "브라질", germny: "독일", 참비아: null, nigera: null, 터키: null, Turkey: "튀르키예", korea: "대한민국" },
    korea: { 양쭈시: "양주시", 울룽군: "울릉군", 해운데구: "해운대구", "부산 중구": "부산 중구", 강주시: null, 앙주: null, 서귀표시: "서귀포시", "경기 광주시": "광주시" },
  };
  for (const [atlas, ex] of Object.entries(expect)) {
    const got = await find(atlas, 3, Object.keys(ex));
    for (const [w, want] of Object.entries(ex)) if (got[w] !== want) errs.push(`이름 '${w}'(${atlas}): 기대 ${want}, 실제 ${got[w]}`);
  }
  console.log("이름 알아듣기", Object.values(expect).reduce((a, x) => a + Object.keys(x).length, 0), "개 확인");

  const open = async (h) => { await p.goto("about:blank"); await p.goto(`http://localhost:${PORT}/index.html#` + h); await p.waitForTimeout(700); };
  // 모양: 보기에서 고르기(틀리고 맞히기)
  await open("shape"); await p.click('#atlasSeg [data-a="world"]'); await p.waitForTimeout(1200); await p.click('#stages [data-lv="3"]'); await p.click('#ansSeg [data-a="pick"]'); await p.click("#goBtn"); await p.waitForTimeout(300);
  if ((await p.$$("#ansOpts .opt")).length !== 4) errs.push("보기가 4개가 아님");
  const ans = await p.evaluate(() => SH.ans), wrong = await p.$$eval("#ansOpts .opt", (x, a) => x.filter((e) => +e.dataset.i !== a).map((e) => e.dataset.i), ans);
  await p.click(`#ansOpts .opt[data-i="${wrong[0]}"]`); await p.waitForTimeout(150);
  await p.click(`#ansOpts .opt[data-i="${ans}"]`); await p.waitForTimeout(150);
  if (!/맞아요/.test(await p.textContent("#feedback"))) errs.push("보기 고르기: 정답을 골랐는데 맞았다고 안 함");
  // 모양: 이름 쓰기(목록에 없는 이름은 기회를 안 씀, 글자 자리 바뀐 오타는 알아들음)
  await open("shape"); await p.click('#atlasSeg [data-a="korea"]'); await p.waitForTimeout(500); await p.click('#stages [data-lv="1"]'); await p.click('#ansSeg [data-a="type"]'); await p.click("#goBtn"); await p.waitForTimeout(300);
  await p.fill("#sInput", "없는도"); await p.press("#sInput", "Enter"); await p.waitForTimeout(100);
  if (await p.evaluate(() => tries) !== 0) errs.push("이름 쓰기: 목록에 없는 이름에 기회를 씀");
  const name = await p.evaluate(() => SH.items[SH.ans].name);
  await p.fill("#sInput", name.length > 3 ? name.slice(0, 2) + name[3] + name[2] + name.slice(4) : name); await p.press("#sInput", "Enter"); await p.waitForTimeout(150);
  if (!/맞아요/.test(await p.textContent("#feedback"))) errs.push("이름 쓰기: 작은 오타를 못 알아들음 " + name);
  console.log("모양 보고 이름 맞히기 확인");

  // 세계 지도 좌우 이어 붙이기: 끝을 넘겨 끌기, 복사본 쪽 나라 누르기
  await open("find"); await p.click('#atlasSeg [data-a="world"]'); await p.waitForTimeout(1200); await p.click('#stages [data-lv="3"]'); await p.click("#goBtn"); await p.waitForTimeout(300);
  const box = await p.locator("#map").boundingBox();
  await p.mouse.move(box.x + 100, box.y + 300); await p.mouse.down();
  for (let i = 0; i < 50; i++) await p.mouse.move(box.x + 100 + (i + 1) * 30, box.y + 300);
  await p.mouse.up();
  const mid = await p.evaluate(() => vb.x + vb.w / 2); if (mid < 0 || mid >= 1000) errs.push("끌어도 지도 가운데가 한 바퀴 안으로 돌아오지 않음: " + mid);
  const r = await p.evaluate(() => {
    vb.x = WRAP - vb.w / 2 - 1; setVB();
    for (const u of M.units.filter((u) => u.quiz !== false && u.x < vb.w / 2 - 30 && u.x > 5 && u.y > vb.y + 30 && u.y < vb.y + vb.h - 30)) {
      const bb = u.el.getBBox();
      for (let i = 0; i < 300; i++) { const x = bb.x + Math.random() * bb.width, y = bb.y + Math.random() * bb.height; if (u.el.isPointInFill(new DOMPoint(x, y))) { const sc = new DOMPoint(x + WRAP, y).matrixTransform(svg.getScreenCTM()); return { c: u.c, sx: sc.x, sy: sc.y }; } }
    }
  });
  const hit = await p.evaluate(([x, y]) => { const t = document.elementFromPoint(x, y), u = unitAt(x, y); return [t && t.tagName, u && u.c]; }, [r.sx, r.sy]);
  if (hit[0] !== "use" || hit[1] !== r.c) errs.push("복사본 쪽을 눌렀을 때 나라를 못 찾음: " + hit.join(","));
  console.log("좌우 이어 붙이기 확인");
  console.log("오류:", errs.length ? "\n" + errs.join("\n") : "없음");
  await b.close(); process.exit(errs.length ? 1 : 0);
})();
