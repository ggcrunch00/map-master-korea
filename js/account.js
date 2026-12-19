// ───────── 계정(로그인)·저장소·서버 흉내 ─────────
// 이 파일은 본체(js/app.js)보다 먼저 불려서 window.store 와 window.ACCOUNT 를 만들어요.
//
// 저장소(store) 규칙
//  - 기기 설정(글자 크기·소리·고른 지도 등, DEVICE)은 누가 쓰든 이 기기에 하나만 둬요.
//  - 나머지(별·최고 점수·도감·코스·오늘의 문제·경험치·도전과제)는 '내 기록'이에요.
//    손님일 때는 "mmk.키", 로그인하면 "mmk.u.<계정 id>.키"에 따로 담아요(태블릿을 함께 써도 섞이지 않게).
//  - 로그인한 동안 내 기록이 바뀌면 잠깐 모았다가 서버(백엔드)에 통째로 올려요(push).
//    순위표에 쓰는 '판'은 한 판이 끝날 때마다 따로 올려요(submitPlay). 인터넷이 끊기면 모아 뒀다가 다시 올려요.
//
// 백엔드(서버): 함수 꼴·뜻·오류는 server/CONTRACT.md 에 있어요. 두 가지가 같은 꼴을 지켜요.
//  - MockBackend(이 파일): 이 브라우저 안에서 서버를 흉내 내요. 보안은 없어요(자료가 이 기기에 그대로 있음). 흐름을 미리 보는 용도.
//  - SupabaseBackend(js/backend-supabase.js): 실제 서버. js/config.js 의 backend 를 "supabase" 로 바꾸면 써요.
//
// 개인 정보: 이름·전화번호·이메일을 받지 않아요. 학생은 '학급 코드 + 번호 + 비밀번호 4자리'로만 들어와요.
//   번호가 누구인지는 선생님만 알아요(종이 명렬표).
(() => {
  "use strict";
  const P = "mmk.";
  const CFG = () => window.MMK_CONFIG || {};
  // 기기 설정: 계정과 상관없이 기기에 하나. 새 설정 키를 만들면 여기에 넣어요(안 넣으면 '내 기록'으로 여겨 계정마다 따로 담김)
  const DEVICE = new Set(["atlas", "contrast", "zoom", "help", "sound", "tab", "theme", "grp", "dongSido", "prodMode", "shapeAns", "dexOpen", "editAtlas", "packs", "pack", "acct",
    "bgm", "bgmVol", "tsess", "tSchool", "boardDemo", "boardView", "lastCode", "seen", "pairWith"]);
  // mock.* 서버 흉내 자료, q.<계정> 아직 못 올린 판, dirty.<계정> 아직 못 올린 내 기록 표시, gen.<계정> 이 기기가 아는 기록 세대 번호,
  // base.<계정> 이 기기가 마지막으로 받은(올린) 서버 묶음의 판 번호(rev)
  // lastg.<계정> 놀이·설정마다 지난 판의 맞힌 수와 놓친 이름(결과 화면의 '지난번보다', js/progress.js better). 서버로는 올리지 않아요
  const isDevice = (k) => DEVICE.has(k) || k.startsWith("mock.") || k.startsWith("q.") || k.startsWith("dirty.") || k.startsWith("gen.") || k.startsWith("base.") || k.startsWith("lastg.");
  const ls = {
    get(k) { try { return localStorage.getItem(k); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); return true; } catch { return false; } },
    del(k) { try { localStorage.removeItem(k); } catch {} },
    keys() { try { return Object.keys(localStorage); } catch { return []; } },
  };
  const parse = (v, d) => { if (v == null) return d; try { return JSON.parse(v); } catch { return d; } };
  const fail = (code, message, extra) => Object.assign(new Error(message), { code }, extra || {});
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  // 세션(Acct)은 같은 브라우저의 탭들이 함께 쓰는 mmk.acct 에 있어요. 각 탭은 메모리에도 들고 있고(acct), 저장소에 적힌 글 그대로를 acctRaw 에 둬요.
  //   다른 탭이 나가거나 다른 학생으로 들어오면 저장소의 글이 달라져요. 그때는 follow() 가 저장소의 세션을 따라가요(아래 '여러 탭').
  const acctOf = (raw) => { const a = parse(raw, null); return a && typeof a === "object" && typeof a.uid === "string" ? a : null; };
  let acctRaw = ls.get(P + "acct"), acct = acctOf(acctRaw); // Acct | null(손님)
  const prefix = (uid) => P + "u." + uid + ".";
  const full = (k) => (acct && !isDevice(k) ? prefix(acct.uid) : P) + k;
  let onUserWrite = () => {};

  // 내 기록 키로 쓰지 않는 이름. 옛 화면이 새 서버의 받기 답 { bundle, rev } 를 그대로 내 기록 키로 써 둔 적이 있어요
  //   (bundle 키에는 묶음 사본이 통째로 들어 있어 계속 서버에 실리고 크기 한도에도 걸려요). 모을 때·쓸 때·합칠 때 빼고, 기기에 남아 있으면 지워요
  const NOKEY = ["bundle", "rev"];
  // 내 기록 키 목록(앞붙이 뗀 이름). uid가 없으면 손님 기록
  function userKeys(uid) {
    const pre = uid ? prefix(uid) : P;
    return ls.keys().filter((k) => k.startsWith(pre)).map((k) => k.slice(pre.length))
      .filter((k) => (uid ? true : !k.startsWith("u.") && !isDevice(k)) && !NOKEY.includes(k));
  }
  const dropNo = (pre) => NOKEY.forEach((k) => ls.get(pre + k) != null && ls.del(pre + k));
  function bundle(uid) { const pre = uid ? prefix(uid) : P, o = {}; dropNo(pre); userKeys(uid).forEach((k) => (o[k] = parse(ls.get(pre + k), null))); return o; }
  function writeBundle(uid, b) {
    const pre = uid ? prefix(uid) : P;
    dropNo(pre); userKeys(uid).forEach((k) => ls.del(pre + k));
    Object.entries(b || {}).forEach(([k, v]) => !isDevice(k) && !NOKEY.includes(k) && ls.set(pre + k, JSON.stringify(v)));
  }

  // 읽고 쓰기 전에 저장소의 세션을 따라가요(follow): 다른 탭이 다른 학생으로 들어왔으면 그 학생의 사본을 읽고 써요(나간 학생의 빈 사본에 쓰지 않게)
  window.store = {
    get(k, d) { follow(); return parse(ls.get(full(k)), d); },
    set(k, v) { follow(); ls.set(full(k), JSON.stringify(v)); if (acct && !isDevice(k)) onUserWrite(k); },
    del(k) { follow(); ls.del(full(k)); if (acct && !isDevice(k)) onUserWrite(k); },
  };

  // ── 무작위·날짜(한국 시간)·이름표 ──
  const rnd = (n) => { const a = new Uint32Array(1), lim = Math.floor(4294967296 / n) * n; do crypto.getRandomValues(a); while (a[0] >= lim); return a[0] % n; };
  const pickStr = (abc, len) => Array.from({ length: len }, () => abc[rnd(abc.length)]).join("");
  const newId = (len = 20) => pickStr("abcdefghijklmnopqrstuvwxyz0123456789", len);
  const CODE_ABC = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // 헷갈리는 글자(I·O·0·1) 뺌
  function newPin() { let p; do p = String(rnd(10000)).padStart(4, "0"); while (/^(\d)\1{3}$/.test(p) || "0123456789".includes(p) || "9876543210".includes(p)); return p; }
  const KST = 9 * 3600e3, DAY = 864e5;
  const dn = (ms) => Math.floor((ms + KST) / DAY); // 한국 날짜 번호(1970-01-01 = 0)
  const dstr = (n) => new Date(n * DAY).toISOString().slice(0, 10);
  const dnOf = (s) => Math.round(Date.parse(s + "T00:00:00Z") / DAY);
  // 기간: 주(월요일~일요일)·달(1일~말일). back 0 이번, 1 지난 …  a·b 는 안에서만 쓰는 날짜 번호(b 는 다음 기간 첫날)
  function period(kind, back, now) {
    const t = dn(now); let a, b;
    if (kind === "month") { const d = new Date(t * DAY), y = d.getUTCFullYear(), m = d.getUTCMonth() - back; a = Date.UTC(y, m, 1) / DAY; b = Date.UTC(y, m + 1, 1) / DAY; }
    else { kind = "week"; a = t - ((t + 3) % 7) - 7 * back; b = a + 7; }
    return { kind, from: dstr(a), to: dstr(b - 1), left: back ? 0 : b - t, back, a, b };
  }
  const pub = (p) => ({ kind: p.kind, from: p.from, to: p.to, left: p.left, back: p.back });
  const schoolYear = (ms) => { const d = new Date(ms + KST); return d.getUTCMonth() >= 2 ? d.getUTCFullYear() : d.getUTCFullYear() - 1; }; // 3월~다음 해 2월
  const clean = (s, max) => String(s == null ? "" : s).replace(/[\r\n<>]/g, "").trim().slice(0, max);
  // 학급 이름표 규칙(server/CONTRACT.md 와 같게): "5" + "3" → "5학년 3반", "" + "가람" → "가람반", "특수" + "도움반" → "특수 도움반"
  function labelOf(grade, name) {
    grade = clean(grade, 8); name = clean(name, 12);
    const g = !grade ? "" : /^[0-9~·,\-\s]+$/.test(grade) ? grade + "학년" : grade;
    const n = /^[0-9]+$/.test(name) ? name + "반" : /(반|학급|교실)$/.test(name) ? name : name + "반";
    return g ? g + " " + n : n;
  }
  // 반올림(0.5 는 올림). 나누기 전에 먼저 곱해서 서버(SQL)와 끝자리까지 같게: a ÷ b 를 소수 첫째(q1)·셋째(q3) 자리까지
  const q1 = (a, b) => Math.round((a * 10) / b) / 10, q3 = (a, b) => Math.round((a * 1000) / b) / 1000;
  const r1 = (x) => Math.round(x * 10) / 10, r3 = (x) => Math.round(x * 1000) / 1000; // 예시 자료용
  // 성장: 앞 기간 점수(소수 첫째 자리)가 30 미만이면 없음
  const growOf = (cur, prev) => (prev >= 30 ? q3(Math.round(cur * 10) - Math.round(prev * 10), Math.round(prev * 10)) : null);
  // 시험용 해시(암호용이 아님, cyrb53): '비밀번호는 해시로만 두고 다시 볼 수 없다'는 흐름만 흉내 내요
  function h53(str) {
    let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
    for (let i = 0; i < str.length; i++) { const c = str.charCodeAt(i); h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677); }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
  }
  const pinRec = (pin) => { const salt = newId(8); return [salt, h53(salt + ":" + pin)]; };

  // 묶음의 경험치(prog.xp): 0 이상 정수일 때만 값, 아니면 null(빈 기록·이상한 꼴). 서버의 mmk.jint(bundle->'prog', 'xp', …)와 같은 뜻
  const xpIn = (b) => { const p = b && typeof b === "object" && !Array.isArray(b) ? b.prog : null, x = p && typeof p === "object" && !Array.isArray(p) ? p.xp : null; return Number.isInteger(x) && x >= 0 && x <= 999999999999999 ? x : null; };
  // 올린 판이 계약서 꼴인지(서버도 같은 것을 살펴요)
  const isInt = (x, lo, hi) => Number.isInteger(x) && x >= lo && x <= hi;
  const CODE_RE = /^[A-Za-z0-9_-]{1,12}$/;
  function okPlay(p) {
    if (!p || typeof p !== "object") return false;
    if (typeof p.id !== "string" || !/^[A-Za-z0-9_-]{16,64}$/.test(p.id)) return false;
    // 게임 이름은 아는 것만(서버 mmk.games() 와 같게. 본체의 GAMES 를 씀)
    if (typeof GAMES !== "undefined" && !GAMES.some((g) => g.id === p.game)) return false;
    if (!/^[a-z0-9]{1,16}$/.test(p.game || "") || !/^[a-z]{1,8}$/.test(p.kind || "") || !/^[a-z0-9]{1,16}$/.test(p.atlas || "")) return false;
    if (!isInt(p.lv, 0, 9) || !isInt(p.n, 0, 1000) || !isInt(p.ok, 0, p.n) || !isInt(p.first, 0, p.ok) || !isInt(p.ms, 0, 864e5) || !Number.isFinite(p.at)) return false;
    if (["quit", "retry", "team", "daily"].some((k) => typeof p[k] !== "boolean")) return false;
    if (p.fill != null) { if (!isInt(p.fill.total, 1, 1000) || !isInt(p.fill.found, 0, p.fill.total) || p.n || p.ok || p.first) return false; if (p.ms < p.fill.found * 300) return false; }
    else if (p.ms < p.n * 300) return false; // 너무 빠름
    return ["g", "u"].every((k) => Array.isArray(p[k]) && p[k].length <= 300 && p[k].every((c) => typeof c === "string" && CODE_RE.test(c)));
  }

  // ── 서버 흉내(MockBackend): 이 브라우저의 localStorage 를 서버처럼 씀 ──
  //  mock.classes = { 코드: { school, grade, name, size, board, year, at, pins: { 번호: [소금, 해시] } } }
  //  mock.data.<uid> = 내 기록 묶음,  mock.rev.<uid> = 그 묶음의 판 번호(올릴 때마다 +1),  mock.st.<uid> = 올린 판을 모은 것(날짜별 경험치·참여·맞힌 곳),  mock.fail = 틀린 횟수·잠금
  //  같은 기기에서만 보이므로 '시험용'. 실제 학급 운영에는 진짜 서버가 있어야 해요.
  const MSG = {
    bad: "학급 코드, 번호, 비밀번호 가운데 맞지 않는 것이 있어요. 다시 살펴봐요.",
    locked: (s) => (s > 7200 ? "너무 여러 번 틀려서 잠겼어요. 선생님께 새 비밀번호를 받아요."
      : `여러 번 틀려서 잠깐 잠겼어요. ${s >= 90 ? Math.ceil(s / 60) + "분" : s + "초"} 뒤에 다시 해 봐요. 비밀번호를 모르면 선생님께 말해요.`),
    limit: "잠깐 쉬었다가 다시 해 봐요.", net: "서버에 닿지 못했어요. 인터넷을 살펴봐요.",
    auth: "다시 로그인해 주세요.", forbidden: "내 학급이 아니에요.", invalid: "값이 맞지 않아요. 다시 살펴봐요.",
    stale: "다른 기기에서 올린 기록이 있어요. 합쳐서 다시 올려요.", // 화면이 알아서 합치므로 아이에게 보일 일은 거의 없어요
    // 서버의 대답이 이 화면이 아는 꼴이 아님(서버 규칙을 아직 새것으로 올리지 않음). 화면만 먼저 올라간 사이에 생겨요(server/DEPLOY.md)
    old: "서버를 새로 맞추는 중이에요. 조금 뒤에 다시 들어와 주세요.",
    tab: "다른 탭에서 로그인이 바뀌었어요. 확인하고 다시 해 봐요.", // 같은 브라우저의 다른 탭이 그사이 세션을 바꿈(서버가 주는 오류는 아님)
  };
  // 제보 다듬기: 서버(mmk.report, server/sql/02_functions.sql)와 같은 규칙. 꼴이 틀리면 invalid
  //   kind 네 가지 · msg 는 제어 글자를 띄어쓰기로 바꾸고 clean(300자) 뒤 전화번호·전자우편처럼 보이는 것을 (가림)으로 ·
  //   ctx 는 이름이 [a-z]{1,12} 이고 값이 글·숫자·참거짓인 것만 이름 차례로 30개까지(글은 300자까지)
  const REPORT_KINDS = ["fact", "answer", "bug", "etc"];
  const maskPI = (s) => s.replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, "(가림)").replace(/\d{2,4}[-. ]?\d{3,4}[-. ]?\d{4}/g, "(가림)");
  function reportOf(r) {
    const obj = (x) => !!x && typeof x === "object" && !Array.isArray(x);
    if (!obj(r) || !REPORT_KINDS.includes(r.kind)) throw fail("invalid", MSG.invalid);
    let msg = typeof r.msg === "string" ? r.msg : "";
    if (msg.length > 2000) throw fail("invalid", MSG.invalid);
    msg = maskPI(clean(msg.replace(/[\x00-\x1f\x7f]+/g, " "), 300));
    const ctx = {}; let n = 0;
    if (obj(r.ctx)) for (const k of Object.keys(r.ctx).sort()) {
      if (n >= 30) break;
      const v = r.ctx[k];
      if (/^[a-z]{1,12}$/.test(k) && (typeof v === "string" || typeof v === "boolean" || (typeof v === "number" && Number.isFinite(v)))) { ctx[k] = typeof v === "string" ? v.slice(0, 300) : v; n++; }
    }
    return { kind: r.kind, msg, ctx };
  }
  const DEMO_NAMES = ["도토리나무", "솜사탕구름", "종이배", "반딧불숲", "조약돌", "풍선껌", "딱따구리", "은하수길", "달고나", "해바라기씨", "무지개별", "구름다리", "파랑새숲", "꿈나무열매"];
  const DEMO_SIDO = ["서울특별시", "경기도", "부산광역시", "강원특별자치도", "충청남도", "경상북도", "제주특별자치도"];
  // 학급의 번호들(작은 것부터). 비밀번호가 있는 번호가 곧 학생이에요(뺀 번호는 pins 에서 지우고 gen 만 남겨요)
  const numsOf = (c) => Object.keys((c && c.pins) || {}).map(Number).filter((n) => n >= 1 && n <= 99).sort((a, b) => a - b);
  const MockBackend = {
    id: "mock", label: "시험용(이 기기 안에만 저장)",
    caps: { teacherAuth: false, demo: true },
    _me: null, // 지금 들어와 있는 학생(Acct)
    _now: () => Date.now(), // 시험에서 날짜를 바꿔 볼 수 있게
    _get(k, d) { return parse(ls.get(P + "mock." + k), d); },
    _set(k, v) { ls.set(P + "mock." + k, JSON.stringify(v)); },
    _del(k) { ls.del(P + "mock." + k); },
    _cls() {
      const all = this._get("classes", {}); let old = false;
      Object.values(all).forEach((c) => { // 예전 꼴(이름 한 칸·비밀번호 그대로)을 새 꼴로
        if (c.grade === undefined) { old = true; c.grade = ""; c.name = clean(c.name, 12) || "우리"; c.school = null; c.board = true; c.year = schoolYear(c.at || Date.now()); }
        Object.keys(c.pins || {}).forEach((n) => { if (typeof c.pins[n] === "string") { old = true; c.pins[n] = pinRec(c.pins[n]); } });
      });
      if (old) this._set("classes", all);
      return all;
    },
    _own(code) { const c = this._cls()[code]; if (!c) throw fail("forbidden", MSG.forbidden); return c; },
    _class(code, c) { return { code, school: c.school || null, grade: c.grade, name: c.name, label: labelOf(c.grade, c.name), size: c.size, nums: numsOf(c), board: !!c.board, year: c.year, at: c.at }; },
    _acct(code, c, num) { return { uid: `${code}-${num}`, code, num, className: labelOf(c.grade, c.name), school: c.school ? { id: c.school.id, name: c.school.name } : null, gen: (c.gen && c.gen[num]) || 0 }; },
    _st(uid) { const s = this._get("st." + uid, null) || {}; return { ids: {}, tried: {}, daily: {}, days: {}, last: null, ...s, found: { korea: { g: {}, u: {} }, world: { g: {}, u: {} }, ...(s.found || {}) } }; },
    // 세션: 진짜 서버처럼 토큰을 주고 '서버 쪽'(mock.sess, 같은 브라우저의 탭들이 함께 봄)에 둬요. 한 탭에서 나가면 같은 토큰을 쥔 다른 탭도 끊겨요
    //   mock.sess = { 토큰: [uid, 만든 때] }
    _newSess(uid) {
      const S = this._get("sess", {}), t = newId(32); S[t] = [uid, this._now()];
      const ks = Object.keys(S); if (ks.length > 300) ks.sort((a, b) => S[a][1] - S[b][1]).slice(0, ks.length - 300).forEach((k) => delete S[k]);
      this._set("sess", S); return t;
    },
    _live(a) { const s = a && a.token ? this._get("sess", {})[a.token] : null; return !!s && s[0] === a.uid; },
    _endSess(f) { const S = this._get("sess", {}); let n = 0; Object.keys(S).forEach((t) => { if (f(S[t][0], t)) { delete S[t]; n++; } }); if (n) this._set("sess", S); },
    _need(uid) { if (!this._me || this._me.uid !== uid || !this._live(this._me)) throw fail("auth", MSG.auth); },

    // ── 학생 ──
    async studentLogin(code, num, pin) {
      await wait(150);
      code = String(code || "").toUpperCase().trim(); num = Math.floor(+num); pin = String(pin == null ? "" : pin);
      if (!/^[A-Z0-9]{6}$/.test(code) || !(num >= 1 && num <= 99) || !/^\d{4}$/.test(pin)) throw fail("bad", MSG.bad);
      const now = this._now(), key = code + "-" + num, F = this._get("fail", {}), f = F[key] || { n: 0, until: 0, lock: 0 };
      if (f.until > now) { const s = Math.ceil((f.until - now) / 1000); throw fail("locked", MSG.locked(s), { wait: s }); }
      const c = this._cls()[code], rec = c && c.pins ? c.pins[num] : null;
      if (rec && rec[1] === h53(rec[0] + ":" + pin)) { delete F[key]; this._set("fail", F); const a = this._acct(code, c, num); return (this._me = { ...a, token: this._newSess(a.uid) }); }
      // 틀림: 코드가 없든 번호가 없든 비밀번호가 틀리든 똑같이 대답해요(무엇이 틀렸는지 알려 주지 않음)
      f.n++; f.t = now;
      if (f.n >= 20) f.lock = 86400; // 20번 연달아 틀리면 하루 잠금(4자리 비밀번호를 끝없이 찍어 보지 못하게). 선생님이 새로 만들면 풀림
      else if (f.n >= 5) f.lock = f.lock ? Math.min(f.lock * 2, 3600) : 300;
      if (f.n >= 5) f.until = now + f.lock * 1000;
      F[key] = f;
      const ks = Object.keys(F); if (ks.length > 300) ks.sort((a, b) => (F[a].t || 0) - (F[b].t || 0)).slice(0, ks.length - 300).forEach((k) => delete F[k]);
      this._set("fail", F);
      if (f.until > now) throw fail("locked", MSG.locked(f.lock), { wait: f.lock });
      throw fail("bad", MSG.bad, { left: 5 - f.n });
    },
    async resume(a) {
      const c = a && this._cls()[a.code];
      // 선생님이 이 번호의 기록을 지웠으면(세대 번호가 달라짐) 예전 로그인은 끝난 것으로(진짜 서버가 세션을 끊는 것과 같게)
      if (!c || !(c.pins && c.pins[a.num]) || (a.gen || 0) !== ((c.gen && c.gen[a.num]) || 0) || !this._live(a)) { this._me = null; throw fail("auth", MSG.auth); }
      this._me = { ...this._acct(a.code, c, a.num), token: a.token };
    },
    // 다른 탭이 바꾼 세션을 이 탭도 따라 씀(서버에 묻지 않음). null 이면 이 탭의 세션 기억만 지움
    adopt(a) { this._me = a && a.uid && a.token ? { ...a } : null; },
    async studentLogout() { const m = this._me; this._me = null; if (m && m.token) this._endSess((u, t) => t === m.token); },
    async pull(uid) { await wait(80); this._need(uid); return { bundle: this._get("data." + uid, null), rev: this._get("rev." + uid, 0) }; },
    // base: 이 기기가 마지막으로 받은(올린) 판 번호. 서버의 것과 같을 때만 받고 +1. 다르면(없어도) stale 에 지금 서버 것을 실어 줌(아무것도 안 바꿈)
    async push(uid, b, base) {
      await wait(40); this._need(uid);
      const s = JSON.stringify(b || {});
      if (s.length > 256 * 1024) throw fail("limit", "기록이 너무 커서 올리지 못했어요.");
      const cur = this._get("rev." + uid, 0), now = this._get("data." + uid, null);
      // 판 번호가 맞아도 경험치가 줄어드는 묶음은 받지 않아요(stale 과 똑같이). 서버 쪽 경험치가 있는데 새 묶음에 없거나 꼴이 틀려도 받지 않아요(server/CONTRACT.md '경험치가 줄어드는 올리기')
      const xi = xpIn(b), xc = xpIn(now);
      if (base !== cur || (xc != null && (xi == null || xi < xc))) throw fail("stale", MSG.stale, { bundle: now, rev: cur });
      ls.set(P + "mock.data." + uid, s); this._set("rev." + uid, cur + 1);
      return { rev: cur + 1 };
    },
    async submitPlay(uid, p) {
      await wait(30); this._need(uid);
      if (!okPlay(p)) throw fail("invalid", MSG.invalid);
      const now = this._now(), at = p.at > now + 60000 || p.at < now - 48 * 3600e3 ? now : p.at; // 미래·이틀 넘게 옛날이면 받은 때로
      const day = dstr(dn(at)), st = this._st(uid);
      if (st.ids[p.id]) return { xp: st.ids[p.id][0], day: st.ids[p.id][1] }; // 같은 판을 두 번 올려도 한 번만 셈
      const d = st.days[day] || (st.days[day] = { xp: 0, n: 0, fin: 0, first: 0, qn: 0, reps: {} });
      if (d.n >= 300) throw fail("limit", "오늘은 판을 아주 많이 했어요. 내일 또 해요.");
      const done = !p.quit && !p.retry;
      const xp = window.PROG.xpOf(p, { firstGame: done && !st.tried[p.game], firstDaily: done && p.daily && !st.daily[day], reps: d.reps[p.game] || 0 }).xp;
      d.xp += xp; d.n++;
      if (!p.quit) { d.fin++; if (!p.team && !p.fill) { d.first += p.first; d.qn += p.n; } }
      if (done) { st.tried[p.game] = 1; d.reps[p.game] = (d.reps[p.game] || 0) + 1; if (p.daily) st.daily[day] = 1; }
      if (p.atlas === "korea" || p.atlas === "world") { p.g.forEach((c) => (st.found[p.atlas].g[c] = 1)); p.u.forEach((c) => (st.found[p.atlas].u[c] = 1)); }
      st.ids[p.id] = [xp, day];
      const ids = Object.keys(st.ids); if (ids.length > 600) ids.slice(0, ids.length - 600).forEach((k) => delete st.ids[k]);
      if (!st.last || day > st.last) st.last = day;
      this._set("st." + uid, st);
      return { xp, day };
    },

    // ── 순위표 ── (셈법은 server/CONTRACT.md)
    // 한 학급의 기간 [a, b) 모음
    _agg(code, c, a, b) {
      if (c.demo) return demoAgg(c, a, b);
      let xp = 0, joined = 0, first = 0, qn = 0; const days = new Set();
      for (const n of numsOf(c)) {
        const st = this._get(`st.${code}-${n}`, null); if (!st || !st.days) continue;
        let fin = 0;
        Object.entries(st.days).forEach(([k, d]) => { const t = dnOf(k); if (t < a || t >= b) return; xp += Math.min(d.xp, 500); fin += d.fin; first += d.first; qn += d.qn; if (d.n) days.add(k); });
        if (fin) joined++;
      }
      return { xp, per: q1(xp, c.size), joined, join: q3(joined, c.size), acc: qn >= 100 ? q3(first, qn) : null, days: days.size, size: c.size };
    },
    // 이 기기의 학급 + (예시를 켰으면) 예시 학급
    _all(mine) {
      const list = Object.entries(this._cls()).map(([code, c]) => ({ code, ...c }));
      return this._get("demo", true) ? list.concat(demoClasses(mine)) : list;
    },
    async board(q) {
      await wait(60);
      q = q || {};
      const view = ["class", "school", "schools"].includes(q.view) ? q.view : "class", kind = q.period === "month" ? "month" : "week", back = q.back ? 1 : 0, now = this._now();
      const mineCode = q.code ? String(q.code) : this._me ? this._me.code : null;
      if (q.code) this._own(mineCode);
      if (!mineCode && view !== "schools") throw fail("auth", "로그인하면 볼 수 있어요.");
      const cls = this._cls(), mc = mineCode ? cls[mineCode] : null;
      if (mineCode && !mc) throw fail("auth", MSG.auth);
      const Pd = [0, 1, 2].map((i) => period(kind, back + i, now)); // 이번·앞·그 앞
      const rank = (rows, val, ok) => { // 큰 순서, 같은 값은 같은 등수. 못 드는 줄은 null
        const v = rows.map((r) => (ok(r) ? val(r) : null)), sorted = v.filter((x) => x != null).sort((x, y) => y - x);
        return v.map((x) => (x == null ? null : sorted.indexOf(x) + 1));
      };
      // 학생이 볼 때(선생님이 자기 학급을 보는 것이 아닐 때): 함께한 사람이 3명 못 되는 학급의 점수는 보여 주지 않아요
      const pupil = !q.code;
      if (view === "class") {
        const cur = this._agg(mineCode, mc, Pd[0].a, Pd[0].b), prev = this._agg(mineCode, mc, Pd[1].a, Pd[1].b), goal = mc.size * (kind === "week" ? 300 : 1200);
        let streak = 0; // 목표를 이룬 기간: 경험치 합 ≥ 목표이고 함께한 사람이 3명부터(한두 명의 합이 목표를 넘었는지가 새지 않게)
        for (let i = back; i < back + 60; i++) {
          const p = i === back ? Pd[0] : period(kind, i, now); if (p.b <= dn(mc.at)) break;
          const g = i === back ? cur : this._agg(mineCode, mc, p.a, p.b);
          if (g.xp >= goal && g.joined >= 3) streak++; else if (i > back) break;
        }
        const found = { korea: { g: {}, u: {} }, world: { g: {}, u: {} } };
        for (const n of numsOf(mc)) { const st = this._get(`st.${mineCode}-${n}`, null); if (st && st.found) ["korea", "world"].forEach((k) => ["g", "u"].forEach((t) => Object.assign(found[k][t], (st.found[k] || {})[t] || {}))); }
        const cnt = (o) => Object.keys(o).length;
        let mine = null;
        if (!q.code && this._me) { const st = this._st(this._me.uid); let x = 0; Object.entries(st.days).forEach(([k, d]) => { const t = dnOf(k); if (t >= Pd[0].a && t < Pd[0].b) x += Math.min(d.xp, 500); }); mine = { xp: x }; }
        const low = pupil && cur.joined < 3;
        return { view, period: pub(Pd[0]), cls: { label: labelOf(mc.grade, mc.name), size: mc.size, school: mc.school ? { id: mc.school.id, name: mc.school.name } : null, board: !!mc.board },
          xp: low ? null : cur.xp, per: low ? null : cur.per, goal, joined: cur.joined, acc: low ? null : cur.acc, days: cur.days, ...(low ? { low: true } : {}),
          prev: Pd[1].b <= dn(mc.at) ? null : pupil && prev.joined < 3 ? { xp: null, per: null, joined: prev.joined } : { xp: prev.xp, per: prev.per, joined: prev.joined }, streak,
          found: { korea: { g: cnt(found.korea.g), u: cnt(found.korea.u) }, world: { g: cnt(found.world.g), u: cnt(found.world.u) } }, mine };
      }
      const all = this._all(mc ? { code: mineCode, ...mc } : null);
      if (view === "school") {
        const metric = ["xp", "join", "acc", "grow"].includes(q.metric) ? q.metric : "xp";
        const off = !mc.board, sch = mc.school || null;
        const list = !sch || off ? [{ code: mineCode, ...mc }] : all.filter((c) => c.school && c.school.id === sch.id && (c.board || c.code === mineCode));
        const rows = list.map((c) => {
          const g = Pd.map((p) => this._agg(c.code, c, p.a, p.b));
          // 성장은 앞 기간에도 3명부터 함께했을 때만(앞 기간 한두 명의 점수가 성장률로 새지 않게)
          const gw = (a, b) => (b.joined >= 3 ? growOf(a.per, b.per) : null);
          return { label: (c.demo ? "예시 " : "") + labelOf(c.grade, c.name), size: c.size, per: g[0].per, xp: g[0].xp, joined: g[0].joined, join: g[0].join, acc: g[0].acc, grow: gw(g[0], g[1]),
            low: g[0].joined < 3, me: c.code === mineCode, ...(c.demo ? { demo: true } : {}), _p: { per: g[1].per, join: g[1].join, acc: g[1].acc, grow: gw(g[1], g[2]), joined: g[1].joined } };
        });
        const key = metric === "xp" ? "per" : metric, solo = !sch || off;
        const rk = rank(rows, (r) => r[key], (r) => !solo && !r.low && r[key] != null), prk = rank(rows, (r) => r._p[key], (r) => !solo && r._p.joined >= 3 && r._p[key] != null);
        rows.forEach((r, i) => {
          r.rank = rk[i]; r.prevRank = prk[i]; delete r._p;
          // 참여가 3명 못 되는 학급은 점수를 주지 않아요(한두 명의 점수가 드러나지 않게). 함께한 사람 수만.
          // 학생이 볼 때는 내 학급 줄도 가려요(우리 반 합 − 내가 보탠 것 = 짝의 점수가 되지 않게). 선생님이 자기 학급을 볼 때만 내 줄을 그대로
          if (r.low && !(r.me && !pupil)) Object.assign(r, { per: null, xp: null, join: null, acc: null, grow: null, rank: null, prevRank: null });
        });
        rows.sort((x, y) => (x.rank == null) - (y.rank == null) || (x.rank != null && x.rank - y.rank) || x.label.localeCompare(y.label, "ko"));
        return { view, period: pub(Pd[0]), school: sch ? { id: sch.id, name: sch.name } : null, metric, rows, ...(off ? { off: true } : {}) };
      }
      // 학교 순위: 목록에 있는 학교(custom 아님)의 board 학급만
      const metric = ["xp", "join", "grow"].includes(q.metric) ? q.metric : "xp";
      const my = mc && mc.school && !mc.school.custom ? mc.school : null;
      const scope = q.scope === "sido" && my && my.sido ? "sido" : "all";
      const by = {};
      all.forEach((c) => { if (!c.school || c.school.custom || !c.board) return; if (scope === "sido" && c.school.sido !== my.sido) return; (by[c.school.id] = by[c.school.id] || { s: c.school, cs: [] }).cs.push(c); });
      const score = (cs, p) => { // 함께한 사람이 3명부터인 학급만으로 학교 점수(가린 학급의 점수가 학교 점수에 섞여 뺄셈으로 드러나지 않게)
        let xp = 0, size = 0, joined = 0, n = 0;
        cs.forEach((c) => { const g = this._agg(c.code, c, p.a, p.b); if (g.joined >= 3) { xp += g.xp; size += c.size; joined += g.joined; n++; } });
        return { per: size ? q1(xp, size) : 0, joined, join: size ? q3(joined, size) : 0, classes: n, ok: joined >= 5 };
      };
      let rows = Object.values(by).map(({ s, cs }) => {
        const g = Pd.map((p) => score(cs, p));
        // 성장은 앞 기간에도 학교가 순위에 들 만큼(5명부터) 함께했을 때만. 앞 기간에 가린 학교 점수가 성장률로 거꾸로 셈해지지 않게
        const gw = (a, b) => (b.ok ? growOf(a.per, b.per) : null);
        return { name: s.name, sido: s.sido || "", sgg: s.sgg || "", per: g[0].per, joined: g[0].joined, join: g[0].join, classes: g[0].classes, grow: gw(g[0], g[1]), me: !!my && s.id === my.id,
          ...(cs.every((c) => c.demo) ? { demo: true } : cs.some((c) => c.demo) ? { demo: "mix" } : {}), _ok: g[0].ok, _p: { per: g[1].per, join: g[1].join, grow: gw(g[1], g[2]), ok: g[1].ok } };
      });
      const key = metric === "xp" ? "per" : metric;
      const rk = rank(rows, (r) => r[key], (r) => r._ok && r[key] != null), prk = rank(rows, (r) => r._p[key], (r) => r._p.ok && r._p[key] != null);
      rows.forEach((r, i) => {
        r.rank = rk[i]; r.prevRank = prk[i];
        if (!r._ok) Object.assign(r, { per: null, join: null, grow: null, rank: null, prevRank: null }); // 함께한 사람이 5명 못 되는 학교는 점수를 주지 않아요
        delete r._p; delete r._ok;
      });
      rows.sort((x, y) => (x.rank == null) - (y.rank == null) || (x.rank != null && x.rank - y.rank) || x.name.localeCompare(y.name, "ko"));
      const mine = rows.find((r) => r.me) || null, ranked = rows.filter((r) => r.rank != null);
      return { view, period: pub(Pd[0]), scope, sido: scope === "sido" ? my.sido : null, metric, rows: ranked.slice(0, 50), mine, total: ranked.length };
    },
    // 순위표 화면을 미리 볼 수 있게 가짜 학교·학급을 섞어 줌(시험용에만 있음. 처음에는 켜져 있음). on 을 안 주면 지금 값만 돌려줌
    // ── 제보(server/CONTRACT.md '제보'): 시험용은 이 기기의 mock.reports 에 100개까지 모아요. 누가 보냈는지는 적지 않아요
    async report(r) {
      const v = reportOf(r), L = this._get("reports", []);
      L.push({ at: this._now(), ...v }); this._set("reports", L.slice(-100));
      return true;
    },
    async demoBoard(on) { if (on !== undefined) this._set("demo", !!on); return this._get("demo", true); },

    // ── 선생님 ── (시험용은 로그인이 없음: 이 기기에서 만든 학급이 곧 내 학급)
    async teacher() { return { signedIn: true, verified: true, mock: true }; },
    async teacherSignIn() { return { sent: true }; },
    async teacherVerify() { return { signedIn: true, verified: true }; },
    async teacherSignOut() {},
    async teacherDelete() {}, // 실제 서버에만 있음(선생님 탈퇴)
    _school(s) {
      if (!s) return null;
      if (s.custom || !/^B\d{9}$/.test(s.id || "")) { const name = clean(s.name, 30); if (!name) throw fail("invalid", "학교 이름을 적어 주세요."); return { id: "X" + h53("mock:" + name), name, sido: "", sgg: "", custom: true }; }
      return { id: s.id, name: clean(s.name, 40), sido: clean(s.sido, 20), sgg: clean(s.sgg, 20) };
    },
    async createClass(o) {
      await wait(60);
      o = o || {};
      const all = this._cls(), grade = clean(o.grade, 8), name = clean(o.name, 12), size = Math.floor(+o.size);
      if (!name) throw fail("invalid", "학급 이름을 적어 주세요.");
      if (!(size >= 1 && size <= 60)) throw fail("invalid", "학생 수는 1명부터 60명까지예요.");
      if (Object.keys(all).length >= 60) throw fail("limit", "학급은 60개까지 만들 수 있어요.");
      let code; do code = pickStr(CODE_ABC, 6); while (all[code]);
      const pins = {}, recs = {}; for (let i = 1; i <= size; i++) { pins[i] = newPin(); recs[i] = pinRec(pins[i]); }
      const at = this._now();
      all[code] = { school: this._school(o.school), grade, name, size, board: o.board !== false, year: schoolYear(at), at, pins: recs };
      this._set("classes", all);
      return { cls: this._class(code, all[code]), pins };
    },
    async classes() { return Object.entries(this._cls()).map(([code, c]) => this._class(code, c)).sort((a, b) => b.at - a.at); },
    async updateClass(code, patch) {
      const all = this._cls(), c = all[code]; if (!c) throw fail("forbidden", MSG.forbidden);
      patch = patch || {};
      if ("grade" in patch) c.grade = clean(patch.grade, 8);
      if ("name" in patch) { const n = clean(patch.name, 12); if (!n) throw fail("invalid", "학급 이름을 적어 주세요."); c.name = n; }
      if ("board" in patch) c.board = !!patch.board;
      if ("school" in patch) c.school = this._school(patch.school);
      this._set("classes", all);
      return this._class(code, c);
    },
    async addStudents(code, n) {
      const all = this._cls(), c = all[code]; if (!c) throw fail("forbidden", MSG.forbidden);
      n = Math.floor(+n);
      if (!(n >= 1) || c.size + n > 60) throw fail("limit", "한 학급은 60명까지예요.");
      const ns = numsOf(c), top = ns.length ? ns[ns.length - 1] : 0; // 가장 큰 번호 뒤에 이어서(1~13·31~43 이면 44번부터)
      if (top + n > 99) throw fail("limit", "번호는 99번까지예요. 번호 고치기로 빈 번호를 넣어 주세요.");
      const r = this._apply(all, code, ns.concat(Array.from({ length: n }, (_, i) => top + 1 + i)));
      return { cls: r.cls, pins: r.pins };
    },
    // 번호 목록을 그대로 맞춤(server/CONTRACT.md 의 setNums): 없던 번호는 새 비밀번호, 빠진 번호는 기록을 지우고 뺌(gen 은 남겨 이어 감)
    async setNums(code, nums) {
      const all = this._cls(); if (!all[code]) throw fail("forbidden", MSG.forbidden);
      if (!Array.isArray(nums) || nums.length > 200 || nums.some((x) => typeof x !== "number" || !Number.isInteger(x) || x < 1 || x > 99)) throw fail("invalid", "번호는 1번부터 99번까지예요.");
      const want = [...new Set(nums)].sort((a, b) => a - b);
      if (!want.length) throw fail("invalid", "번호를 하나 넘게 적어 주세요.");
      if (want.length > 60) throw fail("limit", "한 학급은 60명까지예요.");
      return this._apply(all, code, want);
    },
    _apply(all, code, want) {
      const c = all[code], cur = numsOf(c), add = want.filter((n) => !cur.includes(n)), del = cur.filter((n) => !want.includes(n)), pins = {};
      c.gen = c.gen || {};
      const F = this._get("fail", {});
      del.forEach((num) => {
        const uid = `${code}-${num}`; delete c.pins[num]; c.gen[num] = (c.gen[num] || 0) + 1;
        if (this._me && this._me.uid === uid) this._me = null;
        this._endSess((u) => u === uid);
        this._del("data." + uid); this._del("st." + uid); this._set("rev." + uid, this._get("rev." + uid, 0) + 1); delete F[uid];
      });
      add.forEach((num) => { pins[num] = newPin(); c.pins[num] = pinRec(pins[num]); delete F[`${code}-${num}`]; });
      c.size = want.length; this._set("classes", all); this._set("fail", F);
      return { cls: this._class(code, c), pins, removed: del };
    },
    async roster(code) {
      const c = this._own(code), F = this._get("fail", {}), now = this._now();
      return numsOf(c).map((num) => {
        const uid = `${code}-${num}`, b = this._get("data." + uid, null), st = this._get("st." + uid, null), f = F[uid];
        return { num, prog: (b && b.prog) || null, last: (st && st.last) || null, locked: !!(f && f.until > now) };
      });
    },
    async resetPin(code, num) {
      const all = this._cls(), c = all[code]; if (!c) throw fail("forbidden", MSG.forbidden);
      num = Math.floor(+num); if (!c.pins[num]) throw fail("invalid", MSG.invalid);
      const pin = newPin(); c.pins[num] = pinRec(pin); this._set("classes", all);
      const F = this._get("fail", {}); delete F[`${code}-${num}`]; this._set("fail", F);
      if (this._me && this._me.uid === `${code}-${num}`) this._me = null; // 그 번호로 들어와 있던 세션은 끊김
      this._endSess((u) => u === `${code}-${num}`);
      return { pin };
    },
    async resetPins(code) {
      const all = this._cls(), c = all[code]; if (!c) throw fail("forbidden", MSG.forbidden);
      const pins = {}, F = this._get("fail", {});
      for (const i of numsOf(c)) { pins[i] = newPin(); c.pins[i] = pinRec(pins[i]); delete F[`${code}-${i}`]; }
      this._set("classes", all); this._set("fail", F);
      if (this._me && this._me.code === code) this._me = null; // 이 학급으로 들어와 있던 세션은 끊김
      this._endSess((u) => u.startsWith(code + "-"));
      return { pins };
    },
    // 한 번호의 기록을 모두 지우고 새 비밀번호를 줌(번호는 남음)
    async clearStudent(code, num) {
      const all = this._cls(), c = all[code]; if (!c) throw fail("forbidden", MSG.forbidden);
      num = Math.floor(+num); if (!c.pins[num]) throw fail("invalid", MSG.invalid);
      const pin = newPin(), uid = `${code}-${num}`; c.pins[num] = pinRec(pin);
      c.gen = c.gen || {}; c.gen[num] = (c.gen[num] || 0) + 1; this._set("classes", all); // 세대 번호: 기기에 남은 옛 사본이 다시 올라오지 못하게
      if (this._me && this._me.uid === uid) this._me = null;
      this._endSess((u) => u === uid);
      this._del("data." + uid); this._del("st." + uid); this._set("rev." + uid, this._get("rev." + uid, 0) + 1); // 판 번호는 이어서(옛 기기의 base 가 다시 맞지 않게)
      const F = this._get("fail", {}); delete F[uid]; this._set("fail", F);
      return { pin };
    },
    async deleteClass(code) {
      const all = this._cls(), c = all[code]; if (!c) return;
      const F = this._get("fail", {});
      for (let i = 1; i <= 99; i++) { this._del(`data.${code}-${i}`); this._del(`rev.${code}-${i}`); this._del(`st.${code}-${i}`); delete F[`${code}-${i}`]; }
      delete all[code]; this._set("classes", all); this._set("fail", F);
      if (this._me && this._me.code === code) this._me = null;
      this._endSess((u) => u.startsWith(code + "-"));
    },
  };
  window.MMK_ERR = { fail, MSG };
  // 예시 자료: 이름에 '예시'가 붙는 가짜 학급·학교. 숫자는 학급·기간마다 정해진 흉내(볼 때마다 같음)
  const seedOf = (s) => parseInt(h53(s).slice(0, 6), 36) / 2176782336; // 0~1
  function demoAgg(c, a, b) {
    const days = b - a, s1 = seedOf(c.code + ":" + a + ":x"), s2 = seedOf(c.code + ":" + a + ":j"), s3 = seedOf(c.code + ":" + a + ":a");
    const el = Math.max(0, Math.min(b, dn(MockBackend._now()) + 1) - a) / days, wk = (days / 7) * el; // 이번 기간은 지난 날만큼만(진짜 학급과 견줄 만하게)
    const joined = Math.max(0, Math.min(c.size, Math.round(c.size * (0.35 + 0.65 * s2) * Math.min(1, 0.45 + 0.55 * el) * (c.lowDemo ? 0.08 : 1))));
    const xp = Math.round(joined * (140 + 520 * s1) * wk), qn = joined * Math.round(60 * wk);
    return { xp, per: r1(xp / c.size), joined, join: r3(joined / c.size), acc: qn >= 100 ? r3(0.52 + 0.4 * s3) : null, days: Math.min(Math.ceil(days * el), Math.round((3 + 4 * s1) * wk)), size: c.size };
  }
  function demoClasses(mine) {
    const out = [], mySchool = mine && mine.school ? mine.school : null;
    // 우리 학교 안의 예시 학급 다섯(한 반은 참여가 적어 순위 밖으로 보이게)
    if (mySchool) for (let i = 1; i <= 5; i++) out.push({ demo: true, lowDemo: i === 5, code: "DEMO-M" + i, school: mySchool, grade: mine.grade || "5", name: String(((+mine.name || 0) + i - 1) % 9 + 1), size: 20 + ((i * 3) % 7), board: true, at: 0 });
    // 예시 학교 열네 곳(절반은 보는 사람과 같은 시도)
    DEMO_NAMES.forEach((nm, i) => {
      const sido = mySchool && mySchool.sido && i % 2 === 0 ? mySchool.sido : DEMO_SIDO[i % DEMO_SIDO.length];
      const school = { id: "B9999" + String(90000 + i), name: `예시 ${nm}초등학교`, sido, sgg: "" };
      for (let k = 1; k <= 2 + (i % 3); k++) out.push({ demo: true, code: `DEMO-${i}-${k}`, school, grade: "5", name: String(k), size: 18 + ((i + k * 5) % 10), board: true, at: 0 });
    });
    return out;
  }

  // ── 두 기기의 기록 합치기(늘기만 하는 합치기) ──
  // 한 학생이 기기 두 대를 쓰면 서버 묶음과 이 기기 사본이 따로 자라요. 올리기가 '판 번호가 다르다'(stale)고 하거나,
  // 못 올린 사본을 가진 채 다시 로그인하면 둘을 합쳐요. 규칙은 '늘기만' 해서 몇 번을 합쳐도, 어느 쪽을 먼저 해도 같은 값이 나오고,
  // 이미 서버에 닿은 것을 또 합쳐도 숫자가 부풀지 않아요(더하지 않고 큰 쪽).
  //   한계: 두 기기에서 따로 쌓인 경험치·판 수는 더하지 않고 큰 쪽으로 맞춰요(작은 쪽에서 쌓은 만큼은 빠짐). 순위표는 서버가 판으로 따로 세서 상관없어요.
  //   이 기기 것을 앞세우는 것: last(이어서 하기)·prog.tot(지도의 곳 수)·모르는 키. 이 셋만 어느 쪽이 먼저냐에 따라 달라요.
  // 새 '내 기록' 키를 만들면 여기 규칙에 맞는지 살펴요(모르는 키는 이 기기 것이 이겨서, 늘기만 하는 값이면 다른 기기 것이 사라질 수 있어요).
  // 서버 묶음은 믿을 수 없는 값이라(꼴이 다른 값이 와도) 예외 없이 돌아가야 해요.
  const isObj = (x) => !!x && typeof x === "object" && !Array.isArray(x);
  const isNum = (x) => typeof x === "number" && Number.isFinite(x);
  const big = (a, b) => (isNum(a) && isNum(b) ? Math.max(a, b) : isNum(a) ? a : isNum(b) ? b : a !== undefined ? a : b); // 숫자는 큰 쪽
  const small = (a, b) => (isNum(a) && isNum(b) ? Math.min(a, b) : isNum(a) ? a : isNum(b) ? b : a !== undefined ? a : b);
  const eachKey = (a, b, f) => { const o = {}; new Set([...Object.keys(isObj(a) ? a : {}), ...Object.keys(isObj(b) ? b : {})]).forEach((k) => { const v = f(isObj(a) ? a[k] : undefined, isObj(b) ? b[k] : undefined, k); if (v !== undefined) o[k] = v; }); return o; };
  const bigEach = (a, b) => eachKey(a, b, big); // 키마다 큰 쪽(횟수 표)
  const union = (a, b) => eachKey(a, b, (x, y) => (x || y ? 1 : undefined)); // 1 표시의 합집합
  const local1 = (a, b) => (a !== undefined ? a : b); // 이 기기 것이 있으면 그것
  // 최고 기록 꼴: { score, of, t } · { found, total, t } · 오늘의 문제 { score }. 점수(찾은 곳)가 큰 쪽, 같으면 시간이 짧은 쪽
  function best(a, b) {
    if (!isObj(a) || !isObj(b)) return local1(a, b);
    const k = isNum(a.found) || isNum(b.found) ? "found" : "score";
    if (!isNum(a[k]) || !isNum(b[k])) return isNum(a[k]) ? a : isNum(b[k]) ? b : a;
    if (a[k] !== b[k]) return a[k] > b[k] ? a : b;
    return isNum(a.t) && isNum(b.t) && b.t < a.t ? b : a;
  }
  const isBest = (v) => isObj(v) && (isNum(v.score) || isNum(v.found));
  function mergeProg(a, b) {
    if (!isObj(a)) return isObj(b) ? b : local1(a, b); // 이 기기 prog 가 망가졌으면 서버 것(서버는 경험치 없는 묶음을 받지 않아서, 안 그러면 끝내 못 올려요)
    if (!isObj(b)) return a;
    const o = eachKey(a, b, local1); // 모르는 칸: 이 기기 것
    ["v", "xp", "plays", "firsts", "perfect", "hist", "team", "fillAll", "daily"].forEach((k) => { if (k in o) o[k] = big(a[k], b[k]); });
    ["days", "tried"].forEach((k) => { if (k in o) o[k] = bigEach(a[k], b[k]); });
    ["dailyDays", "atl"].forEach((k) => { if (k in o) o[k] = union(a[k], b[k]); });
    if ("found" in o) o.found = eachKey(a.found, b.found, (x, y) => (isObj(x) && isObj(y) ? eachKey(x, y, union) : local1(x, y)));
    if ("ach" in o) o.ach = eachKey(a.ach, b.ach, small); // 받은 때: 이른 쪽
    if ("today" in o) {
      const x = a.today, y = b.today;
      o.today = !isObj(x) || !isObj(y) ? local1(x, y) : x.d === y.d ? { ...y, ...x, n: bigEach(x.n, y.n) } : String(x.d) > String(y.d) ? x : y;
    }
    if ("tot" in o) o.tot = isObj(a.tot) && isObj(b.tot) ? { ...b.tot, ...a.tot } : local1(a.tot, b.tot);
    return o;
  }
  // a: 이 기기 사본, b: 서버 묶음. 둘 다 { 키: 값 }
  function merge(a, b) {
    return eachKey(isObj(a) ? a : {}, isObj(b) ? b : {}, (x, y, k) => {
      if (NOKEY.includes(k)) return undefined; // 내 기록 키가 아님(옛 화면이 받기 답을 그대로 써 둔 것)
      if (x === undefined || y === undefined) return local1(x, y);
      if (k === "prog") return mergeProg(x, y);
      if (k === "rec") return eachKey(x, y, (r, t) => (isObj(r) && isObj(t) ? { ...t, ...r, stars: big(r.stars, t.stars), plays: big(r.plays, t.plays), at: big(r.at, t.at) } : local1(r, t)));
      if (k === "dex") return Array.isArray(x) && Array.isArray(y) ? [...new Set([...x, ...y])] : local1(x, y);
      if (k === "courseDone") return isObj(x) && isObj(y) ? union(x, y) : local1(x, y);
      if (k === "last") return x;
      if (isBest(x) && isBest(y)) return best(x, y); // best.* · bestQ.* · fill.* · 게임별 최고 · daily.best · daily.<날짜>
      return x;
    });
  }
  // 합치다가 뜻밖의 꼴로 멈추면 이 기기 것을 그대로(로그인·올리기가 막히지 않게)
  const safeMerge = (a, b) => { try { return merge(a, b); } catch (e) { console.warn("기록 합치기 실패", e); return isObj(a) ? a : {}; } };

  // ── 계정 ──
  let backend = null, pushTimer = 0, listeners = [], readyP = null;
  let sentOk = null; // 마지막으로 서버에 닿았고 그때 저장소의 묶음과 같았던 것 { uid, s: 글 }. 나가기가 사본을 지우기 직전에 다시 견줘요
  function pick() {
    const c = CFG();
    if (c.backend === "supabase") {
      if (typeof window.SupabaseBackend === "function" && c.supabase && c.supabase.url) {
        try { return window.SupabaseBackend(c.supabase); } catch (e) { console.error(e); }
      }
      console.warn("js/config.js 의 서버 설정이 비었거나 맞지 않아 시험용(이 기기 안)으로 열어요.");
    }
    return MockBackend;
  }
  const be = () => backend || (backend = pick());
  const changed = (why) => listeners.forEach((f) => { try { f(acct, why); } catch (e) { console.error(e); } });
  const dirtyKey = (uid) => P + "dirty." + uid, qKey = (uid) => P + "q." + uid, baseKey = (uid) => P + "base." + uid;
  // 이 기기가 아는 서버 묶음의 판 번호(base). 없으면 null(올리면 stale 이 와서 합친 뒤 다시 올림)
  const baseOf = (uid) => { const v = ls.get(baseKey(uid)); return v != null && /^\d+$/.test(v) ? +v : null; };
  const setBase = (uid, n) => (Number.isInteger(n) && n >= 0 ? ls.set(baseKey(uid), String(n)) : ls.del(baseKey(uid)));
  // 이 기기 사본을 지울 때는 base 도 함께 지워요. 지운(빈) 사본이 '맞는 base'로 올라가 서버 기록을 덮는 길이 없게(base 가 없으면 stale → 합치기)
  //   base 를 먼저 지워요. 다른 탭은 저장소에 적힌 차례대로 보므로, '사본은 비었는데 base 는 남은' 때를 보지 않아요
  const wipe = (uid) => { ls.del(baseKey(uid)); writeBundle(uid, {}); };
  // 서버의 받기 답이 새 꼴 { bundle: {…} | null, rev: 0 이상 정수 } 인지. 아니면 서버 규칙이 아직 옛것(묶음을 그대로 주던 때)이라 'old'
  function pulled(r) {
    const ks = isObj(r) ? Object.keys(r).sort().join(",") : "";
    if (ks !== "bundle,rev" || !Number.isInteger(r.rev) || r.rev < 0 || !(r.bundle === null || isObj(r.bundle))) throw fail("old", MSG.old);
    return r;
  }
  // 세션 적기·지우기(저장소와 이 탭의 기억을 함께)
  const saveAcct = (a) => { acct = a; a ? ls.set(P + "acct", JSON.stringify(a)) : ls.del(P + "acct"); acctRaw = ls.get(P + "acct"); };

  // ── 여러 탭 ──
  // 세션(mmk.acct)·내 기록 사본·base·dirty·q 는 같은 브라우저의 탭들이 함께 써요. 그런데 각 탭은 메모리의 세션만 믿었어요.
  //   탭 A 에서 나갔다가 다시 들어오거나(새 토큰), 다른 학생이 들어오면 탭 B 는 옛 세션을 쥐고 있어요. 그 B 가 옛 토큰으로 올리다 auth 를 받아
  //   함께 쓰는 사본을 지우고(base 는 남김), A 가 그 빈 사본에 한 판만 쌓아 '맞는 base'로 올려 서버 기록이 통째로 바뀌었어요.
  // 그래서 함께 쓰는 것을 읽고 쓰고 지우고 올리기 전에는 저장소의 세션이 이 탭이 아는 것(글 그대로)과 같은지 봐요.
  //   다르면 아무것도 지우거나 올리지 않고 저장소의 세션을 따라가요: 없으면 손님으로, 다른 학생이면 그 학생으로, 같은 학생의 새 토큰이면 그 토큰으로.
  //   같으면 true, 따라갔으면 false. storage 사건(다른 탭이 바꾼 바로 그때)·탭이 다시 보일 때도 불러요. 사건이 오지 않아도 다음 읽기·쓰기에서 따라가요.
  function follow() {
    const raw = ls.get(P + "acct");
    if (raw === acctRaw) return true;
    const next = acctOf(raw);
    clearTimeout(pushTimer); pushTimer = 0; // 앞 세션의 올리기 예약은 버림(못 올린 표시 dirty 는 그 계정에 남아 다음에 올라감)
    acct = next; acctRaw = raw; readyP = Promise.resolve(); // 다른 탭이 이미 들어온 세션: 되살리기를 다시 하지 않음(끝났으면 다음 요청이 auth)
    try { const B = be(); if (B.adopt) B.adopt(next); else if (next) B.resume(next).catch(() => {}); } catch (e) { console.warn(e); }
    seen = Math.max(seen, +ls.get(P + "seen") || 0);
    if (acct && ls.get(dirtyKey(acct.uid))) pushTimer = setTimeout(pushNow, 1500);
    setTimeout(() => { changed("tab"); if (acct) drain(); }, 0); // 화면(이름·레벨·순위표)은 바뀐 세션으로 다시 그림
    return false;
  }
  addEventListener("storage", (e) => { if (e.key == null || e.key === P + "acct") follow(); });

  // 세션이 끝남(서버가 auth 라고 함): 이 기기에서는 손님으로. 아직 못 올린 기록은 남겨 두고 다음에 들어올 때 올려요
  //   mine: auth 를 받은 요청을 보낼 때의 세션(acctRaw). 그사이 다른 탭이 세션을 바꿨으면 그 세션을 따라가고 아무것도 지우지 않아요
  function expire(mine) {
    if (!follow() || !acct || acctRaw !== mine) return;
    const uid = acct.uid; clearTimeout(pushTimer); pushTimer = 0;
    saveAcct(null);
    if (!ls.get(dirtyKey(uid))) wipe(uid);
    changed("expired");
  }
  // 저장해 둔 계정이 있으면 서버 세션을 되살림. 한 번만 함
  function ready() {
    return readyP || (readyP = (async () => {
      follow(); if (!acct) return;
      const mine = acctRaw;
      try { await be().resume(acct); } catch (e) { if (e && e.code === "auth") expire(mine); else console.warn("세션 되살리기 실패", e); }
      follow();
      if (acct && ls.get(dirtyKey(acct.uid))) onUserWrite();
      drain();
    })());
  }
  // 올리기: 내가 아는 판 번호(base)를 함께 보내요. 그사이 다른 기기가 올렸으면(stale) 서버 것과 합쳐 다시 올려요(많아야 3번)
  //   기다린 뒤마다 세션이 그대로인지 봐요(still). 다른 탭이 다른 학생으로 바꿨으면 올리지도, base 를 적지도 않아요
  async function pushNow() {
    clearTimeout(pushTimer); pushTimer = 0;
    if (!follow()) return false; // 다른 탭이 세션을 바꿈: 이 부름은 앞 세션 것이라 올리지 않아요(바뀐 세션에 못 올린 것이 있으면 follow 가 따로 예약)
    if (!acct) return true;
    const uid = acct.uid, still = () => { follow(); return !!acct && acct.uid === uid; };
    let mine = acctRaw;
    try {
      await ready(); if (!still()) return false;
      for (let i = 0; i < 3; i++) {
        mine = acctRaw;
        const sent = bundle(uid), sentS = JSON.stringify(sent);
        let r;
        try { r = await be().push(uid, sent, baseOf(uid)); }
        catch (e) {
          if (!e || e.code !== "stale") throw e;
          if (!still()) return false;
          if (!Number.isInteger(e.rev) || e.rev < 0) throw fail("old", MSG.old);
          // 기다리지 않고 바로(같은 틱 안에서) 지금 사본을 읽어 합쳐 써요. 그사이 끝난 판이 사라지지 않게
          writeBundle(uid, safeMerge(bundle(uid), e.bundle)); setBase(uid, e.rev); changed("sync");
          continue;
        }
        // 대답에 새 판 번호가 없으면 서버가 아직 옛것: 올린 것으로 치지 않아요(못 올린 표시를 남겨 두고 다음에 다시)
        if (!r || !Number.isInteger(r.rev) || r.rev < 1) throw fail("old", MSG.old);
        if (!still()) return false;
        // 못 올린 표시는 '보낸 묶음 == 지금 저장소의 묶음'일 때만 지워요(사이에 기다림 없이 바로). 기다리는 동안 같은 학생의 다른 탭이 끝낸 판은
        //   이 탭의 쓰기 횟수(rev)로는 보이지 않아서, 예전에는 그 판을 못 올린 채 표시를 지웠어요(나가기라면 사본까지 지움)
        setBase(uid, r.rev); if (JSON.stringify(bundle(uid)) === sentS) { ls.del(dirtyKey(uid)); sentOk = { uid, s: sentS }; } return true;
      }
      return false; // 세 번 모두 다른 기기에 밀림: 못 올린 표시(dirty)는 남겨 두고 다음에 다시
    } catch (e) { if (e && e.code === "auth") expire(mine); else console.warn("기록 올리기 실패", e); return false; }
  }
  onUserWrite = () => { if (acct) ls.set(dirtyKey(acct.uid), "1"); clearTimeout(pushTimer); pushTimer = setTimeout(pushNow, 1500); };
  addEventListener("pagehide", () => { if (pushTimer) pushNow(); });

  // 판 올리기: 차례로 올리고, 서버에 닿지 못하면 남겨 뒀다가 다시(인터넷이 돌아오거나 30초~5분 뒤)
  //   판은 그 판을 끝낸 때의 계정 줄(q.<uid>)에 있어요. 다른 탭이 세션을 바꾸면 지금 세션의 줄만 올리고, 앞 계정의 줄은 그 계정이 다시 들어올 때 올려요
  let draining = false, retryT = 0, retryMs = 30000;
  async function drain() {
    follow();
    if (draining || !acct) return;
    draining = true; clearTimeout(retryT);
    try {
      await ready();
      for (;;) {
        follow(); if (!acct) break;
        const uid = acct.uid, mine = acctRaw, q = parse(ls.get(qKey(uid)), []);
        if (!Array.isArray(q) || !q.length) { ls.del(qKey(uid)); break; }
        try { await be().submitPlay(uid, q[0]); retryMs = 30000; }
        catch (e) {
          if (e && e.code === "auth") { expire(mine); break; }
          if (!e || !e.code || e.code === "net") { retryT = setTimeout(drain, retryMs); retryMs = Math.min(retryMs * 2, 300000); break; }
          console.warn("판을 올리지 못해 버려요", e.code, q[0]); // invalid·limit·forbidden: 다시 올려도 같으니 버림
        }
        const q2 = parse(ls.get(qKey(uid)), []);
        if (Array.isArray(q2) && q2.length && q2[0] && q2[0].id === q[0].id) q2.shift();
        Array.isArray(q2) && q2.length ? ls.set(qKey(uid), JSON.stringify(q2)) : ls.del(qKey(uid));
      }
    } finally { draining = false; }
  }
  addEventListener("online", () => { retryMs = 30000; drain(); follow(); if (acct && ls.get(dirtyKey(acct.uid))) pushNow(); });

  // 오래 쓰지 않으면 저절로 나가기(함께 쓰는 기기에서 앞사람 계정이 남지 않게). js/config.js 의 idleLogoutMin(분), 0 이면 끔
  //   '마지막으로 쓴 때'(seen)는 누르거나 칠 때마다 새로 적고 가끔 기기에 남겨요(mmk.seen: 페이지를 다시 열어도 이어서 셈).
  //   새로 적기 **전에** 오래 비웠는지부터 살펴요: 덮개를 닫아 잠들었던 기기를 다음 사람이 여는 순간의 첫 누름이 앞사람의 시간을 지우지 않게.
  //   탭이 여럿이면 세션을 함께 쓰므로, 다른 탭에서 쓴 때(mmk.seen)도 셈해요. 한 탭에서 쓰고 있는데 오래 안 본 다른 탭이 나가기(모든 탭이 나감)를 하지 않게
  const idleMs = () => Math.max(0, +CFG().idleLogoutMin || 0) * 60000;
  let seen = (acct && +ls.get(P + "seen")) || Date.now(), seenSaved = 0, booted = false, moving = null, leaving = null;
  const lastSeen = () => Math.max(seen, +ls.get(P + "seen") || 0);
  const idleOver = () => !!(acct && idleMs() && Date.now() - lastSeen() >= idleMs());
  const idleCheck = () => { follow(); if (booted && idleOver()) window.ACCOUNT.logout("idle"); }; // 다른 스크립트가 다 불리기 전(booted 전)에는 기다림
  const saveSeen = () => { seenSaved = seen; ls.set(P + "seen", String(seen)); };
  // 기기에 남기는 간격: 15초(저절로 나가기가 아주 짧으면 그 4분의 1)
  const touch = () => { follow(); if (idleOver()) return idleCheck(); seen = Date.now(); if (acct && seen - seenSaved > Math.min(15000, idleMs() / 4 || 15000)) saveSeen(); };
  ["pointerdown", "keydown"].forEach((t) => addEventListener(t, touch, { capture: true, passive: true }));
  setInterval(idleCheck, 20000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) idleCheck(); }); // 잠들었다 깨어난 바로 그때. 다른 탭이 바꾼 세션도 이때 따라가요
  addEventListener("pageshow", idleCheck);

  window.ACCOUNT = {
    get me() { follow(); return acct; },
    get backend() { return be(); },
    use(b) { backend = b; readyP = null; },
    on(f) { listeners.push(f); },
    ready,
    // 손님 기록(이 기기)에 쌓인 것이 있는지: 경험치나 별
    guestHas() { const g = bundle(null); return !!((g.prog && g.prog.xp) || (g.rec && Object.keys(g.rec).length)); },
    guestBundle: () => bundle(null),
    // 로그인: 서버의 내 기록을 받아 이 기기에 둠. 이 기기에 아직 못 올린 내 기록이 남아 있으면 서버 것과 합쳐서 올림
    //   (예전에는 이 기기 것을 '더 새것'으로 보고 통째로 올려, 다른 기기에서 쌓은 새 기록을 지웠어요)
    //   받기가 끝나기 전에는 이 기기에 아무것도 적지 않아요. 받기가 실패하면(서버가 아직 옛것이라 'old' 등) 사본·base·dirty·세션을 그대로 두고,
    //   막 받은 서버 세션도 끊어 반쯤 들어온 채로 남지 않게 해요
    //   적는 차례: 사본(writeBundle)·base·gen·seen 을 먼저 적고 세션(mmk.acct)은 맨 끝에. 다른 탭은 저장소에 적힌 차례대로 보므로, 세션이 바뀐 것을 보는 때에는
    //   이미 그 학생의 사본·base 가 있어요(예전에는 세션을 먼저 적어, 그 틈에 끝난 다른 탭의 판이 빈 사본에 쓰이고 뒤늦게 온 맞는 base 로 올라가 서버 기록을 줄였어요)
    //   받기를 기다리는 동안 다른 탭이 저장소의 세션을 바꿨으면 그 세션을 그대로 두고(덮어쓰지 않음) 이 로그인은 'tab' 으로 멈춰요(막 받은 서버 세션은 끊음)
    async login(code, num, pin) {
      const B = be(), raw0 = ls.get(P + "acct"), a = await B.studentLogin(code, num, pin);
      let got;
      try {
        got = pulled(await B.pull(a.uid));
        if (ls.get(P + "acct") !== raw0) throw fail("tab", MSG.tab);
      } catch (e) {
        if (B.adopt) B.adopt(a); try { await B.studentLogout(); } catch {}
        follow(); if (B.adopt) B.adopt(acct); // 이 탭이 쥐고 있던 세션(보통 손님, 또는 다른 탭이 바꾼 세션)으로 되돌림
        throw e;
      }
      // 선생님이 이 번호의 기록을 지운 뒤라면(세대 번호가 달라짐) 이 기기에 남아 있던 옛 사본과 못 올린 판은 버려요(지운 기록이 되살아나지 않게)
      const genKey = P + "gen." + a.uid, gen = String(a.gen || 0);
      if ((ls.get(genKey) || "0") !== gen) { ls.del(dirtyKey(a.uid)); ls.del(qKey(a.uid)); wipe(a.uid); }
      const remote = got.bundle;
      const keep = !!ls.get(dirtyKey(a.uid)) && userKeys(a.uid).length > 0; // 받은 뒤에 살펴요(기다리는 동안 바뀌었을 수 있어서)
      clearTimeout(pushTimer); pushTimer = 0;
      // 여기부터 끝까지 기다림 없이 한 번에: 사본 → base → gen → seen → 세션
      ls.del(baseKey(a.uid)); writeBundle(a.uid, keep ? safeMerge(bundle(a.uid), remote) : remote || {}); setBase(a.uid, got.rev);
      ls.set(genKey, gen); ls.set(P + "lastCode", JSON.stringify(a.code));
      seen = Date.now(); saveSeen(); // 다른 탭도 '방금 썼다'를 알게 바로 남겨요
      saveAcct(a); readyP = Promise.resolve();
      if (B.adopt) B.adopt(a); // 받기를 기다리는 동안 이 탭이 다른 탭의 세션을 따라갔다가(adopt) 돌아왔을 수 있어서, 백엔드의 세션을 다시 맞춰요
      if (keep) pushNow();
      changed("login"); drain();
      return { empty: !keep && (!remote || !Object.keys(remote).length), uid: a.uid };
    },
    // 손님 기록을 내 계정으로 옮김. 단추를 연달아 눌러도 한 번만 돌고, 이미 비워진 손님 묶음으로 계정 사본을 덮어쓰지 않아요
    //   uid: 옮기기 물음을 띄운 계정. 누르는 순간 세션이 그 계정이 아니면(다른 탭에서 바뀜) 아무것도 바꾸지 않고(손님 기록도 그대로) false
    //   계정 사본을 손님 묶음으로 바꿔치지 않고 합쳐요(같은 학생이 다른 탭에서 그사이 쌓은 기록이 사라지지 않게).
    //   계정 사본을 앞에 둬요: 합치기에서 앞쪽이 이기는 것(last·prog.tot·모르는 키)은 이미 그 계정에 있는 것을 지키고, 손님 기록은 더하기만 해요.
    //   물음은 계정이 비었을 때만 뜨므로 보통은 계정 쪽에 없는 키라 손님 것이 그대로 들어가요
    moveGuest(uid) {
      follow(); if (!acct || (uid && acct.uid !== uid)) return Promise.resolve(false);
      return moving || (moving = (async () => {
        const g = bundle(null), to = acct.uid;
        if (!Object.keys(g).length) return true;
        writeBundle(to, safeMerge(bundle(to), g)); writeBundle(null, {}); ls.set(dirtyKey(to), "1"); await pushNow(); changed("move");
        return true;
      })().finally(() => (moving = null)));
    },
    // 나가기: 마지막 기록을 올리고, 이 기기에 남은 내 기록 사본은 지움(함께 쓰는 태블릿). 올리지 못했으면 남겨 뒀다가 다음에 올림
    //   기다린 뒤마다 저장소의 세션이 그대로인지 봐요. 다른 탭이 그사이 나갔거나 다른 학생(또는 같은 학생의 새 토큰)으로 들어왔으면
    //   그 세션을 따라가고 아무것도 끊거나 지우지 않아요(다른 학생의 세션·사본을 지우지 않게)
    logout(why) {
      if (!follow() || !acct) return Promise.resolve(); // 다른 탭이 세션을 막 바꿨으면 그 세션은 내보내지 않아요(화면만 다시 그림)
      return leaving || (leaving = (async () => { // 나가는 중에 또 불려도(저절로 나가기 + 누름) 한 번만
        const uid = acct.uid;
        await Promise.race([drain(), wait(3000)]);
        sentOk = null;
        const ok = await pushNow();
        if (!follow() || !acct || acct.uid !== uid) return; // 올리다가 세션이 끝나 이미 나갔거나 다른 탭이 세션을 바꿈
        try { await be().studentLogout(); } catch {}
        if (!follow()) return; // 끊는 동안 다른 탭이 다른 세션으로 들어옴: 그 세션은 그대로
        saveAcct(null);
        // 사본은 '서버에 닿은 묶음 == 지금 저장소의 묶음'일 때만 지워요(바로 앞에서 다시 견줌, 사이에 기다림 없음). 올리기 답을 기다리거나 세션을 끊는 동안
        //   같은 학생의 다른 탭이 판을 끝냈으면 사본과 못 올린 표시를 남겨 두고 다음에 들어올 때 올려요
        if (ok && !ls.get(dirtyKey(uid)) && sentOk && sentOk.uid === uid && JSON.stringify(bundle(uid)) === sentOk.s) wipe(uid);
        else if (sentOk && sentOk.uid === uid && JSON.stringify(bundle(uid)) !== sentOk.s) ls.set(dirtyKey(uid), "1");
        changed(why === "idle" ? "idle" : "logout");
      })().finally(() => (leaving = null)));
    },
    flush: pushNow,
    bundle, merge, // 시험·선생님 화면용
    // 한 판 올리기(순위표용). 손님이면 아무 일도 안 함. 다른 탭이 세션을 바꿨으면 지금 저장소에 들어와 있는 계정으로
    submitPlay(play) {
      follow(); if (!acct) return;
      const q = parse(ls.get(qKey(acct.uid)), []), list = Array.isArray(q) ? q : []; list.push(play);
      ls.set(qKey(acct.uid), JSON.stringify(list.slice(-100)));
      drain();
    },
    drain, newId, labelOf,
    get lastCode() { return parse(ls.get(P + "lastCode"), ""); },
  };
  // 페이지를 다시 열었을 때: 마지막으로 쓴 지 오래됐으면 나가고, 아니면 세션을 되살림(다른 스크립트가 다 불린 뒤)
  addEventListener("DOMContentLoaded", () => { booted = true; ready().then(idleCheck); });
})();
