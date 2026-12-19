#!/usr/bin/env node
// 서버 규칙 점검(로컬): server/sql/*.sql 을 로컬 PostgreSQL 에 올리고 server/test/shim.js(Supabase 흉내)를 거쳐 불러 봐요.
//   권한(표를 직접 못 봄·선생님 함수는 로그인한 사람만) · 로그인 잠금 · 세션 · 남의 학급 못 건드림 · 판 살피기 · 판 경험치가 화면과 같은지 ·
//   순위표에 누가 보이는지 · 오래된 것 치우기 · 선생님 탈퇴
// 쓰기: server/test/run.sh  (DB 만들기 → 흉내 서버 켜기 → 이 파일 → tests/board_test.js 를 서버 쪽으로 한 번 더)
"use strict";
const fs = require("fs"), path = require("path");
const U = process.env.MMK_SERVER || "http://127.0.0.1:8150", KEY = process.env.MMK_KEY || "sb_publishable_local_test_key";
const bad = []; let checks = 0;
const canon = (v) => (Array.isArray(v) ? v.map(canon) : v && typeof v === "object" ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, canon(v[k])])) : v);
const eq = (m, got, want) => { checks++; if (JSON.stringify(canon(got)) !== JSON.stringify(canon(want))) bad.push(`${m}: ${JSON.stringify(got)} ≠ ${JSON.stringify(want)}`); };
const ok = (m, cond, info) => { checks++; if (!cond) bad.push(`${m}${info === undefined ? "" : ": " + JSON.stringify(info)}`); };

async function post(p, body, o = {}) {
  const h = { "content-type": "application/json" };
  if (o.key !== null) { h.apikey = o.key || KEY; h.authorization = "Bearer " + (o.bearer || o.key || KEY); }
  if (o.ip) h["x-test-ip"] = o.ip;
  const r = await fetch(U + p, { method: "POST", headers: h, body: JSON.stringify(body || {}) });
  let j = null; try { j = await r.json(); } catch {}
  return { status: r.status, j };
}
// 서버 함수 부르기 → { ok } | { err } | { http, code, message }
const rpc = async (fn, args, o) => { const r = await post("/rest/v1/rpc/" + fn, args, o); return r.status === 200 ? r.j : { http: r.status, ...(r.j || {}) }; };
const E = (r) => (r && r.err ? r.err.code : r && r.http ? "http" + r.http : "ok"); // 결과를 한 낱말로
const sql = async (s, role) => { const r = (await post("/_test/sql", { sql: s, role })).j; return r.err ? { err: r.err.code } : JSON.parse(r.val); };
const one = async (s) => { const v = await sql(`select to_jsonb((${s}))`); if (v && v.err) throw new Error(s + " → " + v.err); return v; };
const exec = async (s) => { const r = (await post("/_test/exec", { sql: s })).j; if (r.err) throw new Error(s + " → " + r.err.message); };
let NOW = Date.parse("2026-12-16T03:00:00Z"); // 수요일 낮 12시(한국)
const clock = async (ms) => { NOW = ms; await post("/_test/now", { ms }); };
const tick = (s) => clock(NOW + s * 1000);
const cfg = (k, v) => exec(`update mmk.cfg set v = ${+v} where k = '${k}';`);
async function teacher(email) { // 구글 로그인 흉내(PKCE): code 를 받아 verifier 와 함께 세션으로 바꿈
  const v = require("crypto").randomBytes(48).toString("base64url"), ch = require("crypto").createHash("sha256").update(v).digest("base64url");
  const r = await fetch(U + "/auth/v1/authorize?provider=google&code_challenge_method=s256&code_challenge=" + ch + "&_email=" + encodeURIComponent(email) + "&redirect_to=" + encodeURIComponent("http://localhost:8140/"), { redirect: "manual" });
  const code = new URL(r.headers.get("location")).searchParams.get("code");
  const s = (await post("/auth/v1/token?grant_type=pkce", { auth_code: code, code_verifier: v })).j;
  return { bearer: s.access_token };
}
let seq = 0;
const play = (o) => Object.assign({ id: "server-test-" + String(++seq).padStart(8, "0"), at: NOW, game: "find", kind: "pos", atlas: "korea", lv: 1, n: 10, ok: 10, first: 10, fill: null,
  quit: false, retry: false, team: false, daily: false, ms: 60000, g: [], u: [] }, o);

