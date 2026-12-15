// 12-15 순위표 셈 점검: 시험용 서버 흉내(js/account.js 의 MockBackend)가 server/CONTRACT.md 의 셈법대로 답하는지 숫자로 맞춰 봄
//   - 판 경험치 규칙(PROG.xpOf): 기본·끝까지·첫 도전·오늘의 문제·다시 풀기 반·5판째 반·함께 하기 상한·빈 지도
//   - 우리 반: 하루 500 상한, 한 사람 평균, 함께한 친구, 한 번에 맞힌 비율(문제 100개부터), 목표·연속 달성, 함께 찾은 곳, 지난 기간
//   - 우리 학교: 3명 미만 학급은 순위 밖, 동점은 같은 등수, 지표별 등수, 순위표를 끈 학급(off), 학교 없는 학급
//   - 학교 순위: 순위표 학급만·목록에 있는 학교만, 5명 미만 학교는 순위 밖, 시도 범위, 손님도 볼 수 있음
//   - 같은 판을 두 번 올려도 한 번만, 너무 빠른 판·꼴이 틀린 판은 거절
// 사용: (저장소 폴더에서) python3 -m http.server 8140 을 켠 뒤 node tests/board_test.js
const { chromium } = require('playwright');
const PORT = process.env.MMK_PORT || 8140;
(async () => {
  const b = await chromium.launch(); const p = await b.newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && errs.push(m.text()));
  await p.goto(`http://localhost:${PORT}/index.html`); await p.waitForTimeout(1500);
  const out = await p.evaluate(async () => {
    const bad = [], eq = (m, got, want) => { if (JSON.stringify(got) !== JSON.stringify(want)) bad.push(`${m}: ${JSON.stringify(got)} ≠ ${JSON.stringify(want)}`); };
    const B = ACCOUNT.backend, X = (i, c) => PROG.xpOf(i, Object.assign({ firstGame: false, firstDaily: false, reps: 0 }, c)).xp;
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
    const KST = 9 * 3600e3, at = (s) => Date.parse(s + 'T12:00:00Z') - KST; let NOW = at('2026-11-25'); B._now = () => NOW;
    await B.demoBoard(false);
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
    NOW = at('2026-12-02'); eq('G 2주 전', await send(G, 1, [{ n: 20, ok: 20, first: 20 }, { n: 20, ok: 20, first: 20 }]), [200, 170]);
    NOW = at('2026-12-09'); eq('G 지난주', await send(G, 1, [big, big]), [170, 170]);
    eq('A1 지난주(첫 도전 +30)', await send(A, 1, [big]), [200]);
    NOW = at('2026-12-14'); eq('A1 월요일 5판(5판째 반)', await send(A, 1, [big, big, big, big, big]), [170, 170, 170, 170, 85]);
    NOW = at('2026-12-16');
    eq('A1 수요일 새 놀이', await send(A, 1, [{ game: 'quiz', kind: 'clue', g: ['11', '26'], u: ['11110'] }]), [170]);
    eq('A2', await send(A, 2, [{ ok: 6, first: 4, g: ['11', '41'], u: ['41111', '11110'] }]), [114]);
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
    eq('우리 반 지난주', cA.prev, { xp: 200, per: 50, joined: 1 });
    eq('함께 찾은 곳', cA.found, { korea: { g: 3, u: 2 }, world: { g: 0, u: 0 } });
    eq('내가 보탠 경험치(하루 500 상한)', cA.mine, { xp: 840 });
    eq('학급 정보', cA.cls, { label: '5학년 1반', size: 4, school: { id: S1.id, name: S1.name }, board: true });
    const cAm = await B.board({ view: 'class', period: 'month' });
    eq('월간', [cAm.period.from, cAm.period.to, cAm.period.left, cAm.xp, cAm.goal], ['2026-12-01', '2026-12-31', 16, 1356, 4800]);
    const cAb = await B.board({ view: 'class', back: 1 });
    eq('지난 주 보기', [cAb.period.from, cAb.period.left, cAb.xp, cAb.per, cAb.joined, cAb.mine], ['2026-12-07', 0, 200, 50, 1, { xp: 200 }]);
    // ── 우리 학교(A1) ──
    const row = (r) => [r.label, r.rank, r.per, r.joined, r.join, r.acc, r.grow, r.low, r.me, r.prevRank];
    const sA = await B.board({ view: 'school' });
    eq('우리 학교 머리', [sA.school, sA.metric, sA.off], [{ id: S1.id, name: S1.name }, 'xp', undefined]);
    eq('우리 학교 줄(동점은 같은 등수, 끈 학급은 안 나옴)', sA.rows.map(row), [['5학년 1반', 1, 289, 3, 0.75, 0.779, 4.78, false, true, null], ['5학년 2반', 2, 102, 3, 0.6, null, null, false, false, null], ['5학년 3반', 2, 102, 3, 0.6, null, null, false, false, null]]);
    eq('지표: 한 번에 맞힌 비율', (await B.board({ view: 'school', metric: 'acc' })).rows.map((r) => [r.label, r.rank]), [['5학년 1반', 1], ['5학년 2반', null], ['5학년 3반', null]]);
    eq('지표: 성장', (await B.board({ view: 'school', metric: 'grow' })).rows.map((r) => [r.label, r.rank, r.grow]), [['5학년 1반', 1, 4.78], ['5학년 2반', null, null], ['5학년 3반', null, null]]);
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
    eq('목표 연속 달성 3주', [cG.xp, cG.goal, cG.streak, cG.acc], [340, 300, 3, null]);
    // 손님
    await B.studentLogout();
    eq('손님: 학교 순위는 보임', (await B.board({ view: 'schools' })).total, 2);
    eq('손님: 우리 반은 로그인 필요', await (async () => { try { await B.board({ view: 'class' }); return 'ok'; } catch (e) { return e.code; } })(), 'auth');
    // 선생님이 자기 학급을 볼 때(code 지정): mine 없음
    const tA = await B.board({ view: 'class', code: A.cls.code }); eq('선생님 보기', [tA.xp, tA.mine], [1156, null]);
    // 예시를 켜면 '예시' 줄이 섞이고 모두 demo 표시
    await B.demoBoard(true); const dm = await B.board({ view: 'schools' });
    eq('예시 켬: 예시 학교는 이름이 "예시 "로 시작하고 demo 표시', dm.rows.filter((r) => r.demo === true).every((r) => /^예시 /.test(r.name)) && dm.rows.some((r) => r.demo === true), true);
    eq('예시 학교 id 는 실제 학교 번호대와 겹치지 않음', dm.rows.filter((r) => r.demo === true).length > 3, true);
    await B.demoBoard(false);
    return { bad, n: seq };
  });
  console.log('올린 판', out.n, '개');
  console.log(out.bad.length ? '어긋남 ' + out.bad.length + '건:\n' + out.bad.join('\n') : '어긋남: 없음');
  console.log('오류:', errs.length ? errs.join('\n') : '없음');
  await b.close(); process.exit(out.bad.length || errs.length ? 1 : 0);
})();
