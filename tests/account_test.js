// 12-15 성장·계정 점검: 경험치·레벨·단계 배지(js/progress.js), 학급 코드 로그인·선생님 학급(js/account.js·js/me.js·js/school.js, 시험용 서버 흉내)
//   - 한 판을 끝내면 결과에 경험치·단계 배지가 붙고, 첫걸음 도전과제를 받는지. 내 기록 창에 일곱 단계와 시험 기간 안내가 보이는지
//   - 선생님: 학교를 찾아 고르고(목록에 없으면 직접 쓰기) 학년·학급을 적어 여러 반을 한 번에 만드는지(한글 이름 반 포함)
//   - 비밀번호는 만들 때 한 번만 보이고, 저장된 것은 그대로가 아닌지. 5번 틀리면 잠기고 새 비밀번호로 풀리는지
//   - 학생 로그인 → 손님 기록 옮기기 → 판이 서버로 올라가는지(끊겨도 줄 세워 뒀다 다시) → 못 올린 기록이 지워지지 않는지 → 나가면 이 기기 사본이 지워지는지
//   - 오래 안 쓰면 저절로 나가는지, 학급 기록에 학생 기록·잠김 표시가 보이는지
//   - 두 기기의 기록 합치기(ACCOUNT.merge)의 성질·규칙, 기기 두 대(같은 서버 흉내)에서 앞 기기의 옛 사본이 서버의 새 기록을 지우지 않는지
//   - 서버가 아직 옛것일 때(받기 답이 새 꼴이 아님) 로그인이 'old' 로 멈추고 이 기기 사본을 건드리지 않는지, bundle·rev 키를 내 기록으로 쓰지 않는지
//   - 같은 브라우저의 두 탭: 옛 세션을 쥔 탭이 함께 쓰는 사본·세션을 지우거나 올리지 않고 저장소의 세션을 따라가는지(storage 사건이 와도·안 와도)
// 사용: (저장소 폴더에서) python3 -m http.server 8140 을 켠 뒤 node tests/account_test.js <사진 저장 폴더> [390|1280]
const { chromium } = require('playwright');
const PORT = process.env.MMK_PORT || 8140; // 다른 포트에서 돌릴 때: MMK_PORT=8141 node tests/…
const OUT = process.argv[2] || require('fs').mkdtempSync(require('path').join(require('os').tmpdir(), 'mmk-shots-')), W = +(process.argv[3] || 390); // 사진 폴더를 안 주면 임시 폴더에
(async () => { const b = await chromium.launch(); const p = await b.newPage({ viewport: W < 500 ? { width: 390, height: 844 } : { width: 1280, height: 800 }, deviceScaleFactor: 2 }); await require("./_page")(p);
 const errs = [], bad = [], ok = (c, m) => { if (!c) { bad.push(m); console.log('  ✗', m); } }; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && errs.push(m.text()));
 p.on('dialog', d => d.accept());
 const shot = (n) => OUT ? p.screenshot({ path: `${OUT}/${n}_${W}.png` }) : null;
 const URL = `http://localhost:${PORT}/index.html`;
 const playOne = async (hash, pg = p) => { // 이름 찾기를 엔진 답으로 빨리 풀기
   await pg.goto('about:blank'); await pg.goto(URL + hash); await pg.waitForTimeout(2200);
   await pg.click('#goBtn'); await pg.waitForTimeout(600);
   for (let i = 0; i < 40; i++) {
     const st = await pg.evaluate(() => { if (!G.on) return 'end'; if (busy) return 'busy'; const q = cur(); const gi = q.groups.findIndex((g, i) => !found.has(i)); const c = q.groups[gi][0]; return [c]; });
     if (st === 'end') break; if (st === 'busy') { await pg.waitForTimeout(300); continue; }
     const pt = await pg.evaluate(([c]) => { const e = unitBy[c].el; const r = e.getBoundingClientRect(); for (let i = 0; i < 400; i++) { const x = r.left + Math.random() * r.width, y = r.top + Math.random() * r.height; const t = document.elementFromPoint(x, y); if (t === e) return [x, y]; } return null; }, st);
     if (pt) await pg.mouse.click(pt[0], pt[1]); else await pg.click('#skipBtn');
     await pg.waitForTimeout(900);
   }
   await pg.waitForTimeout(1200);
 };
 await p.goto(URL); await p.waitForTimeout(2000); await shot('home');
 ok(await p.evaluate(() => { const i = document.querySelector('#meBtn .me-badge'); return !!i && i.complete && i.naturalWidth > 0; }), '첫 화면 레벨 칩에 단계 배지 그림');
 // ── 한 판 → 결과 ──
 await playOne('#find?atlas=korea&lv=1'); await shot('result');
 const xpT = await p.textContent('#rXp'); console.log('결과 경험치:', xpT.replace(/\s+/g, ' ').trim()); ok(/\+\d+ 경험치/.test(xpT), '결과에 경험치 없음');
 ok(await p.evaluate(() => { const i = document.querySelector('#rXp .tier-img'); return !!i && i.naturalWidth > 0; }), '결과에 단계 배지 그림');
 const pg = await p.evaluate(() => { const s = PROG.load(); return { xp: s.xp, plays: s.plays, ach: Object.keys(s.ach), g: Object.keys(s.found.korea.g).length }; }); console.log('prog:', JSON.stringify(pg));
 ok(pg.plays === 1 && pg.ach.includes('first') && pg.g > 0, '판 기록·첫걸음·맞힌 시도 모으기');
 await p.waitForTimeout(2500); await shot('toast');
 // ── 내 기록 창: 일곱 단계·시험 기간 안내·순위표 들머리 ──
 await p.click('#homeBtn'); await p.waitForTimeout(800); await p.click('#meBtn'); await p.waitForTimeout(500); await shot('me');
 const me = await p.evaluate(() => ({ tiers: document.querySelectorAll('.tier-row li').length, cur: [...document.querySelectorAll('.tier-row li')].findIndex((x) => x.classList.contains('cur')), imgs: [...document.querySelectorAll('.tier-row img, .me-tier')].every((i) => i.complete && i.naturalWidth > 0),
   note: (document.querySelector('.me-note.test') || {}).textContent || '', board: !!document.querySelector('#boardOpen'), max: PROG.MAX_LV, top: PROG.TIERS[PROG.TIERS.length - 1][1], lvTop: PROG.levelOf(1e9).lv }));
 console.log('내 기록:', JSON.stringify(me));
 ok(me.tiers === 7 && me.cur === 0 && me.imgs, '일곱 단계 줄과 배지 그림'); ok(/2027년 2월 28일/.test(me.note) && /지도 마스터/.test(me.note), '시험 기간 안내'); ok(me.board, '순위표 들머리');
 ok(me.max === 40 && me.lvTop === 40 && /지도 마스터/.test(me.top), '가장 높은 단계는 지도 마스터(레벨 40)');
 // ── 선생님: 학교 찾기 → 여러 반 한 번에 ──
 await p.click('#acctBtn'); await p.waitForTimeout(400); await p.click('#acctBody [data-v="teacher"]'); await p.waitForTimeout(600);
 await p.fill('#schMount input', '서울교동'); await p.waitForTimeout(1200);
 const hits = await p.$$eval('#schMount .sch-list button', (a) => a.map((x) => x.textContent)); console.log('학교 찾기:', hits.slice(0, 3).join(' | ')); ok(hits.length >= 1 && /서울교동초등학교/.test(hits[0]), '학교 검색 결과');
 await p.click('#schMount .sch-list button'); await p.waitForTimeout(300);
 await p.fill('#cGrade', '5'); await p.fill('#cName', '3, 가람'); await p.fill('#cSize', '5'); await p.waitForTimeout(200);
 const prev = await p.textContent('#cPrev'); console.log('미리보기:', prev); ok(/5학년 3반, 5학년 가람반/.test(prev), '만들 학급 미리보기');
 await shot('teacher'); await p.click('#clsForm .go'); await p.waitForTimeout(900); await shot('pins');
 const sheets = await p.$$eval('.pin-sheet', (a) => a.map((s) => ({ t: s.querySelector('.acct-h').textContent, cards: [...s.querySelectorAll('.pin-card')].map((c) => c.textContent.match(/학급 코드 ?(\w{6}).*?번호 ?(\d+).*?비밀번호 ?(\d{4})/).slice(1)) })));
 console.log('비밀번호 종이:', sheets.map((s) => s.t.trim().slice(0, 12) + ' ' + s.cards.length + '장').join(' / ')); ok(sheets.length === 2 && sheets.every((s) => s.cards.length === 5), '반마다 비밀번호 카드 5장');
 const pins = {}; sheets[0].cards.forEach(([c, n, pin]) => { pins.code = c; pins[n] = pin; });
 const raw = await p.evaluate(() => localStorage.getItem('mmk.mock.classes')); const saved = JSON.parse(raw)[pins.code];
 ok(saved && Array.isArray(saved.pins[1]) && !Object.values(saved.pins).some((v) => typeof v === 'string'), '저장된 비밀번호는 그대로가 아님(소금+해시)');
 ok(saved.school.id && /^B\d{9}$/.test(saved.school.id) && saved.school.sido === '서울특별시' && saved.grade === '5' && saved.name === '3', '학급에 학교·학년·반 저장');
 // 비밀번호 카드는 '다 적었어요'를 누를 때까지 남고(창을 다시 그려도), 누른 뒤에는 다시 볼 수 없음
 await p.evaluate(() => ME.paintTeacher()); await p.waitForTimeout(600);
 ok((await p.$$('.pin-card')).length === 10, '비밀번호 카드는 다 적었다고 할 때까지 남음(창을 다시 그려도)');
 await p.click('#pinDone'); await p.waitForTimeout(300); await p.evaluate(() => ME.paintTeacher()); await p.waitForTimeout(600);
 ok(!(await p.$('.pin-card')), '‘다 적었어요’ 뒤에는 비밀번호 카드를 다시 볼 수 없음');
 // 목록에 없는 학교 직접 쓰기 + 학년 없는 한글 이름 반
 await p.click('#schMount [data-act="change"]'); await p.waitForTimeout(200); await p.click('#schMount [data-act="custom"]'); await p.waitForTimeout(200);
 await p.fill('#schMount input', '새솔배움터'); await p.click('#schMount [data-act="useCustom"]'); await p.waitForTimeout(200);
 await p.fill('#cGrade', ''); await p.fill('#cName', '누리'); await p.fill('#cSize', '3'); await p.click('#clsForm .go'); await p.waitForTimeout(800);
 const list = await p.evaluate(async () => (await ACCOUNT.backend.classes()).map((c) => [c.label, c.school && c.school.name, c.school && !!c.school.custom, c.size]));
 console.log('학급:', JSON.stringify(list)); ok(list.length === 3 && list.some((c) => c[0] === '누리반' && c[1] === '새솔배움터' && c[2] === true), '직접 쓴 학교·학년 없는 반');
 // ── 학생 로그인: 틀리면 남은 횟수 안내 → 5번째에 잠김 → 새 비밀번호로 풀림 ──
 await p.click('#acctBody [data-v="student"]'); await p.waitForTimeout(300);
 const wrong = pins[2] === '0000' ? '1111' : '0000', tryPin = async (pin) => { await p.fill('#lCode', pins.code.toLowerCase()); await p.fill('#lNum', '2'); await p.fill('#lPin', pin); await p.click('#lGo'); await p.waitForTimeout(500); return (await p.textContent('#lMsg')).trim(); };
 const msgs = []; for (let i = 0; i < 5; i++) msgs.push(await tryPin(wrong));
 console.log('틀린 비번 1·4·5번째:', msgs[0], '/', msgs[3], '/', msgs[4]);
 ok(/맞지 않는/.test(msgs[0]) && !/번 더/.test(msgs[0]), '처음 틀리면 안내만'); ok(/1번 더 틀리면/.test(msgs[3]), '4번째에 남은 횟수 안내'); ok(/잠깐|기다/.test(msgs[4]), '5번째에 잠김 안내');
 const lockedMsg = await tryPin(pins[2]); ok(/잠깐|기다/.test(lockedMsg) && !(await p.evaluate(() => ACCOUNT.me)), '잠긴 동안에는 맞는 비밀번호도 안 됨');
 await shot('locked');
 const ros = await p.evaluate(async (code) => (await ACCOUNT.backend.roster(code)).map((r) => [r.num, r.locked]), pins.code); ok(ros[1][1] === true && ros[0][1] === false, '학급 기록에 2번 잠김 표시');
 const np = await p.evaluate(async (code) => (await ACCOUNT.backend.resetPin(code, 2)).pin, pins.code);
 ok(/잠깐|기다|맞지/.test(await tryPin(pins[2])) || np === pins[2], '예전 비밀번호는 못 씀');
 await p.fill('#lNum', '2'); await p.fill('#lPin', np); await p.click('#lGo'); await p.waitForTimeout(700);
 ok(!!(await p.$('#mvYes')), '새 비밀번호로 들어오면 손님 기록 옮기기 물음'); await shot('move');
 // 단추를 연달아 두 번 누르고, 그 뒤에 또 불려도 한 번만 옮김(전에는 두 번째가 이미 비워진 손님 묶음으로 계정·서버 사본을 덮어써 기록이 통째로 사라졌어요)
 await p.dblclick('#mvYes'); await p.waitForTimeout(700); await p.evaluate(() => ACCOUNT.moveGuest()); await p.waitForTimeout(400);
 const li = await p.evaluate(() => ({ me: ACCOUNT.me, xp: PROG.load().xp, guest: (ACCOUNT.guestBundle().prog || {}).xp || 0, srv: ((JSON.parse(localStorage.getItem('mmk.mock.data.' + (ACCOUNT.me || {}).uid) || '{}')).prog || {}).xp || 0 })); console.log('로그인:', JSON.stringify(li));
 ok(li.me && li.me.num === 2 && li.me.className === '5학년 3반' && li.me.school.name === '서울교동초등학교' && li.xp === pg.xp && !li.guest, '옮긴 뒤 계정 기록·손님 비움');
 ok(li.xp > 0 && li.srv === li.xp, '옮기기를 두 번 눌러도 기록이 남고 서버에도 올라감');
 await p.evaluate(() => document.querySelectorAll('dialog[open]').forEach((d) => d.close())); await p.waitForTimeout(1500); await shot('home_login');
 // ── 로그인한 판은 서버로: 끊기면 줄 세워 뒀다가 다시 ──
 const uid = li.me.uid;
 await p.addInitScript(() => { window.__net = false; });
 await playOne('#find?atlas=korea&lv=1');
 const srv1 = await p.evaluate((u) => { const st = JSON.parse(localStorage.getItem('mmk.mock.st.' + u) || 'null'); return st ? Object.values(st.days).reduce((a, d) => a + d.xp, 0) : -1; }, uid);
 const q1 = await p.evaluate((u) => JSON.parse(localStorage.getItem('mmk.q.' + u) || '[]').length, uid); console.log('서버에 올라간 경험치:', srv1, '· 남은 줄:', q1); ok(srv1 > 0 && q1 === 0, '끝낸 판이 서버로 올라감');
 const cut = await p.evaluate(async (u) => { const B = ACCOUNT.backend, real = B.submitPlay; B.submitPlay = async () => { const e = new Error('끊김'); e.code = 'net'; throw e; };
   const id = ACCOUNT.newId(); ACCOUNT.submitPlay({ id, game: 'quiz', kind: 'clue', atlas: 'korea', lv: 1, n: 5, ok: 5, first: 5, ms: 30000, at: Date.now(), quit: false, retry: false, team: false, daily: false, g: [], u: [] });
   await new Promise((r) => setTimeout(r, 400)); const kept = JSON.parse(localStorage.getItem('mmk.q.' + u) || '[]').length; B.submitPlay = real; await ACCOUNT.drain(); await new Promise((r) => setTimeout(r, 300));
   return { kept, after: JSON.parse(localStorage.getItem('mmk.q.' + u) || '[]').length, has: !!JSON.parse(localStorage.getItem('mmk.mock.st.' + u)).ids[id] }; }, uid);
 console.log('끊김 시험:', JSON.stringify(cut)); ok(cut.kept === 1 && cut.after === 0 && cut.has, '끊기면 줄에 남고, 이어지면 올라감');
 // ── 못 올린 내 기록은 나가도 지우지 않고, 다시 들어오면 올림 ──
 const dirty = await p.evaluate(async (u) => { const B = ACCOUNT.backend, real = B.push; B.push = async () => { const e = new Error('끊김'); e.code = 'net'; throw e; };
   const s = PROG.load(); const before = s.xp; store.set('prog', Object.assign(s, { xp: before + 7 })); await new Promise((r) => setTimeout(r, 1900));
   const flag = localStorage.getItem('mmk.dirty.' + u); await ACCOUNT.logout(); const kept = Object.keys(localStorage).filter((k) => k.startsWith('mmk.u.' + u + '.')).length; B.push = real; return { before, flag, kept, me: ACCOUNT.me }; }, uid);
 console.log('못 올린 기록:', JSON.stringify(dirty)); ok(dirty.flag === '1' && dirty.kept > 0 && !dirty.me, '못 올린 기록은 나가도 이 기기에 남김');
 const back = await p.evaluate(async ([code, pin, u]) => { await ACCOUNT.login(code, 2, pin); await new Promise((r) => setTimeout(r, 2200)); return { xp: PROG.load().xp, srv: (JSON.parse(localStorage.getItem('mmk.mock.data.' + u)).prog || {}).xp, flag: localStorage.getItem('mmk.dirty.' + u) }; }, [pins.code, np, uid]);
 console.log('다시 들어옴:', JSON.stringify(back)); ok(back.xp === dirty.before + 7 && back.srv === back.xp && !back.flag, '다시 들어오면 못 올린 기록을 올림(덮어쓰지 않음)');
 // ── 나가기: 이 기기 사본 지움·서버 보관 ──
 await p.goto(URL); await p.waitForTimeout(1500); await p.click('#meBtn'); await p.waitForTimeout(400); await shot('me_login');
 ok(/5학년 3반/.test(await p.textContent('#meBody')) && /서울교동초등학교/.test(await p.textContent('#meBody')), '내 기록 창에 학급·학교');
 await p.click('#acctBtn'); await p.waitForTimeout(900);
 const lo = await p.evaluate((u) => ({ me: ACCOUNT.me, xp: PROG.load().xp, left: Object.keys(localStorage).filter((k) => k.startsWith('mmk.u.')).length, srv: !!localStorage.getItem('mmk.mock.data.' + u) }), uid); console.log('나간 뒤:', JSON.stringify(lo));
 ok(!lo.me && lo.left === 0 && lo.srv && lo.xp === 0, '나가면 손님·기기 사본 지움·서버 보관');
 // ── 오래 안 쓰면 저절로 나가기 ──
 await p.evaluate(async ([code, pin]) => { await ACCOUNT.login(code, 2, pin); }, [pins.code, np]); await p.waitForTimeout(600);
 await p.evaluate(() => localStorage.setItem('mmk.seen', String(Date.now() - (MMK_CONFIG.idleLogoutMin + 1) * 60000)));
 await p.goto('about:blank'); await p.goto(URL); await p.waitForTimeout(1500); await shot('idle');
 const idle = await p.evaluate(() => ({ me: ACCOUNT.me, toast: [...document.querySelectorAll('.ach-toast')].map((t) => t.textContent).join(' ') })); console.log('저절로 나가기:', JSON.stringify(idle)); ok(!idle.me && /저절로 나갔어요/.test(idle.toast), '오래 안 쓰면 저절로 나가고 알림');
 // 잠들었다 깬 기기(시계만 훌쩍 지나고 타이머는 안 돎)를 다음 사람이 바로 누를 때: 그 첫 누름이 앞사람의 '쓴 때'를 지우지 않고 곧바로 내보냄
 await p.evaluate(async ([code, pin]) => { await ACCOUNT.login(code, 2, pin); }, [pins.code, np]); await p.waitForTimeout(600);
 await p.evaluate(() => { const real = Date.now; Date.now = () => real() + 2 * 3600e3; });
 await p.mouse.click(5, 5); await p.waitForTimeout(1500);
 ok(await p.evaluate(() => !ACCOUNT.me), '잠들었다 깬 뒤 첫 누름에 앞사람 계정이 나감');
 // 페이지가 다시 열리는 동안(스크립트를 아직 불러오는 중) 화면을 눌러도 마찬가지
 await p.goto('about:blank'); await p.goto(URL); await p.waitForTimeout(1200);
 await p.evaluate(async ([code, pin]) => { await ACCOUNT.login(code, 2, pin); }, [pins.code, np]); await p.waitForTimeout(600);
 await p.evaluate(() => localStorage.setItem('mmk.seen', String(Date.now() - (MMK_CONFIG.idleLogoutMin + 1) * 60000)));
 await p.route('**/js/app.js', async (r) => { await new Promise((x) => setTimeout(x, 1500)); r.continue(); });
 await p.goto('about:blank'); const nav = p.goto(URL); await p.waitForTimeout(700);
 const during = await p.evaluate(() => document.readyState); await p.mouse.click(5, 5); await nav; await p.unroute('**/js/app.js'); await p.waitForTimeout(1500);
 const idle2 = await p.evaluate(() => ({ me: ACCOUNT.me, seenAgo: Math.round((Date.now() - +localStorage.getItem('mmk.seen')) / 60000) })); console.log('불러오는 중 누름:', during, JSON.stringify(idle2));
 ok(during === 'loading' && !idle2.me, '다시 열리는 동안 화면을 눌러도 오래 비운 계정은 나감');
 // ── 선생님 학급 기록 ──
 await p.waitForTimeout(3300); await p.evaluate(() => ME.openLogin('teacher')); await p.waitForTimeout(600);
 await p.click(`.cls[data-c="${pins.code}"] [data-act="roster"]`); await p.waitForTimeout(600); await shot('roster');
 const r2 = await p.evaluate(() => document.querySelectorAll('.roster tbody tr')[1].textContent); console.log('학급 기록 2번 줄:', r2.replace(/\s+/g, ' ').trim()); ok(/Lv \d/.test(r2), '학급 기록에 2번 레벨');
 await p.click('.roster .link-btn[data-n="4"]'); await p.waitForTimeout(500);
 ok(/4번.*새 비밀번호는\s*\d{4}/.test((await p.textContent('#pinNew')).replace(/\s+/g, ' ')), '새 비밀번호는 한 번 보여 줌');
 // 한 번호의 기록 지우기: 서버 사본이 사라지고 새 비밀번호가 보임. 옛 로그인은 끝나고, 기기에 남은 옛 사본·못 올린 판은 다시 올라가지 않음
 const had = await p.evaluate((u) => !!localStorage.getItem('mmk.mock.data.' + u) && !!localStorage.getItem('mmk.mock.st.' + u), uid);
 await p.click('.roster .link-btn[data-wipe="2"]'); await p.waitForTimeout(800); await shot('roster_wiped');
 const wp = await p.evaluate((u) => ({ note: document.querySelector('#pinNew').textContent.replace(/\s+/g, ' '), srv: localStorage.getItem('mmk.mock.data.' + u), st: localStorage.getItem('mmk.mock.st.' + u), row: document.querySelectorAll('.roster tbody tr')[1].textContent }), uid);
 const wpin = (wp.note.match(/새 비밀번호는 ?(\d{4})/) || [])[1];
 console.log('기록 지우기:', JSON.stringify(wp));
 ok(had && /2번의 기록을 지웠어요/.test(wp.note) && !!wpin && !wp.srv && !wp.st && /아직 안 들어옴/.test(wp.row), '기록 지우기: 서버 사본이 사라지고 새 비밀번호를 보여 줌');
 const stale = await p.evaluate(async ([code, u, oldPin, pin]) => {
   let old = 'ok'; try { await ACCOUNT.backend.studentLogin(code, 2, oldPin); } catch (e) { old = e.code; }
   let res = 'ok'; try { await ACCOUNT.backend.resume({ uid: u, code, num: 2, gen: 0 }); } catch (e) { res = e.code; }
   localStorage.setItem('mmk.u.' + u + '.prog', JSON.stringify({ xp: 777, plays: 9 })); localStorage.setItem('mmk.dirty.' + u, '1');
   localStorage.setItem('mmk.q.' + u, JSON.stringify([{ id: 'stale-play-0000000001', at: Date.now(), game: 'find', kind: 'pos', atlas: 'korea', lv: 1, n: 10, ok: 10, first: 10, fill: null, quit: false, retry: false, team: false, daily: false, ms: 60000, g: [], u: [] }]));
   const r = await ACCOUNT.login(code, 2, pin); await ACCOUNT.flush(); await new Promise((x) => setTimeout(x, 600));
   const out = { old, res, empty: r.empty, gen: ACCOUNT.me.gen, xp: PROG.load().xp, q: localStorage.getItem('mmk.q.' + u), st: localStorage.getItem('mmk.mock.st.' + u), srvXp: ((JSON.parse(localStorage.getItem('mmk.mock.data.' + u) || '{}').prog) || {}).xp || 0 };
   await ACCOUNT.logout(); return out;
 }, [pins.code, uid, np, wpin]);
 console.log('지운 뒤 다시 들어옴:', JSON.stringify(stale));
 ok((stale.old === 'bad' || np === wpin) && stale.res === 'auth' && stale.empty === true && stale.gen === 1 && stale.xp === 0 && !stale.q && !stale.st && stale.srvXp === 0, '지운 기록은 옛 비밀번호·옛 로그인·기기에 남은 옛 사본으로 되살아나지 않음');
 // 학급 고치기: 순위표 끄기
 await p.click(`.cls[data-c="${pins.code}"] [data-act="edit"]`); await p.waitForTimeout(400); await p.uncheck('#eBoard'); await p.fill('#eName', '3'); await p.click('#editForm .go'); await p.waitForTimeout(700);
 ok(await p.evaluate(async (code) => (await ACCOUNT.backend.classes()).find((c) => c.code === code).board === false, pins.code), '학급 고치기로 순위표 끄기');
 // ── 두 기기의 기록 합치기(ACCOUNT.merge): 늘기만 하는 합치기 ──
 const mg = await p.evaluate(() => {
   const M = ACCOUNT.merge, J = (v) => JSON.stringify(v), canon = (v) => (Array.isArray(v) ? v.map(canon) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, canon(v[k])])) : v), same = (x, y) => J(canon(x)) === J(canon(y));
   const a = { prog: { v: 1, xp: 900, plays: 12, firsts: 50, perfect: 2, days: { '2026-12-15': 3, '2026-12-16': 2 }, today: { d: '2026-12-16', n: { find: 2, quiz: 1 } }, tried: { find: 5, quiz: 2 }, dailyDays: { '2026-12-15': 1 }, atl: { korea: 1 }, hist: 0, team: 1, fillAll: 0, daily: 1,
       found: { korea: { g: { 11: 1 }, u: { 11110: 1 } }, world: { g: {}, u: {} }, dong: { u: {} } }, tot: { korea: { g: 17, u: 230 } }, ach: { first: 1000, xp500: 2000 } },
     rec: { find: { stars: 2, plays: 5, at: 3000 }, quiz: { stars: 3, plays: 1, at: 1000 } }, dex: ['a', 'b'], courseDone: { 'c1.1': 1 }, last: { g: 'find' },
     'best.korea.1': { score: 80, of: 10, t: 50000 }, 'fill.korea.1': { found: 10, total: 17, t: 90000 }, 'daily.2026-12-16': { score: 70 }, 'daily.best': { score: 70, of: 100, t: 1 } };
   const b = { prog: { v: 1, xp: 600, plays: 15, firsts: 40, perfect: 3, days: { '2026-12-15': 1, '2026-12-17': 4 }, today: { d: '2026-12-17', n: { find: 4 } }, tried: { find: 3, spot: 1 }, dailyDays: { '2026-12-17': 1 }, atl: { world: 1 }, hist: 2, team: 0, fillAll: 1, daily: 1,
       found: { korea: { g: { 26: 1 }, u: {} }, world: { g: { as: 1 }, u: { KOR: 1 } }, dong: { u: { x: 1 } } }, tot: { korea: { g: 99, u: 99 }, world: { g: 6, u: 190 } }, ach: { first: 500, team1: 3000 } },
     rec: { find: { stars: 3, plays: 2, at: 4000 }, spot: { stars: 1, plays: 1, at: 100 } }, dex: ['b', 'c'], courseDone: { 'c2.1': 1 }, last: { g: 'quiz' },
     'best.korea.1': { score: 80, of: 10, t: 40000 }, 'fill.korea.1': { found: 12, total: 17, t: 99000 }, 'daily.2026-12-16': { score: 90 }, 'spot.korea.1': { score: 5, of: 10, t: 1 } };
   const m = M(a, b), R = {};
   const want = { prog: { v: 1, xp: 900, plays: 15, firsts: 50, perfect: 3, days: { '2026-12-15': 3, '2026-12-16': 2, '2026-12-17': 4 }, today: { d: '2026-12-17', n: { find: 4 } }, tried: { find: 5, quiz: 2, spot: 1 }, dailyDays: { '2026-12-15': 1, '2026-12-17': 1 }, atl: { korea: 1, world: 1 }, hist: 2, team: 1, fillAll: 1, daily: 1,
       found: { korea: { g: { 11: 1, 26: 1 }, u: { 11110: 1 } }, world: { g: { as: 1 }, u: { KOR: 1 } }, dong: { u: { x: 1 } } }, tot: { korea: { g: 17, u: 230 }, world: { g: 6, u: 190 } }, ach: { first: 500, xp500: 2000, team1: 3000 } },
     rec: { find: { stars: 3, plays: 5, at: 4000 }, quiz: { stars: 3, plays: 1, at: 1000 }, spot: { stars: 1, plays: 1, at: 100 } }, dex: ['a', 'b', 'c'], courseDone: { 'c1.1': 1, 'c2.1': 1 }, last: { g: 'find' },
     'best.korea.1': { score: 80, of: 10, t: 40000 }, 'fill.korea.1': { found: 12, total: 17, t: 99000 }, 'daily.2026-12-16': { score: 90 }, 'daily.best': { score: 70, of: 100, t: 1 }, 'spot.korea.1': { score: 5, of: 10, t: 1 } };
   R.rules = same(m, want) || J(m);
   // 이 기기 것을 앞세우는 칸(last·prog.tot·모르는 키)과 dex 의 차례만 빼면 어느 쪽을 먼저 해도 같음
   const sym = (x) => { const y = JSON.parse(J(x)); delete y.last; delete y.prog.tot; y.dex.sort(); return y; };
   R.idem = same(M(a, a), a) && same(M(b, b), b);
   R.comm = same(sym(M(a, b)), sym(M(b, a)));
   R.again = same(M(m, b), m) && same(M(m, a), m) && same(M(M(m, b), b), m);
   const c = { prog: { xp: 1200, ach: { map: 9 } }, rec: { quiz: { stars: 1, plays: 7, at: 9000 } } };
   R.assoc = same(sym(M(M(a, b), c)), sym(M(a, M(b, c))));
   // 서버 묶음은 믿을 수 없는 값: 꼴이 이상해도 멈추지 않고, 이 기기의 경험치는 그대로
   const junk = [null, 5, 'x', [], { prog: 'x' }, { prog: { xp: '9999', days: 5, found: 3, ach: [1], today: 7, tried: null, tot: 1 } }, { rec: [1], dex: 'x', courseDone: 3, 'best.korea.1': { score: 'x' }, last: null }, { prog: { found: { korea: 'x', world: { g: [1] } } } }];
   R.junk = junk.map((j) => { try { const r1 = M(a, j), r2 = M(j, a); return r1.prog.xp === 900 && r2 && typeof r2 === 'object' ? 'ok' : J(r1).slice(0, 80); } catch (e) { return 'throw ' + e.message; } });
   // 올린 것이 서버에 닿았는데 답만 못 받은 경우: 서버 = 이 기기 것. 다시 합쳐도 그대로(더해지지 않음)
   R.noInflate = M(a, JSON.parse(J(a))).prog.xp === 900 && M(a, JSON.parse(J(a))).prog.plays === 12;
   return R;
 });
 console.log('기록 합치기:', JSON.stringify(mg));
 ok(mg.rules === true, '합치기 규칙(키마다 큰 쪽·합집합·이른 때·최고 기록)'); ok(mg.idem, '합치기: 같은 것끼리 합치면 그대로'); ok(mg.comm, '합치기: 어느 쪽을 먼저 해도 같음(이 기기 우선 칸 빼고)');
 ok(mg.again, '합치기: 여러 번 합쳐도 그대로'); ok(mg.assoc, '합치기: 묶는 차례가 달라도 같음'); ok(mg.junk.every((x) => x === 'ok'), '합치기: 꼴이 이상한 서버 묶음에도 멈추지 않음'); ok(mg.noInflate, '합치기: 서버에 닿은 것을 또 합쳐도 숫자가 부풀지 않음');
 // ── 기기 두 대(같은 서버): 앞 기기에 남은 옛 사본이 서버의 새 기록을 지우지 않는지 ──
 //   서버 흉내는 브라우저마다 따로라, 두 창의 mmk.mock.*(서버 자료)만 차례마다 옮겨 '같은 서버'를 흉내 내요(기기 쪽 자료는 옮기지 않음)
 { const VP = W < 500 ? { width: 390, height: 844 } : { width: 1280, height: 800 };
   const c1 = await b.newContext({ viewport: VP }), c2 = await b.newContext({ viewport: VP }), d1 = await c1.newPage(), d2 = await c2.newPage();
   for (const [d, n] of [[d1, '기기1'], [d2, '기기2']]) { await require('./_page')(d); d.on('pageerror', (e) => errs.push(n + ': ' + e.message)); d.on('console', (m) => m.type() === 'error' && errs.push(n + ': ' + m.text())); d.on('dialog', (x) => x.accept()); }
   const BLANK = `http://localhost:${PORT}/css/social.css`;
   const getSrv = (d) => d.evaluate(() => Object.fromEntries(Object.keys(localStorage).filter((k) => k.startsWith('mmk.mock.')).map((k) => [k, localStorage.getItem(k)])));
   const putSrv = (d, o) => d.evaluate((o) => { Object.keys(localStorage).filter((k) => k.startsWith('mmk.mock.')).forEach((k) => localStorage.removeItem(k)); Object.entries(o).forEach(([k, v]) => localStorage.setItem(k, v)); }, o);
   const openApp = async (d) => { await d.goto(URL); await d.waitForFunction(() => window.ACCOUNT && window.ME && document.body.dataset.screen, null, { timeout: 30000 }); await d.waitForTimeout(700); };
   const move = async (from, to) => { const o = await getSrv(from); await from.goto(BLANK); await to.goto(BLANK); await putSrv(to, o); }; // from 기기를 덮고 서버 자료를 to 기기로
   const srv = (d, uid) => d.evaluate((uid) => { const x = JSON.parse(localStorage.getItem('mmk.mock.data.' + uid) || 'null'); return x && { xp: x.prog && x.prog.xp, plays: x.prog && x.prog.plays, ach: Object.keys((x.prog && x.prog.ach) || {}).sort(), stars: x.rec && x.rec.find && x.rec.find.stars, rev: +localStorage.getItem('mmk.mock.rev.' + uid) }; }, uid);
   const play = (d, xp, plays, ach, stars) => d.evaluate(async ([xp, plays, ach, stars]) => { const s = PROG.load(); s.xp = xp; s.plays = plays; s.ach = Object.assign(s.ach || {}, { [ach]: Date.now() }); store.set('prog', s); const R = store.get('rec', {}); R.find = { stars: Math.max(stars, (R.find || {}).stars || 0), plays: plays, at: Date.now() }; store.set('rec', R); await ACCOUNT.flush(); }, [xp, plays, ach, stars]);
   const login = (d, K) => d.evaluate(([c, pin]) => ACCOUNT.login(c, 1, pin), [K.code, K.pin]);
   await openApp(d1);
   const K = await d1.evaluate(async () => { const r = await ACCOUNT.backend.createClass({ school: null, grade: '5', name: '9', size: 2 }); return { code: r.cls.code, pin: r.pins[1], uid: r.cls.code + '-1' }; });
   await login(d1, K); await play(d1, 100, 1, 'd1a', 1);
   // ① 기기1을 나가지 않고 덮어 둠 → 기기2에서 더 많이 하고 나감 → 기기1을 다시 열면 저절로 나가면서 옛 사본을 올림
   await move(d1, d2); await openApp(d2); await login(d2, K); await play(d2, 900, 9, 'd2a', 3); await d2.evaluate(() => ACCOUNT.logout());
   const s1a = await srv(d2, K.uid);
   await move(d2, d1); await d1.evaluate(() => localStorage.setItem('mmk.seen', String(Date.now() - 30 * 60000))); await openApp(d1); await d1.waitForTimeout(3000);
   const s1 = await srv(d1, K.uid), me1 = await d1.evaluate(() => ACCOUNT.me);
   console.log('두 기기 ① 저절로 나가기:', JSON.stringify({ before: s1a, after: s1, me: me1 }));
   ok(!me1 && s1 && s1.xp === 900 && s1.plays === 9 && s1.stars === 3 && s1.ach.includes('d1a') && s1.ach.includes('d2a'), '두 기기 ①: 앞 기기가 저절로 나가며 올려도 서버의 새 기록이 옛것으로 돌아가지 않음(도전과제는 합쳐짐)');
   // ② 기기1에서 나갈 때 인터넷이 끊겨 못 올림(못 올린 표시가 남음) → 기기2에서 더 함 → 기기1에 다시 로그인
   await login(d1, K); await d1.evaluate(async () => { const B = ACCOUNT.backend, real = B.push; const s = PROG.load(); s.xp += 30; s.ach.d1b = Date.now(); store.set('prog', s); B.push = async () => { throw window.MMK_ERR.fail('net', 'x'); }; await ACCOUNT.logout(); B.push = real; });
   const dirty2 = await d1.evaluate((u) => localStorage.getItem('mmk.dirty.' + u), K.uid);
   await move(d1, d2); await openApp(d2); await login(d2, K); await play(d2, 1500, 14, 'd2b', 3); await d2.evaluate(() => ACCOUNT.logout());
   await move(d2, d1); await openApp(d1); await login(d1, K); await d1.waitForTimeout(800);
   const s2 = await srv(d1, K.uid), dev2 = await d1.evaluate((u) => ({ xp: PROG.load().xp, dirty: localStorage.getItem('mmk.dirty.' + u) }), K.uid);
   console.log('두 기기 ② 못 올린 채 다시 로그인:', JSON.stringify({ dirty2, server: s2, device: dev2 }));
   ok(dirty2 === '1' && s2.xp === 1500 && s2.plays === 14 && ['d1a', 'd1b', 'd2a', 'd2b'].every((x) => s2.ach.includes(x)) && dev2.xp === 1500 && !dev2.dirty, '두 기기 ②: 못 올린 사본으로 다시 들어와도 서버의 새 기록을 지우지 않고 합쳐 올림');
   // ③ 기기1이 올린 것이 서버에 닿았는데 답을 못 받음 → 기기2가 그 뒤에 더 올림 → 기기1이 다시 올림
   const lost = await d1.evaluate(async () => { const B = ACCOUNT.backend, real = B.push; B.push = async (...x) => { await real.apply(B, x); throw window.MMK_ERR.fail('net', 'x'); }; const s = PROG.load(); s.xp = 1600; s.plays = 15; s.ach.d1c = Date.now(); store.set('prog', s); const r = await ACCOUNT.flush(); B.push = real; return r; });
   const s3a = await srv(d1, K.uid);
   await move(d1, d2); await openApp(d2); await login(d2, K); await play(d2, 1700, 16, 'd2c', 3); await d2.evaluate(() => ACCOUNT.logout());
   await move(d2, d1); await openApp(d1); await d1.evaluate(() => { const s = PROG.load(); s.ach.d1d = Date.now(); store.set('prog', s); return ACCOUNT.flush(); });
   const s3 = await srv(d1, K.uid), dev3 = await d1.evaluate((u) => ({ xp: PROG.load().xp, plays: PROG.load().plays, dirty: localStorage.getItem('mmk.dirty.' + u), me: !!ACCOUNT.me }), K.uid);
   console.log('두 기기 ③ 닿았는데 답을 못 받음:', JSON.stringify({ lost, reached: s3a, server: s3, device: dev3 }));
   ok(lost === false && s3a.xp === 1600 && dev3.me && s3.xp === 1700 && s3.plays === 16 && dev3.xp === 1700 && dev3.plays === 16 && ['d1c', 'd1d', 'd2c'].every((x) => s3.ach.includes(x)) && !dev3.dirty, '두 기기 ③: 답을 못 받은 뒤 다시 올려도 부풀지 않고 서버 기록이 옛것으로 돌아가지 않음');
   await c1.close(); await c2.close(); }
 // ── 서버가 아직 옛것일 때(화면 파일만 먼저 올라감): 받기 답이 새 꼴이 아니면 로그인을 'old' 로 멈추고 이 기기의 사본·base·dirty·세션을 그대로 둠 ──
 //   (예전에는 옛 서버의 답(묶음 그대로·null)을 '빈 묶음·판 번호 0'으로 읽어 이 기기 사본을 비우고, SQL 이 올라온 뒤 서버 기록까지 덮었어요)
 // ── 같은 브라우저의 두 탭: 세션·사본·base 를 함께 쓰므로, 옛 세션을 쥔 탭이 지우거나 올리지 않고 저장소의 세션을 따라가는지 ──
 //   ① 같은 학생: A 나감 → A 다시 들어옴(새 토큰) → 오래 안 본 B 가 다시 보임 → A 가 한 판 → 서버 기록이 줄지 않음
 //   ② 다른 학생: A 에서 X 나감 → Y 들어옴 → X 로 남아 있던 B 가 한 판을 끝냄·다시 보임 → Y 의 기록이 줄지 않고 X 의 기록이 Y 에 섞이지 않음, X 도 그대로
 //   ③ 모두 오래 안 씀 → B 의 저절로 나가기는 함께 쓰는 세션을 끝내도 서버 기록은 그대로
 //   storage 사건이 오는 경우와 막은 경우(사건 없이도 다음 읽기·쓰기에서 따라가야 함) 두 번. 시험용 서버 흉내도 진짜 서버처럼 한 탭에서 나가면 그 토큰은 끝나요
 { const VP = W < 500 ? { width: 390, height: 844 } : { width: 1280, height: 800 }, IDLE = 0.1; // 저절로 나가기 6초(두 탭 모두)
   for (const block of [false, true]) {
     const tag = block ? '두 탭(사건 막음)' : '두 탭', ctx = await b.newContext({ viewport: VP });
     if (block) await ctx.addInitScript(() => addEventListener('storage', (e) => e.stopImmediatePropagation(), true));
     const open = async (n) => { const d = await ctx.newPage(); await require('./_page')(d); d.on('pageerror', (e) => errs.push(tag + ' ' + n + ': ' + e.message)); d.on('console', (m) => m.type() === 'error' && errs.push(tag + ' ' + n + ': ' + m.text())); d.on('dialog', (x) => x.accept());
       await d.goto(URL); await d.waitForFunction(() => window.ACCOUNT && window.ME && document.body.dataset.screen, null, { timeout: 30000 }); await d.waitForTimeout(700); await d.evaluate((m) => (MMK_CONFIG.idleLogoutMin = m), IDLE); return d; };
     const A = await open('A');
     const K = await A.evaluate(async () => { const r = await ACCOUNT.backend.createClass({ school: null, grade: '5', name: '7', size: 2 }); return { code: r.cls.code, pins: r.pins }; });
     const X = K.code + '-1', Y = K.code + '-2';
     const login = (d, n) => d.evaluate(([c, n, pin]) => ACCOUNT.login(c, n, pin), [K.code, n, K.pins[n]]);
     const seed = (d, xp, mark) => d.evaluate(async ([xp, mark]) => { const s = PROG.load(); s.xp = xp; s.plays = 9; s.ach = Object.assign(s.ach || {}, { [mark]: Date.now() }); store.set('prog', s); store.set('dex', [...new Set([...store.get('dex', []), mark])]); const R = store.get('rec', {}); R[mark] = { stars: 3, plays: 1, at: Date.now() }; store.set('rec', R); return ACCOUNT.flush(); }, [xp, mark]);
     const srv = (uid) => A.evaluate((u) => { const x = JSON.parse(localStorage.getItem('mmk.mock.data.' + u) || 'null') || {}; const p = x.prog || {}; return { xp: p.xp, marks: [...Object.keys(p.ach || {}), ...(Array.isArray(x.dex) ? x.dex : []).map((d) => 'dex:' + d), ...Object.keys(x.rec || {}).map((r) => 'rec:' + r)].sort() }; }, uid);
     const has = (s, m, not) => m.every((k) => ['', 'dex:', 'rec:'].every((p) => s.marks.includes(p + k))) && (not || []).every((k) => !s.marks.some((x) => x.includes(k)));
     const meOf = (d) => d.evaluate(() => { const a = ACCOUNT.me; return a && { uid: a.uid, same: localStorage.getItem('mmk.acct') === JSON.stringify(a) }; });
     const show = (d) => d.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
     if (!block) {
       // 서버가 아직 옛것: 받기 답이 새 꼴이 아니면 'old'. 이 기기의 사본·base·dirty·세션은 그대로이고, 막 받은 서버 세션도 끊음
       const old = await A.evaluate(async ([code, pin, uid]) => {
         const B = ACCOUNT.backend, real = B.pull, out = [];
         localStorage.setItem('mmk.u.' + uid + '.prog', JSON.stringify({ xp: 4321 })); localStorage.setItem('mmk.dirty.' + uid, '1'); localStorage.setItem('mmk.base.' + uid, '3');
         const snap = () => JSON.stringify(Object.keys(localStorage).filter((k) => /^mmk\.(u\.|dirty\.|base\.|q\.|gen\.|acct$|seen$)/.test(k)).sort().map((k) => [k, localStorage.getItem(k)])), before = snap();
         const live = () => Object.values(JSON.parse(localStorage.getItem('mmk.mock.sess') || '{}')).filter((s) => s[0] === uid).length;
         for (const fake of [{ prog: { xp: 5000 } }, null, { bundle: { prog: {} }, rev: 1, more: 1 }, { bundle: [], rev: 1 }, { bundle: null, rev: -1 }, { bundle: {}, rev: '2' }]) {
           B.pull = async () => fake; let e = null; try { await ACCOUNT.login(code, 1, pin); } catch (x) { e = x; }
           out.push([e && e.code, snap() === before, !!ACCOUNT.me, !!B._me, live()].join(' '));
         }
         B.pull = real;
         let msg = ''; B.pull = async () => null; try { await ACCOUNT.login(code, 1, pin); } catch (x) { msg = x.message; } B.pull = real;
         ['prog'].forEach((k) => localStorage.removeItem('mmk.u.' + uid + '.' + k)); localStorage.removeItem('mmk.dirty.' + uid); localStorage.removeItem('mmk.base.' + uid);
         // 실제 서버 백엔드(js/backend-supabase.js)의 대답 읽기: 서버 없이 fetch 만 흉내
         const SB = window.SupabaseBackend({ url: 'http://127.0.0.1:9', anonKey: 'sb_publishable_test' }), rf = window.fetch; let reply = null;
         window.fetch = async () => new Response(JSON.stringify(reply), { status: 200, headers: { 'content-type': 'application/json' } });
         const t = async (f) => { try { return await f(); } catch (x) { return x.code; } }, sb = [];
         reply = { ok: { code: 'AAAAAA', num: 1, uid: 'AAAAAA-1', token: 'a'.repeat(64), gen: 0 } }; await SB.studentLogin('AAAAAA', 1, '1357');
         for (const r of [{ prog: { xp: 1 } }, null, { bundle: { a: 1 }, rev: 2 }, { bundle: null, rev: 0 }, { bundle: 5, rev: 1 }, { bundle: {}, rev: 1.5 }]) { reply = { ok: r }; sb.push(await t(() => SB.pull('AAAAAA-1'))); }
         for (const r of [null, {}, { rev: 0 }, { rev: 3 }]) { reply = { ok: r }; sb.push(await t(() => SB.push('AAAAAA-1', {}, 2))); }
         window.fetch = rf;
         return { out, msg, sb };
       }, [K.code, K.pins[1], X]);
       console.log('옛 서버의 받기 답:', JSON.stringify(old));
       ok(old.out.every((x) => x === 'old true false false 0'), '받기 답이 새 꼴이 아니면 로그인이 old 로 멈추고 이 기기 사본·base·dirty·세션이 그대로, 서버 세션도 끊음');
       ok(/서버를 새로 맞추는 중/.test(old.msg), 'old 안내 문장');
       ok(JSON.stringify(old.sb) === JSON.stringify(['old', 'old', { bundle: { a: 1 }, rev: 2 }, { bundle: null, rev: 0 }, 'old', 'old', 'old', 'old', 'old', { rev: 3 }]), '실제 서버 백엔드: 옛 꼴 받기 답·판 번호 없는 올리기 답은 old');
       // bundle·rev 는 내 기록 키가 아님(옛 화면이 받기 답을 그대로 써 둔 것): 모을 때 빠지고 기기에서 지워지고, 합칠 때도 빠짐
       const r3 = await A.evaluate((u) => { localStorage.setItem('mmk.u.' + u + '.bundle', JSON.stringify({ prog: { xp: 1 } })); localStorage.setItem('mmk.u.' + u + '.rev', '4'); localStorage.setItem('mmk.u.' + u + '.dex', '["q"]');
         const bd = ACCOUNT.bundle(u), left = ['bundle', 'rev'].filter((k) => localStorage.getItem('mmk.u.' + u + '.' + k) != null); localStorage.removeItem('mmk.u.' + u + '.dex');
         return { keys: Object.keys(bd), left, merged: Object.keys(ACCOUNT.merge({ prog: { xp: 2 }, bundle: { x: 1 }, rev: 1 }, { bundle: { y: 1 }, rev: 2, dex: ['a'] })).sort() }; }, X);
       console.log('bundle·rev 키:', JSON.stringify(r3)); ok(JSON.stringify(r3) === JSON.stringify({ keys: ['dex'], left: [], merged: ['dex', 'prog'] }), 'bundle·rev 키는 모을 때·합칠 때 빠지고 기기에서 지워짐');
     }
     // 준비: Y 의 서버 기록, X 의 서버 기록(둘 다 A 에서). A 는 계속 쓰고 있음(0.4초마다 누름)
     await login(A, 2); await seed(A, 700, 'ymark'); await A.evaluate(() => ACCOUNT.logout());
     await login(A, 1); await seed(A, 900, 'xmark');
     await A.evaluate(() => { window.__tick = setInterval(() => dispatchEvent(new Event('pointerdown')), 400); });
     const Bp = await open('B'); const b0 = await meOf(Bp);
     // ① 같은 학생
     await A.evaluate(() => ACCOUNT.logout()); await login(A, 1);
     await A.waitForTimeout(IDLE * 60000 + 1500); await show(Bp); await Bp.waitForTimeout(1500); // B 는 그동안 안 씀(오래 안 본 탭)
     const b1 = await meOf(Bp), a1 = await meOf(A);
     await seed(A, 930, 'xmark2'); const s1 = await srv(X);
     console.log(tag + ' ①:', JSON.stringify({ b0, b1, a1, x: s1 }));
     ok(b0 && b0.uid === X && b1 && b1.uid === X && b1.same && a1 && a1.uid === X, tag + ' ①: B 는 A 가 새로 들어온 세션을 따라가고, A 가 쓰는 동안 B 가 내보내지 않음');
     ok(s1.xp === 930 && has(s1, ['xmark', 'xmark2']), tag + ' ①: A 가 다시 들어와 한 판 해도 서버 기록이 줄지 않음');
     // ② 다른 학생: A 에서 X 나감 → Y 들어옴 → X 로 남아 있던 B 가 한 판을 끝냄(PROG.game 처럼 읽고 더해 씀) → 다시 보임
     await A.evaluate(() => ACCOUNT.logout()); await login(A, 2);
     const bEnd = await Bp.evaluate(async () => { const s = PROG.load(); s.xp += 40; s.plays += 1; s.ach.bgame = Date.now(); store.set('prog', s);
       ACCOUNT.submitPlay({ id: ACCOUNT.newId(), at: Date.now(), game: 'find', kind: 'pos', atlas: 'korea', lv: 1, n: 10, ok: 10, first: 10, fill: null, quit: false, retry: false, team: false, daily: false, ms: 60000, g: [], u: [] });
       const r = await ACCOUNT.flush(); await new Promise((x) => setTimeout(x, 800)); return { r, me: ACCOUNT.me && ACCOUNT.me.uid }; });
     await A.waitForTimeout(IDLE * 60000 + 1500); await show(Bp); await Bp.waitForTimeout(1500);
     const s2y = await srv(Y), s2x = await srv(X), a2 = await meOf(A), b2 = await meOf(Bp);
     const plays = await A.evaluate(([x, y]) => [x, y].map((u) => Object.keys((JSON.parse(localStorage.getItem('mmk.mock.st.' + u) || 'null') || { ids: {} }).ids).length), [X, Y]);
     console.log(tag + ' ②:', JSON.stringify({ bEnd, y: s2y, x: s2x, a2, b2, plays }));
     ok(s2y.xp >= 700 && has(s2y, ['ymark'], ['xmark']), tag + ' ②: Y 의 서버 기록이 줄지 않고 X 의 기록이 섞이지 않음');
     ok(s2x.xp === 930 && has(s2x, ['xmark', 'xmark2']), tag + ' ②: X 의 서버 기록도 그대로');
     ok(bEnd.me === Y && a2 && a2.uid === Y && b2 && b2.uid === Y && s2y.xp === 740 && plays[1] === 1, tag + ' ②: B 에서 끝난 판은 지금 들어와 있는 Y 로 가고, A 가 쓰는 동안 B 가 Y 를 내보내지 않음');
     // ③ 모두 오래 안 씀: B 가 저절로 나가면 함께 쓰는 세션이 끝나고 A 도 손님으로. 서버 기록은 그대로
     await A.evaluate(() => clearInterval(window.__tick)); await A.waitForTimeout(IDLE * 60000 + 1500); await show(Bp); await Bp.waitForTimeout(2500);
     const s3y = await srv(Y), a3 = await meOf(A), b3 = await meOf(Bp), left = await A.evaluate((y) => Object.keys(localStorage).filter((k) => k.startsWith('mmk.u.' + y + '.') || k === 'mmk.base.' + y).length, Y);
     console.log(tag + ' ③:', JSON.stringify({ y: s3y, a3, b3, left }));
     ok(!a3 && !b3 && left === 0 && s3y.xp === 740 && has(s3y, ['ymark']), tag + ' ③: 모두 오래 안 쓰면 저절로 나가고(사본·base 지움) 서버 기록은 그대로');
     await ctx.close();
   } }
 // ── 단계 올림 창: 레벨 5에 닿으면 축하 창이 뜨고(배지 그림·이름), Esc·단추로 닫히고, 닫은 뒤 결과 화면을 그대로 쓸 수 있는지 ──
 //   다른 시험은 tests/_page.js 가 이 창을 열리자마자 닫아요. 여기서만 그 손질 없이(새 쪽) 봐요
 { const c2 = await b.newContext({ viewport: W < 500 ? { width: 390, height: 844 } : { width: 1280, height: 800 }, deviceScaleFactor: 2 }); const p2 = await c2.newPage();
   p2.on('pageerror', e => errs.push('단계 창: ' + e.message)); p2.on('console', m => m.type() === 'error' && errs.push('단계 창: ' + m.text()));
   await p2.addInitScript(() => { try { if (!localStorage.getItem('mmk.prog')) localStorage.setItem('mmk.prog', JSON.stringify({ xp: 890 })); } catch (e) {} }); // 빈 쪽(about:blank)에서는 저장소를 못 씀 // 레벨 5까지 10 모자람(150+200+250+300 = 900)
   await playOne('#find?atlas=korea&lv=1&n=10', p2); await p2.waitForTimeout(800);
   const t = await p2.evaluate(() => { const d = document.querySelector('#tierBox'); if (!d || !d.open) return null; const r = d.getBoundingClientRect(), i = d.querySelector('img');
     return { text: d.textContent.replace(/\s+/g, ' ').trim(), img: !!i && i.complete && i.naturalWidth > 0, inView: r.left >= 0 && r.top >= 0 && r.right <= innerWidth + 0.5 && r.bottom <= innerHeight + 0.5, focusIn: d.contains(document.activeElement), lv: PROG.levelOf(PROG.load().xp).lv }; });
   console.log('단계 올림 창:', JSON.stringify(t));
   ok(!!t, '레벨 5에 닿았는데 단계 올림 창이 안 뜸');
   if (t) {
     ok(t.lv >= 5 && /고장 탐험가/.test(t.text) && /레벨 5가 되었어요/.test(t.text) && /시도 탐험가/.test(t.text), '단계 올림 창의 글(새 단계 이름·레벨·다음 단계)');
     ok(t.img, '단계 올림 창의 배지 그림'); ok(t.inView, '단계 올림 창이 화면 안에 들어옴'); ok(t.focusIn, '단계 올림 창이 뜨면 초점이 창 안으로');
     await p2.screenshot({ path: `${OUT}/tier_${W}.png` });
     await p2.keyboard.press('Escape'); await p2.waitForTimeout(250);
     ok(await p2.evaluate(() => !document.querySelector('#tierBox').open), 'Esc 로 단계 올림 창이 닫힘');
     ok(await p2.isVisible('#rScore') && await p2.evaluate(() => { const b = document.querySelector('#againBtn, #result .go'); if (!b) return false; b.scrollIntoView({ block: 'center' }); /* 휴대폰에서는 결과 판을 밀어야 단추가 보임 */ const r = b.getBoundingClientRect(), e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!e && (e === b || b.contains(e)); }), '창을 닫은 뒤 결과 화면의 단추가 가려지지 않음');
     await p2.evaluate(() => PROG.showTier(7)); await p2.waitForTimeout(250);
     ok(await p2.evaluate(() => /지도 마스터/.test(document.querySelector('#tierBox').textContent) && /가장 높은 단계/.test(document.querySelector('#tierBox').textContent)), '가장 높은 단계(지도 마스터) 창의 글');
     await p2.screenshot({ path: `${OUT}/tier_top_${W}.png` });
     await p2.click('#tierBox [data-close]'); await p2.waitForTimeout(250);
     ok(await p2.evaluate(() => !document.querySelector('#tierBox').open), '‘좋아요’ 단추로 단계 올림 창이 닫힘');
   }
   // ── 창 자리: 내 기록·로그인·순위표 창이 휴대폰에서는 화면 너비를 꽉 채우고, 넓은 화면에서는 가운데에 ──
   //   (순위표 창만 따로 정한 너비가 휴대폰 규칙을 덮어 358px로 왼쪽에 쏠린 적이 있어요. 창마다 너비를 따로 주면 휴대폰 규칙도 같이 줘야 해요)
   await p2.goto(URL); await p2.waitForTimeout(1500);
   for (const [id, open] of [['meBox', () => ME.openMe()], ['acctBox', () => ME.openLogin()], ['boardBox', () => BOARD.open()]]) {
     await p2.evaluate(open); await p2.waitForTimeout(500);
     const g = await p2.evaluate((i) => { const d = document.querySelector('#' + i), r = d.getBoundingClientRect(); return { open: d.open, l: Math.round(r.left), r: Math.round(innerWidth - r.right), w: Math.round(r.width), vw: innerWidth }; }, id);
     console.log('창 자리 #' + id + ':', JSON.stringify(g));
     ok(g.open && (W < 500 ? g.l === 0 && g.r === 0 && g.w === g.vw : g.l > 0 && Math.abs(g.l - g.r) <= 1), `#${id} 창이 ${W < 500 ? '화면 너비를 꽉 채움' : '가운데에 옴'}`);
     await p2.evaluate((i) => document.querySelector('#' + i).close(), id); await p2.waitForTimeout(150);
   }
   await c2.close(); }
 console.log('오류:', errs.length ? errs : '없음', bad.length ? '/ 실패: ' + bad.join(', ') : '');
 if (errs.length || bad.length) process.exitCode = 1;
 await b.close(); })();