(async () => {
  await clock(NOW);
  // ── 가. 권한: 표와 속 함수는 바깥 역할이 건드릴 수 없음 ──
  for (const role of ["anon", "authenticated"]) {
    eq(`${role}: 학생 표를 직접 못 봄`, await sql("select count(*) from mmk.students", role), { err: "42501" });
    eq(`${role}: 세션 표를 직접 못 봄`, await sql("select count(*) from mmk.sessions", role), { err: "42501" });
    eq(`${role}: 속 함수를 직접 못 부름`, await sql("select mmk.login('AAAAAA', 1, '1234')", role), { err: "42501" });
    eq(`${role}: 조절값을 못 봄`, await sql("select mmk.cfg('session_h')", role), { err: "42501" });
    eq(`${role}: 치우기 함수를 못 부름`, await sql("select mmk.cleanup()", role), { err: "42501" });
    eq(`${role}: 선생님 접속기록을 못 보고 못 적음`, [await sql("select count(*) from mmk.tlog", role), await sql("select mmk.tlog_add('00000000-0000-0000-0000-000000000000', 'open')", role)], [{ err: "42501" }, { err: "42501" }]);
    eq(`${role}: auth.users 를 못 봄`, await sql("select count(*) from auth.users", role), { err: "42501" });
  }
  eq("anon: 선생님 함수는 못 부름(권한 없음)", (await rpc("mmk_classes", {})).http, 401);
  eq("anon: 학급 만들기 못 부름", (await rpc("mmk_class_create", { school: null, grade: "5", name: "1", size: 3, board: true })).http, 401);
  eq("열쇠 없이는 아무것도 못 부름", (await rpc("mmk_login", { code: "AAAAAA", num: 1, pin: "1234" }, { key: null })).http, 401);
  eq("없는 함수", (await rpc("mmk_nope", {})).http, 404);
  const pub = "from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname like 'mmk\\_%'";
  ok("바깥 문 함수가 있음", (await one(`select count(*) ${pub}`)) >= 17);
  eq("바깥 문 함수는 모두 security definer + search_path 비움", await one(`select count(*) ${pub} and not (p.prosecdef and coalesce(p.proconfig, '{}') @> array['search_path=""'])`), 0);
  eq("바깥 문 함수는 모두 VOLATILE(POST 로만 불림)", await one(`select count(*) ${pub} and p.provolatile <> 'v'`), 0);
  eq("바깥 문 함수에 PUBLIC 실행 권한 없음", await one(`select count(*) ${pub} and exists (select 1 from aclexplode(p.proacl) a where a.grantee = 0)`), 0);
  eq("속 함수(mmk)에 PUBLIC·anon·authenticated 실행 권한 없음", await one(`select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'mmk'
    and exists (select 1 from aclexplode(p.proacl) a where a.grantee = 0 or a.grantee in (select oid from pg_roles where rolname in ('anon', 'authenticated')))`), 0);
  eq("속 함수는 definer 가 아님(문을 거쳐서만 높은 권한)", await one("select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'mmk' and p.prosecdef"), 0);
  eq("mmk 표에 바깥 역할 권한 없음", await one("select count(*) from information_schema.role_table_grants where table_schema = 'mmk' and grantee in ('anon', 'authenticated', 'PUBLIC')"), 0);
  eq("mmk 표는 모두 RLS 켜짐", await one("select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'mmk' and c.relkind = 'r' and not c.relrowsecurity"), 0);
  eq("mmk 스키마 사용 권한 없음", await one("select has_schema_privilege('anon', 'mmk', 'usage') or has_schema_privilege('authenticated', 'mmk', 'usage')"), false);
  eq("학생 함수는 anon 도 부를 수 있음", await one("select has_function_privilege('anon', 'public.mmk_login(text, integer, text)', 'execute')"), true);
  eq("같은 이름의 바깥 문 함수는 하나씩(PostgREST 가 고를 수 있게. 예전 두 칸짜리 mmk_push 는 지움)", await one(`select count(*) from (select p.proname ${pub} group by p.proname having count(*) > 1) x`), 0);
  eq("올리기는 판 번호(base)를 받음", await one("select count(*) from pg_proc where oid = 'public.mmk_push(text, jsonb, integer)'::regprocedure"), 1);
  eq("선생님 함수는 anon 이 못 부름", await one(`select count(*) ${pub} and p.proname not in ('mmk_login','mmk_resume','mmk_logout','mmk_pull','mmk_push','mmk_play','mmk_board','mmk_report') and has_function_privilege('anon', p.oid, 'execute')`), 0);

  // ── 나. 선생님·학급 ──
  const t1 = await teacher("kim@school.test"), t2 = await teacher("lee@example.com");
  eq("확인된 도메인 선생님", (await rpc("mmk_teacher", {}, t1)).ok, { signedIn: true, email: "kim@school.test", verified: true });
  eq("그 밖의 주소는 확인 전", (await rpc("mmk_teacher", {}, t2)).ok, { signedIn: true, email: "lee@example.com", verified: false });
  const un = { bearer: (await post("/_test/unconfirmed", { email: "nobody@school.test" })).j.access_token };
  eq("전자우편을 확인하지 않은 사용자는 선생님이 아님", [(await rpc("mmk_teacher", {}, un)).ok, E(await rpc("mmk_classes", {}, un)), E(await rpc("mmk_class_create", { school: null, grade: "", name: "x", size: 1, board: true }, un))], [{ signedIn: false }, "auth", "auth"]);
  const S = await one("select jsonb_build_object('id', id, 'name', name, 'sido', sido, 'sgg', sgg) from mmk.schools where name = '서울교동초등학교'");
  const mk = async (t, o) => rpc("mmk_class_create", Object.assign({ school: { id: S.id }, grade: "5", name: "1", size: 3, board: true }, o), t);
  const A = (await mk(t1, { school: { id: S.id, name: "가짜 이름", sido: "가짜도" } })).ok;
  eq("학급 꼴", [A.cls.label, A.cls.size, A.cls.board, A.cls.year, /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/.test(A.cls.code)], ["5학년 1반", 3, true, 2026, true]);
  eq("학교 이름·시도는 서버 표에서(화면이 보낸 것은 안 믿음)", A.cls.school, { id: S.id, name: S.name, sido: S.sido, sgg: S.sgg });
  eq("비밀번호 3개, 4자리, 뻔한 것 없음", [Object.keys(A.pins), Object.values(A.pins).every((p) => /^\d{4}$/.test(p) && !/^(\d)\1{3}$/.test(p) && !"0123456789".includes(p) && !"9876543210".includes(p))], [["1", "2", "3"], true]);
  eq("비밀번호는 bcrypt 해시로만", await one(`select bool_and(pin_hash ~ '^\\$2a\\$08\\$' and pin_hash <> all (array['${Object.values(A.pins).join("','")}'])) from mmk.students where code = '${A.cls.code}'`), true);
  eq("만들기: 틀린 값", [E(await mk(t1, { size: 0 })), E(await mk(t1, { size: 61 })), E(await mk(t1, { name: "  " })), E(await mk(t1, { school: { id: "B999999999" } })), E(await mk(t1, { school: { custom: true, name: " " } }))], ["invalid", "invalid", "invalid", "invalid", "invalid"]);
  const X1 = (await mk(t1, { school: { name: "새솔<b>배움터", custom: true }, grade: "", name: " <i>누리</i>\n " })).ok, X2 = (await mk(t1, { school: { name: "새솔b배움터", custom: true }, name: "2" })).ok, X3 = (await mk(t2, { school: { name: "새솔b배움터", custom: true }, name: "2" })).ok;
  eq("꺾쇠·줄바꿈은 지움", [X1.cls.label, X1.cls.school.name, X1.cls.school.custom, /^X[0-9a-f]{20}$/.test(X1.cls.school.id)], ["i누리/i반", "새솔b배움터", true, true]);
  eq("직접 쓴 학교: 같은 선생님·같은 이름이면 같은 id, 다른 선생님이면 다른 id", [X1.cls.school.id === X2.cls.school.id, X1.cls.school.id === X3.cls.school.id], [true, false]);
  const c = A.cls.code;
  eq("남의 학급은 못 건드림", [E(await rpc("mmk_roster", { code: c }, t2)), E(await rpc("mmk_pin_reset", { code: c, num: 1 }, t2)), E(await rpc("mmk_pins_reset", { code: c }, t2)), E(await rpc("mmk_class_update", { code: c, patch: { name: "9" } }, t2)),
    E(await rpc("mmk_students_add", { code: c, n: 1 }, t2)), E(await rpc("mmk_board", { token: null, q: { view: "class", code: c } }, t2))], Array(6).fill("forbidden"));
  eq("없는 코드도 남의 학급과 같은 대답(코드가 있는지 떠볼 수 없음)", [E(await rpc("mmk_roster", { code: "ZZZZZZ" }, t2)), E(await rpc("mmk_class_delete", { code: "ZZZZZZ" }, t2)), E(await rpc("mmk_class_delete", { code: c }, t2))], ["forbidden", "ok", "ok"]);
  eq("남이 지우기를 불러도 학급은 그대로", await one(`select count(*) from mmk.classes where code = '${c}'`), 1);
  eq("내 학급 목록에는 내 것만", [(await rpc("mmk_classes", {}, t1)).ok.map((x) => x.code).sort(), (await rpc("mmk_classes", {}, t2)).ok.map((x) => x.code)], [[A.cls.code, X1.cls.code, X2.cls.code].sort(), [X3.cls.code]]);
  const add = (await rpc("mmk_students_add", { code: c, n: 2 }, t1)).ok;
  eq("번호 더하기", [add.cls.size, Object.keys(add.pins), E(await rpc("mmk_students_add", { code: c, n: 56 }, t1)), E(await rpc("mmk_students_add", { code: c, n: 0 }, t1))], [5, ["4", "5"], "limit", "limit"]);
  Object.assign(A.pins, add.pins);
  eq("고치기", [(await rpc("mmk_class_update", { code: c, patch: { grade: "5~6", name: "가람", board: false } }, t1)).ok.label, (await rpc("mmk_class_update", { code: c, patch: { grade: "5", name: "1", board: true } }, t1)).ok.label, E(await rpc("mmk_class_update", { code: c, patch: { name: "" } }, t1)), E(await rpc("mmk_class_update", { code: c, patch: { school: { id: "B000000000" } } }, t1))], ["5~6학년 가람반", "5학년 1반", "invalid", "invalid"]);
  await cfg("teacher_classes_unverified", 2);
  eq("확인 전 선생님은 학급 수가 적게", [E(await mk(t2, { name: "3" })), (await mk(t2, { name: "4" })).err], ["ok", { code: "limit", msg: "학급은 2개까지 만들 수 있어요." }]);
  await cfg("teacher_classes_unverified", 20);

  // ── 다. 학생 로그인·세션·잠금 ──
  const login = (code, num, pin, ip) => rpc("mmk_login", { code, num, pin }, { ip: ip || "198.51.100.1" });
  const a1 = (await login(c, 1, A.pins[1])).ok;
  eq("로그인 꼴", [a1.uid, a1.code, a1.num, a1.className, a1.school, /^[0-9a-f]{64}$/.test(a1.token), a1.exp - NOW], [c + "-1", c, 1, "5학년 1반", { id: S.id, name: S.name }, true, 12 * 3600e3]);
  eq("세션은 토큰의 해시로만 둠", [await one(`select count(*) from mmk.sessions where encode(th, 'hex') = '${a1.token}'`), await one(`select count(*) from mmk.sessions where th = sha256(convert_to('${a1.token}', 'UTF8'))`)], [0, 1]);
  eq("소문자·빈칸 섞인 학급 코드도 됨", E(await login(" " + c.toLowerCase() + " ", 1, A.pins[1])), "ok");
  eq("꼴이 틀린 값은 세지 않고 거절", [E(await login("abc", 1, "1234")), E(await login(c, 0, "1234")), E(await login(c, 100, "1234")), E(await login(c, 1, "12a4")), E(await login("'; drop table mmk.students; --", 1, "1234")), await one(`select count(*) from mmk.login_fail where n > 0`)], ["bad", "bad", "bad", "bad", "bad", 0]);
  const wrong = (pin) => (pin === "0000" ? "0001" : "0000");
  const seqOf = async (code, num, n, ip) => { const out = []; for (let i = 0; i < n; i++) { const r = await login(code, num, wrong(code === c ? A.pins[num] : ""), ip); out.push(r.err.code + (r.err.left != null ? r.err.left : "") + (r.err.wait != null ? r.err.wait : "")); } return out; };
  eq("5번 틀리면 잠김(남은 횟수 알려 줌)", await seqOf(c, 2, 5), ["bad4", "bad3", "bad2", "bad1", "locked300"]);
  eq("없는 학급·번호도 똑같이 대답", [await seqOf("ZZZZZZ", 7, 5), await seqOf(c, 9, 5)], [["bad4", "bad3", "bad2", "bad1", "locked300"], ["bad4", "bad3", "bad2", "bad1", "locked300"]]);
  await tick(100);
  eq("잠긴 동안에는 맞는 비밀번호도 거절(남은 시간)", (await login(c, 2, A.pins[2])).err, { code: "locked", wait: 200 });
  eq("선생님 화면에 잠김 표시", (await rpc("mmk_roster", { code: c }, t1)).ok.map((r) => [r.num, r.locked]), [[1, false], [2, true], [3, false], [4, false], [5, false]]);
  const waits = [];
  for (let i = 0; i < 14; i++) { await tick((waits[waits.length - 1] || 300) + 1); waits.push((await login(c, 2, wrong(A.pins[2]))).err.wait); } // 6번째~19번째
  eq("틀릴 때마다 두 배, 최대 1시간", waits, [600, 1200, 2400, 3600, 3600, 3600, 3600, 3600, 3600, 3600, 3600, 3600, 3600, 3600]);
  await tick(3601);
  eq("20번 연달아 틀리면 하루 잠금", (await login(c, 2, wrong(A.pins[2]))).err, { code: "locked", wait: 86400 });
  await tick(7200); eq("2시간 뒤에도 잠겨 있음", (await login(c, 2, A.pins[2])).err, { code: "locked", wait: 79200 });
  const np = (await rpc("mmk_pin_reset", { code: c, num: 2 }, t1)).ok.pin;
  eq("선생님이 새 비밀번호를 만들면 바로 풀림(옛 비밀번호는 안 됨)", [E(await login(c, 2, np)), (await login(c, 2, np === A.pins[2] ? "x" : A.pins[2])).err.code, await one(`select count(*) from mmk.login_fail where code = '${c}' and num = 2 and until is not null`)], ["ok", np === A.pins[2] ? "bad" : "bad", 0]);
  A.pins[2] = np;
  eq("맞게 들어오면 틀린 횟수가 지워짐", [await seqOf(c, 3, 3), E(await login(c, 3, A.pins[3])), await seqOf(c, 3, 1)], [["bad4", "bad3", "bad2"], "ok", ["bad4"]]);
  // 같은 주소에서 10분에 100번 넘게 틀리면 그 주소는 잠깐 쉬게
  await tick(3600); await clock(Math.ceil(NOW / 600000) * 600000 + 1000); // 10분 창의 처음으로
  const ipA = "203.0.113.9"; let lim = 0;
  for (let i = 0; i < 25; i++) for (let k = 0; k < 4; k++) if (E(await login("QQQQQQ", i + 1, "0000", ipA)) === "limit") lim++;
  eq("100번까지는 하나하나 대답", lim, 0);
  const over = await login(c, 1, A.pins[1], ipA);
  eq("101번째부터는 맞는 비밀번호도 잠깐 거절(limit)", [over.err.code, over.err.wait > 0 && over.err.wait <= 600], ["limit", true]);
  eq("다른 주소는 그대로 됨", E(await login(c, 1, A.pins[1], "203.0.113.10")), "ok");
  await tick(601); eq("10분 뒤에는 다시 됨", E(await login(c, 1, A.pins[1], ipA)), "ok");
  for (let i = 0; i < 3; i++) await login("QQQQQQ", 40 + i, "0000", "2001:db8:1:2::" + (i + 1));
  eq("IPv6 는 앞 64비트로 묶어 셈", await one("select n from mmk.rate where k = 'lf:ip:2001:db8:1:2::/64' order by win desc limit 1"), 3);
  // 세션
  const toks = []; for (let i = 0; i < 6; i++) { await tick(1); toks.push((await login(c, 4, A.pins[4])).ok.token); }
  eq("한 번호에 세션은 5개까지(오래된 것부터 끊김)", [await one(`select count(*) from mmk.sessions where code = '${c}' and num = 4`), E(await rpc("mmk_resume", { token: toks[0] })), E(await rpc("mmk_resume", { token: toks[5] }))], [5, "auth", "ok"]);
  eq("엉뚱한 토큰", [E(await rpc("mmk_resume", { token: "x" })), E(await rpc("mmk_resume", { token: null })), E(await rpc("mmk_pull", { token: "f".repeat(64) })), E(await rpc("mmk_play", { token: "", play: play({}) })), E(await rpc("mmk_logout", { token: "zz" }))], ["auth", "auth", "auth", "auth", "ok"]);
  eq("나가면 그 토큰은 끝", [E(await rpc("mmk_logout", { token: toks[5] })), E(await rpc("mmk_resume", { token: toks[5] })), E(await rpc("mmk_resume", { token: toks[4] }))], ["ok", "auth", "ok"]);
  await tick(12 * 3600 - 2); eq("12시간이 되기 직전까지는 됨", E(await rpc("mmk_resume", { token: toks[4] })), "ok");
  await tick(3); eq("12시간이 지나면 끝(auth)", [E(await rpc("mmk_resume", { token: toks[4] })), E(await rpc("mmk_pull", { token: toks[4] })), E(await rpc("mmk_play", { token: toks[4], play: play({}) }))], ["auth", "auth", "auth"]);
  const s5 = (await login(c, 5, A.pins[5])).ok, s4 = (await login(c, 4, A.pins[4])).ok;
  const p5 = (await rpc("mmk_pin_reset", { code: c, num: 5 }, t1)).ok.pin; A.pins[5] = p5;
  eq("비밀번호를 새로 만들면 그 번호의 기기는 나가짐(다른 번호는 그대로)", [E(await rpc("mmk_resume", { token: s5.token })), E(await rpc("mmk_resume", { token: s4.token }))], ["auth", "ok"]);
  eq("틀린 번호의 비밀번호 새로 만들기", [E(await rpc("mmk_pin_reset", { code: c, num: 6 }, t1)), E(await rpc("mmk_pin_reset", { code: c, num: 0 }, t1))], ["invalid", "invalid"]);

  // ── 라. 판 올리기 ──
  await clock(Date.parse("2026-12-23T03:00:00Z")); // 다음 주 수요일
  const T = (await login(c, 1, A.pins[1])).ok.token, send = (o, tok) => rpc("mmk_play", { token: tok || T, play: play(o) });
  eq("첫 판(첫 도전 +30)", (await send({})).ok, { xp: 170, day: "2026-12-23" });
  const dup = play({ game: "spot" }); const d1 = await rpc("mmk_play", { token: T, play: dup }), d2 = await rpc("mmk_play", { token: T, play: Object.assign({}, dup, { ok: 1, first: 1 }) });
  eq("같은 id 를 다시 올리면 처음 값 그대로, 한 번만 셈", [d1.ok, d2.ok, await one(`select jsonb_build_array(n, xp) from mmk.days where code = '${c}' and num = 1 and day = '2026-12-23'`)], [{ xp: 170, day: "2026-12-23" }, { xp: 170, day: "2026-12-23" }, [2, 340]]);
  const inv = [{ n: 1001, ok: 0, first: 0, ms: 864e5 }, { ok: 11 }, { first: 11 }, { ok: 5, first: 6 }, { ms: 2999 }, { ms: 60000.5 }, { ms: -1 }, { ms: 864e5 + 1 }, { n: -1 }, { lv: 10 }, { lv: 1.5 }, { at: "2026" }, { at: null }, { quit: "false" }, { retry: 0 }, { team: null }, { daily: "x" },
    { g: "11" }, { g: [11] }, { u: ["<b>"] }, { u: ["1234567890123"] }, { g: Array(301).fill("11") }, { id: "short" }, { id: "a".repeat(65) }, { id: 12345678901234567890 }, { game: "Find" }, { game: "" }, { game: "nogame" }, { kind: "pos1" }, { atlas: "korea!" }, { atlas: null },
    { fill: { found: 1, total: 0 }, n: 0, ok: 0, first: 0 }, { fill: { found: 5, total: 4 }, n: 0, ok: 0, first: 0 }, { fill: { found: 1, total: 4 } }, { fill: { found: 100, total: 230 }, n: 0, ok: 0, first: 0, ms: 29999 }, { fill: [] , n: 0, ok: 0, first: 0 }, { fill: "x" }, { n: "10" }];
  const got = []; for (const o of inv) got.push(E(await send(o)));
  { const src = fs.readFileSync(path.join(__dirname, "../../js/app.js"), "utf8"), a = src.indexOf("const GAMES = ["), b = src.indexOf("\n];", a);
    eq("서버가 받는 게임 이름 = js/app.js 의 GAMES", (await one("select mmk.games()")).slice().sort(), [...src.slice(a, b).matchAll(/\{ id: "([a-z0-9]+)"/g)].map((m) => m[1]).sort()); }
  eq("꼴이 틀린 판은 모두 거절", got, inv.map(() => "invalid"));
  for (const k of ["id", "at", "game", "kind", "atlas", "lv", "n", "ok", "first", "quit", "retry", "team", "daily", "ms", "g", "u"]) { const p = play({}); delete p[k]; eq(`빠진 값(${k})`, E(await rpc("mmk_play", { token: T, play: p })), "invalid"); }
  eq("판이 객체가 아님", [E(await rpc("mmk_play", { token: T, play: [] })), E(await rpc("mmk_play", { token: T, play: null })), E(await rpc("mmk_play", { token: T, play: "x" }))], ["invalid", "invalid", "invalid"]);
  eq("거절된 판은 세지 않음", await one(`select n from mmk.days where code = '${c}' and num = 1 and day = '2026-12-23'`), 2);
  eq("끝난 때: 이틀 넘게 옛날·미래는 받은 날로, 어제는 어제로", [(await send({ game: "latlon", at: NOW - 3 * 864e5 })).ok.day, (await send({ game: "memory", at: NOW + 120000 })).ok.day, (await send({ game: "nbr", at: 1e30 })).ok.day, (await send({ game: "fill", at: NOW - 864e5 })).ok.day, (await send({ game: "shape", at: NOW + 30000 })).ok.day], ["2026-12-23", "2026-12-23", "2026-12-23", "2026-12-22", "2026-12-23"]);
  await send({ game: "where", g: ["11", "zz", "26"], u: ["11110", "99999"] }); await send({ game: "cho", atlas: "world", g: ["as", "xx"], u: ["KOR", "ZZZ"] }); await send({ game: "flagpick", atlas: "dong11", g: ["11"], u: ["11110"] });
  eq("맞힌 곳은 진짜 있는 코드만, 우리나라·세계 지도만 모음", await one(`select jsonb_build_array(kg, ku, wg, wu) from mmk.students where code = '${c}' and num = 1`), [["11", "26"], ["11110"], ["as"], ["KOR"]]);
  await cfg("plays_per_day", 3); const T2 = (await login(c, 2, A.pins[2])).ok.token;
  eq("하루에 올릴 수 있는 판 수", [E(await send({}, T2)), E(await send({}, T2)), E(await send({}, T2)), (await send({}, T2)).err.code], ["ok", "ok", "ok", "limit"]);
  await cfg("plays_per_day", 300);
  await cfg("teacher_plays_per_day", 2); await exec("delete from mmk.rate where k like 'tp:%';");
  eq("한 선생님 학급 전체의 하루 판 수", [E(await send({ game: "flag" }, T2)), E(await send({ game: "capital" }, T2)), E(await send({ game: "rush" }, T2))], ["ok", "ok", "limit"]);
  await cfg("teacher_plays_per_day", 30000); await exec("delete from mmk.rate where k like 'tp:%';");
  // 판 경험치: 화면(js/progress.js 의 xpOf)과 서버(mmk.play_xp)가 끝자리까지 같은지 4,000판
  const src = fs.readFileSync(path.join(__dirname, "../../js/progress.js"), "utf8"), m = src.match(/function xpOf\(i, ctx\) \{[\s\S]*?\n  \}\n/);
  const xpOf = new Function(m[0] + "; return xpOf;")();
  let seed = 20261216; const R = (n) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed % n; };
  const cases = [], want = [];
  for (let i = 0; i < 4000; i++) {
    const fill = R(4) === 0, total = 1 + R(i % 7 === 0 ? 1000 : 40), found = R(total + 1), n = fill ? 0 : R(i % 5 === 0 ? 1001 : 31), okc = fill ? 0 : R(n + 1), first = fill ? 0 : R(okc + 1);
    const quit = R(5) === 0, retry = R(6) === 0, team = R(6) === 0, done = !quit && !retry, fg = done && R(3) === 0, fd = done && R(4) === 0, reps = R(7);
    want.push(xpOf({ fill: fill ? { found, total } : null, n, ok: okc, first, quit, retry, team }, { firstGame: fg, firstDaily: fd, reps }).xp);
    cases.push(`(${i},${n},${okc},${first},${fill ? found : "null"},${fill ? total : "null"},${quit},${retry},${team},${fg},${fd},${reps})`);
  }
  const sv = await one(`select jsonb_agg(mmk.play_xp(n, ok, first, found, total, quit, retry, team, fg, fd, reps) order by i) from (values ${cases.join(",")}) v(i, n, ok, first, found, total, quit, retry, team, fg, fd, reps)`);
  const diff = want.map((w, i) => (w === sv[i] ? null : `${cases[i]} 화면 ${w} 서버 ${sv[i]}`)).filter(Boolean);
  ok(`판 경험치 4,000판이 화면과 서버에서 같음(다른 판 ${diff.length}개)`, diff.length === 0, diff.slice(0, 5)); checks += 3999;

  // ── 마. 내 기록 묶음(판 번호 rev: 올릴 때마다 +1, 화면이 아는 번호 base 가 같을 때만 받음) ──
  const push = (tok, bundle, base) => rpc("mmk_push", { token: tok, bundle, base });
  const pull = async (tok) => (await rpc("mmk_pull", { token: tok })).ok;
  const B1 = { prog: { xp: 5 }, rec: { a: [1, "가"] }, secret: 1 };
  eq("처음 받기: 묶음 없음·판 번호 0", await pull(T), { bundle: null, rev: 0 });
  eq("올리고 받기(판 번호 +1)", [(await push(T, B1, 0)).ok, await pull(T)], [{ rev: 1 }, { bundle: B1, rev: 1 }]);
  eq("남의 토큰으로는 내 것이 안 보임", await pull(T2), { bundle: null, rev: 0 });
  const st1 = { code: "stale", bundle: B1, rev: 1 };
  eq("판 번호가 다르면(없어도) stale 에 지금 서버 것을 실어 줌", [(await push(T, { x: 1 }, 0)).err, (await push(T, { x: 1 }, 2)).err, (await push(T, { x: 1 }, null)).err], [st1, st1, st1]);
  eq("stale 이면 아무것도 바꾸지 않음", [await pull(T), await one(`select bundle_rev from mmk.students where code = '${c}' and num = 1`)], [{ bundle: B1, rev: 1 }, 1]);
  eq("묶음이 객체가 아니면 거절", [E(await push(T, [1], 1)), E(await push(T, null, 1)), E(await push(T, "x", 1))], ["invalid", "invalid", "invalid"]);
  eq("256KB 넘는 묶음", (await push(T, { big: "가".repeat(100000) }, 1)).err, { code: "limit", msg: "기록이 너무 커서 올리지 못했어요." });
  eq("거절된 묶음은 저장되지 않음", [(await pull(T)).bundle.secret, (await pull(T)).rev], [1, 1]);
  await cfg("class_bundle_kb", 1); await push(T2, { x: "a".repeat(600) }, 0);
  eq("학급 전체 묶음 크기 상한", [E(await push(T, { x: "a".repeat(600) }, 1)), (await push(T, { prog: { xp: 5 }, x: "a".repeat(200) }, 1)).ok], ["limit", { rev: 2 }]);
  await cfg("class_bundle_kb", 3072); await push(T, { prog: { xp: 5 }, secret: 1 }, 2);
  // 둘이 같은 base 로 동시에 올리면 하나만 됨: psql 두 개로 진짜 동시에(앞 것이 트랜잭션을 1초 쥐고 있는 동안 뒤 것이 들어옴)
  if (process.env.MMK_DB) {
    const { spawn } = require("child_process"), db = process.env.MMK_DB;
    const psql = (q) => new Promise((res) => { const cmd = `psql -X -q -At -d ${db}`, ps = process.getuid && process.getuid() === 0 ? spawn("su", ["postgres", "-c", cmd], { cwd: "/tmp" }) : spawn("sh", ["-c", cmd]); let out = ""; ps.stdout.on("data", (d) => (out += d)); ps.stderr.on("data", (d) => (out += d)); ps.on("close", () => res(out.trim())); ps.stdin.end(q); });
    const r0 = (await pull(T)).rev, now = `select set_config('mmk.test_now', '${NOW}', false) is null;`;
    const [ra, rb] = await Promise.all([psql(`${now} begin; select mmk.push('${T}', '{"from":"a","prog":{"xp":5}}', ${r0}); select pg_sleep(1); commit;`),
      new Promise((r) => setTimeout(r, 300)).then(() => psql(`${now} select mmk.push('${T}', '{"from":"b","prog":{"xp":5}}', ${r0});`))]);
    const ja = JSON.parse(ra.split("\n").filter((l) => l.startsWith("{"))[0] || "null"), jb = JSON.parse(rb.split("\n").filter((l) => l.startsWith("{"))[0] || "null");
    eq("같은 base 로 동시에 올리면 하나만 되고 뒤의 것은 stale(앞 것을 실어 줌)", [ja, jb, await pull(T)], [{ ok: { rev: r0 + 1 } }, { err: { code: "stale", bundle: { from: "a", prog: { xp: 5 } }, rev: r0 + 1 } }, { bundle: { from: "a", prog: { xp: 5 } }, rev: r0 + 1 }]);
    await push(T, { prog: { xp: 5 }, secret: 1 }, r0 + 1);
  } else ok("동시에 올리기 시험은 MMK_DB 가 있어야 해요(server/test/run.sh 가 넣어 줌)", false);
  // 경험치가 줄어드는 올리기(server/CONTRACT.md): 판 번호가 맞아도 들어온 묶음의 경험치(prog.xp)가 저장된 것보다 작으면 stale 과 똑같이(아무것도 안 바꾸고 지금 서버 것을 실어 줌).
  //   저장된 쪽을 0 이상 정수로 읽을 수 없으면(빈 기록) 받고, 읽을 수 있는데 들어온 쪽이 없거나 꼴이 틀리면 stale
  { const r = (await pull(T)).rev, XB = { prog: { xp: 900, plays: 3 }, dex: ["k"] };
    eq("경험치가 늘거나 같으면 받음", [(await push(T, XB, r)).ok, (await push(T, XB, r + 1)).ok], [{ rev: r + 1 }, { rev: r + 2 }]);
    const stX = { code: "stale", bundle: XB, rev: r + 2 };
    eq("판 번호가 맞아도 경험치가 줄면 stale(지금 서버 것을 실어 줌), 아무것도 안 바뀜",
      [(await push(T, { prog: { xp: 899, plays: 9 } }, r + 2)).err, (await push(T, { prog: { xp: 0 }, dex: ["k", "z"] }, r + 2)).err, await pull(T)], [stX, stX, { bundle: XB, rev: r + 2 }]);
    eq("합친 것(경험치가 큰 쪽)은 다시 올리면 받음", (await push(T, { prog: { xp: 900, plays: 9 }, dex: ["k", "z"] }, r + 2)).ok, { rev: r + 3 });
    const st3 = { code: "stale", bundle: { prog: { xp: 900, plays: 9 }, dex: ["k", "z"] }, rev: r + 3 };
    eq("저장된 쪽에 경험치가 있으면, 들어온 쪽에 경험치가 없거나 꼴이 틀려도 stale(prog 가 빠진 묶음이 기록을 덮지 못하게)",
      [(await push(T, { prog: { xp: "1" } }, r + 3)).err, (await push(T, { dex: [] }, r + 3)).err, (await push(T, { prog: [1] }, r + 3)).err, (await push(T, { prog: { xp: -1 } }, r + 3)).err, (await push(T, { prog: { xp: 1.5 } }, r + 3)).err, (await push(T, {}, r + 3)).err],
      [st3, st3, st3, st3, st3, st3]);
    eq("그 뒤 경험치가 큰 묶음은 받음(저장된 쪽이 빈 기록일 때 받는 것은 아래 기록 지우기 뒤에서 봐요)", [(await push(T, { prog: { xp: 950 } }, r + 3)).ok], [{ rev: r + 4 }]); }
  // 판 번호가 생기기 전부터 있던 줄(묶음 있음·판 번호 0): 01_schema.sql 의 올려 두기 문장을 다시 돌리면 1 이 되고, base 0·없음으로는 덮어쓰지 못함(stale 로 합치기)
  //   (화면 파일이 SQL 보다 먼저 올라가 옛 서버의 받기 답을 '빈 묶음·0'으로 읽은 기기가, SQL 이 올라온 뒤 base 0 으로 올려 기록을 통째로 바꾼 적이 있어요)
  { const up = (fs.readFileSync(path.join(__dirname, "../sql/01_schema.sql"), "utf8").match(/^update mmk\.students set bundle_rev = 1 where bundle_rev = 0 and bundle is not null;$/m) || [])[0];
    ok("01_schema.sql 에 묶음이 있던 옛 줄의 판 번호를 1 로 올리는 문장이 있음", !!up);
    const OLD = { prog: { xp: 5000 }, rec: { find: { stars: 3 } }, dex: ["a"] }, who = `code = '${c}' and num = 2`;
    await exec(`update mmk.students set bundle = '${JSON.stringify(OLD)}'::jsonb, bundle_rev = 0 where ${who}; update mmk.students set bundle = null, bundle_rev = 0 where code = '${c}' and num = 3;`);
    const revs = () => one(`select jsonb_build_array((select bundle_rev from mmk.students where ${who}), (select bundle_rev from mmk.students where code = '${c}' and num = 3), (select bundle_rev from mmk.students where code = '${c}' and num = 1))`);
    const r1 = await revs(); if (up) { await exec(up); await exec(up); }
    const st = { code: "stale", bundle: OLD, rev: 1 };
    eq("옛 줄 올려 두기: 묶음이 있던 줄만 1(두 번 돌려도 같음), 묶음 없는 새 줄·이미 번호가 있는 줄은 그대로",
      [r1[0], await revs()], [0, [1, 0, r1[2]]]);
    eq("옛 줄을 올려 둔 뒤에는 base 0·없음으로 덮어쓰지 못하고 stale(지금 서버 것을 실어 줌)", [(await push(T2, { prog: { xp: 50 } }, 0)).err, (await push(T2, { prog: { xp: 50 } }, null)).err, await pull(T2)], [st, st, { bundle: OLD, rev: 1 }]); }
  await cfg("push_per_h", 2); await exec("delete from mmk.rate where k like 'push:%';");
  const r2 = (await pull(T2)).rev;
  eq("묶음 올리기 횟수", [E(await push(T2, { prog: { xp: 999999 } }, r2)), E(await push(T2, { prog: { xp: 999999 } }, r2 + 1)), E(await push(T2, { prog: { xp: 999999 } }, r2 + 2))], ["ok", "ok", "limit"]);
  await cfg("push_per_h", 240);
  await cfg("pull_per_h", 2); await exec("delete from mmk.rate where k like 'pull:%';");
  eq("묶음 받기 횟수", [E(await rpc("mmk_pull", { token: T2 })), E(await rpc("mmk_pull", { token: T2 })), E(await rpc("mmk_pull", { token: T2 }))], ["ok", "ok", "limit"]);
  await cfg("pull_per_h", 120);
  await cfg("teacher_read_per_h", 1); await exec("delete from mmk.rate where k like 'tr:%';");
  eq("학급 기록 보기 횟수", [E(await rpc("mmk_roster", { code: c }, t1)), E(await rpc("mmk_roster", { code: c }, t1))], ["ok", "limit"]);
  await cfg("teacher_read_per_h", 600); await exec("delete from mmk.rate where k like 'tr:%';");
  const ro = (await rpc("mmk_roster", { code: c }, t1)).ok;
  eq("학급 기록에는 prog 만(다른 키는 안 줌)·마지막 날", [ro[0], ro[2]], [{ num: 1, prog: { xp: 950 }, last: "2026-12-23", locked: false }, { num: 3, prog: null, last: null, locked: false }]);

  // ── 바. 순위표에 누가 보이는가(진짜 서버만의 규칙) ──
  // 같은 학교: A(확인된 선생님, 3명 참여) · V2(같은 선생님, 1명만 참여) · U(확인 전 선생님 t2, 3명 참여)
  const three = async (K, n, o) => { for (let i = 1; i <= n; i++) { const t = (await login(K.cls.code, i, K.pins[i])).ok.token; await send(Object.assign({ game: "hot" }, o), t); } };
  await exec("delete from mmk.rate;"); await three(A, 3);
  const V2 = (await mk(t1, { name: "2", size: 4 })).ok, Uc = (await mk(t2, { name: "7", size: 3 })).ok; await three(V2, 1); await three(Uc, 3);
  const vA = async (q) => (await rpc("mmk_board", { token: T, q })).ok, tU = (await login(Uc.cls.code, 1, Uc.pins[1])).ok.token, tV2 = (await login(V2.cls.code, 1, V2.pins[1])).ok.token;
  const sA = await vA({ view: "school" });
  eq("확인 전 선생님의 학급은 다른 학급 화면에 안 나옴", sA.rows.map((r) => r.label), ["5학년 1반", "5학년 2반"]);
  eq("참여가 3명 못 되는 남의 학급은 점수를 가림(사람 수만)", sA.rows[1], { label: "5학년 2반", size: 4, per: null, xp: null, joined: 1, join: null, acc: null, grow: null, rank: null, prevRank: null, low: true, me: false });
  const sV = (await rpc("mmk_board", { token: tV2, q: { view: "school" } })).ok.rows.find((r) => r.me);
  eq("학생이 볼 때는 참여가 3명 못 되는 내 학급 줄도 가림(우리 반 합 − 내가 보탠 것 = 짝의 점수가 되지 않게)", [sV.label, sV.per, sV.xp, sV.joined, sV.rank, sV.low], ["5학년 2반", null, null, 1, null, true]);
  const tV = (await rpc("mmk_board", { token: null, q: { view: "school", code: V2.cls.code } }, t1)).ok.rows.find((r) => r.me);
  eq("선생님이 자기 학급으로 보면 내 학급 줄은 그대로(등수는 없음)", [tV.label, tV.per, tV.xp, tV.joined, tV.rank, tV.low], ["5학년 2반", 42.5, 170, 1, null, true]);
  eq("확인 전 학급 쪽에서는 같은 선생님의 학급만 보임(확인된 남의 학급도 안 보임)", (await rpc("mmk_board", { token: tU, q: { view: "school" } })).ok.rows.map((r) => [r.label, r.me]), [["5학년 7반", true], ["5학년 3반", false]]); // 3반은 같은 선생님(t2)의 다른 학급
  const all1 = await vA({ view: "schools" });
  eq("학교 순위에는 확인된 선생님의 학급 중 3명부터 함께한 학급만(5명 못 되면 순위 밖, 점수 가림)", [all1.total, all1.rows, all1.mine && [all1.mine.name, all1.mine.joined, all1.mine.classes, all1.mine.per, all1.mine.rank]], [0, [], [S.name, 3, 1, null, null]]);
  await exec(`update mmk.teachers set verified = true where uid = (select teacher from mmk.classes where code = '${Uc.cls.code}');`);
  const all2 = await vA({ view: "schools" });
  eq("운영자가 확인해 주면 들어옴", [all2.total, all2.rows.map((r) => [r.name, r.joined, r.classes, r.rank, r.me]), (await vA({ view: "school" })).rows.map((r) => r.label)], [1, [[S.name, 6, 2, 1, true]], ["5학년 1반", "5학년 7반", "5학년 2반", "5학년 3반"]]);
  // 운영자가 멈춰 둔 선생님: 확인된 도메인이어도 다시 저절로 확인되지 않고, 그 학급은 학교 순위에서 빠짐. 풀면 돌아옴
  await exec(`update mmk.teachers set hold = true, verified = false where uid = (select teacher from mmk.classes where code = '${A.cls.code}');`);
  const held = (await rpc("mmk_teacher", {}, t1)).ok, all3 = await vA({ view: "schools" });
  eq("멈춰 둔 선생님은 확인 전으로 남고 학급이 학교 순위에서 빠짐", [held.verified, all3.total, all3.mine && all3.mine.classes], [false, 0, 1]);
  eq("멈춰 둬도 자기 학급은 쓸 수 있음", [E(await rpc("mmk_classes", {}, t1)), E(await rpc("mmk_board", { token: T, q: { view: "class" } }))], ["ok", "ok"]);
  await exec(`update mmk.teachers set hold = false where uid = (select teacher from mmk.classes where code = '${A.cls.code}');`);
  eq("멈춤을 풀면 다시 확인됨", [(await rpc("mmk_teacher", {}, t1)).ok.verified, (await vA({ view: "schools" })).total], [true, 1]);
  eq("손님: 학교 순위만", [(await rpc("mmk_board", { token: null, q: { view: "schools" } })).ok.total, E(await rpc("mmk_board", { token: null, q: { view: "class" } })), E(await rpc("mmk_board", { token: null, q: { view: "school" } })), E(await rpc("mmk_board", { token: T, q: { view: "class", code: Uc.cls.code } })), E(await rpc("mmk_board", { token: null, q: [] }))], [1, "auth", "auth", "auth", "invalid"]);
  eq("이상한 물음은 기본값으로", (({ view, metric, scope, period }) => [view, metric, scope, period.kind, period.back])((await rpc("mmk_board", { token: T, q: { view: "schools", metric: "zz", scope: 7, period: "year", back: "x" } })).ok), ["schools", "xp", "all", "week", 1]);
  await cfg("board_per_5m", 3); await exec("delete from mmk.rate where k like 'bd:%';");
  const bl = []; for (let i = 0; i < 4; i++) bl.push(E(await rpc("mmk_board", { token: null, q: { view: "schools" } }, { ip: "203.0.113.77" })));
  eq("순위표 보기 횟수", bl, ["ok", "ok", "ok", "limit"]); await cfg("board_per_5m", 300);

  // ── 바-2. 한 번호의 기록 지우기(보호자가 지워 달라고 할 때) ──
  eq("기록 지우기: 남의 학급·로그인 없음·틀린 번호", [E(await rpc("mmk_student_clear", { code: c, num: 1 }, t2)), (await rpc("mmk_student_clear", { code: c, num: 1 })).http, E(await rpc("mmk_student_clear", { code: c, num: 0 }, t1)), E(await rpc("mmk_student_clear", { code: c, num: 6 }, t1)), E(await rpc("mmk_student_clear", { code: "ZZZZZZ", num: 1 }, t1))], ["forbidden", 401, "invalid", "invalid", "forbidden"]);
  const rowsOf = (num) => one(`select jsonb_build_array((select count(*) from mmk.plays where code = '${c}' and num = ${num}), (select count(*) from mmk.days where code = '${c}' and num = ${num}), (select count(*) from mmk.reps where code = '${c}' and num = ${num}), (select count(*) from mmk.tried where code = '${c}' and num = ${num}), (select count(*) from mmk.sessions where code = '${c}' and num = ${num}))`);
  const r1b = await rowsOf(1), r2b = await rowsOf(2), g0 = (await login(c, 1, A.pins[1])).ok.gen, xpB = (await rpc("mmk_board", { token: null, q: { view: "class", code: c } }, t1)).ok.xp;
  ok("지우기 전: 1번에 판·모음·세션이 있고 세대 번호는 0", r1b.every((n) => n > 0) && g0 === 0 && xpB > 0, [r1b, g0, xpB]);
  const revB = await one(`select bundle_rev from mmk.students where code = '${c}' and num = 1`);
  const T1x = (await login(c, 1, A.pins[1])).ok.token, cl = (await rpc("mmk_student_clear", { code: c, num: 1 }, t1)).ok;
  eq("기록 지우기: 판·날짜별 모음·횟수·첫 도전·세션이 모두 사라지고 2번은 그대로", [await rowsOf(1), await rowsOf(2)], [[0, 0, 0, 0, 0], r2b]);
  eq("기록 지우기: 묶음·맞힌 곳·마지막 날도 비우고 세대 번호 +1", await one(`select jsonb_build_array(bundle, bundle_bytes, last_day, kg, ku, wg, wu, gen) from mmk.students where code = '${c}' and num = 1`), [null, 0, null, [], [], [], [], 1]);
  const a1n = await login(c, 1, cl.pin);
  eq("기록 지우기: 옛 토큰은 끝, 옛 비밀번호도 끝, 새 비밀번호로 들어오면 세대 번호 1·판 번호는 이어서 +1", [E(await rpc("mmk_pull", { token: T1x })), E(await rpc("mmk_push", { token: T1x, bundle: { prog: { xp: 999 } }, base: revB })), E(await rpc("mmk_play", { token: T1x, play: play({ game: "route" }) })), cl.pin === A.pins[1] ? "bad" : E(await login(c, 1, A.pins[1])), /^\d{4}$/.test(cl.pin), a1n.ok && a1n.ok.gen, (await rpc("mmk_pull", { token: a1n.ok.token })).ok],
    ["auth", "auth", "auth", "bad", true, 1, { bundle: null, rev: revB + 1 }]);
  eq("기록 지우기 뒤: 옛 기기가 아는 판 번호로는 못 올림(stale)", [(await rpc("mmk_push", { token: a1n.ok.token, bundle: { prog: { xp: 999 } }, base: revB })).err, E(await rpc("mmk_push", { token: a1n.ok.token, bundle: {}, base: revB + 1 }))], [{ code: "stale", bundle: null, rev: revB + 1 }, "ok"]);
  const xpA = (await rpc("mmk_board", { token: null, q: { view: "class", code: c } }, t1)).ok;
  ok("기록 지우기: 학급 순위표에서 그 번호가 보탠 숫자가 빠짐", xpA.xp < xpB && xpA.joined === 2, [xpB, xpA.xp, xpA.joined]);
  eq("기록 지우기: 학급 기록에서도 빈 번호로", (await rpc("mmk_roster", { code: c }, t1)).ok[0], { num: 1, prog: null, last: null, locked: false });
  A.pins[1] = cl.pin;

  // ── 바-3. 선생님 접속기록(누가·언제·어디서·누구의 정보를·무엇을) ──
  const t4 = await teacher("log@school.test"), lgA = { ...t4, ip: "198.51.100.7" }, lgB = { ...t4, ip: "198.51.100.8" };
  const logOf = () => one(`select coalesce(jsonb_agg(jsonb_build_array(act, code, num, ip, email) order by id), '[]'::jsonb) from mmk.tlog where email = 'log@school.test'`);
  await rpc("mmk_teacher", {}, lgA); await rpc("mmk_teacher", {}, lgA); await rpc("mmk_classes", {}, lgA);
  eq("접속기록: 학급 관리 열기는 30분에 한 줄, 학급 목록 보기는 적지 않음", await logOf(), [["open", null, null, "198.51.100.7", "log@school.test"]]);
  const L = (await mk(lgA, { name: "7" })).ok, lc = L.cls.code;
  await rpc("mmk_roster", { code: lc }, lgA); await rpc("mmk_roster", { code: lc }, lgA); await rpc("mmk_roster", { code: c }, lgA); // 남의 학급은 거절 → 안 적힘
  await rpc("mmk_class_update", { code: lc, patch: { name: "8" } }, lgA); await rpc("mmk_students_add", { code: lc, n: 1 }, lgA);
  await rpc("mmk_pin_reset", { code: lc, num: 2 }, lgA); await rpc("mmk_pin_reset", { code: lc, num: 9 }, lgA); // 없는 번호는 거절 → 안 적힘
  await rpc("mmk_pins_reset", { code: lc }, lgA); await rpc("mmk_student_clear", { code: lc, num: 3 }, lgA);
  eq("접속기록: 한 일마다 학급·번호와 함께(거절된 것은 안 적힘, 같은 학급 기록 보기는 10분에 한 줄)", (await logOf()).slice(1).map((r) => r.slice(0, 3)),
    [["class_create", lc, null], ["roster", lc, null], ["class_update", lc, null], ["students_add", lc, null], ["pin_reset", lc, 2], ["pins_reset", lc, null], ["student_clear", lc, 3]]);
  await rpc("mmk_teacher", {}, lgB); await rpc("mmk_roster", { code: lc }, lgB);
  eq("접속기록: 다른 주소에서 오면 따로 한 줄", (await logOf()).slice(-2).map((r) => [r[0], r[3]]), [["open", "198.51.100.8"], ["roster", "198.51.100.8"]]);
  await tick(1801); await rpc("mmk_teacher", {}, lgA); await rpc("mmk_roster", { code: lc }, lgA);
  eq("접속기록: 시간이 지나면 다시 한 줄", (await logOf()).slice(-2).map((r) => [r[0], r[3]]), [["open", "198.51.100.7"], ["roster", "198.51.100.7"]]);
  eq("접속기록: 로그인하지 않은 사람·학생이 부른 것은 없음", await one("select count(*) from mmk.tlog where uid not in (select id from auth.users)"), 0);
  const nLog = (await logOf()).length;
  eq("접속기록: 학급 지우기·탈퇴도 적히고, 계정이 사라져도 기록은 남음", [E(await rpc("mmk_class_delete", { code: lc }, lgA)), E(await rpc("mmk_class_delete", { code: lc }, lgA)), (await rpc("mmk_teacher_delete", {}, lgA)).ok, (await logOf()).slice(nLog).map((r) => r.slice(0, 2)),
    await one("select count(*) from auth.users where email = 'log@school.test'")], ["ok", "ok", { account: true }, [["class_delete", lc], ["teacher_delete", null]], 0]);
  const tlogAll = await one("select count(*) from mmk.tlog");

  // ── 사. 선생님 탈퇴·학급 지우기·치우기 ──
  const t3 = await teacher("park@school.test"), Z = (await mk(t3, { name: "9" })).ok, tz = (await login(Z.cls.code, 1, Z.pins[1])).ok.token; await send({ game: "climate" }, tz); await seqOf(Z.cls.code, 2, 2);
  const cnt = (code) => one(`select jsonb_build_array((select count(*) from mmk.classes where code = '${code}'), (select count(*) from mmk.students where code = '${code}'), (select count(*) from mmk.sessions where code = '${code}'), (select count(*) from mmk.plays where code = '${code}'), (select count(*) from mmk.days where code = '${code}'), (select count(*) from mmk.login_fail where code = '${code}'))`);
  eq("탈퇴 전", await cnt(Z.cls.code), [1, 3, 1, 1, 1, 1]);
  eq("선생님 탈퇴: 학급·학생·세션·판·잠금 기록과 로그인 계정까지 지워짐", [(await rpc("mmk_teacher_delete", {}, t3)).ok, await cnt(Z.cls.code), await one("select count(*) from auth.users where email = 'park@school.test'"), await one("select count(*) from mmk.teachers"), (await rpc("mmk_teacher", {}, t3)).ok], [{ account: true }, [0, 0, 0, 0, 0, 0], 0, 2, { signedIn: false }]);
  eq("학급 지우기: 딸린 것이 모두 지워짐", [E(await rpc("mmk_class_delete", { code: V2.cls.code }, t1)), await cnt(V2.cls.code), E(await rpc("mmk_resume", { token: tV2 }))], ["ok", [0, 0, 0, 0, 0, 0], "auth"]);
  // ── 바-3. 번호 고치기(떨어진 번호·빠진 번호): 여학생 1~4, 남학생 31~32, 5번 전출 ──
  {
    const N = (await mk(t1, { name: "번호", size: 5 })).ok, nc = N.cls.code, P = { ...N.pins };
    eq("만들 때는 1번부터 학생 수만큼(nums)", [N.cls.nums, N.cls.size], [[1, 2, 3, 4, 5], 5]);
    const t5 = (await login(nc, 5, P[5])).ok.token;
    await rpc("mmk_push", { token: t5, bundle: { prog: { xp: 50 } }, base: 0 });
    const r = (await rpc("mmk_nums_set", { code: nc, nums: [32, 1, 2, 3, 4, 31, 31] }, t1)).ok;
    eq("번호 고치기: 새 번호만 비밀번호, 뺀 번호를 알려 줌, 학생 수는 남은 번호 수", [r.cls.nums, r.cls.size, Object.keys(r.pins).sort(), r.removed], [[1, 2, 3, 4, 31, 32], 6, ["31", "32"], [5]]);
    Object.assign(P, r.pins);
    eq("뺀 번호: 들어와 있던 기기도 끝, 옛 비밀번호로도 못 들어옴(없는 번호와 같은 대답)", [E(await rpc("mmk_pull", { token: t5 })), E(await login(nc, 5, P[5])), E(await login(nc, 6, "1357"))], ["auth", "bad", "bad"]);
    eq("뺀 번호: 기록은 지우고 줄만 남김(세대 번호 +1)", await one(`select jsonb_build_array(off, bundle, gen) from mmk.students where code = '${nc}' and num = 5`), [true, null, 1]);
    eq("새 번호(31)로 들어옴", E(await login(nc, 31, P[31])), "ok");
    eq("학급 기록·비밀번호 새로는 남은 번호만", [(await rpc("mmk_roster", { code: nc }, t1)).ok.map((x) => x.num), Object.keys((await rpc("mmk_pins_reset", { code: nc }, t1)).ok.pins).map(Number)], [[1, 2, 3, 4, 31, 32], [1, 2, 3, 4, 31, 32]]);
    eq("뺀 번호는 비밀번호 새로·기록 지우기 못 함", [E(await rpc("mmk_pin_reset", { code: nc, num: 5 }, t1)), E(await rpc("mmk_student_clear", { code: nc, num: 5 }, t1))], ["invalid", "invalid"]);
    const back = (await rpc("mmk_nums_set", { code: nc, nums: [1, 2, 3, 4, 5, 31, 32] }, t1)).ok;
    const l5 = (await login(nc, 5, back.pins[5])).ok;
    eq("뺐던 번호를 다시 넣으면: 새 비밀번호, 세대 번호는 이어서(옛 기기 사본이 안 올라오게), 묶음은 비어 있음", [Object.keys(back.pins), l5.gen, (await rpc("mmk_pull", { token: l5.token })).ok.bundle, back.removed], [["5"], 1, null, []]);
    const more = (await rpc("mmk_students_add", { code: nc, n: 2 }, t1)).ok;
    eq("번호 더하기는 가장 큰 번호 뒤에 이어서", [Object.keys(more.pins), more.cls.nums.slice(-3), more.removed], [["33", "34"], [32, 33, 34], undefined]);
    const bad = []; for (const v of [[0], [100], [1.5], ["3"], [], null, { a: 1 }]) bad.push(E(await rpc("mmk_nums_set", { code: nc, nums: v }, t1)));
    eq("번호 고치기: 0·100·소수·글자·빈 목록·null·객체는 invalid", bad, Array(7).fill("invalid"));
    eq("번호 고치기: 60명 넘으면 limit, 남의 학급은 forbidden, 로그인 없으면 401", [E(await rpc("mmk_nums_set", { code: nc, nums: Array.from({ length: 61 }, (_, i) => i + 1) }, t1)), E(await rpc("mmk_nums_set", { code: nc, nums: [1] }, t2)), (await rpc("mmk_nums_set", { code: nc, nums: [1] })).http], ["limit", "forbidden", 401]);
    const big = (await rpc("mmk_nums_set", { code: nc, nums: [98, 99] }, t1)).ok;
    eq("99번 뒤로는 더할 수 없음", [big.cls.nums, E(await rpc("mmk_students_add", { code: nc, n: 1 }, t1))], [[98, 99], "limit"]);
    eq("번호 고치기는 접속기록에 남음", (await one(`select count(*) from mmk.tlog where act = 'nums_set' and code = '${nc}'`)) >= 3, true);
    await rpc("mmk_class_delete", { code: nc }, t1);
  }
  // ── 제보: 손님도 보냄, 누가 보냈는지는 적지 않음, 꼴·횟수 살피기 ──
  {
    const R0 = await one("select count(*) from mmk.reports");
    eq("제보: 손님(anon)이 보냄", await rpc("mmk_report", { rep: { kind: "answer", msg: "정답이 다른 곳 같아요", ctx: { game: "quiz", key: "G142", qn: "3/10", vw: 390 } } }, { ip: "10.9.9.1" }), { ok: true });
    const last = await one("select to_jsonb(r) - 'id' - 'at' from mmk.reports r order by id desc limit 1");
    eq("제보: 적힌 것(누가·어디서는 없음)", last, { kind: "answer", msg: "정답이 다른 곳 같아요", ctx: { game: "quiz", key: "G142", qn: "3/10", vw: 390 }, done: false, note: "" });
    eq("제보 표에는 계정·인터넷 주소 칸이 없음", await one("select count(*) from information_schema.columns where table_schema = 'mmk' and table_name = 'reports' and column_name in ('ip', 'code', 'num', 'uid', 'token')"), 0);
    await rpc("mmk_report", { rep: { kind: "etc", msg: "제 번호는 010-1234-5678 이고 메일은 kid@example.com 이에요\n<b>", ctx: { "Bad-Key": 1, ok: "x".repeat(400), obj: { a: 1 }, arr: [1] } } }, { ip: "10.9.9.1" });
    const l2 = await one("select jsonb_build_object('msg', msg, 'ctx', ctx) from mmk.reports order by id desc limit 1");
    eq("제보: 전화번호·전자우편은 가리고, 줄바꿈·꺾쇠는 빼고, 상황은 꼴이 맞는 것만(글 300자까지)", l2, { msg: "제 번호는 (가림) 이고 메일은 (가림) 이에요 b", ctx: { ok: "x".repeat(300) } });
    eq("제보: 꼴이 틀리면 invalid", [E(await rpc("mmk_report", { rep: { kind: "zzz" } }, { ip: "10.9.9.2" })), E(await rpc("mmk_report", { rep: null }, { ip: "10.9.9.2" })), E(await rpc("mmk_report", { rep: { kind: "bug", msg: "가".repeat(2001) } }, { ip: "10.9.9.2" }))], ["invalid", "invalid", "invalid"]);
    for (const role of ["anon", "authenticated"]) eq(`${role}: 제보 표를 직접 못 보고 속 함수도 못 부름`, [await sql("select count(*) from mmk.reports", role), await sql("select mmk.report('{}'::jsonb)", role)], [{ err: "42501" }, { err: "42501" }]);
    await cfg("report_per_10m", 3);
    const seen = []; for (let i = 0; i < 4; i++) seen.push(E(await rpc("mmk_report", { rep: { kind: "bug" } }, { ip: "10.9.9.3" })));
    eq("제보: 같은 주소에서 10분에 report_per_10m 번까지(넘으면 limit), 다른 주소는 그대로", [seen, E(await rpc("mmk_report", { rep: { kind: "bug" } }, { ip: "10.9.9.4" }))], [["ok", "ok", "ok", "limit"], "ok"]);
    await cfg("report_per_10m", 30); await cfg("reports_per_day", 0);
    const lim = await rpc("mmk_report", { rep: { kind: "bug" } }, { ip: "10.9.9.5" });
    eq("제보: 하루 전체 상한을 넘으면 limit(알림 글과 함께)", [E(lim), !!(lim.err && lim.err.msg)], ["limit", true]);
    await cfg("reports_per_day", 2000);
    eq("제보: 받은 것은 6개(꼴이 틀린 것·넘친 것은 안 적힘)", (await one("select count(*) from mmk.reports")) - R0, 6);
  }
  const before = await one("select jsonb_build_array((select count(*) from mmk.plays), (select count(*) from mmk.days), (select count(*) from mmk.classes))");
  await tick(3 * 864e2 * 1000 / 1000); // 3일 뒤
  const cl1 = await one("select mmk.cleanup()");
  eq("3일 뒤 치우기: 끝난 세션·횟수 창·옛 잠금 기록이 지워짐(판·학급은 그대로)", [await one("select count(*) from mmk.sessions"), await one("select count(*) from mmk.rate"), await one("select count(*) from mmk.login_fail"), cl1.plays, cl1.classes, await one("select jsonb_build_array((select count(*) from mmk.plays), (select count(*) from mmk.days), (select count(*) from mmk.classes))")], [0, 0, 0, 0, 0, before]);
  await tick(120 * 86400); const cl2 = await one("select mmk.cleanup()");
  eq("120일 뒤: 판 낱낱은 지워지고 모은 숫자는 남음", [cl2.plays, await one("select count(*) from mmk.plays"), await one("select count(*) from mmk.days")], [before[0], 0, before[1]]);
  eq("접속기록은 123일 뒤에도 그대로(1년 이상 보관)", [cl1.tlog, cl2.tlog, (await one("select count(*) from mmk.tlog")) >= tlogAll], [0, 0, true]);
  await cfg("keep_tlog_days", 30); await tick(200 * 86400); const cl2b = await one("select mmk.cleanup()");
  eq("조절값을 365일보다 작게 줄여도 1년 안에는 지우지 않음", [cl2b.tlog, (await one("select count(*) from mmk.tlog")) >= tlogAll], [0, true]);
  await cfg("keep_tlog_days", 400); await tick(240 * 86400); const cl3 = await one("select mmk.cleanup()");
  eq("1년이 지난 제보는 지워짐", [cl3.reports + (cl2.reports || 0) + (cl2b.reports || 0) >= 6, await one("select count(*) from mmk.reports")], [true, 0]);
  eq("400일이 지난 접속기록은 지워짐", [cl3.tlog >= tlogAll, await one("select count(*) from mmk.tlog where at < mmk.now() - interval '400 days'")], [true, 0]);
  eq("550일이 지난 학급은 통째로 지워짐(선생님 계정은 남음)", [cl3.classes, await one("select count(*) from mmk.classes"), await one("select count(*) from mmk.students"), await one("select count(*) from mmk.days"), await one("select count(*) from mmk.teachers")], [before[2], 0, 0, 0, 2]);

  console.log(`살핀 것 ${checks}가지`);
  console.log(bad.length ? "어긋남 " + bad.length + "건:\n" + bad.join("\n") : "어긋남: 없음");
  process.exit(bad.length ? 1 : 0);
})().catch((e) => { console.error("시험이 멈췄어요:", e); process.exit(2); });
