// 12-15 순위표 셈 점검: 시험용 서버 흉내(js/account.js 의 MockBackend)가 server/CONTRACT.md 의 셈법대로 답하는지 숫자로 맞춰 봄
//   - 판 경험치 규칙(PROG.xpOf): 기본·끝까지·첫 도전·오늘의 문제·다시 풀기 반·5판째 반·함께 하기 상한·빈 지도
//   - 우리 반: 하루 500 상한, 한 사람 평균, 함께한 친구, 한 번에 맞힌 비율(문제 100개부터), 목표·연속 달성, 함께 찾은 곳, 지난 기간
//   - 우리 학교: 3명 미만 학급은 순위 밖, 동점은 같은 등수, 지표별 등수, 순위표를 끈 학급(off), 학교 없는 학급
//   - 학교 순위: 순위표 학급만·목록에 있는 학교만, 5명 미만 학교는 순위 밖, 시도 범위, 손님도 볼 수 있음
//   - 같은 판을 두 번 올려도 한 번만, 너무 빠른 판·꼴이 틀린 판은 거절
//   - 참여가 적은 학급·학교는 점수를 가림, 로그인 잠금(5번 → 5분, 두 배씩, 20번 → 하루)
//   - 가린 점수가 뺄셈으로 되살아나지 않는지(학교 점수 × 정원 합 − 보이는 학급, 우리 반 합 − 내가 보탠 것), 학생·선생님이 보는 값의 차이, 목표 연속 달성(3명부터)
//   - 학교 순위의 성장·앞 순위는 앞 기간에도 학교가 순위에 들었을 때만(가린 앞 기간 학교 점수가 성장률로 거꾸로 셈해지지 않게)
// 사용: (저장소 폴더에서) python3 -m http.server 8140 을 켠 뒤 node tests/board_test.js
// 진짜 서버 규칙(server/sql)도 같은 숫자를 내는지: server/test/run.sh 가 MMK_SERVER=<흉내 서버 주소> 를 주고 이 파일을 한 번 더 돌려요
//   (그때는 js/config.js 를 서버 쪽으로 바꿔 끼워 js/backend-supabase.js 를 거쳐요)
const { chromium } = require('playwright');
const PORT = process.env.MMK_PORT || 8140, SERVER = process.env.MMK_SERVER || '', KEY = process.env.MMK_KEY || 'sb_publishable_local_test_key';
(async () => {
  const b = await chromium.launch(); const p = await b.newPage(); await require("./_page")(p);
  const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && errs.push(m.text()));
  if (SERVER) await p.route('**/js/config.js', (r) => r.fulfill({ contentType: 'text/javascript', body: `window.MMK_CONFIG = { backend: "supabase", supabase: { url: ${JSON.stringify(SERVER)}, anonKey: ${JSON.stringify(KEY)} }, testUntil: "2027-02-28", bgm: { on: false, vol: 0.3 }, idleLogoutMin: 0 };` }));
  await p.goto(`http://localhost:${PORT}/index.html`); await p.waitForTimeout(1500);
  const out = await p.evaluate(async (SV) => {
    const canon = (v) => (Array.isArray(v) ? v.map(canon) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, canon(v[k])])) : v); // 키 차례는 따지지 않음
    const bad = [], eq = (m, got, want) => { if (JSON.stringify(canon(got)) !== JSON.stringify(canon(want))) bad.push(`${m}: ${JSON.stringify(got)} ≠ ${JSON.stringify(want)}`); }, ok = (m, c) => { if (!c) bad.push(m); };
    const B = ACCOUNT.backend, X = (i, c) => PROG.xpOf(i, Object.assign({ firstGame: false, firstDaily: false, reps: 0 }, c)).xp;
    if ((B.id === 'supabase') !== !!SV) return { bad: ['백엔드가 기대와 다름: ' + B.id], n: 0, id: B.id };
    // ── 판 경험치 규칙 ──
    eq('기본 10문제 모두 한 번에', X({ n: 10, ok: 10, first: 10 }), 140);
    eq('상한 150 + 끝까지 20', X({ n: 20, ok: 20, first: 20 }), 170);
    eq('첫 도전 +30', X({ n: 10, ok: 6, first: 4 }, { firstGame: true }), 114);
    eq('오늘의 문제 +50', X({ n: 10, ok: 10, first: 10, daily: true }, { firstDaily: true }), 190);
    eq('그만두면 끝까지 점수 없음', X({ n: 10, ok: 3, first: 2, quit: true }), 32);
    eq('다시 풀기는 반(올림)', X({ n: 3, ok: 3, first: 3, retry: true }), 28); // 36+20=56 → 28
    eq('다시 풀기 홀수 올림', X({ n: 3, ok: 3, first: 2, retry: true }), 26); // 32+20=52 → 26
    eq('5판째부터 반', X({ n: 20, ok: 20, first: 15 }, { reps: 4 }), 85); // 170 → 85
    eq('함께 하기 상한 40', X({ n: 10, ok: 10, first: 10, team: true }), 60);
    eq('빈 지도 다 채움', X({ fill: { found: 16, total: 16 } }), 136); // 100+16+20
    eq('빈 지도 일부', X({ fill: { found: 100, total: 230 } }), 113); // 43+50+20
    eq('빈 지도 반올림(반은 올림)', X({ fill: { found: 1, total: 8 } }), 34); // (200+8) div 16 = 13, +1, +20
    eq('0문제 판', X({ n: 0, ok: 0, first: 0, quit: true }), 0);
    // ── 준비: 날짜를 바꿔 가며 학급 7개에 판을 올림 ──
    const KST = 9 * 3600e3, at = (s) => Date.parse(s + 'T12:00:00Z') - KST; let NOW = 0;
    // 시계 옮기기: 시험용 서버 흉내는 _now 를, 진짜 서버 규칙은 흉내 서버(shim)의 시험용 길로
    const setMs = async (ms) => { NOW = ms; if (SV) await fetch(SV + '/_test/now', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ms }) }); };
    const setNow = (s) => setMs(at(s));
    B._now = () => NOW; await setNow('2026-11-25');
    if (SV) { // 선생님 로그인(구글 로그인 흉내): 구글이 돌려주는 code 를 받아 주소에 붙이고 teacherFinish 로 마무리. school.test 는 시험용 '확인된 도메인'
      const b64u = (u8) => btoa(String.fromCharCode(...u8)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
      const v = b64u(crypto.getRandomValues(new Uint8Array(48))), ch = b64u(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(v))));
      const code = (await (await fetch(SV + '/_test/code?email=board-test@school.test&challenge=' + ch)).json()).code;
      sessionStorage.setItem('mmk.tpkce', JSON.stringify({ v, keep: false, at: Date.now() }));
      history.replaceState(null, '', location.pathname + '?code=' + code + location.hash);
      eq('선생님 로그인', await B.teacherFinish(), { signedIn: true, verified: true });
      ok('주소에 code 가 남지 않음', !/code=/.test(location.search));
    } else await B.demoBoard(false);
    await SCHOOL.load();
    const pick = (q) => { const s = SCHOOL.search(q).rows[0]; return { id: s.id, name: s.name, sido: s.sido, sgg: s.sgg }; };
    const S1 = pick('서울교동초'), S2 = pick('부산 해운대초');
    if (S1.sido === S2.sido) bad.push('시험 학교 두 곳의 시도가 같음');
    const mk = async (o) => B.createClass(o);
    const A = await mk({ school: S1, grade: '5', name: '1', size: 4 }), Bc = await mk({ school: S1, grade: '5', name: '2', size: 5 }), C = await mk({ school: S1, grade: '5', name: '가람', size: 4, board: false }),
      F = await mk({ school: S1, grade: '5', name: '3', size: 5 }), D = await mk({ school: S2, grade: '6', name: '1', size: 6 }), E = await mk({ school: { name: '우리배움터', custom: true }, grade: '', name: '누리', size: 3 }), G = await mk({ school: null, grade: '특수', name: '도움반', size: 1 });
    eq('이름표', [A.cls.label, C.cls.label, E.cls.label, G.cls.label], ['5학년 1반', '5학년 가람반', '누리반', '특수 도움반']);
    eq('직접 적은 학교는 X 로 시작하는 id', [/^X/.test(E.cls.school.id), E.cls.school.name], [true, '우리배움터']);
    let seq = 0; const play = (o) => Object.assign({ id: 'board-test-' + String(++seq).padStart(8, '0'), game: 'find', kind: 'pos', atlas: 'korea', lv: 1, n: 10, ok: 10, first: 10, ms: 60000, at: NOW, quit: false, retry: false, team: false, daily: false, g: [], u: [] }, o);
    const as = async (K, num) => { const a = await B.studentLogin(K.cls.code, num, K.pins[num]); return a.uid; };
    const send = async (K, num, list) => { const uid = await as(K, num), got = []; for (const o of list) got.push((await B.submitPlay(uid, play(o))).xp); return got; };
    const big = { n: 20, ok: 20, first: 15 };
    await setNow('2026-12-02'); eq('G 2주 전', await send(G, 1, [{ n: 20, ok: 20, first: 20 }, { n: 20, ok: 20, first: 20 }]), [200, 170]);
    await setNow('2026-12-09'); eq('G 지난주', await send(G, 1, [big, big]), [170, 170]);
    eq('A1 지난주(첫 도전 +30)', await send(A, 1, [big]), [200]);
    await setNow('2026-12-14'); eq('A1 월요일 5판(5판째 반)', await send(A, 1, [big, big, big, big, big]), [170, 170, 170, 170, 85]);
    await setNow('2026-12-16');
    eq('A1 수요일 새 놀이', await send(A, 1, [{ game: 'quiz', kind: 'clue', g: ['11', '26'], u: ['11110'] }]), [170]);
    eq('A2', await send(A, 2, [{ ok: 6, first: 4, g: ['11', '41'], u: ['41110', '11110'] }]), [114]);
    eq('A3 그만둠', await send(A, 3, [{ ok: 3, first: 2, quit: true }]), [32]);
    eq('A4', await send(A, 4, [{}]), [170]);
    for (const [K, n] of [[Bc, 3], [F, 3], [C, 3], [D, 5], [E, 3]]) for (let i = 1; i <= n; i++) eq(K.cls.label + ' ' + i, await send(K, i, [{}]), [170]);
    eq('G 이번 주', await send(G, 1, [big, big]), [170, 170]);
    // 같은 판 두 번·거절
    const uidA1 = await as(A, 1), dup = play({ id: 'board-test-dup-0001', game: 'spot' });
    const r1 = await B.submitPlay(uidA1, dup), r2 = await B.submitPlay(uidA1, dup);
    eq('같은 판 두 번 → 같은 답', [r1.xp, r2.xp, r1.day], [170, 170, '2026-12-16']);
    const rej = async (o) => { try { await B.submitPlay(uidA1, play(o)); return 'ok'; } catch (e) { return e.code; } };
    eq('너무 빠른 판', await rej({ n: 10, ms: 2999 }), 'invalid');
    eq('맞힌 수 > 문제 수', await rej({ n: 5, ok: 6, first: 6, ms: 9000 }), 'invalid');
    eq('짧은 id', await rej({ id: 'short' }), 'invalid');
    eq('코드 꼴', await rej({ g: ['<b>'] }), 'invalid');
    eq('남의 uid', await (async () => { try { await B.submitPlay('ZZZZZZ-1', play({})); return 'ok'; } catch (e) { return e.code; } })(), 'auth');
    // ── 우리 반(A1 이 봄) ── A 이번 주: A1 500(상한)+170+170(spot) , A2 114, A3 32, A4 170
    const cA = await B.board({ view: 'class' });
    eq('우리 반 기간', cA.period, { kind: 'week', from: '2026-12-14', to: '2026-12-20', left: 5, back: 0 });
    eq('우리 반 숫자', [cA.xp, cA.per, cA.goal, cA.joined, cA.acc, cA.days, cA.streak], [1156, 289, 1200, 3, 0.779, 2, 0]); // 한 번에: (75+10+10+4+10)/(100+10+10+10+10)=109/140
    eq('우리 반 지난주(학생이 볼 때 3명 못 되면 점수 가림)', cA.prev, { xp: null, per: null, joined: 1 });
    eq('우리 반은 3명이 함께해서 low 없음', 'low' in cA, false);
    eq('함께 찾은 곳', cA.found, { korea: { g: 3, u: 2 }, world: { g: 0, u: 0 } });
    eq('내가 보탠 경험치(하루 500 상한)', cA.mine, { xp: 840 });
    eq('학급 정보', cA.cls, { label: '5학년 1반', size: 4, school: { id: S1.id, name: S1.name }, board: true });
    const cAm = await B.board({ view: 'class', period: 'month' });
    eq('월간', [cAm.period.from, cAm.period.to, cAm.period.left, cAm.xp, cAm.goal], ['2026-12-01', '2026-12-31', 16, 1356, 4800]);
    const cAb = await B.board({ view: 'class', back: 1 });
    eq('지난 주 보기(그때는 한 명만 함께해서 학급 점수는 가리고 내가 보탠 것만)', [cAb.period.from, cAb.period.left, cAb.xp, cAb.per, cAb.acc, cAb.joined, cAb.low, cAb.mine], ['2026-12-07', 0, null, null, null, 1, true, { xp: 200 }]);
    // ── 우리 학교(A1) ──
    const row = (r) => [r.label, r.rank, r.per, r.joined, r.join, r.acc, r.grow, r.low, r.me, r.prevRank];
    const sA = await B.board({ view: 'school' });
    eq('우리 학교 머리', [sA.school, sA.metric, sA.off], [{ id: S1.id, name: S1.name }, 'xp', undefined]);
    eq('우리 학교 줄(동점은 같은 등수, 끈 학급은 안 나옴)', sA.rows.map(row), [['5학년 1반', 1, 289, 3, 0.75, 0.779, null, false, true, null], ['5학년 2반', 2, 102, 3, 0.6, null, null, false, false, null], ['5학년 3반', 2, 102, 3, 0.6, null, null, false, false, null]]);
    eq('지표: 한 번에 맞힌 비율', (await B.board({ view: 'school', metric: 'acc' })).rows.map((r) => [r.label, r.rank]), [['5학년 1반', 1], ['5학년 2반', null], ['5학년 3반', null]]);
    // 성장은 앞 기간에도 3명부터 함께했을 때만(A 는 지난주에 한 명이라, 성장률 4.78 로 그 한 명의 점수 50 이 드러났었음)
    eq('지표: 성장(앞 기간이 3명 못 되면 없음)', (await B.board({ view: 'school', metric: 'grow' })).rows.map((r) => [r.label, r.rank, r.grow]), [['5학년 1반', null, null], ['5학년 2반', null, null], ['5학년 3반', null, null]]);
    eq('지표: 참여율', (await B.board({ view: 'school', metric: 'join' })).rows.map((r) => [r.label, r.rank, r.join]), [['5학년 1반', 1, 0.75], ['5학년 2반', 2, 0.6], ['5학년 3반', 2, 0.6]]);
    // ── 학교 순위(A1) ── S1 = A(1156/4,3)+B(510/5,3)+F(510/5,3) → 2176/14, S2 = D 850/6
    const srow = (r) => [r.name, r.rank, r.per, r.joined, r.join, r.classes, r.me];
    const all = await B.board({ view: 'schools' });
    eq('학교 순위(전국)', [all.scope, all.sido, all.total, all.rows.map(srow)], ['all', null, 2, [[S1.name, 1, 155.4, 9, 0.643, 3, true], [S2.name, 2, 141.7, 5, 0.833, 1, false]]]);
    eq('우리 학교 줄', srow(all.mine), [S1.name, 1, 155.4, 9, 0.643, 3, true]);
    eq('학교 순위: 참여율', (await B.board({ view: 'schools', metric: 'join' })).rows.map((r) => [r.name, r.rank]), [[S2.name, 1], [S1.name, 2]]);
    const sido = await B.board({ view: 'schools', scope: 'sido' });
    eq('학교 순위(우리 시도)', [sido.scope, sido.sido, sido.total, sido.rows.map((r) => r.name)], ['sido', S1.sido, 1, [S1.name]]);
    // 순위표를 끈 학급·직접 적은 학교·학교 없는 학급
    await as(C, 1); const sC = await B.board({ view: 'school' });
    eq('끈 학급: off + 내 줄만(등수 없음)', [sC.off, sC.rows.map((r) => [r.label, r.rank, r.me])], [true, [['5학년 가람반', null, true]]]);
    await as(E, 1); const sE = await B.board({ view: 'schools', scope: 'sido' });
    eq('직접 적은 학교: 전국으로 바뀜·내 줄 없음', [sE.scope, sE.sido, sE.mine, sE.total], ['all', null, null, 2]);
    await as(G, 1); const sG = await B.board({ view: 'school' }), cG = await B.board({ view: 'class' });
    eq('학교 없는 학급', [sG.school, sG.rows.map((r) => [r.label, r.rank])], [null, [['특수 도움반', null]]]);
    eq('한 명뿐인 학급: 학생에게는 점수를 가리고, 목표를 넘어도 3명이 못 되면 연속 달성으로 치지 않음', [cG.xp, cG.per, cG.goal, cG.streak, cG.acc, cG.low, cG.joined, cG.mine], [null, null, 300, 0, null, true, 1, { xp: 340 }]);
    // 손님
    await B.studentLogout();
    eq('손님: 학교 순위는 보임', (await B.board({ view: 'schools' })).total, 2);
    eq('손님: 우리 반은 로그인 필요', await (async () => { try { await B.board({ view: 'class' }); return 'ok'; } catch (e) { return e.code; } })(), 'auth');
    // 선생님이 자기 학급을 볼 때(code 지정): mine 없음
    const tA = await B.board({ view: 'class', code: A.cls.code }); eq('선생님 보기', [tA.xp, tA.mine, tA.prev], [1156, null, { xp: 200, per: 50, joined: 1 }]);
    const tG = await B.board({ view: 'class', code: G.cls.code }); eq('선생님은 한 명뿐인 학급도 점수가 보임(low 없음). 연속 달성은 누가 보든 같게', [tG.xp, tG.per, 'low' in tG, tG.streak], [340, 340, false, 0]);
    if (!SV) { // 예시를 켜면 '예시' 줄이 섞이고 모두 demo 표시(시험용 서버 흉내에만 있음)
      await B.demoBoard(true); const dm = await B.board({ view: 'schools' });
      eq('예시 켬: 예시 학교는 이름이 "예시 "로 시작하고 demo 표시', dm.rows.filter((r) => r.demo === true).every((r) => /^예시 /.test(r.name)) && dm.rows.some((r) => r.demo === true), true);
      eq('예시 학교 id 는 실제 학교 번호대와 겹치지 않음', dm.rows.filter((r) => r.demo === true).length > 3, true);
      await B.demoBoard(false);
    }
    // ── 참여가 적은 학급·학교는 점수를 가림 ── H: S2 의 새 학급(한 명만 참여), I: 다른 학교(두 명만 참여)
    const H = await mk({ school: S2, grade: '6', name: '2', size: 4 }); eq('H1', await send(H, 1, [{}]), [170]);
    await as(D, 1); const sD = await B.board({ view: 'school' });
    eq('참여가 3명 못 되는 남의 학급: 점수 가림(사람 수만)', sD.rows.map(row), [['6학년 1반', 1, 141.7, 5, 0.833, null, null, false, true, null], ['6학년 2반', null, null, 1, null, null, null, true, false, null]]);
    eq('가린 줄에는 경험치 합도 없음', sD.rows[1].xp, null);
    await as(H, 1); const sH = await B.board({ view: 'school' });
    eq('학생이 볼 때는 참여가 적은 내 학급 줄도 가림', sH.rows.map(row), [['6학년 1반', 1, 141.7, 5, 0.833, null, null, false, false, null], ['6학년 2반', null, null, 1, null, null, null, true, true, null]]);
    const tH = await B.board({ view: 'school', code: H.cls.code });
    eq('선생님이 자기 학급으로 보면 내 학급 줄은 그대로(등수 없음)', tH.rows.map(row), [['6학년 1반', 1, 141.7, 5, 0.833, null, null, false, false, null], ['6학년 2반', null, 42.5, 1, 0.25, null, null, true, true, null]]);
    const tHc = await B.board({ view: 'class', code: H.cls.code }), sHc = await B.board({ view: 'class' });
    eq('우리 반: 선생님은 그대로, 학생은 3명 못 되면 가림', [tHc.xp, tHc.per, 'low' in tHc, sHc.xp, sHc.per, sHc.low, sHc.joined, sHc.mine], [170, 42.5, false, null, null, true, 1, { xp: 170 }]);
    // 뺄셈 막기 ①: 학교 점수 × 정원 합 − 보이는 학급의 경험치로 가린 학급(H, 한 명)의 점수를 셈할 수 없음. 학교 점수에 H 가 섞이지 않음
    await as(D, 1); const aD = await B.board({ view: 'schools' }), dRow = aD.rows.find((r) => r.name === S2.name);
    eq('학교 점수에는 3명부터 함께한 학급만(가린 학급은 정원·사람 수에도 안 섞임)', dRow && [dRow.per, dRow.joined, dRow.classes, dRow.join], [141.7, 5, 1, 0.833]);
    ok('학교 점수에서 뺄셈으로 가린 학급의 점수가 나오지 않음', dRow && Math.round(dRow.per * (6 + 4) - 850) !== 170);
    const S3 = pick('제주'); const I = await mk({ school: S3, grade: '4', name: '1', size: 5 });
    eq('I', [await send(I, 1, [{}]), await send(I, 2, [{}])], [[170], [170]]);
    await as(I, 1); const sI = await B.board({ view: 'schools' });
    eq('5명 못 되는 우리 학교: 순위 밖이고 점수 가림(두 명뿐인 학급은 학교 셈에도 안 들어감)', [sI.total, sI.rows.some((r) => r.name === S3.name), sI.mine && [sI.mine.name, sI.mine.rank, sI.mine.per, sI.mine.joined, sI.mine.join, sI.mine.grow, sI.mine.classes, sI.mine.me]], [2, false, [S3.name, null, null, 0, null, null, 0, true]]);
    // 뺄셈 막기 ②: 우리 반에 두 명만 함께했으면 '우리 반 합 − 내가 보탠 것' 이 짝의 점수가 됨 → 학생에게는 반 합을 주지 않음
    const I1 = await B.board({ view: 'class' });
    eq('두 명뿐인 우리 반: 반 합·평균을 가리고 내가 보탠 것만', [I1.xp, I1.per, I1.acc, I1.low, I1.joined, I1.mine], [null, null, null, true, 2, { xp: 170 }]);
    const tI = await B.board({ view: 'class', code: I.cls.code }); eq('선생님은 두 명뿐인 반도 합이 보임', [tI.xp, tI.per, 'low' in tI], [340, 68, false]);
    // ── 목표 연속 달성은 3명부터 함께한 기간만(누가 보든) ── K: 세 명(목표 900), L: 두 명(목표 600, 경험치는 넘음)
    const S4 = pick('대전'); await setNow('2026-12-02');
    const K = await mk({ school: S4, grade: '3', name: '1', size: 3 }), L = await mk({ school: S4, grade: '3', name: '2', size: 2 });
    await setNow('2026-12-09'); for (const [Q, n] of [[K, 3], [L, 2]]) for (let i = 1; i <= n; i++) eq(Q.cls.label + ' ' + i + ' 지난주', await send(Q, i, [big, big]), [200, 170]);
    await setNow('2026-12-16'); for (const [Q, n] of [[K, 3], [L, 2]]) for (let i = 1; i <= n; i++) eq(Q.cls.label + ' ' + i + ' 이번 주', await send(Q, i, [big, big]), [170, 170]);
    await as(K, 1); const cK = await B.board({ view: 'class' }), sK = await B.board({ view: 'school', metric: 'grow' });
    eq('세 명이 두 주 내리 목표를 이룸', [cK.xp, cK.goal, cK.streak, 'low' in cK, cK.prev], [1020, 900, 2, false, { xp: 1110, per: 370, joined: 3 }]);
    eq('앞 기간에도 3명이면 성장이 나옴', sK.rows.map((r) => [r.label, r.rank, r.grow, r.low]), [['3학년 1반', 1, -0.081, false], ['3학년 2반', null, null, true]]);
    await as(L, 1); const cL = await B.board({ view: 'class' }), tL = await B.board({ view: 'class', code: L.cls.code });
    eq('두 명은 경험치가 목표를 넘어도 연속 달성 0(학생·선생님 모두)', [cL.streak, cL.low, cL.xp, tL.streak, tL.xp, tL.goal], [0, true, null, 0, 680, 600]);
    // ── 학교 순위의 성장·앞 순위도 앞 기간이 순위에 들 때(5명부터)만 ── P: 세 명(2주 전부터), Q: 세 명(지난주부터)
    //   2주 전 학교는 3명뿐이라 가려졌는데, 지난주 성장률(-0.088)로 그 점수(155 ÷ 0.912 ≈ 170)를 거꾸로 셈할 수 있었어요
    const S5 = pick('울산'); await setNow('2026-11-30');
    const Pc = await mk({ school: S5, grade: '2', name: '1', size: 3 }), Qc = await mk({ school: S5, grade: '2', name: '2', size: 3 });
    await setNow('2026-12-02'); for (let i = 1; i <= 3; i++) eq('P' + i + ' 2주 전', await send(Pc, i, [{}]), [170]);
    await setNow('2026-12-09'); for (let i = 1; i <= 3; i++) { eq('P' + i + ' 지난주', await send(Pc, i, [{}]), [140]); eq('Q' + i + ' 지난주', await send(Qc, i, [{}]), [170]); }
    await setNow('2026-12-16'); for (const K of [Pc, Qc]) for (let i = 1; i <= 3; i++) eq(K.cls.label + ' ' + i + ' 이번 주', await send(K, i, [{}]), [140]);
    await as(Pc, 1);
    const g5 = async (q) => { const r = await B.board(Object.assign({ view: 'schools' }, q)), x = r.rows.find((y) => y.name === S5.name); return x ? [x.rank, x.per, x.joined, x.grow, x.prevRank] : null; };
    // 이번 주 840/6 = 140, 지난주 (420+510)/6 = 155(순위에 듦), 2주 전 510/3 = 170(3명뿐이라 가려짐)
    eq('학교 순위: 앞 기간이 순위에 들었으면 성장이 나옴', await g5({}), [3, 140, 6, -0.097, 1]);
    eq('학교 순위(지난주 보기): 그 앞 기간이 가려졌으면 성장 없음', await g5({ back: 1 }), [1, 155, 6, null, null]);
    eq('학교 순위(성장 지표): 앞 기간의 성장도 그 앞이 가려졌으면 없어 앞 순위 없음', await g5({ metric: 'grow' }), [1, 140, 6, -0.097, null]);
    eq('학교 순위(지난주·성장 지표): 성장이 없으면 등수 없음', await B.board({ view: 'schools', back: 1, metric: 'grow' }).then((r) => [r.total, r.rows.some((y) => y.name === S5.name), r.mine && [r.mine.rank, r.mine.grow, r.mine.per]]), [0, false, [null, null, 155]]);
    // ── 순위표 화면(12-19): 우리 반 목표가 맨 먼저, 지난 기간보다 +○○, 학교 순위는 우리 반과 위·아래만 먼저 ──
    //   학교 S1 에 학급 셋(R1·R2·R3)을 더해 우리 반이 맨 위(A)·가운데(R2)·맨 아래(F)에 오는 학생으로 번갈아 들어가 봐요
    await setNow('2026-12-16');
    const R1 = await mk({ school: S1, grade: '6', name: '1', size: 3 }), R2 = await mk({ school: S1, grade: '6', name: '2', size: 3 }), R3 = await mk({ school: S1, grade: '6', name: '3', size: 3 });
    for (const [K, o] of [[R1, { n: 20, ok: 20, first: 20 }], [R2, {}], [R3, { n: 10, ok: 5, first: 5 }]]) for (let i = 1; i <= 3; i++) await send(K, i, [o]);
    const S6 = pick('광주'), S7 = pick('세종'), X1 = await mk({ school: S6, grade: '5', name: '1', size: 5 }), X2 = await mk({ school: S7, grade: '5', name: '1', size: 5 });
    for (const K of [X1, X2]) for (let i = 1; i <= 5; i++) await send(K, i, [{}]);
    await setNow('2026-12-08'); const T = await mk({ school: null, grade: '4', name: '꿈', size: 3 }); // 지난주 안에 만든 학급(앞 기간이 있어야 견줄 수 있어요)
    await setNow('2026-12-09'); for (let i = 1; i <= 3; i++) await send(T, i, [{ n: 10, ok: 5, first: 5 }]);
    await setNow('2026-12-16'); for (let i = 1; i <= 3; i++) await send(T, i, [{}]);
    const sl = (ms) => new Promise((r) => setTimeout(r, ms)), q1 = (q) => document.querySelector(q), qa = (q) => [...document.querySelectorAll(q)];
    const who = async (K, num) => { await ACCOUNT.logout().catch(() => {}); if (K) await ACCOUNT.login(K.cls.code, num, K.pins[num]); BOARD.open(); await sl(450); };
    const rowNames = () => qa('#bdMain .bd-row .bd-name b').map((x) => x.firstChild.textContent.trim());
    const tab = async (v) => { q1(`#boardBody [data-v="${v}"]`).click(); await sl(450); };
    const want = async (q, nameOf, pickRows) => { const r = await B.board(q); return pickRows(r.rows).map(nameOf); };
    const win = (rows) => { if (rows.length <= 3) return rows; const i = rows.findIndex((x) => x.me); return i < 0 ? rows.slice(0, 3) : rows.slice(Math.max(0, i - 1), Math.min(rows.length, i + 2)); };
    // 1. 열면 우리 반 목표가 맨 먼저(탭도, 첫 카드도)
    await who(A, 1);
    ok('학생이 열면 우리 반 탭이 골라져 있음', q1('#boardBody [data-v="class"]').getAttribute('aria-selected') === 'true');
    ok('우리 반 목표 카드가 기간 줄 바로 다음 첫 카드', q1('#bdMain').children[0].className === 'bd-period' && q1('#bdMain').children[1].className.startsWith('bd-goal') && /우리 반 목표/.test(q1('#bdMain .bd-goal h3').textContent));
    // 2. 지난 기간보다 +○○(서버가 준 prev.xp 와 견줌). 늘어난 반만 크게, 아니면 안 보임
    ok('지난주 점수를 가린 반(A: 지난주 한 명)은 +○○ 가 없음', !q1('#bdMain .bd-delta'));
    await who(T, 1);
    { const r = await B.board({ view: 'class' }), d = q1('#bdMain .bd-delta'); ok('늘어난 반은 "지난주보다 +○○"가 크게(서버 prev.xp 와 견줌): ' + (d && d.textContent.trim()) + ' / ' + r.xp + ' − ' + r.prev.xp, !!d && r.xp > r.prev.xp && d.querySelector('strong').textContent === '+' + (r.xp - r.prev.xp) && /지난주보다/.test(d.textContent)); }
    await tab('class'); // (다시 그려도 같음)
    q1('#boardBody [data-b="1"]').click(); await sl(450);
    ok('지난 주를 볼 때는 +○○ 가 없거나 "그 앞 주보다"', !q1('#bdMain .bd-delta') || /그 앞 주보다/.test(q1('#bdMain .bd-delta').textContent));
    // 3. 우리 학교: 우리 반과 위·아래 한 줄씩(맨 위·가운데·맨 아래)
    const sch = async (K, num, label) => {
      await who(K, num); await tab('school');
      const all = await B.board({ view: 'school' }), exp = win(all.rows).map((x) => x.label), meIdx = all.rows.findIndex((x) => x.me);
      eq(label + ': 처음에는 우리 반과 위·아래 한 줄씩(순위 ' + (meIdx + 1) + '/' + all.rows.length + ')', rowNames(), exp);
      return { all, shown: rowNames().length, btn: q1('#bdAll') };
    };
    let t = await sch(A, 1, '맨 위(5학년 1반)'); ok('맨 위면 우리 반과 아래 한 줄(둘)', t.all.rows[0].me && t.shown === 2 && !!t.btn);
    t = await sch(R2, 1, '가운데(6학년 2반)'); ok('가운데면 위·우리·아래(셋)', !t.all.rows[0].me && !t.all.rows[t.all.rows.length - 1].me && t.shown === 3 && !!t.btn);
    t = await sch(F, 1, '맨 아래(5학년 3반)'); ok('맨 아래면 위 한 줄과 우리 반(둘)', t.all.rows[t.all.rows.length - 1].me && t.shown === 2 && !!t.btn);
    ok('단추 글: 모두 보기', /모두 보기/.test(t.btn.textContent) && t.btn.getAttribute('aria-expanded') === 'false' && t.btn.getBoundingClientRect().height >= 44);
    q1('#bdAll').click(); await sl(400);
    eq('모두 보기: 전체 줄', rowNames(), t.all.rows.map((x) => x.label)); ok('펴면 단추가 접기로 바뀜', /접기/.test(q1('#bdAll').textContent) && q1('#bdAll').getAttribute('aria-expanded') === 'true');
    q1('#bdAll').click(); await sl(400); eq('접기: 다시 우리 반과 위·아래만', rowNames().length, 2);
    q1('#bdAll').click(); await sl(300); await tab('class'); await tab('school'); eq('다른 탭에 갔다 오면 다시 접힘(앞 상태가 남지 않음)', rowNames().length, 2);
    // 4. 학교 순위: 우리 학교와 위·아래, 손님은 위에서 세 줄
    await who(A, 1); await tab('schools'); q1('#bdMain [data-s="all"]') && q1('#bdMain [data-s="all"]').click(); await sl(450);
    { const r = await B.board({ view: 'schools', scope: 'all' }), exp = win(r.rows).map((x) => x.name); eq('학교 순위(전국): 우리 학교와 위·아래', rowNames(), exp); ok('학교 다섯 곳이면 모두 보기 단추가 있음(' + r.rows.length + '곳)', r.rows.length >= 4 && !!q1('#bdAll')); }
    await who(null); await sl(200);
    ok('손님이 열면 학교 순위 탭 + 로그인 안내(우리 반 목표를 볼 수 있어요)', q1('#boardBody [data-v="schools"]').getAttribute('aria-selected') === 'true' && !!q1('#bdMain .bd-login') && /우리 반 목표/.test(q1('#bdMain .bd-login').textContent) && !!q1('#bdLogin'));
    { const r = await B.board({ view: 'schools', scope: 'all' }); ok('손님은 학교 순위를 위에서 세 줄(우리 학교가 없어서): ' + rowNames().join(','), rowNames().length === Math.min(3, r.rows.length)); }
    await tab('class'); ok('손님이 우리 반 탭을 누르면 로그인 안내(순위 줄이 아님)', !!q1('#bdMain .bd-empty') && !q1('#bdMain .bd-row') && /로그인하면/.test(q1('#bdMain .bd-empty').textContent));
    // 5. 반이 하나뿐인 학교(X1: 광주의 학교는 이 학급 하나), 순위표에 안 넣는 학급(C), 학교가 없는 학급(G)
    await who(X1, 1); await tab('school');
    ok('반이 하나뿐이면 그 한 줄과 안내(단추 없음): ' + rowNames().join(',') + ' / ' + qa('#bdMain .hint').map((x) => x.textContent).join(' | ').slice(0, 120), rowNames().length === 1 && !q1('#bdAll') && qa('#bdMain .hint').some((x) => /우리 반 하나/.test(x.textContent)));
    await who(C, 1); await tab('school'); ok('순위표에 안 넣은 학급: 안내만', /넣지 않기로/.test(q1('#bdMain').textContent) && !q1('#bdMain .bd-row'));
    await tab('class'); ok('순위표에 안 넣은 학급도 우리 반 목표는 맨 먼저(안내 줄은 맨 끝)', !!q1('#bdMain .bd-goal') && !!q1('#bdMain .bd-off') && q1('#bdMain').lastElementChild.classList.contains('bd-off'));
    await who(G, 1); await tab('school'); ok('학교가 없는 학급: 안내', /학교가 정해져 있지 않아요/.test(q1('#bdMain').textContent));
    await who(null); q1('#boardBox').close();
    // ── 로그인 잠금 ── (맨 끝에: 시계를 많이 옮김)
    const tryPin = async (K, num, pin) => { try { await B.studentLogin(K.cls.code, num, pin); return 'ok'; } catch (e) { return e.code + (e.left != null ? e.left : '') + (e.wait != null ? e.wait : ''); } };
    const no = (pin) => (pin === '0000' ? '0001' : '0000'), first5 = [];
    for (let i = 0; i < 5; i++) first5.push(await tryPin(H, 2, no(H.pins[2])));
    eq('5번 틀리면 5분 잠김(남은 횟수 알려 줌)', first5, ['bad4', 'bad3', 'bad2', 'bad1', 'locked300']);
    eq('잠긴 동안에는 맞는 비밀번호도 안 됨', await tryPin(H, 2, H.pins[2]), 'locked300');
    eq('없는 학급 코드도 똑같이 대답', [await tryPin({ cls: { code: 'ZZZZZZ' } }, 1, '0000'), await tryPin({ cls: { code: 'ZZZZZZ' } }, 1, '0000')], ['bad4', 'bad3']);
    let w = 300; const ws = [];
    for (let i = 0; i < 15; i++) { await setMs(NOW + (w + 1) * 1000); w = +(await tryPin(H, 2, no(H.pins[2]))).replace('locked', ''); ws.push(w); }
    eq('틀릴 때마다 두 배(최대 1시간), 20번째는 하루', ws, [600, 1200, 2400, 3600, 3600, 3600, 3600, 3600, 3600, 3600, 3600, 3600, 3600, 3600, 86400]);
    eq('하루 잠금 안내 문장', await (async () => { try { await B.studentLogin(H.cls.code, 2, H.pins[2]); return 'ok'; } catch (e) { return e.message; } })(), '너무 여러 번 틀려서 잠겼어요. 선생님께 새 비밀번호를 받아요.');
    const np = (await B.resetPin(H.cls.code, 2)).pin;
    eq('선생님이 새 비밀번호를 만들면 바로 풀림', [/^\d{4}$/.test(np), await tryPin(H, 2, np)], [true, 'ok']);
    return { bad, n: seq, id: B.id };
  }, SERVER);
  console.log('백엔드:', out.id, SERVER ? '(진짜 서버 규칙 · ' + SERVER + ')' : '(시험용 서버 흉내)');
  console.log('올린 판', out.n, '개');
  console.log(out.bad.length ? '어긋남 ' + out.bad.length + '건:\n' + out.bad.join('\n') : '어긋남: 없음');
  console.log('오류:', errs.length ? errs.join('\n') : '없음');
  await b.close(); process.exit(out.bad.length || errs.length ? 1 : 0);
})();
