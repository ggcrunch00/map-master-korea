#!/usr/bin/env node
// 로컬 시험 전용(실제 서버가 아니에요): Supabase 의 REST(/rest/v1/rpc/*)와 Auth(/auth/v1/*)를 흉내 내어
// 로컬 PostgreSQL 에 이어 주는 작은 서버. server/sql/*.sql 과 js/backend-supabase.js 를 인터넷 없이 끝에서 끝까지 시험하려고 만들었어요.
//   쓰기: server/test/setup.sh mmk_e2e  →  node server/test/shim.js --db mmk_e2e --port 8150
// 진짜 서버(PostgREST)가 하는 일 가운데 시험에 필요한 것만 따라 해요.
//   · 요청마다 트랜잭션을 열고 역할을 anon / authenticated 로 바꾼 뒤(request.jwt.claims·request.headers 도 넣고) public.mmk_* 함수를 불러요.
//   · 본문(JSON)의 키 = 함수 인자 이름. 형 변환은 json_to_record 로(PostgREST 와 같은 방식).
//   · 권한이 없으면 401/403, 없는 함수면 404, 값이 틀리면 400.
// 시험용 길(/_test/…): 시계 옮기기, 다음 구글 로그인의 계정 정하기, SQL 돌리기. 127.0.0.1 에서만 들어요.
"use strict";
const http = require("http"), { spawn } = require("child_process"), crypto = require("crypto");
const arg = (k, d) => { const i = process.argv.indexOf("--" + k); return i > 0 ? process.argv[i + 1] : d; };
const DB = arg("db", "mmk_e2e"), PORT = +arg("port", 8150), KEY = arg("key", "sb_publishable_local_test_key");
if (!/^[a-z0-9_]+$/.test(DB)) { console.error("db 이름은 영문 소문자·숫자·밑줄만"); process.exit(1); }

