#!/usr/bin/env node
// 서버 연결 화면 점검(로컬): 진짜 화면에서 js/backend-supabase.js 를 거쳐 흉내 서버(server/test/shim.js) + 로컬 PostgreSQL 까지 끝에서 끝으로.
//   선생님 로그인(전자우편으로 받은 숫자) → 학교 골라 학급 만들기 → 비밀번호 카드 → 학생 로그인(틀리면 남은 횟수·잠김)
//   → 한 판 → 서버에 올라갔는지 → 순위표 → 다시 열어도 이어지는지 → 세션이 끝나면 손님으로 → 선생님 토큰 새로 받기
//   → 선생님이 학급 관리를 한동안 안 쓰면 저절로 나가는지 → 탈퇴(접속기록은 남는지) → 저절로 나가기를 끈 배포의 '로그인 유지'
// 쓰기: server/test/run.sh 가 불러요.  node server/test/ui_test.js <사진 폴더> [390|1280]
const { chromium } = require('playwright');
const PORT = process.env.MMK_PORT || 8140, SERVER = process.env.MMK_SERVER || 'http://127.0.0.1:8150', KEY = process.env.MMK_KEY || 'sb_publishable_local_test_key';
const OUT = process.argv[2] || '', W = +(process.argv[3] || 1280);
const post = async (p, body) => (await fetch(SERVER + p, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body || {}) })).json();
const one = async (s) => { const r = await post('/_test/sql', { sql: `select to_jsonb((${s}))` }); if (r.err) throw new Error(s + ' → ' + r.err.message); return JSON.parse(r.val); };
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: W < 500 ? { width: 390, height: 844 } : { width: 1280, height: 800 }, deviceScaleFactor: 2 });
  const errs = [], bad = [], ok = (c, m, info) => { if (!c) { bad.push(m); console.log('  ✗', m, info === undefined ? '' : JSON.stringify(info)); } };
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && errs.push(m.text()));
  p.on('dialog', d => (d.type() === 'prompt' ? d.accept('지우기') : d.accept()));
  const shot = (n) => (OUT ? p.screenshot({ path: `${OUT}/srv_${n}_${W}.png` }) : null);
  await p.route('**/js/config.js', (r) => r.fulfill({ contentType: 'text/javascript', body: `window.MMK_CONFIG = { backend: "supabase", supabase: { url: ${JSON.stringify(SERVER)}, anonKey: ${JSON.stringify(KEY)} }, testUntil: "2027-02-28", bgm: { on: false, vol: 0.3 }, idleLogoutMin: 20 };` }));
  const URL = `http://localhost:${PORT}/index.html`;
  let NOW = Date.parse('2026-12-16T03:00:00Z'); await post('/_test/now', { ms: NOW });
  await p.addInitScript((ms) => { const real = Date.now.bind(Date), off = ms - real(); Date.now = () => real() + off; }, NOW); // 화면 시계도 시험 날짜로(판의 '끝난 때')
  await p.goto(URL); await p.waitForTimeout(2000);
  ok(await p.evaluate(() => ACCOUNT.backend.id) === 'supabase', '서버 백엔드로 열림');

  // ── 선생님 로그인 ──
  await p.click('#meBtn'); await p.waitForTimeout(400); await p.click('#acctBtn'); await p.waitForTimeout(400); await p.click('#acctBody [data-v="teacher"]'); await p.waitForTimeout(700);
  ok(!!(await p.$('#tMail')) && !(await p.$('#clsForm')), '로그인 전에는 학급 화면 대신 전자우편 칸'); await shot('signin');
  await p.fill('#tMail', 'not-an-email'); await p.evaluate(() => document.querySelector('#tForm').requestSubmit()); await p.waitForTimeout(300);
  const mail = 'ui-test@school.test', otpAt = Date.now();
  await p.fill('#tMail', mail); await p.click('#tForm .go'); await p.waitForTimeout(700);
  ok(!!(await p.$('#tOtp')), '숫자 넣는 칸으로 넘어감'); await shot('otp');
  ok(!(await p.$('#tKeep')) && /30분 동안 쓰지 않거나/.test(await p.textContent('#acctBody')), "저절로 나가기가 켜진 배포: '로그인 유지' 칸이 없고 30분 안내가 보임");
  await p.fill('#tOtp', '000000'); await p.click('#tForm .go'); await p.waitForTimeout(600);
  ok(/맞지 않거나/.test(await p.textContent('#tMsg')), '틀린 숫자 안내', await p.textContent('#tMsg'));
  const code = (await (await fetch(SERVER + '/_test/otp?email=' + encodeURIComponent(mail))).json()).code;
  await p.fill('#tOtp', code); await p.click('#tForm .go'); await p.waitForTimeout(1200);
  const who = await p.textContent('.t-who').catch(() => ''); ok(who.includes(mail) && /확인된 선생님/.test(who), '로그인 뒤 선생님 표시', who);
  const keep = await p.evaluate(() => [!!sessionStorage.getItem('mmk.tsess'), !!localStorage.getItem('mmk.tsess')]); ok(keep[0] && !keep[1], '로그인 유지를 안 고르면 이 탭에만 둠', keep);
  // ── 학급 만들기 ──
  await p.fill('#schMount input', '서울교동'); await p.waitForTimeout(1200); await p.click('#schMount .sch-list button'); await p.waitForTimeout(300);
  await p.fill('#cGrade', '5'); await p.fill('#cName', '3, 가람'); await p.fill('#cSize', '4'); await p.click('#clsForm .go'); await p.waitForTimeout(1500); await shot('pins');
  const sheets = await p.$$eval('.pin-sheet', (a) => a.map((s) => [...s.querySelectorAll('.pin-card')].map((c) => c.textContent.match(/학급 코드 ?(\w{6}).*?번호 ?(\d+).*?비밀번호 ?(\d{4})/).slice(1))));
  ok(sheets.length === 2 && sheets.every((s) => s.length === 4), '반마다 비밀번호 카드 4장', sheets.map((s) => s.length));
  const pins = {}; sheets[0].forEach(([c, n, pin]) => { pins.code = c; pins[n] = pin; });
  const db = await one(`select jsonb_build_object('n', count(*), 'school', min(school_name), 'sido', min(school_sido)) from mmk.classes`);
  ok(db.n === 2 && db.school === '서울교동초등학교' && db.sido === '서울특별시', '서버에 학급 2개(학교 이름·시도는 서버 표에서)', db);
  ok(await one(`select bool_and(pin_hash like '$2a$%') from mmk.students`), '서버에는 비밀번호가 해시로만');
  // ── 학생 로그인 ──
  await p.click('#acctBody [data-v="student"]'); await p.waitForTimeout(300);
  const tryPin = async (num, pin) => { await p.fill('#lCode', pins.code.toLowerCase()); await p.fill('#lNum', String(num)); await p.fill('#lPin', pin); await p.click('#lGo'); await p.waitForTimeout(700); return (await p.textContent('#lMsg').catch(() => '')).trim(); };
  const wrong = (pin) => (pin === '0000' ? '0001' : '0000'), msgs = []; for (let i = 0; i < 5; i++) msgs.push(await tryPin(2, wrong(pins[2])));
  ok(/맞지 않는/.test(msgs[0]) && /1번 더 틀리면/.test(msgs[3]) && /잠깐 잠겼어요. 5분/.test(msgs[4]), '틀리면 남은 횟수 → 5번째에 5분 잠김', [msgs[0], msgs[3], msgs[4]]);
  ok(/잠깐 잠겼어요/.test(await tryPin(2, pins[2])), '잠긴 동안에는 맞는 비밀번호도 안 됨'); await shot('locked');
  await tryPin(1, pins[1]); await p.waitForTimeout(800);
  const me = await p.evaluate(() => ACCOUNT.me); ok(me && me.num === 1 && me.className === '5학년 3반' && me.school.name === '서울교동초등학교' && /^[0-9a-f]{64}$/.test(me.token), '1번으로 들어옴(학급·학교·토큰)', me && { ...me, token: '…' });
  // ── 한 판 → 서버 ──
  await p.goto('about:blank'); await p.goto(URL + '#find?atlas=korea&lv=1'); await p.waitForTimeout(2200); await p.click('#goBtn'); await p.waitForTimeout(600);
  for (let i = 0; i < 40; i++) {
    const st = await p.evaluate(() => { if (!G.on) return 'end'; if (busy) return 'busy'; const q = cur(); const gi = q.groups.findIndex((g, i) => !found.has(i)); return [q.groups[gi][0]]; });
    if (st === 'end') break; if (st === 'busy') { await p.waitForTimeout(300); continue; }
    const pt = await p.evaluate(([c]) => { const e = unitBy[c].el, r = e.getBoundingClientRect(); for (let i = 0; i < 400; i++) { const x = r.left + Math.random() * r.width, y = r.top + Math.random() * r.height; if (document.elementFromPoint(x, y) === e) return [x, y]; } return null; }, st);
    if (pt) await p.mouse.click(pt[0], pt[1]); else await p.click('#skipBtn'); await p.waitForTimeout(900);
  }
  await p.waitForTimeout(2500); await shot('result');
  const xpShown = +((await p.textContent('#rXp')).match(/\+(\d+) 경험치/) || [])[1];
  const sv = await one(`select jsonb_build_object('plays', (select count(*) from mmk.plays), 'xp', (select coalesce(sum(xp), 0) from mmk.plays), 'day', (select max(day)::text from mmk.days), 'found', (select cardinality(kg) from mmk.students where code = '${pins.code}' and num = 1), 'bundle', (select bundle->'prog'->>'xp' from mmk.students where code = '${pins.code}' and num = 1))`);
  console.log('화면 경험치', xpShown, '· 서버', JSON.stringify(sv));
  ok(sv.plays === 1 && sv.xp > 0 && sv.day === '2026-12-16' && sv.found > 0, '끝낸 판이 서버에 올라감', sv);
  ok(+sv.bundle >= xpShown, '내 기록 묶음도 서버에 올라감', sv.bundle);
  // ── 순위표 ──
  await p.click('#homeBtn'); await p.waitForTimeout(700); await p.click('#boardBtn'); await p.waitForTimeout(1200); await shot('board');
  const bt = await p.textContent('#boardBox'); ok(/5학년 3반/.test(bt) && bt.includes(String(sv.xp)), '순위표 우리 반에 서버가 셈한 경험치', bt.replace(/\s+/g, ' ').slice(0, 160));
  ok(!(await p.$('#bdDemo')) && !/예시/.test(bt), '실제 서버에는 예시 자료 단추가 없음');
  await p.evaluate(() => document.querySelectorAll('dialog[open]').forEach((d) => d.close()));
  // ── 다시 열어도 이어짐, 선생님 세션도(같은 탭) ──
  await p.goto('about:blank'); await p.goto(URL); await p.waitForTimeout(1800);
  ok(await p.evaluate(() => ACCOUNT.me && ACCOUNT.me.num) === 1, '다시 열어도 학생 로그인이 이어짐');
  await post('/_test/expire'); // 선생님 토큰(1시간짜리)이 끝난 것처럼
  const cl = await p.evaluate(async () => { try { return (await ACCOUNT.backend.classes()).map((c) => c.label).sort(); } catch (e) { return e.code; } });
  ok(JSON.stringify(cl) === JSON.stringify(['5학년 3반', '5학년 가람반']), '선생님 토큰이 끝나도 새로 받아 이어짐', cl);
  const ro = await p.evaluate(async (c) => (await ACCOUNT.backend.roster(c)).map((r) => [r.num, r.locked, !!r.prog, r.last]), pins.code);
  ok(ro[0][2] && ro[0][3] === '2026-12-16' && ro[1][1] === true && !ro[2][2], '학급 기록: 1번 기록 있음·2번 잠김', ro);
  // 학생이 꾸민 기록이 선생님 화면을 건드리지 못함
  await p.evaluate(async () => { const a = ACCOUNT.me, B = ACCOUNT.backend, { rev, bundle } = await B.pull(a.uid); await B.push(a.uid, { prog: { xp: bundle.prog.xp, lv: '<img src=x onerror="window.__xss=1">', title: '<img src=x onerror="window.__xss=1">', plays: '<img src=x onerror="window.__xss=1">', ach: '<b>' } }, rev); });
  await p.evaluate(() => ME.openLogin('teacher')); await p.waitForTimeout(1000);
  await p.click(`.cls[data-c="${pins.code}"] [data-act="roster"]`); await p.waitForTimeout(1000);
  const xss = await p.evaluate(() => ({ imgs: document.querySelectorAll('#clsView img').length, flag: window.__xss || 0, row: (document.querySelector('#clsView tbody tr') || {}).textContent }));
  ok(xss.imgs === 0 && !xss.flag && /^1Lv \d/.test(xss.row || ''), '학생이 꾸민 기록이 선생님 화면에 태그로 들어가지 않음', xss); await shot('roster');
  // ── 한 번호의 기록 지우기: 서버에서 사라지고, 기기에 남은 옛 사본으로 되살아나지 않음 ──
  const cntSql = `select jsonb_build_array((select count(*) from mmk.plays where code = '${pins.code}' and num = 1), (select count(*) from mmk.days where code = '${pins.code}' and num = 1), (select count(*) from mmk.sessions where code = '${pins.code}' and num = 1), (select bundle is null from mmk.students where code = '${pins.code}' and num = 1), (select gen from mmk.students where code = '${pins.code}' and num = 1))`;
  const w0 = await one(cntSql);
  await p.click('#clsView [data-wipe="1"]'); await p.waitForTimeout(2500);
  const wiped = await p.evaluate(() => ({ me: ACCOUNT.me, note: (document.querySelector('#pinNew') || {}).textContent || '', row: (document.querySelector('#clsView tbody tr') || {}).textContent }));
  const newPin = (wiped.note.match(/새 비밀번호는 (\d{4})/) || [])[1], w1 = await one(cntSql);
  ok(w0[0] > 0 && w0[2] > 0 && w0[4] === 0 && !wiped.me && !!newPin && JSON.stringify(w1) === '[0,0,0,true,1]' && /아직 안 들어옴/.test(wiped.row || ''), '기록 지우기: 서버에서 판·모음·세션·묶음이 사라지고, 이 기기에서도 나가짐', { w0, w1, wiped }); await shot('wiped');
  // 다른 기기에 옛 사본·못 올린 판이 남아 있던 것처럼 꾸민 뒤 새 비밀번호로 들어옴 → 버려져야 함
  const back = await p.evaluate(async ([code, pin]) => {
    const uid = code + '-1';
    localStorage.setItem('mmk.u.' + uid + '.prog', JSON.stringify({ xp: 777, plays: 9 })); localStorage.setItem('mmk.dirty.' + uid, '1');
    localStorage.setItem('mmk.q.' + uid, JSON.stringify([{ id: 'stale-play-0000000001', at: Date.now(), game: 'find', kind: 'pos', atlas: 'korea', lv: 1, n: 10, ok: 10, first: 10, fill: null, quit: false, retry: false, team: false, daily: false, ms: 60000, g: [], u: [] }]));
    const r = await ACCOUNT.login(code, 1, pin); await ACCOUNT.flush(); await new Promise((res) => setTimeout(res, 800));
    return { empty: r.empty, me: ACCOUNT.me && ACCOUNT.me.gen, xp: (store.get('prog', {}) || {}).xp || 0, q: localStorage.getItem('mmk.q.' + uid), genKey: localStorage.getItem('mmk.gen.' + uid) };
  }, [pins.code, newPin]);
  const w2 = await one(`select jsonb_build_array((select count(*) from mmk.plays where code = '${pins.code}' and num = 1), (select coalesce((bundle->'prog'->>'xp')::int, 0) from mmk.students where code = '${pins.code}' and num = 1))`);
  ok(back.empty === true && back.me === 1 && back.xp === 0 && !back.q && back.genKey === '1' && JSON.stringify(w2) === '[0,0]', '지운 기록은 기기에 남은 옛 사본·못 올린 판으로 되살아나지 않음', { back, w2 });
  await p.evaluate(() => document.querySelectorAll('dialog[open]').forEach((d) => d.close()));
  // ── 세션이 끝나면(12시간) 손님으로 ──
  NOW += 12 * 3600e3 + 5000; await post('/_test/now', { ms: NOW });
  const ex = await p.evaluate(async () => { store.set('prog', Object.assign(PROG.load(), { xp: 1 })); await new Promise((r) => setTimeout(r, 2600)); return { me: ACCOUNT.me, acct: localStorage.getItem('mmk.acct') }; });
  ok(!ex.me && !ex.acct, '세션이 끝나면 저절로 손님으로', ex);
  // ── 선생님: 학급 관리를 한동안(기본 30분) 쓰지 않으면 저절로 나감 ──
  await p.evaluate(() => ME.openLogin('teacher')); await p.waitForTimeout(1000);
  const oldTok = await p.evaluate(() => JSON.parse(sessionStorage.getItem('mmk.tsess')).a);
  const rest = (min) => p.evaluate((m) => { sessionStorage.setItem('mmk.tseen', String(Date.now() - m * 60000)); document.dispatchEvent(new Event('visibilitychange')); }, min);
  const callT = (tok) => fetch(SERVER + '/rest/v1/rpc/mmk_classes', { method: 'POST', headers: { apikey: KEY, authorization: 'Bearer ' + tok, 'content-type': 'application/json' }, body: '{}' }).then((r) => r.status);
  await rest(29); await p.waitForTimeout(500);
  ok(!!(await p.$('#tOut')) && await p.evaluate(() => !!sessionStorage.getItem('mmk.tsess')) && (await callT(oldTok)) === 200, '29분 쉰 뒤에는 그대로 들어와 있음');
  await p.click('.t-who'); await p.waitForTimeout(200);
  ok(await p.evaluate(() => Date.now() - +sessionStorage.getItem('mmk.tseen') < 5000), "학급 관리 창을 만지면 '쓴 때'가 새로 적힘");
  await rest(29); await p.goto('about:blank'); await p.goto(URL + '#find?atlas=korea&lv=1'); await p.waitForTimeout(2200); await p.click('#goBtn'); await p.waitForTimeout(500);
  await p.mouse.click(300, 300); await p.keyboard.press('Tab'); await p.waitForTimeout(300);
  ok(await p.evaluate(() => Date.now() - +sessionStorage.getItem('mmk.tseen') > 28 * 60000), "게임을 하는 것은 선생님이 '쓴 때'로 치지 않음");
  await p.evaluate(() => finish(true)); await p.waitForTimeout(600); await p.evaluate(() => goHome()); await p.waitForTimeout(600);
  await p.evaluate(() => ME.openLogin('teacher')); await p.waitForTimeout(1000);
  ok(!!(await p.$('#tOut')), '아직 30분이 안 됐으면 학급 관리가 열림');
  await p.click(`.cls[data-c="${pins.code}"] [data-act="roster"]`); await p.waitForTimeout(900);
  await rest(31); await p.waitForTimeout(900); await shot('idle');
  const idle = await p.evaluate(async () => ({ form: !!document.querySelector('#tMail'), note: (document.querySelector('.t-idle') || {}).textContent || '', roster: !!document.querySelector('#clsView table'), toast: (document.querySelector('.ach-toast') || {}).textContent || '',
    sess: sessionStorage.getItem('mmk.tsess') || localStorage.getItem('mmk.tsess'), seen: sessionStorage.getItem('mmk.tseen'), call: await ACCOUNT.backend.classes().then(() => 'ok', (e) => e.code), who: (await ACCOUNT.backend.teacher()).signedIn }));
  ok(idle.form && /30분 동안 쓰지 않아/.test(idle.note) && !idle.roster && /로그인이 풀렸어요/.test(idle.toast) && !idle.sess && !idle.seen && idle.call === 'auth' && idle.who === false, '31분 쉬면 저절로 나가고, 떠 있던 학급 기록이 로그인 칸으로 바뀜', idle);
  ok((await callT(oldTok)) === 401, '저절로 나갈 때 서버 쪽 세션도 끊김(옛 토큰으로 못 부름)');
  await p.waitForTimeout(Math.max(0, 61500 - (Date.now() - otpAt))); // 흉내 서버도 같은 주소로는 1분에 한 번만 숫자를 보내요
  await p.fill('#tMail', mail); await p.click('#tForm .go'); await p.waitForTimeout(700);
  ok(!(await p.$('.t-idle')), '숫자 넣는 칸에서는 저절로 나갔다는 안내를 접음');
  await p.fill('#tOtp', (await (await fetch(SERVER + '/_test/otp?email=' + encodeURIComponent(mail))).json()).code); await p.click('#tForm .go'); await p.waitForTimeout(1200);
  ok(!!(await p.$('#tOut')) && await p.evaluate(() => Date.now() - +sessionStorage.getItem('mmk.tseen') < 5000), '다시 로그인하면 학급 관리로');
  await p.evaluate(() => document.querySelectorAll('dialog[open]').forEach((d) => d.close()));
  // ── 선생님 나가기·탈퇴 ──
  await p.evaluate(() => ME.openLogin('teacher')); await p.waitForTimeout(1000);
  ok(!(await p.$('.t-idle')), '다시 들어온 뒤에는 저절로 나갔다는 안내가 없음');
  const out = await p.evaluate(() => ({ del: !!document.querySelector('#tDel'), out: !!document.querySelector('#tOut') }));
  ok(out.del && out.out, '선생님 화면에 나가기·계정 지우기', out);
  await p.click('#tDel'); await p.waitForTimeout(1500);
  const gone = await one(`select jsonb_build_array((select count(*) from mmk.classes), (select count(*) from mmk.students), (select count(*) from mmk.plays), (select count(*) from mmk.teachers), (select count(*) from auth.users where email = '${mail}'))`);
  ok(JSON.stringify(gone) === '[0,0,0,0,0]' && !!(await p.$('#tMail')), '탈퇴: 서버에서 학급·학생·판·계정이 모두 지워지고 로그인 칸으로', gone); await shot('left');
  ok(await p.evaluate(() => !sessionStorage.getItem('mmk.tsess') && !localStorage.getItem('mmk.tsess')), '이 기기의 선생님 세션도 지워짐');
  const tl = await one(`select jsonb_build_object('acts', (select jsonb_agg(distinct act) from mmk.tlog where email = '${mail}'), 'wipe', (select jsonb_agg(jsonb_build_array(code, num)) from mmk.tlog where email = '${mail}' and act = 'student_clear'), 'left', (select count(*) from mmk.tlog where email = '${mail}' and act = 'teacher_delete'))`);
  ok(['open', 'class_create', 'roster', 'student_clear', 'teacher_delete'].every((a) => tl.acts.includes(a)) && JSON.stringify(tl.wipe) === JSON.stringify([[pins.code, 1]]) && tl.left === 1, '접속기록: 화면에서 한 일이 서버에 적히고 탈퇴 뒤에도 남음', tl);

  // ── 저절로 나가기를 끈 배포(teacherIdleMin 0): '로그인 유지'를 고를 수 있고, 쉬어도 나가지 않음 ──
  const c2 = await b.newContext({ viewport: { width: 1280, height: 800 } }), q = await c2.newPage();
  q.on('pageerror', e => errs.push(e.message));
  await q.route('**/js/config.js', (r) => r.fulfill({ contentType: 'text/javascript', body: `window.MMK_CONFIG = { backend: "supabase", supabase: { url: ${JSON.stringify(SERVER)}, anonKey: ${JSON.stringify(KEY)} }, testUntil: "2027-02-28", bgm: { on: false, vol: 0.3 }, idleLogoutMin: 20, teacherIdleMin: 0, privacyUrl: "https://school.example/privacy" };` }));
  await q.goto(URL); await q.waitForTimeout(1800); await q.evaluate(() => ME.openLogin('teacher')); await q.waitForTimeout(800);
  const pv = await q.evaluate(() => { const a = document.querySelector('#acctBody .pv-link'); return a && [a.getAttribute('href'), a.target, a.rel, a.textContent.trim()]; });
  ok(JSON.stringify(pv) === JSON.stringify(['https://school.example/privacy', '_blank', 'noopener noreferrer', '개인정보 처리방침']), '처리방침 주소를 넣은 배포: 선생님 로그인 칸에 이어지는 글자', pv);
  const mail2 = 'keep-test@school.test';
  await q.fill('#tMail', mail2); await q.click('#tForm .go'); await q.waitForTimeout(700);
  ok(!!(await q.$('#tKeep')) && !/분 동안 쓰지 않거나/.test(await q.textContent('#acctBody')), "저절로 나가기를 끈 배포: '로그인 유지' 칸이 보임");
  await q.check('#tKeep'); await q.fill('#tOtp', (await (await fetch(SERVER + '/_test/otp?email=' + encodeURIComponent(mail2))).json()).code); await q.click('#tForm .go'); await q.waitForTimeout(1200);
  const kept = await q.evaluate(() => { sessionStorage.setItem('mmk.tseen', String(Date.now() - 600 * 60000)); document.dispatchEvent(new Event('visibilitychange')); return [!!sessionStorage.getItem('mmk.tsess'), !!localStorage.getItem('mmk.tsess'), !!document.querySelector('#tOut')]; });
  ok(!kept[0] && kept[1] && kept[2], "'로그인 유지'를 고르면 이 기기에 두고, 오래 쉬어도 나가지 않음", kept);
  await q.click('#acctBody [data-v="student"]'); await q.waitForTimeout(300);
  ok(await q.evaluate(() => { const a = document.querySelector('#acctBody .pv-link'); return !!a && a.getAttribute('href') === 'https://school.example/privacy'; }), '학생 로그인 칸에도 처리방침 글자');
  await q.evaluate(() => { document.querySelectorAll('dialog[open]').forEach((d) => d.close()); ME.openMe(); }); await q.waitForTimeout(400);
  ok(await q.evaluate(() => !!document.querySelector('#meBody .pv-link')), "'내 기록' 창에도 처리방침 글자"); if (OUT) await q.screenshot({ path: `${OUT}/srv_privacy_${W}.png` });
  await q.evaluate(() => ACCOUNT.backend.teacherDelete()); await c2.close();

  console.log(bad.length ? '어긋남 ' + bad.length + '건' : '어긋남: 없음');
  console.log('오류:', errs.length ? errs.join('\n') : '없음');
  await b.close(); process.exit(bad.length || errs.length ? 1 : 0);
})().catch((e) => { console.error('시험이 멈췄어요:', e); process.exit(2); });
