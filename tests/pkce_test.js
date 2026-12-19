// 12-19 선생님 구글 로그인(PKCE) 점검: 시험용 서버 흉내(server/test/shim.js)가 있어야 해요.
//   쓰기: server/test/setup.sh mmk_e2e && node server/test/shim.js --db mmk_e2e --port 8150 & 그 뒤 (python3 -m http.server 8140 을 켠 채)
//         MMK_SERVER=http://127.0.0.1:8150 node tests/pkce_test.js      (MMK_SERVER 가 없으면 건너뜀)
//   - 단추 → 구글 이동 주소의 꼴(authorize, s256, redirect_to) → 돌아옴 → 선생님 창 → 주소에 code 가 남지 않음
//   - 틀린 verifier 는 거절, ?error= 는 안내, 저장해 둔 verifier 가 없거나 10분이 지나도 거절
const { chromium } = require('playwright');
const PORT = process.env.MMK_PORT || 8140, SERVER = process.env.MMK_SERVER || '', KEY = process.env.MMK_KEY || 'sb_publishable_local_test_key';
if (!SERVER) { console.log('MMK_SERVER 가 없어 건너뜀'); process.exit(0); }
(async () => {
  const b = await chromium.launch(), bad = [], ok = (c, m, x) => { if (!c) bad.push(m + (x === undefined ? '' : ' ' + JSON.stringify(x))); };
  const p = await b.newPage(); await require('./_page')(p);
  p.on('pageerror', (e) => bad.push('오류 ' + e.message));
  await p.route('**/js/config.js', (r) => r.fulfill({ contentType: 'text/javascript', body: `window.MMK_CONFIG = { backend: "supabase", supabase: { url: ${JSON.stringify(SERVER)}, anonKey: ${JSON.stringify(KEY)} }, testUntil: "2027-02-28", bgm: { on: false, vol: 0.3 } };` }));
  const URL0 = `http://localhost:${PORT}/index.html`;
  await p.goto(URL0 + '#find?atlas=korea&lv=1'); await p.waitForTimeout(1500);
  // 1. 단추가 만드는 이동 주소(흉내 서버로 가기 전에 붙잡아 읽음)
  let seen = null; await p.route(SERVER + '/auth/v1/authorize**', (r) => { seen = r.request().url(); r.fulfill({ status: 204 }); }); // 204: 이동하지 않고 제자리
  await p.evaluate(() => ME.openLogin('teacher')); await p.waitForTimeout(600);
  await p.click('#tGoogle'); await p.waitForTimeout(800);
  const u = seen && new URL(seen), st = await p.evaluate(() => JSON.parse(sessionStorage.getItem('mmk.tpkce') || 'null'));
  ok(u && u.pathname === '/auth/v1/authorize' && u.searchParams.get('provider') === 'google' && u.searchParams.get('code_challenge_method') === 's256' && u.searchParams.get('redirect_to') === `http://localhost:${PORT}/index.html`, '이동 주소 꼴', seen);
  ok(st && st.v.length >= 43 && /^[A-Za-z0-9_-]+$/.test(st.v) && u && u.searchParams.get('code_challenge') !== st.v && /^[A-Za-z0-9_-]{43}$/.test(u.searchParams.get('code_challenge')), 'verifier·challenge 꼴', st);
  await p.unroute(SERVER + '/auth/v1/authorize**');
  // 2. 끝까지: 흉내 서버가 돌려보낸 대로 따라가기 → 선생님 창이 열리고 주소가 깨끗함
  await p.goto(URL0 + '#find?atlas=korea&lv=1'); await p.waitForTimeout(800);
  await fetch(SERVER + '/_test/email', { method: 'POST', body: '{"email":"pkce@school.test"}' });
  await p.evaluate(() => ME.openLogin('teacher')); await p.waitForTimeout(600);
  await Promise.all([p.waitForNavigation(), p.click('#tGoogle')]); await p.waitForTimeout(2500);
  ok(!/[?&](code|error)=/.test(p.url()) && p.url().endsWith('#find?atlas=korea&lv=1') === false, '돌아온 뒤 주소에 code 없음', p.url());
  ok(await p.evaluate(() => document.querySelector('#acctBox').open && !!document.querySelector('.t-who') && /pkce@school.test/.test(document.querySelector('.t-who').textContent)), '선생님 창이 열리고 로그인됨');
  ok(await p.evaluate(() => !sessionStorage.getItem('mmk.tpkce')), 'verifier 가 지워짐');
  // 3. 틀린 verifier 는 거절, 같은 code 를 다시 써도 거절. 4. ?error= 안내. 5. verifier 없음·10분 지남
  const r = await p.evaluate(async (SV) => {
    const b64u = (u8) => btoa(String.fromCharCode(...u8)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''), B = ACCOUNT.backend, out = {};
    await B.teacherSignOut();
    const mk = async () => { const v = b64u(crypto.getRandomValues(new Uint8Array(48))), ch = b64u(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(v)))); return { v, code: (await (await fetch(SV + '/_test/code?email=pkce@school.test&challenge=' + ch)).json()).code }; };
    const run = async (qs, st) => { sessionStorage.removeItem('mmk.tpkce'); if (st) sessionStorage.setItem('mmk.tpkce', JSON.stringify(st)); history.replaceState(null, '', location.pathname + qs); try { return { r: await B.teacherFinish(), url: location.search }; } catch (e) { return { e: e.message, url: location.search }; } };
    let a = await mk(); out.wrong = await run('?code=' + a.code, { v: b64u(crypto.getRandomValues(new Uint8Array(48))), at: Date.now() });
    out.reuse = await run('?code=' + a.code, { v: a.v, at: Date.now() });
    out.err = await run('?error=access_denied&error_description=x&keep=1', { v: a.v, at: Date.now() });
    a = await mk(); out.none = await run('?code=' + a.code, null);
    a = await mk(); out.old = await run('?code=' + a.code, { v: a.v, at: Date.now() - 11 * 60000 });
    a = await mk(); out.good = await run('?code=' + a.code + '&x=1', { v: a.v, at: Date.now() });
    out.noparam = await run('', null);
    return out;
  }, SERVER);
  ok(r.wrong.e && !r.wrong.r && r.wrong.url === '', '틀린 verifier 거절', r.wrong);
  ok(r.reuse.e && r.reuse.url === '', '쓴 code 다시 쓰기 거절', r.reuse);
  ok(/마치지 못했어요/.test(r.err.e || '') && r.err.url === '?keep=1', '?error= 안내 + 다른 값은 남김', r.err);
  ok(r.none.e && r.none.url === '', 'verifier 없음 거절', r.none);
  ok(r.old.e && /시간이 지났/.test(r.old.e), '10분 지난 verifier 거절', r.old);
  ok(r.good.r && r.good.r.signedIn && r.good.r.verified && r.good.url === '?x=1', '올바른 verifier 로그인, code 만 지움', r.good);
  ok(r.noparam.r === null && !r.noparam.e, 'code 없으면 null', r.noparam);
  // 6. 화면: ?error= 로 열면 로그인 칸에 안내
  await p.goto(URL0 + '?error=access_denied&error_description=denied#find?atlas=korea&lv=1'); await p.waitForTimeout(2000);
  const e = await p.evaluate(() => ({ open: document.querySelector('#acctBox').open, msg: (document.querySelector('#tMsg') || {}).textContent, url: location.href }));
  ok(e.open && /마치지 못했어요/.test(e.msg || '') && !/error=/.test(e.url), '?error= 로 열면 안내', e);
  console.log(bad.length ? '✗ ' + bad.join('\n✗ ') : '통과: 구글 로그인(PKCE) 점검 모두 맞음');
  await b.close(); process.exit(bad.length ? 1 : 0);
})();