// 어떤 글자가 와도 안전한 글 리터럴(16진수로 실어 보냄)
const lit = (s) => `convert_from(decode('${Buffer.from(String(s), "utf8").toString("hex")}', 'hex'), 'UTF8')`;
const ident = (s) => '"' + String(s).replace(/"/g, '""') + '"';

// psql 하나를 켜 두고 차례로 시켜요(오류도 같은 줄기로 받아 순서가 섞이지 않게)
function Psql() {
  const cmd = `psql -X -q -At -d ${DB} 2>&1`;
  const ps = process.getuid && process.getuid() === 0 ? spawn("su", ["postgres", "-c", cmd], { cwd: "/tmp" }) : spawn("sh", ["-c", cmd]);
  let buf = "", cur = null, n = 0; const queue = [];
  ps.stdin.write("\\set VERBOSITY verbose\n\\set ON_ERROR_STOP off\n");
  ps.stdout.setEncoding("utf8");
  ps.stdout.on("data", (d) => { buf += d; pump(); });
  ps.on("exit", (c) => { console.error("psql 이 꺼졌어요:", c, buf.slice(-400)); process.exit(1); });
  function pump() {
    while (cur) {
      const mark = `<<END:${cur.id}>>`, at = buf.indexOf(mark); if (at < 0) return;
      const out = buf.slice(0, at); buf = buf.slice(at + mark.length).replace(/^\n/, "");
      const c = cur; cur = null; c.res(out); next();
    }
  }
  function next() { if (cur || !queue.length) return; cur = queue.shift(); ps.stdin.write(cur.sql + `\nselect '<<END:${cur.id}>>';\n`); }
  return (sql) => new Promise((res) => { queue.push({ id: ++n, sql, res }); next(); });
}
const psql = Psql();
const pgErr = (out) => { const m = out.match(/(?:ERROR|FATAL):\s+(\w{5}):\s+(.*)/); return m ? { code: m[1], message: m[2] } : null; };

let CLOCK = null; // 시험용 시계(ms). null 이면 진짜 시각
const CODES = new Map(); let NEXT_EMAIL = null; // 구글 로그인 흉내: 1회용 code → { challenge, email }
const ACCESS = new Map(), REFRESH = new Map();
const rnd = (n) => crypto.randomBytes(n).toString("hex");
const uidOf = (email) => { const h = crypto.createHash("md5").update("mmk-test:" + email).digest("hex"); return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`; };
function session(uid, email) {
  const a = "at_" + rnd(24), r = "rt_" + rnd(16);
  ACCESS.set(a, { uid, email, exp: Date.now() + 3600e3 }); REFRESH.set(r, { uid, email, a });
  return { access_token: a, token_type: "bearer", expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: r, user: { id: uid, email } };
}

// 요청 하나 = 트랜잭션 하나. role 로 바꾸고 설정값을 넣은 뒤 sql(값 하나를 돌려주는 select 식)을 돌려요
async function tx(role, claims, headers, expr) {
  const out = await psql(`begin;
set local role ${ident(role)};
select set_config('request.jwt.claims', ${lit(JSON.stringify(claims))}, true) is null, set_config('request.jwt.claim.sub', ${lit(claims.sub || "")}, true) is null, set_config('request.headers', ${lit(JSON.stringify(headers))}, true) is null${CLOCK == null ? "" : `, set_config('mmk.test_now', '${Math.floor(CLOCK)}', true) is null`};
select '<<R>>' || coalesce((${expr})::text, 'null') || '<<R>>';
commit;`);
  const e = pgErr(out); if (e) return { err: e };
  const m = out.match(/<<R>>([\s\S]*)<<R>>/); if (!m) return { err: { code: "XX000", message: "결과를 읽지 못함: " + out.slice(0, 300) } };
  return { val: m[1] };
}

let FUNCS = {};
async function loadFuncs() {
  const out = await psql(`select p.proname || '|' || coalesce(array_to_string(p.proargnames, ','), '') || '|' || coalesce((select string_agg(format_type(t, null), ',' order by o) from unnest(p.proargtypes::oid[]) with ordinality x(t, o)), '')
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname like 'mmk\\_%' order by 1;`);
  FUNCS = {};
  out.split("\n").filter((l) => /^mmk_/.test(l)).forEach((l) => { const [name, an, at] = l.split("|"); const names = an ? an.split(",") : [], types = at ? at.split(",") : []; FUNCS[name] = names.map((x, i) => ({ name: x, type: types[i] })); });
  if (!Object.keys(FUNCS).length) { console.error("public.mmk_* 함수가 없어요. server/test/setup.sh 를 먼저 돌려요.\n" + out); process.exit(1); }
}

const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "apikey, authorization, content-type, x-client-info, x-test-ip, prefer", "Access-Control-Allow-Methods": "GET, POST, OPTIONS", "Access-Control-Max-Age": "600" };
const srv = http.createServer(async (req, res) => {
  const u = new URL(req.url, "http://x");
  const send = (code, obj) => { res.writeHead(code, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...CORS }); res.end(obj === undefined ? "" : JSON.stringify(obj)); };
  try {
    if (req.method === "OPTIONS") return send(204);
    let raw = ""; for await (const c of req) { raw += c; if (raw.length > 2e6) return send(413, { message: "본문이 너무 커요" }); }
    let body = {}; if (raw) { try { body = JSON.parse(raw); } catch { return send(400, { code: "PGRST102", message: "Empty or invalid json" }); } }
    if (u.pathname.startsWith("/_test/")) return await testApi(u, body, send);
    if (req.method === "GET" && u.pathname === "/auth/v1/authorize") return authorize(u, res); // 브라우저가 이동해 오는 길이라 apikey 머리말이 없어요
    if (req.headers.apikey !== KEY) return send(401, { message: "Invalid API key", hint: "apikey 머리말이 없거나 틀려요" });
    const bearer = String(req.headers.authorization || "").replace(/^Bearer\s+/i, "");
    if (u.pathname.startsWith("/auth/v1/")) return await auth(u, body, bearer, send);
    if (req.method === "POST" && u.pathname.startsWith("/rest/v1/rpc/")) {
      const fn = decodeURIComponent(u.pathname.slice("/rest/v1/rpc/".length)), F = FUNCS[fn];
      if (!F) return send(404, { code: "PGRST202", message: `Could not find the function public.${fn} in the schema cache` });
      let role = "anon", claims = { role: "anon" };
      if (bearer && bearer !== KEY) {
        const s = ACCESS.get(bearer); if (!s || s.exp < Date.now()) return send(401, { code: "PGRST301", message: "JWT expired" });
        role = "authenticated"; claims = { role, sub: s.uid, email: s.email };
      }
      const keys = Object.keys(body);
      if (typeof body !== "object" || Array.isArray(body) || keys.length !== F.length || keys.some((k) => !F.find((a) => a.name === k)))
        return send(404, { code: "PGRST202", message: `Could not find the function public.${fn}(${keys.join(", ")}) in the schema cache` });
      const ip = String(req.headers["x-test-ip"] || req.socket.remoteAddress || "").replace(/^::ffff:/, "");
      const headers = { "cf-connecting-ip": ip, "x-forwarded-for": ip + ", 10.0.0.1", "user-agent": String(req.headers["user-agent"] || "") };
      const expr = F.length
        ? `select public.${ident(fn)}(${F.map((a) => `${ident(a.name)} => _.${ident(a.name)}`).join(", ")}) from json_to_record(${lit(JSON.stringify(body))}::json) as _(${F.map((a) => `${ident(a.name)} ${a.type}`).join(", ")})`
        : `select public.${ident(fn)}()`;
      const r = await tx(role, claims, headers, expr);
      if (r.err) return send(r.err.code === "42501" ? (role === "anon" ? 401 : 403) : /^(22|23|P0)/.test(r.err.code) ? 400 : 500, { code: r.err.code, message: r.err.message, details: null, hint: null });
      res.writeHead(200, { "Content-Type": "application/json; charset=utf-8", ...CORS }); return res.end(r.val);
    }
    send(404, { message: "not found" });
  } catch (e) { console.error(e); send(500, { message: String(e && e.message || e) }); }
});

// 구글 로그인 흉내: 구글 화면 없이 바로 redirect_to 로 ?code= 를 붙여 돌려보내요. 계정은 _email 이나 /_test/email 로 정한 것, 없으면 teacher@school.test
function authorize(u, res) {
  const to = u.searchParams.get("redirect_to"), ch = u.searchParams.get("code_challenge");
  if (u.searchParams.get("provider") !== "google" || !to || !ch || u.searchParams.get("code_challenge_method") !== "s256") { res.writeHead(400, { "Content-Type": "application/json", ...CORS }); return res.end(JSON.stringify({ code: 400, msg: "bad authorize request" })); }
  const email = String(u.searchParams.get("_email") || NEXT_EMAIL || "teacher@school.test").toLowerCase(); NEXT_EMAIL = null;
  const code = rnd(16); CODES.set(code, { challenge: ch, email, at: Date.now() });
  const back = new URL(to); back.searchParams.set("code", code);
  res.writeHead(302, { Location: back.toString(), "Cache-Control": "no-store" }); res.end();
}

async function auth(u, body, bearer, send) {
  const p = u.pathname.slice("/auth/v1/".length);
  if (p === "token" && u.searchParams.get("grant_type") === "pkce") {
    const c = CODES.get(String(body.auth_code || "")); CODES.delete(String(body.auth_code || "")); // 한 번 쓰면 사라짐
    const ver = String(body.code_verifier || "");
    if (!c || Date.now() - c.at > 600e3) return send(400, { code: 400, error_code: "flow_state_not_found", msg: "invalid flow state, no valid flow state found" });
    if (ver.length < 43 || crypto.createHash("sha256").update(ver).digest("base64url") !== c.challenge) return send(400, { code: 400, error_code: "bad_code_verifier", msg: "code challenge does not match previously saved code verifier" });
    const email = c.email, uid = uidOf(email);
    const out = await psql(`insert into auth.users (id, email, email_confirmed_at) values ('${uid}', ${lit(email)}, now()) on conflict (id) do update set email_confirmed_at = coalesce(auth.users.email_confirmed_at, now());`);
    if (pgErr(out)) return send(500, { msg: out });
    return send(200, session(uid, email));
  }
  if (p === "token" && u.searchParams.get("grant_type") === "refresh_token") {
    const r = REFRESH.get(String(body.refresh_token || ""));
    if (!r) return send(400, { code: 400, error_code: "refresh_token_not_found", msg: "Invalid Refresh Token: Refresh Token Not Found" });
    REFRESH.delete(body.refresh_token); ACCESS.delete(r.a); // 한 번 쓰면 바뀜
    return send(200, session(r.uid, r.email));
  }
  if (p === "logout") {
    const s = ACCESS.get(bearer); if (!s) return send(401, { code: 401, msg: "invalid JWT" });
    ACCESS.delete(bearer); for (const [k, v] of REFRESH) if (v.a === bearer) REFRESH.delete(k);
    return send(204);
  }
  send(404, { msg: "not found" });
}

async function testApi(u, body, send) {
  const p = u.pathname.slice("/_test/".length);
  if (p === "now") { CLOCK = body.ms == null ? null : +body.ms; return send(200, { ms: CLOCK }); }
  if (p === "email") { NEXT_EMAIL = String(body.email || "").trim().toLowerCase() || null; return send(200, {}); } // 다음 구글 로그인의 계정
  if (p === "code") { // 화면 이동 없이 code 만 받기(시험용): ?challenge=&email=
    const code = rnd(16); CODES.set(code, { challenge: String(u.searchParams.get("challenge") || ""), email: String(u.searchParams.get("email") || "teacher@school.test").toLowerCase(), at: Date.now() });
    return send(200, { code });
  }
  if (p === "expire") { for (const s of ACCESS.values()) s.exp = 0; return send(200, {}); } // 선생님 토큰이 끝난 것처럼
  if (p === "unconfirmed") { // 전자우편을 확인하지 않은 사용자(이런 사용자는 선생님 함수를 쓸 수 없어야 함)
    const email = String(body.email || "").toLowerCase(), uid = uidOf(email);
    await psql(`insert into auth.users (id, email, email_confirmed_at) values ('${uid}', ${lit(email)}, null) on conflict (id) do nothing;`);
    return send(200, session(uid, email));
  }
  if (p === "sql") { // 값 하나를 돌려주는 select 식. role 을 주면 그 역할로
    const r = await tx(body.role || "postgres", { role: body.role || "postgres", sub: body.sub || "" }, body.headers || {}, String(body.sql || "select 1"));
    return send(200, r);
  }
  if (p === "exec") { const out = await psql(String(body.sql || "")); return send(200, { out, err: pgErr(out) }); } // 여러 문장(준비용)
  if (p === "reload") { await loadFuncs(); return send(200, { n: Object.keys(FUNCS).length }); }
  send(404, {});
}

loadFuncs().then(() => srv.listen(PORT, "127.0.0.1", () => console.log(`시험용 서버 흉내: http://127.0.0.1:${PORT}  (db ${DB}, 함수 ${Object.keys(FUNCS).length}개, 열쇠 ${KEY})`)));
