// 한글 조합(IME) 점검: 기기마다 다른 Enter 동작을 흉내 내서, 한 번만 제출되고 다음 답에 글자가 남지 않는지 확인
//  - 윈도우형: 조합 중 Enter → keydown(229, 조합 중) 한 번 + 조합 확정
//  - 맥형: 위 + 확정 뒤 Enter keydown이 한 번 더
//  - 보통: 조합이 끝난 뒤 Enter
//  - 확인 단추: 조합 중에 단추를 누름(포커스가 빠지며 확정)
// 사용: python3 -m http.server 8140 을 켠 뒤 node tests/ime_test.js
const { chromium } = require("playwright");
const PORT = process.env.MMK_PORT || 8140; // 다른 포트에서 돌릴 때: MMK_PORT=8141 node tests/…
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1280, height: 800 } }); await require("./_page")(p);
  const errs = [];
  p.on("pageerror", (e) => errs.push(e.message));
  await p.goto(`http://localhost:${PORT}/index.html#fill`);
  await p.waitForTimeout(700);
  await p.click('#atlasSeg [data-a="korea"]'); await p.waitForTimeout(300);
  await p.click('.stage[data-lv="1"]'); await p.click("#goBtn"); await p.waitForTimeout(200);
  await p.click("#fInput");
  const cdp = await p.context().newCDPSession(p);
  const st = () => p.evaluate(() => ({ value: $("#fInput").value, found: F.found, fb: $("#fFeedback").textContent }));
  // 앞 글자는 확정, 마지막 글자는 조합 중으로 남김
  async function compose(word) {
    const cs = [...word];
    for (let i = 0; i < cs.length; i++) {
      await cdp.send("Input.imeSetComposition", { text: cs[i], selectionStart: 1, selectionEnd: 1 });
      if (i < cs.length - 1) await cdp.send("Input.insertText", { text: cs[i] });
    }
    return cs[cs.length - 1];
  }
  const enter229 = () => cdp.send("Input.dispatchKeyEvent", { type: "rawKeyDown", key: "Enter", code: "Enter", windowsVirtualKeyCode: 229, nativeVirtualKeyCode: 229 });
  const enter = () => cdp.send("Input.dispatchKeyEvent", { type: "rawKeyDown", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13 });
  const res = [];
  // 윈도우형
  let last = await compose("경기도"); await enter229(); await cdp.send("Input.insertText", { text: last }); await p.waitForTimeout(80);
  res.push(["윈도우형 경기도", await st(), (s) => s.found === 1 && s.value === ""]);
  // 맥형(Enter 두 번)
  last = await compose("서울"); await enter229(); await cdp.send("Input.insertText", { text: last }); await enter(); await p.waitForTimeout(80);
  res.push(["맥형 서울", await st(), (s) => s.found === 2 && s.value === "" && !/없어요/.test(s.fb)]);
  // 보통
  last = await compose("부산"); await cdp.send("Input.insertText", { text: last }); await enter(); await p.waitForTimeout(80);
  res.push(["보통 부산", await st(), (s) => s.found === 3 && s.value === ""]);
  // 확인 단추(조합 중)
  last = await compose("대구"); await cdp.send("Input.insertText", { text: last }); await p.click("#fOk"); await p.waitForTimeout(80);
  res.push(["확인 단추 대구", await st(), (s) => s.found === 4 && s.value === ""]);
  // 쓰기만 하고 Enter 없음 → 채우지 않음
  last = await compose("인천"); await cdp.send("Input.insertText", { text: last }); await p.waitForTimeout(80);
  res.push(["쓰기만 인천", await st(), (s) => s.found === 4 && s.value === "인천"]);
  // 조합 중 Enter 뒤 확정이 오지 않고 다른 글자를 쓰기 시작 → 엉뚱한 제출 없음
  await p.evaluate(() => ($("#fInput").value = ""));
  await compose("광"); await enter229(); await p.waitForTimeout(1200); await cdp.send("Input.imeSetComposition", { text: "주", selectionStart: 1, selectionEnd: 1 }); await cdp.send("Input.insertText", { text: "주" }); await p.waitForTimeout(80);
  res.push(["확정 늦음 → 취소", await st(), (s) => s.found === 4 && !/없어요/.test(s.fb.replace("'인천'", ""))]);
  let ok = true;
  for (const [k, v, f] of res) { const pass = f(v); ok = ok && pass; console.log((pass ? "통과 " : "실패 ") + k.padEnd(14), JSON.stringify(v)); }
  console.log(ok ? "모두 통과" : "실패 있음", "| 오류:", errs.length ? errs : "없음");
  await b.close();
  process.exit(ok ? 0 : 1);
})();
