// 학급 번호 고치기(js/me.js 의 showNums, 시험용 백엔드의 setNums) 자동 점검
//   1) 백엔드: 떨어진 번호(1~4·6~13·31~43)로 맞추기, 뺀 번호는 못 들어옴·기록 지움·세대 번호 +1, 다시 넣으면 세대 번호를 이어 감, 맨 뒤에 더하기, 틀린 값
//   2) 화면: 학생 목록에서 한 명씩 빼기·더하기(이미 있는 번호·빈 번호 알림·기록 있는 번호 경고), 한꺼번에 고치기는 적은 글을 읽어 미리보기(새로 생기는 번호·빠지는 번호·기록이 있는 번호 경고), 고치면 새 번호 카드만 나오고 빠진 번호의 카드는 버림
// 사용: (저장소 폴더에서) 서버를 켠 뒤 MMK_PORT=포트 node tests/nums_test.js   (실패가 있으면 exit 1)
const { chromium } = require("playwright");
const PORT = process.env.MMK_PORT || 8140, U = `http://localhost:${PORT}/index.html`;
(async () => {
  const errs = []; let checks = 0;
  const must = (c, m) => { checks++; if (!c) errs.push("✗ " + m); return c; };
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 390, height: 844 } }); await require("./_page")(p, { manualAsk: true });
  p.on("pageerror", (e) => errs.push("쪽 오류: " + e.message)); p.on("console", (m) => m.type() === "error" && errs.push("console: " + m.text()));
  await p.goto(U); await p.waitForTimeout(1500);
  // 1) 백엔드
  const r = await p.evaluate(async () => {
    const B = ACCOUNT.backend, o = {}, code = async (f) => { try { await f(); return "ok"; } catch (e) { return e.code; } };
    const made = await B.createClass({ school: null, grade: "5", name: "5", size: 6 }), c = made.cls.code;
    o.made = made.cls.nums;
    const l5 = await B.studentLogin(c, 5, made.pins[5]); await B.push(l5.uid, { prog: { xp: 40 } }, 0); await B.studentLogout();
    const s = await B.setNums(c, [6, 1, 2, 3, 4, 31, 32, 31]);
    o.set = { nums: s.cls.nums, size: s.cls.size, pins: Object.keys(s.pins), removed: s.removed };
    o.old5 = await code(() => B.studentLogin(c, 5, made.pins[5]));
    o.l31 = await code(async () => { await B.studentLogin(c, 31, s.pins[31]); await B.studentLogout(); });
    o.roster = (await B.roster(c)).map((x) => x.num);
    o.pinsReset = Object.keys((await B.resetPins(c)).pins).map(Number);
    o.offPin = [await code(() => B.resetPin(c, 5)), await code(() => B.clearStudent(c, 5))];
    const back = await B.setNums(c, [1, 2, 3, 4, 5, 6, 31, 32]);
    const n5 = await B.studentLogin(c, 5, back.pins[5]); o.gen5 = n5.gen; o.pull5 = (await B.pull(n5.uid)).bundle; await B.studentLogout();
    const add = await B.addStudents(c, 2); o.add = [Object.keys(add.pins), add.cls.nums.slice(-3)];
    o.bad = [];
    for (const v of [[0], [100], [1.5], ["3"], [], null]) o.bad.push(await code(() => B.setNums(c, v)));
    o.big = await code(() => B.setNums(c, Array.from({ length: 61 }, (_, i) => i + 1)));
    await B.setNums(c, [98, 99]); o.top = await code(() => B.addStudents(c, 1));
    await B.deleteClass(c);
    return o;
  });
  must(JSON.stringify(r.made) === "[1,2,3,4,5,6]", `만들 때 번호 → ${r.made}`);
  must(JSON.stringify(r.set) === JSON.stringify({ nums: [1, 2, 3, 4, 6, 31, 32], size: 7, pins: ["31", "32"], removed: [5] }), `번호 맞추기 → ${JSON.stringify(r.set)}`);
  must(r.old5 === "bad" && r.l31 === "ok", `뺀 번호는 못 들어오고 새 번호는 들어옴 → ${r.old5}, ${r.l31}`);
  must(JSON.stringify(r.roster) === "[1,2,3,4,6,31,32]" && JSON.stringify(r.pinsReset) === "[1,2,3,4,6,31,32]", `학급 기록·비밀번호 새로는 남은 번호만 → ${r.roster} / ${r.pinsReset}`);
  must(JSON.stringify(r.offPin) === '["invalid","invalid"]', `뺀 번호는 비밀번호 새로·지우기 못 함 → ${r.offPin}`);
  must(r.gen5 === 1 && r.pull5 === null, `다시 넣은 번호는 세대 번호를 이어 가고 기록은 비어 있음 → gen ${r.gen5}, ${JSON.stringify(r.pull5)}`);
  must(JSON.stringify(r.add) === JSON.stringify([["33", "34"], [32, 33, 34]]), `맨 뒤에 더하기 → ${JSON.stringify(r.add)}`);
  must(r.bad.every((x) => x === "invalid") && r.big === "limit" && r.top === "limit", `틀린 값 → ${r.bad} ${r.big} ${r.top}`);
  // 2) 화면
  await p.evaluate(() => ME.openLogin("teacher")); await p.waitForTimeout(500);
  await p.click('#schMount [data-act="none"]'); await p.waitForTimeout(200);
  await p.fill("#cGrade", "5"); await p.fill("#cName", "5"); await p.fill("#cSize", "26"); await p.click("#clsForm .go"); await p.waitForTimeout(900);
  must((await p.$$("#pinView .pin-card")).length === 26, "만든 뒤 카드 26장");
  // 14번이 한 판 해 둔 것처럼(기록 있음)
  await p.evaluate(async () => { const B = ACCOUNT.backend, c = (await B.classes())[0]; B._set(`st.${c.code}-14`, { last: "2026-12-18", days: {} }); });
  // 2-가) 학생 목록에서 한 명씩 삭제·추가(확인은 화면 안의 창: 처음 초점은 '취소')
  const askTxt = async () => (await p.textContent(".ask-box")).replace(/\s+/g, " ");
  await p.click('.cls [data-act="roster"]'); await p.waitForTimeout(700);
  must(!!(await p.$("#rAdd[hidden]")) && !!(await p.$("#rAddOpen")), "추가 칸은 처음엔 접혀 있고 '학생 추가' 단추만 보임");
  await p.click("#rAddOpen"); await p.waitForTimeout(200);
  must((await p.inputValue("#rAddIn")) === "27" && /다음 번호: 27/.test(await p.textContent(".r-gap")), "추가 칸의 처음 값은 다음 번호(27)");
  await p.click("#rAddNo"); await p.waitForTimeout(200);
  must(!!(await p.$("#rAdd[hidden]")), "취소하면 다시 접힘");
  await p.click('.roster [data-out="5"]'); await p.waitForTimeout(300);
  let t = await askTxt();
  must(/5번 학생을 삭제할까요/.test(t) && /되돌릴 수 없어요/.test(t) && /들어온 적이 없어요/.test(t), "기록 없는 번호를 삭제할 때 물음: " + t);
  must((await p.evaluate(() => document.activeElement && document.activeElement.id)) === "askNo", "처음 초점은 취소");
  await p.keyboard.press("Enter"); await p.waitForTimeout(500);
  must(!(await p.$(".ask-box")) && !!(await p.$('.roster [data-out="5"]')), "Enter(취소)로는 삭제되지 않음");
  await p.click('.roster [data-out="5"]'); await p.waitForTimeout(300); await p.click("#askYes"); await p.waitForTimeout(1000);
  must(/5번을 삭제했어요. 이제 25명/.test(await p.textContent("#pinNew")) && !(await p.$('.roster [data-out="5"]')) && (await p.$$("#pinView .pin-card")).length === 25, "삭제하면 목록과 카드에서 사라지고 알려 줌");
  await p.click("#rAddOpen"); await p.waitForTimeout(200);
  must(/비어 있는 번호: 5/.test(await p.textContent(".r-gap")), "빈 번호를 알려 줌");
  await p.fill("#rAddIn", "3"); await p.click("#rAddGo"); await p.waitForTimeout(400);
  must(/3번은 이미 있어요/.test(await p.textContent("#rMsg")), "이미 있는 번호는 추가하지 않고 알려 줌");
  await p.fill("#rAddIn", "5, 31~32"); await p.click("#rAddGo"); await p.waitForTimeout(1000);
  must(/5, 31~32번을 추가했어요/.test(await p.textContent("#pinNew")) && !!(await p.$('.roster [data-out="31"]')) && (await p.$$("#pinView .pin-card")).length === 28, "추가하면 목록에 생기고 새 카드가 나옴");
  await p.click('.roster [data-out="14"]'); await p.waitForTimeout(300);
  t = await askTxt();
  must(/14번의 기록/.test(t) && /모두 지워져요/.test(t), "기록 있는 번호를 삭제할 때는 지워진다고 물음: " + t);
  await p.click("#askNo"); await p.waitForTimeout(300);
  // 다음 차례(한꺼번에 고치기)를 위해 1~26 으로 되돌리고 14번 기록을 다시 두고, 쪽을 새로 열어 카드를 비움
  await p.evaluate(async () => { const B = ACCOUNT.backend, c = (await B.classes())[0]; await B.setNums(c.code, Array.from({ length: 26 }, (_, i) => i + 1)); B._set("st." + c.code + "-14", { last: "2026-12-18", days: {} }); });
  p.on("dialog", (d) => { if (d.type() === "beforeunload") d.accept(); });
  await p.goto("about:blank"); await p.goto(U); await p.waitForTimeout(1500);
  await p.evaluate(() => ME.openLogin("teacher")); await p.waitForTimeout(700);
  // 2-나) 여러 번호 한꺼번에 고치기
  await p.click('.cls [data-act="roster"]'); await p.waitForTimeout(700); await p.click("#rBulk"); await p.waitForTimeout(700);
  must((await p.inputValue("#numIn")) === "1~26", "처음 글은 지금 번호(1~26)");
  must(await p.isDisabled("#numGo"), "바뀐 것이 없으면 단추를 막음");
  await p.fill("#numIn", "1-4, 6~13 31~43"); await p.waitForTimeout(200);
  const prev = await p.textContent("#numPrev");
  must(/26명 → 25명/.test(prev) && /새로 생기는 번호 31~43 \(13명\)/.test(prev) && /빠지는 번호 5, 14~26 \(14명\)/.test(prev) && /14번은 기록이 있어요/.test(prev), `미리보기 → ${prev}`);
  await p.fill("#numIn", "1~4, 여섯"); await p.waitForTimeout(200);
  must(/알아볼 수 없는 것: 여섯/.test(await p.textContent("#numPrev")) && (await p.isDisabled("#numGo")), "알아볼 수 없는 글은 알려 주고 막음");
  await p.fill("#numIn", "1~4, 6~13, 31~43"); await p.waitForTimeout(200);
  await p.click("#numGo"); await p.waitForTimeout(400);
  const asked = await askTxt(); await p.click("#askYes"); await p.waitForTimeout(1200);
  must(/5, 14~26번을 삭제할까요/.test(asked) && /14번의 기록\(경험치·도전과제·올린 판\)이 모두 지워져요/.test(asked), `삭제 전에 물음 → ${asked}`);
  const nums = await p.$$eval("#pinView .pin-card", (a) => a.map((c) => +c.textContent.match(/번호 ?(\d+)/)[1]).sort((x, y) => x - y));
  must(JSON.stringify(nums) === JSON.stringify([31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43]), `카드: 새 번호 카드만 → ${nums}`);
  must(!!(await p.$('.roster [data-out="43"]')) && !(await p.$('.roster [data-out="14"]')), "고친 뒤 학생 목록으로 돌아와 새 번호가 보임");
  must(/학생 25명 \(1~4, 6~13, 31~43\)/.test(await p.textContent("#acctBody .cls")), "학급 줄에 번호가 보임");
  await b.close();
  console.log(`살핀 것 ${checks}가지`);
  if (errs.length) { console.log(`어긋남 ${errs.length}건:\n` + errs.join("\n")); process.exit(1); } else console.log("어긋남: 없음");
})().catch((e) => { console.error("오류:", e); process.exit(1); });
