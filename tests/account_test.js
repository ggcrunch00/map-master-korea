// 12-15 성장·계정 점검: 경험치·레벨·도전과제(js/progress.js), 학급 코드 로그인·선생님 학급(js/account.js·js/me.js, 시험용 서버 흉내)
//   - 한 판을 끝내면 결과에 경험치가 붙고, 첫걸음 등 도전과제를 받는지
//   - 선생님이 학급을 만들고, 학생이 틀린/맞는 비밀번호로 들어가는지, 손님 기록 옮기기, 나가면 이 기기 사본이 지워지는지
//   - 선생님 학급 기록에 학생 기록이 보이는지
// 사용: (저장소 폴더에서) python3 -m http.server 8140 을 켠 뒤 node tests/account_test.js <사진 저장 폴더> [390|1280]
const { chromium } = require('playwright');
const PORT = process.env.MMK_PORT || 8140; // 다른 포트에서 돌릴 때: MMK_PORT=8141 node tests/…
const OUT = process.argv[2], W = +(process.argv[3] || 390);
(async () => { const b = await chromium.launch(); const p = await b.newPage({ viewport: W < 500 ? { width: 390, height: 844 } : { width: 1280, height: 800 }, deviceScaleFactor: 2 });
 const errs = [], bad = [], ok = (c, m) => { if (!c) bad.push(m); }; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && errs.push(m.text()));
 const shot = (n) => p.screenshot({ path: `${OUT}/${n}_${W}.png` });
 await p.goto(`http://localhost:${PORT}/index.html`); await p.waitForTimeout(2500);
 await shot('home');
 // 한 판: 이름 찾기 1단계 우리나라를 엔진 답으로 빨리 풀기
 await p.goto('about:blank'); await p.goto(`http://localhost:${PORT}/index.html#find?atlas=korea&lv=1`); await p.waitForTimeout(2500);
 await p.click('#goBtn'); await p.waitForTimeout(600);
 for (let i = 0; i < 40; i++) {
   const st = await p.evaluate(() => { if (!G.on) return 'end'; if (busy) return 'busy'; const q = cur(); const gi = q.groups.findIndex((g, i) => !found.has(i)); const c = q.groups[gi][0]; const u = unitBy[c]; const r = u.el.getBoundingClientRect(); return [r.left, r.top, r.width, r.height, c]; });
   if (st === 'end') break; if (st === 'busy') { await p.waitForTimeout(300); continue; }
   const pt = await p.evaluate(([c]) => { const e = unitBy[c].el; const r = e.getBoundingClientRect(); for (let i = 0; i < 400; i++) { const x = r.left + Math.random() * r.width, y = r.top + Math.random() * r.height; const t = document.elementFromPoint(x, y); if (t === e) return [x, y]; } return null; }, [st[4]]);
   if (pt) await p.mouse.click(pt[0], pt[1]); else await p.click('#skipBtn');
   await p.waitForTimeout(900);
 }
 await p.waitForTimeout(1200); await shot('result');
 const xpT = await p.textContent('#rXp'); console.log('결과 경험치:', xpT); ok(/\+\d+ 경험치/.test(xpT), '결과에 경험치 없음');
 const pg = await p.evaluate(() => { const s = PROG.load(); return { xp: s.xp, plays: s.plays, ach: Object.keys(s.ach), g: Object.keys(s.found.korea.g).length }; }); console.log('prog:', JSON.stringify(pg));
 ok(pg.plays === 1 && pg.ach.includes('first') && pg.g > 0, '판 기록·첫걸음·맞힌 시도 모으기');
 await p.waitForTimeout(2500); await shot('toast');
 // 내 기록 창
 await p.click('#homeBtn'); await p.waitForTimeout(800); await shot('home2');
 await p.click('#meBtn'); await p.waitForTimeout(500); await shot('me');
 // 선생님: 학급 만들기
 await p.click('#acctBtn'); await p.waitForTimeout(400);
 await p.click('#acctBody [data-v="teacher"]'); await p.waitForTimeout(300);
 await p.fill('#cName', '5학년 3반'); await p.fill('#cSize', '24'); await p.click('#clsForm .go'); await p.waitForTimeout(500);
 await shot('teacher');
 const cls = await p.evaluate(async () => (await ACCOUNT.backend.classes())[0]);
 console.log('학급:', cls.code, cls.size, '3번 pin', cls.pins[3]);
 // 학생 로그인(틀린 비번 → 맞는 비번)
 await p.click('#acctBody [data-v="student"]'); await p.waitForTimeout(200);
 await p.fill('#lCode', cls.code.toLowerCase()); await p.fill('#lNum', '3'); await p.fill('#lPin', '0000'); await p.click('#lGo'); await p.waitForTimeout(500);
 const wm = await p.textContent('#lMsg'); console.log('틀린 비번:', wm); ok(/비밀번호/.test(wm), '틀린 비밀번호 안내');
 await p.fill('#lPin', cls.pins[3]); await p.click('#lGo'); await p.waitForTimeout(600);
 await shot('move');
 console.log('옮기기 물음:', !!(await p.$('#mvYes'))); ok(!!(await p.$('#mvYes')), '손님 기록 옮기기 물음');
 if (await p.$('#mvYes')) { await p.click('#mvYes'); await p.waitForTimeout(600); }
 console.log('로그인:', JSON.stringify(await p.evaluate(() => ACCOUNT.me)), 'xp', await p.evaluate(() => PROG.load().xp), '손님 xp', await p.evaluate(() => (ACCOUNT.guestBundle().prog || {}).xp || 0));
 ok(await p.evaluate(() => !!ACCOUNT.me && PROG.load().xp > 0 && !((ACCOUNT.guestBundle().prog || {}).xp)), '옮긴 뒤 계정 기록·손님 비움');
 await p.waitForTimeout(1800); await shot('home_login');
 await p.click('#meBtn'); await p.waitForTimeout(400); await shot('me_login');
 // 나가기
 p.once('dialog', d => d.accept());
 await p.click('#acctBtn'); await p.waitForTimeout(800);
 const lo = await p.evaluate(() => ({ me: ACCOUNT.me, xp: PROG.load().xp, left: Object.keys(localStorage).filter(k => k.startsWith('mmk.u.')).length, mock: Object.keys(localStorage).filter(k => k.startsWith('mmk.mock.data')) })); console.log('나간 뒤:', JSON.stringify(lo));
 ok(!lo.me && lo.left === 0 && lo.mock.length === 1, '나가면 손님·기기 사본 지움·서버 보관');
 // 선생님 학급 기록
 await p.evaluate(() => document.querySelector('#meBox').close());
 await p.evaluate(() => ME.openLogin('teacher')); await p.waitForTimeout(400);
 await p.click('.cls [data-act="roster"]'); await p.waitForTimeout(500); await shot('roster');
 const r3 = await p.evaluate(() => document.querySelectorAll('.roster tbody tr')[2].textContent); console.log('학급 기록 3번 줄:', r3); ok(/Lv \d/.test(r3), '학급 기록에 3번 레벨');
 await p.click('.cls [data-act="pins"]'); await p.waitForTimeout(500); await shot('pins');
 console.log('오류:', errs.length ? errs : '없음', bad.length ? '/ 실패: ' + bad.join(', ') : '');
 if (errs.length || bad.length) process.exitCode = 1;
 await b.close(); })();
