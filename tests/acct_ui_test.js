// 12-17 계정 화면 세부 점검(검토에서 나온 결함이 되풀이되지 않게): 선생님 학급 창·학생 로그인 창·순위표 창의 화면 쪽 동작(js/me.js, js/school.js, js/board.js, css/shell.css)
//   - 학교: 찾다가 만 채로(줄을 누르지 않음, ‘바꾸기’만 누름) ‘만들기’를 누르면 만들지 않고 알려 주는지. ‘학교 없이 만들기’·직접 쓴 이름은 되는지
//   - 비밀번호 카드: ‘다 적었어요’를 누르기 전에는 Esc·다른 단추·탭 바꾸기·목록 불러오기 실패에도 남는지. 인쇄하면 카드만, 첫 쪽 맨 위부터, 반마다 새 쪽으로 나오는지
//   - 같은 이름 학급을 또 만들 때 묻는지, 이름이 잘릴 때 알려 주는지, 학교 목록을 못 불러온 뒤 다시 불러오는지
//   - 학급 코드 칸: 한글 자판으로 쳐도 영문 글쇠로 되돌려 들어가지는지(조합 중에는 칸을 건드리지 않음)
//   - 탭·칩을 키보드로 눌러도 초점이 남는지, 창 안의 글자를 끌다가 밖에서 손을 떼도 창이 안 닫히는지
//   - 글자를 키운 휴대폰에서 긴 학교 이름 때문에 창이 옆으로 넘치지 않는지
// 사용: (저장소 폴더에서) python3 -m http.server 8140 을 켠 뒤 node tests/acct_ui_test.js [390|1280]
const { chromium } = require('playwright');
const PORT = process.env.MMK_PORT || 8140; // 다른 포트에서 돌릴 때: MMK_PORT=8141 node tests/…
const W = +(process.argv[2] || 390), VP = W < 500 ? { width: 390, height: 844 } : { width: 1280, height: 800 };
(async () => {
  const b = await chromium.launch(), URL = `http://localhost:${PORT}/index.html`;
  const errs = [], bad = [], ok = (c, m) => { if (!c) { bad.push(m); console.log('  ✗', m); } };
  const open = async (init) => {
    const c = await b.newContext({ viewport: VP }), p = await c.newPage(); await require('./_page')(p);
    p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && errs.push(m.text()));
    p.asked = []; p.answer = true; // 확인 창(confirm)에 무엇이 떴는지 적어 두고, answer 대로 대답
    p.on('dialog', (d) => { p.asked.push(d.message()); (p.answer || d.type() === 'beforeunload' ? d.accept() : d.dismiss()).catch(() => {}); });
    if (init) await p.addInitScript(init);
    await p.goto(URL); await p.waitForTimeout(1500);
    return p;
  };
  const classes = (p) => p.evaluate(async () => (await ACCOUNT.backend.classes()).map((c) => ({ code: c.code, label: c.label, school: c.school ? c.school.name : null, custom: !!(c.school && c.school.custom) })));
  const cards = (p, sel = '#pinView') => p.$$eval(sel + ' .pin-card', (a) => a.map((c) => c.textContent.match(/학급 코드 ?(\w{6}).*?번호 ?(\d+).*?비밀번호 ?(\d{4})/).slice(1)));
  const make = async (p, grade, name, size = 3) => { await p.fill('#cGrade', grade); await p.fill('#cName', name); await p.fill('#cSize', String(size)); await p.click('#clsForm .go'); await p.waitForTimeout(900); };
  const msg = (p) => p.evaluate(() => (document.querySelector('#cMsg') || {}).textContent || '');

  // ── 1. 학교를 정하지 않은 채로는 만들지 않음 ──
  const p = await open();
  await p.evaluate(() => ME.openLogin('teacher')); await p.waitForTimeout(600);
  await make(p, '5', '1');
  ok(/학교를 찾아서 골라/.test(await msg(p)) && (await classes(p)).length === 0, '학교를 고르지 않고 만들기 → 만들지 않고 알려 줌');
  await p.fill('#schMount input', '서울교동'); await p.waitForTimeout(1200);
  ok((await p.$$('#schMount .sch-list button')).length >= 1, '학교 찾기 결과');
  await p.click('#clsForm .go'); await p.waitForTimeout(500);
  ok(/눌러서 골라/.test(await msg(p)) && (await classes(p)).length === 0, '찾은 줄을 누르지 않고 만들기 → 만들지 않고 알려 줌');
  await p.click('#schMount [data-act="none"]'); await p.waitForTimeout(200);
  ok(/학교 없음/.test(await p.textContent('#schMount .sch-picked')), '‘학교 없이 만들기’를 누르면 ‘학교 없음’으로 보임');
  await make(p, '5', '1');
  let cl = await classes(p);
  ok(cl.length === 1 && cl[0].label === '5학년 1반' && cl[0].school === null, '학교 없이 학급 만들기');

  // ── 2. 비밀번호 카드는 ‘다 적었어요’ 전까지 남음 ──
  let cs = await cards(p); const first = { code: cs[0] && cs[0][0], pin1: cs[0] && cs[0][2] };
  ok(cs.length === 3, '만든 뒤 비밀번호 카드 3장');
  await p.keyboard.press('Escape'); await p.waitForTimeout(400);
  ok(await p.evaluate(() => !document.querySelector('#acctBox').open) && /비밀번호 카드가 남아 있어요/.test(await p.evaluate(() => [...document.querySelectorAll('.ach-toast')].map((t) => t.textContent).join(' '))), 'Esc 로 닫으면 카드가 남아 있다고 알려 줌');
  await p.evaluate(() => ME.openLogin('teacher')); await p.waitForTimeout(600);
  ok((await cards(p)).length === 3, 'Esc 로 닫았다 열어도 카드가 남음');
  await p.click('.cls [data-act="roster"]'); await p.waitForTimeout(500);
  ok(!!(await p.$('#clsView .roster')) && (await cards(p)).length === 3, '‘학급 기록’을 눌러도 카드가 남음');
  await p.click('.cls [data-act="roster"]'); await p.waitForTimeout(500); await p.click('#rBulk'); await p.waitForTimeout(500); await p.click('.cls [data-act="edit"]'); await p.waitForTimeout(300);
  await p.click('#acctBody [data-v="student"]'); await p.waitForTimeout(300); await p.click('#acctBody [data-v="teacher"]'); await p.waitForTimeout(600);
  ok((await cards(p)).length === 3, '번호 고치기·고치기·학생 탭에 다녀와도 카드가 남음');
  // 한 번호의 새 비밀번호도 카드에 반영(옛 비밀번호가 적힌 카드가 남지 않게)
  await p.click('.cls [data-act="roster"]'); await p.waitForTimeout(400); await p.click('.roster .link-btn[data-n="1"]'); await p.waitForTimeout(500);
  const newPin = ((await p.textContent('#pinNew')).match(/새 비밀번호는\s*(\d{4})/) || [])[1]; cs = await cards(p);
  ok(!!newPin && cs.length === 3 && cs[0][1] === '1' && cs[0][2] === newPin, '한 번호의 새 비밀번호가 카드에도 들어감'); first.pin1 = newPin;

  // ── 3. 같은 이름 학급을 또 만들 때 묻기 · 반을 더 만들어 카드가 반마다 따로 ──
  await p.evaluate(() => { window.__asked.length = 0; window.__askAnswer = false; }); await make(p, '5', '1');
  ok((await p.evaluate(() => window.__asked)).some((t) => /같은 이름의 학급이 이미/.test(t)) && (await classes(p)).length === 1, '같은 이름 학급을 또 만들려 하면 묻고, 아니라고 하면 만들지 않음');
  await p.evaluate(() => { window.__askAnswer = true; });
  await p.click('#schMount [data-act="change"]'); await p.waitForTimeout(200); await p.fill('#schMount input', '서울교동'); await p.waitForTimeout(1000); await p.click('#schMount .sch-list button'); await p.waitForTimeout(200);
  await make(p, '5', '2, 가람');
  cl = await classes(p); cs = await cards(p);
  ok(cl.length === 3 && cl.filter((c) => c.school === '서울교동초등학교').length === 2 && cs.length === 9 && (await p.$$('#pinView .pin-sheet')).length === 3, '반을 더 만들면 카드가 반마다 이어 붙음(3반 9장)');

  // ── 4. 인쇄: 카드만, 첫 쪽 맨 위부터, 반마다 새 쪽 ──
  await p.evaluate(() => { window.__printed = 0; window.print = () => { window.__printed++; }; });
  await p.click('#pinPrint'); await p.waitForTimeout(200);
  await p.emulateMedia({ media: 'print' });
  const pr = await p.evaluate(() => {
    const a = document.querySelector('#printArea'), vis = (e) => !!e && e.checkVisibility() && e.getBoundingClientRect().height > 0, cds = a ? [...a.querySelectorAll('.pin-card')] : [];
    return { printed: window.__printed, underBody: !!a && a.parentElement === document.body, cls: document.documentElement.classList.contains('print-pins'), cards: cds.length, seen: cds.filter(vis).length,
      top: a ? Math.round(a.getBoundingClientRect().top + scrollY) : -1, app: getComputedStyle(document.querySelector('#app')).display, box: vis(document.querySelector('#acctBox')), util: vis(document.querySelector('#util')),
      flow: getComputedStyle(document.body).overflow + '/' + getComputedStyle(document.documentElement).overflow };
  });
  console.log('인쇄:', JSON.stringify(pr));
  ok(pr.printed === 1 && pr.underBody && pr.cls, '인쇄하기를 누르면 카드만 담은 판을 만들어 인쇄를 부름');
  ok(pr.cards === 9 && pr.seen === 9, '인쇄에 카드 9장이 모두 보임(전에는 빈 종이)');
  ok(pr.top >= 0 && pr.top < 60 && pr.app === 'none' && !pr.box && !pr.util && /visible/.test(pr.flow), '인쇄에는 카드만, 맨 위부터(창·지도·단추는 숨김)');
  const pdf = (await p.pdf({ format: 'A4' })).toString('latin1'), pages = (pdf.match(/\/Type\s*\/Page(?![a-zA-Z])/g) || []).length;
  console.log('인쇄 쪽수:', pages); ok(pages === 0 || pages === 3, '반마다 새 쪽(3반 → 3쪽)'); // 쪽수를 읽지 못하는 PDF 꼴이면 건너뜀
  await p.emulateMedia({ media: null });
  ok((await cards(p)).length === 9, '인쇄한 뒤에도 화면의 카드는 그대로');

  // ── 5. 만든 바로 뒤 목록 불러오기가 실패해도 카드가 보임 ──
  await p.evaluate(() => { const B = ACCOUNT.backend, real = B.classes; B.classes = async () => { B.classes = real; const e = new Error('끊김'); e.code = 'net'; throw e; }; });
  await make(p, '6', '9', 2);
  ok(!!(await p.$('#tRetry')) && (await cards(p)).length === 11, '만든 뒤 목록 불러오기가 실패해도 새 카드가 보임(전에는 사라짐)');
  await p.click('#tRetry'); await p.waitForTimeout(700);
  ok(!!(await p.$('#clsForm')) && (await classes(p)).length === 4 && (await cards(p)).length === 11, '다시 불러오면 학급 화면과 카드가 함께');

  // ── 6. ‘다 적었어요’ → 사라지고 인쇄 판도 치움 ──
  await p.evaluate(() => { window.__asked.length = 0; }); await p.click('#pinDone'); await p.waitForTimeout(300);
  ok((await p.evaluate(() => window.__asked)).some((t) => /11장/.test(t)) && (await cards(p)).length === 0 && await p.evaluate(() => !document.querySelector('#printArea') && !document.documentElement.classList.contains('print-pins')), '‘다 적었어요’를 누르면 카드와 인쇄 판을 지움');

  // ── 7. ‘바꾸기’만 누르고 고르지 않으면 예전 학교로 만들지 않음 · 직접 쓰던 이름은 그대로 받아들임 ──
  await p.click('#schMount [data-act="change"]'); await p.waitForTimeout(200); await p.fill('#schMount input', '부산 해운대초'); await p.waitForTimeout(800);
  await make(p, '3', '1');
  ok(/눌러서 골라/.test(await msg(p)) && (await classes(p)).length === 4, '‘바꾸기’ 뒤 고르지 않고 만들기 → 예전 학교로 만들지 않음');
  await p.click('#schMount [data-act="custom"]'); await p.waitForTimeout(200); await p.fill('#schMount input', '새솔배움터');
  await make(p, '3', '1');
  cl = await classes(p);
  ok(cl.length === 5 && cl.some((c) => c.label === '3학년 1반' && c.school === '새솔배움터' && c.custom), '직접 쓴 학교 이름은 ‘이 이름으로’를 누르지 않아도 그 이름으로 만듦');
  await p.fill('#cName', '1,2,3,4,5,6,7,8,9,10,11,12,13'); await p.waitForTimeout(150);
  ok(/12개까지/.test(await p.textContent('#cPrev')), '한 번에 12개를 넘으면 잘린다고 알려 줌');
  await p.fill('#cName', '아주아주아주아주아주긴이름반'); await p.waitForTimeout(150);
  ok(/12자까지/.test(await p.textContent('#cPrev')), '이름이 12자를 넘으면 잘린다고 알려 줌');
  await p.click('#pinDone'); await p.waitForTimeout(200);

  // ── 8. 학급 코드 칸: 한글 자판 ──
  await p.click('#acctBody [data-v="student"]'); await p.waitForTimeout(300);
  const typed = async (t, wait = 600) => { await p.fill('#lCode', ''); await p.fill('#lCode', t); await p.waitForTimeout(wait); return p.inputValue('#lCode'); };
  ok(await typed('ㅏ7ㅡ2ㅔㅂ') === 'K7M2PQ', '한글 자판으로 친 코드(ㅏ7ㅡ2ㅔㅂ) → K7M2PQ');
  ok(await typed('뮻ㅇㄷㄹ') === 'ABCDEF' && await typed('가ㄳ') === 'RKRT', '글자로 묶인 한글(뮻ㅇㄷㄹ, 가ㄳ)도 글쇠대로 되돌림');
  ok(await typed('k7m2pq', 50) === 'K7M2PQ' && await typed('a-b 9', 50) === 'AB9', '영문은 바로 대문자로, 다른 글자는 뺌');
  { // 조합 중에는 칸을 건드리지 않고, 조합이 끝난 뒤에 바꿈
    await p.fill('#lCode', ''); await p.click('#lCode'); const cdp = await p.context().newCDPSession(p);
    await cdp.send('Input.imeSetComposition', { text: 'ㅏ', selectionStart: 1, selectionEnd: 1 }); await p.waitForTimeout(500);
    const mid = await p.inputValue('#lCode');
    await cdp.send('Input.insertText', { text: 'ㅏ' }); await p.waitForTimeout(600);
    ok(mid === 'ㅏ' && await p.inputValue('#lCode') === 'K', '조합 중에는 그대로 두고, 끝나면 영문으로');
  }
  // 한글인 채로 바로 ‘들어가기’를 눌러도 영문 코드로 로그인됨
  const HAN = { Q: 'ㅂ', W: 'ㅈ', E: 'ㄷ', R: 'ㄱ', T: 'ㅅ', Y: 'ㅛ', U: 'ㅕ', I: 'ㅑ', O: 'ㅐ', P: 'ㅔ', A: 'ㅁ', S: 'ㄴ', D: 'ㅇ', F: 'ㄹ', G: 'ㅎ', H: 'ㅗ', J: 'ㅓ', K: 'ㅏ', L: 'ㅣ', Z: 'ㅋ', X: 'ㅌ', C: 'ㅊ', V: 'ㅍ', B: 'ㅠ', N: 'ㅜ', M: 'ㅡ' };
  await p.fill('#lCode', [...first.code].map((c) => HAN[c] || c).join('')); await p.fill('#lNum', '1'); await p.fill('#lPin', first.pin1); await p.click('#lGo'); await p.waitForTimeout(900);
  ok(await p.evaluate((code) => !!ACCOUNT.me && ACCOUNT.me.code === code && ACCOUNT.me.num === 1, first.code), '한글 자판인 채로 친 코드로 로그인됨');

  // ── 9. 키보드로 탭·칩을 눌러도 초점이 남음 ──
  await p.evaluate(() => document.querySelectorAll('dialog[open]').forEach((d) => d.close())); await p.waitForTimeout(300);
  const key = async (sel) => { await p.focus(sel); await p.keyboard.press('Enter'); await p.waitForTimeout(900); return p.evaluate(() => { const a = document.activeElement; return a ? (a.id ? '#' + a.id : '') + JSON.stringify(a.dataset) : ''; }); };
  await p.evaluate(() => BOARD.open()); await p.waitForTimeout(600);
  ok(/"v":"school"/.test(await key('#boardBody [data-v="school"]')), '순위표 탭을 Enter 로 눌러도 초점이 그 탭에');
  ok(/"k":"month"/.test(await key('#boardBody [data-k="month"]')), '기간 칩을 Enter 로 눌러도 초점이 그 칩에');
  ok(/"v":"schools"/.test(await key('#boardBody [data-v="schools"]')) && /"m":"join"/.test(await key('#bdMain [data-m="join"]')), '지표 칩을 Enter 로 눌러도(불러온 뒤) 초점이 그 칩에');
  await p.evaluate(() => { document.querySelector('#boardBox').close(); ME.openLogin('student'); }); await p.waitForTimeout(400);
  ok(/"v":"teacher"/.test(await key('#acctBody [data-v="teacher"]')), '로그인 창의 선생님 탭을 Enter 로 눌러도 초점이 그 탭에');
  ok(/"v":"student"/.test(await key('#acctBody [data-v="student"]')), '학생 탭도 마찬가지(입력 칸으로 건너뛰지 않음)');
  await p.click('#acctBody [data-v="teacher"]'); await p.waitForTimeout(500); await p.click('#acctBody [data-v="student"]'); await p.waitForTimeout(300);
  ok(await p.evaluate(() => ['lNum', 'lCode'].includes(document.activeElement.id)), '마우스로 탭을 누르면 전처럼 입력 칸에 초점');

  // ── 10. 창 안의 글자를 끌다가 창 밖에서 손을 떼도 닫히지 않음 · 바깥을 누르면 닫힘 ──
  await p.evaluate(() => { document.querySelectorAll('dialog[open]').forEach((d) => d.close()); ME.openMe(); }); await p.waitForTimeout(400);
  const box = await p.evaluate(() => { const r = document.querySelector('#meBox').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + 90, ox: r.left > 40 ? r.left - 20 : r.left + r.width / 2, oy: r.top > 40 ? r.top - 20 : 5 }; });
  await p.mouse.move(box.x, box.y); await p.mouse.down(); await p.mouse.move(box.ox, box.oy, { steps: 4 }); await p.mouse.up(); await p.waitForTimeout(200);
  ok(await p.evaluate(() => document.querySelector('#meBox').open), '창 안에서 누른 채 밖으로 끌고 떼도 창이 닫히지 않음');
  await p.mouse.click(box.ox, box.oy); await p.waitForTimeout(200);
  ok(await p.evaluate(() => !document.querySelector('#meBox').open), '창 바깥(어두운 곳)을 누르면 닫힘');
  await p.context().close();

  // ── 11. 학교 목록을 못 불러온 뒤 다시 불러오기(칸을 떠났다 오지 않아도) ──
  { const q = await open(); let block = true;
    await q.route('**/data/schools.js', (r) => (block ? r.abort() : r.continue()));
    await q.evaluate(() => ME.openLogin('teacher')); await q.waitForTimeout(600);
    await q.click('#schMount input'); await q.keyboard.type('서경'); await q.waitForTimeout(700);
    const h1 = await q.textContent('#schMount .hint'); block = false;
    await q.keyboard.type('초'); await q.waitForTimeout(1500);
    const n = (await q.$$('#schMount .sch-list button')).length; console.log('학교 목록 다시 불러오기:', h1.trim(), '→', n + '곳');
    ok(/불러오지 못했어요/.test(h1) && n >= 1, '학교 목록을 못 불러온 뒤 계속 치면 다시 불러옴');
    await q.context().close(); }

  // ── 12. 글자를 키운 화면에서 긴 학교 이름 ──
  { const q = await open(() => { try { localStorage.setItem('mmk.zoom', '1.25'); } catch (e) {} });
    const who = await q.evaluate(async () => { await SCHOOL.load(); const s = SCHOOL.search('서울대학교사범대학부설초등학교').rows[0];
      const r = await ACCOUNT.backend.createClass({ school: { id: s.id, name: s.name, sido: s.sido, sgg: s.sgg }, grade: '5', name: '꿈나무도움', size: 3 });
      await ACCOUNT.login(r.cls.code, 1, r.pins[1]); return s.name; });
    const wide = async (body, btn) => q.evaluate(([bq, tq]) => { const e = document.querySelector(bq), t = tq && document.querySelector(tq), r = t ? t.getBoundingClientRect() : null; return { over: e.scrollWidth - e.clientWidth, out: r ? Math.round(r.right - innerWidth) : 0 }; }, [body, btn]);
    await q.evaluate(() => ME.openMe()); await q.waitForTimeout(500);
    const m = await wide('#meBody', '#acctBtn');
    await q.evaluate(() => { document.querySelector('#meBox').close(); ME.openLogin('teacher'); }); await q.waitForTimeout(700);
    const t = await wide('#acctBody', '#clsForm .go');
    await q.evaluate(() => { document.querySelector('#acctBox').close(); BOARD.open(); }); await q.waitForTimeout(700);
    await q.click('#boardBody [data-v="school"]'); await q.waitForTimeout(700);
    const bd = await wide('#boardBody');
    console.log('긴 이름 넘침(글자 크게):', who, JSON.stringify({ me: m, teacher: t, board: bd }));
    ok(m.over <= 1 && m.out <= 0, '내 기록 창이 옆으로 넘치지 않음(나가기 단추가 화면 안)'); ok(t.over <= 1 && t.out <= 0, '선생님 창이 옆으로 넘치지 않음'); ok(bd.over <= 1, '순위표 창이 옆으로 넘치지 않음');
    await q.context().close(); }

  console.log('오류:', errs.length ? errs : '없음', bad.length ? '/ 실패: ' + bad.join(', ') : '');
  if (errs.length || bad.length) process.exitCode = 1;
  await b.close();
})();
