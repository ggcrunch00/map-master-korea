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
    "bgm", "bgmVol", "tsess", "tSchool", "boardDemo", "boardView", "lastCode", "seen"]);
  // mock.* 서버 흉내 자료, q.<계정> 아직 못 올린 판, dirty.<계정> 아직 못 올린 내 기록 표시, gen.<계정> 이 기기가 아는 기록 세대 번호
  const isDevice = (k) => DEVICE.has(k) || k.startsWith("mock.") || k.startsWith("q.") || k.startsWith("dirty.") || k.startsWith("gen.");
  const ls = {
    get(k) { try { return localStorage.getItem(k); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); return true; } catch { return false; } },
    del(k) { try { localStorage.removeItem(k); } catch {} },
    keys() { try { return Object.keys(localStorage); } catch { return []; } },
  };
  const parse = (v, d) => { if (v == null) return d; try { return JSON.parse(v); } catch { return d; } };
  const fail = (code, message, extra) => Object.assign(new Error(message), { code }, extra || {});
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  let acct = parse(ls.get(P + "acct"), null); // Acct | null(손님)
  const prefix = (uid) => P + "u." + uid + ".";
  const full = (k) => (acct && !isDevice(k) ? prefix(acct.uid) : P) + k;
  let onUserWrite = () => {};

  // 내 기록 키 목록(앞붙이 뗀 이름). uid가 없으면 손님 기록
  function userKeys(uid) {
    const pre = uid ? prefix(uid) : P;
    return ls.keys().filter((k) => k.startsWith(pre)).map((k) => k.slice(pre.length))
      .filter((k) => (uid ? true : !k.startsWith("u.") && !isDevice(k)));
  }
  function bundle(uid) { const pre = uid ? prefix(uid) : P, o = {}; userKeys(uid).forEach((k) => (o[k] = parse(ls.get(pre + k), null))); return o; }
  function writeBundle(uid, b) {
    const pre = uid ? prefix(uid) : P;
    userKeys(uid).forEach((k) => ls.del(pre + k));
    Object.entries(b || {}).forEach(([k, v]) => !isDevice(k) && ls.set(pre + k, JSON.stringify(v)));
  }

  window.store = {
    get(k, d) { return parse(ls.get(full(k)), d); },
    set(k, v) { ls.set(full(k), JSON.stringify(v)); if (acct && !isDevice(k)) onUserWrite(k); },
    del(k) { ls.del(full(k)); if (acct && !isDevice(k)) onUserWrite(k); },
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

  // 올린 판이 계약서 꼴인지(서버도 같은 것을 살펴요)
  const isInt = (x, lo, hi) => Number.isInteger(x) && x >= lo && x <= hi;
  const CODE_RE = /^[A-Za-z0-9_-]{1,12}$/;
  function okPlay(p) {
    if (!p || typeof p !== "object") return false;
    if (typeof p.id !== "string" || !/^[A-Za-z0-9_-]{16,64}$/.test(p.id)) return false;
    if (!/^[a-z0-9]{1,16}$/.test(p.game || "") || !/^[a-z]{1,8}$/.test(p.kind || "") || !/^[a-z0-9]{1,16}$/.test(p.atlas || "")) return false;
    if (!isInt(p.lv, 0, 9) || !isInt(p.n, 0, 1000) || !isInt(p.ok, 0, p.n) || !isInt(p.first, 0, p.ok) || !isInt(p.ms, 0, 864e5) || !Number.isFinite(p.at)) return false;
    if (["quit", "retry", "team", "daily"].some((k) => typeof p[k] !== "boolean")) return false;
    if (p.fill != null) { if (!isInt(p.fill.total, 1, 1000) || !isInt(p.fill.found, 0, p.fill.total) || p.n || p.ok || p.first) return false; if (p.ms < p.fill.found * 300) return false; }
    else if (p.ms < p.n * 300) return false; // 너무 빠름
    return ["g", "u"].every((k) => Array.isArray(p[k]) && p[k].length <= 300 && p[k].every((c) => typeof c === "string" && CODE_RE.test(c)));
  }

  // ── 서버 흉내(MockBackend): 이 브라우저의 localStorage 를 서버처럼 씀 ──
  //  mock.classes = { 코드: { school, grade, name, size, board, year, at, pins: { 번호: [소금, 해시] } } }
  //  mock.data.<uid> = 내 기록 묶음,  mock.st.<uid> = 올린 판을 모은 것(날짜별 경험치·참여·맞힌 곳),  mock.fail = 틀린 횟수·잠금
  //  같은 기기에서만 보이므로 '시험용'. 실제 학급 운영에는 진짜 서버가 있어야 해요.
  const MSG = {
    bad: "학급 코드, 번호, 비밀번호 가운데 맞지 않는 것이 있어요. 다시 살펴봐요.",
    locked: (s) => (s > 7200 ? "너무 여러 번 틀려서 잠겼어요. 선생님께 새 비밀번호를 받아요."
      : `여러 번 틀려서 잠깐 잠겼어요. ${s >= 90 ? Math.ceil(s / 60) + "분" : s + "초"} 뒤에 다시 해 봐요. 비밀번호를 모르면 선생님께 말해요.`),
    limit: "잠깐 쉬었다가 다시 해 봐요.", net: "서버에 닿지 못했어요. 인터넷을 살펴봐요.",
    auth: "다시 로그인해 주세요.", forbidden: "내 학급이 아니에요.", invalid: "값이 맞지 않아요. 다시 살펴봐요.",
  };
  const DEMO_NAMES = ["도토리나무", "솜사탕구름", "종이배", "반딧불숲", "조약돌", "풍선껌", "딱따구리", "은하수길", "달고나", "해바라기씨", "무지개별", "구름다리", "파랑새숲", "꿈나무열매"];
  const DEMO_SIDO = ["서울특별시", "경기도", "부산광역시", "강원특별자치도", "충청남도", "경상북도", "제주특별자치도"];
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
    _class(code, c) { return { code, school: c.school || null, grade: c.grade, name: c.name, label: labelOf(c.grade, c.name), size: c.size, board: !!c.board, year: c.year, at: c.at }; },
    _acct(code, c, num) { return { uid: `${code}-${num}`, code, num, className: labelOf(c.grade, c.name), school: c.school ? { id: c.school.id, name: c.school.name } : null, gen: (c.gen && c.gen[num]) || 0 }; },
    _st(uid) { const s = this._get("st." + uid, null) || {}; return { ids: {}, tried: {}, daily: {}, days: {}, last: null, ...s, found: { korea: { g: {}, u: {} }, world: { g: {}, u: {} }, ...(s.found || {}) } }; },
    _need(uid) { if (!this._me || this._me.uid !== uid) throw fail("auth", MSG.auth); },

    // ── 학생 ──
    async studentLogin(code, num, pin) {
      await wait(150);
      code = String(code || "").toUpperCase().trim(); num = Math.floor(+num); pin = String(pin == null ? "" : pin);
      if (!/^[A-Z0-9]{6}$/.test(code) || !(num >= 1 && num <= 60) || !/^\d{4}$/.test(pin)) throw fail("bad", MSG.bad);
      const now = this._now(), key = code + "-" + num, F = this._get("fail", {}), f = F[key] || { n: 0, until: 0, lock: 0 };
      if (f.until > now) { const s = Math.ceil((f.until - now) / 1000); throw fail("locked", MSG.locked(s), { wait: s }); }
      const c = this._cls()[code], rec = c && num <= c.size ? c.pins[num] : null;
      if (rec && rec[1] === h53(rec[0] + ":" + pin)) { delete F[key]; this._set("fail", F); return (this._me = this._acct(code, c, num)); }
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
      if (!c || !(a.num >= 1 && a.num <= c.size) || (a.gen || 0) !== ((c.gen && c.gen[a.num]) || 0)) { this._me = null; throw fail("auth", MSG.auth); }
      this._me = this._acct(a.code, c, a.num);
    },
    async studentLogout() { this._me = null; },
    async pull(uid) { await wait(80); this._need(uid); return this._get("data." + uid, null); },
    async push(uid, b) {
      await wait(40); this._need(uid);
      const s = JSON.stringify(b || {});
      if (s.length > 256 * 1024) throw fail("limit", "기록이 너무 커서 올리지 못했어요.");
      ls.set(P + "mock.data." + uid, s);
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
      for (let n = 1; n <= c.size; n++) {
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
      if (view === "class") {
        const cur = this._agg(mineCode, mc, Pd[0].a, Pd[0].b), prev = this._agg(mineCode, mc, Pd[1].a, Pd[1].b), goal = mc.size * (kind === "week" ? 300 : 1200);
        let streak = 0;
        for (let i = back; i < back + 60; i++) {
          const p = i === back ? Pd[0] : period(kind, i, now); if (p.b <= dn(mc.at)) break;
          if ((i === back ? cur : this._agg(mineCode, mc, p.a, p.b)).xp >= goal) streak++; else if (i > back) break;
        }
        const found = { korea: { g: {}, u: {} }, world: { g: {}, u: {} } };
        for (let n = 1; n <= mc.size; n++) { const st = this._get(`st.${mineCode}-${n}`, null); if (st && st.found) ["korea", "world"].forEach((k) => ["g", "u"].forEach((t) => Object.assign(found[k][t], (st.found[k] || {})[t] || {}))); }
        const cnt = (o) => Object.keys(o).length;
        let mine = null;
        if (!q.code && this._me) { const st = this._st(this._me.uid); let x = 0; Object.entries(st.days).forEach(([k, d]) => { const t = dnOf(k); if (t >= Pd[0].a && t < Pd[0].b) x += Math.min(d.xp, 500); }); mine = { xp: x }; }
        return { view, period: pub(Pd[0]), cls: { label: labelOf(mc.grade, mc.name), size: mc.size, school: mc.school ? { id: mc.school.id, name: mc.school.name } : null, board: !!mc.board },
          xp: cur.xp, per: cur.per, goal, joined: cur.joined, acc: cur.acc, days: cur.days,
          prev: Pd[1].b <= dn(mc.at) ? null : { xp: prev.xp, per: prev.per, joined: prev.joined }, streak,
          found: { korea: { g: cnt(found.korea.g), u: cnt(found.korea.u) }, world: { g: cnt(found.world.g), u: cnt(found.world.u) } }, mine };
      }
      const all = this._all(mc ? { code: mineCode, ...mc } : null);
      if (view === "school") {
        const metric = ["xp", "join", "acc", "grow"].includes(q.metric) ? q.metric : "xp";
        const off = !mc.board, sch = mc.school || null;
        const list = !sch || off ? [{ code: mineCode, ...mc }] : all.filter((c) => c.school && c.school.id === sch.id && (c.board || c.code === mineCode));
        const rows = list.map((c) => {
          const g = Pd.map((p) => this._agg(c.code, c, p.a, p.b));
          return { label: (c.demo ? "예시 " : "") + labelOf(c.grade, c.name), size: c.size, per: g[0].per, xp: g[0].xp, joined: g[0].joined, join: g[0].join, acc: g[0].acc, grow: growOf(g[0].per, g[1].per),
            low: g[0].joined < 3, me: c.code === mineCode, ...(c.demo ? { demo: true } : {}), _p: { per: g[1].per, join: g[1].join, acc: g[1].acc, grow: growOf(g[1].per, g[2].per), joined: g[1].joined } };
        });
        const key = metric === "xp" ? "per" : metric, solo = !sch || off;
        const rk = rank(rows, (r) => r[key], (r) => !solo && !r.low && r[key] != null), prk = rank(rows, (r) => r._p[key], (r) => !solo && r._p.joined >= 3 && r._p[key] != null);
        rows.forEach((r, i) => {
          r.rank = rk[i]; r.prevRank = prk[i]; delete r._p;
          // 참여가 3명 못 되는 남의 학급은 점수를 주지 않아요(한두 명의 점수가 드러나지 않게). 함께한 사람 수만
          if (r.low && !r.me) Object.assign(r, { per: null, xp: null, join: null, acc: null, grow: null, rank: null, prevRank: null });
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
      const score = (cs, p) => { // 기간에 참여가 있는 학급만으로 학교 점수
        let xp = 0, size = 0, joined = 0, n = 0, all = 0;
        cs.forEach((c) => { const g = this._agg(c.code, c, p.a, p.b); all += g.joined; if (g.joined >= 1) { xp += g.xp; size += c.size; joined += g.joined; n++; } });
        return { per: size ? q1(xp, size) : 0, joined, join: size ? q3(joined, size) : 0, classes: n, ok: all >= 5 };
      };
      let rows = Object.values(by).map(({ s, cs }) => {
        const g = Pd.map((p) => score(cs, p));
        return { name: s.name, sido: s.sido || "", sgg: s.sgg || "", per: g[0].per, joined: g[0].joined, join: g[0].join, classes: g[0].classes, grow: growOf(g[0].per, g[1].per), me: !!my && s.id === my.id,
          ...(cs.every((c) => c.demo) ? { demo: true } : cs.some((c) => c.demo) ? { demo: "mix" } : {}), _ok: g[0].ok, _p: { per: g[1].per, join: g[1].join, grow: growOf(g[1].per, g[2].per), ok: g[1].ok } };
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
      const pins = {}; for (let i = c.size + 1; i <= c.size + n; i++) { pins[i] = newPin(); c.pins[i] = pinRec(pins[i]); }
      c.size += n; this._set("classes", all);
      return { cls: this._class(code, c), pins };
    },
    async roster(code) {
      const c = this._own(code), F = this._get("fail", {}), now = this._now();
      return Array.from({ length: c.size }, (_, i) => {
        const uid = `${code}-${i + 1}`, b = this._get("data." + uid, null), st = this._get("st." + uid, null), f = F[uid];
        return { num: i + 1, prog: (b && b.prog) || null, last: (st && st.last) || null, locked: !!(f && f.until > now) };
      });
    },
    async resetPin(code, num) {
      const all = this._cls(), c = all[code]; if (!c) throw fail("forbidden", MSG.forbidden);
      num = Math.floor(+num); if (!(num >= 1 && num <= c.size)) throw fail("invalid", MSG.invalid);
      const pin = newPin(); c.pins[num] = pinRec(pin); this._set("classes", all);
      const F = this._get("fail", {}); delete F[`${code}-${num}`]; this._set("fail", F);
      return { pin };
    },
    async resetPins(code) {
      const all = this._cls(), c = all[code]; if (!c) throw fail("forbidden", MSG.forbidden);
      const pins = {}, F = this._get("fail", {});
      for (let i = 1; i <= c.size; i++) { pins[i] = newPin(); c.pins[i] = pinRec(pins[i]); delete F[`${code}-${i}`]; }
      this._set("classes", all); this._set("fail", F);
      return { pins };
    },
    // 한 번호의 기록을 모두 지우고 새 비밀번호를 줌(번호는 남음)
    async clearStudent(code, num) {
      const all = this._cls(), c = all[code]; if (!c) throw fail("forbidden", MSG.forbidden);
      num = Math.floor(+num); if (!(num >= 1 && num <= c.size)) throw fail("invalid", MSG.invalid);
      const pin = newPin(), uid = `${code}-${num}`; c.pins[num] = pinRec(pin);
      c.gen = c.gen || {}; c.gen[num] = (c.gen[num] || 0) + 1; this._set("classes", all); // 세대 번호: 기기에 남은 옛 사본이 다시 올라오지 못하게
      if (this._me && this._me.uid === uid) this._me = null;
      this._del("data." + uid); this._del("st." + uid);
      const F = this._get("fail", {}); delete F[uid]; this._set("fail", F);
      return { pin };
    },
    async deleteClass(code) {
      const all = this._cls(), c = all[code]; if (!c) return;
      const F = this._get("fail", {});
      for (let i = 1; i <= c.size; i++) { this._del(`data.${code}-${i}`); this._del(`st.${code}-${i}`); delete F[`${code}-${i}`]; }
      delete all[code]; this._set("classes", all); this._set("fail", F);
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

  // ── 계정 ──
  let backend = null, pushTimer = 0, rev = 0, listeners = [], readyP = null;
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
  const dirtyKey = (uid) => P + "dirty." + uid, qKey = (uid) => P + "q." + uid;
  // 세션이 끝남(서버가 auth 라고 함): 이 기기에서는 손님으로. 아직 못 올린 기록은 남겨 두고 다음에 들어올 때 올려요
  function expire() {
    if (!acct) return;
    const uid = acct.uid; clearTimeout(pushTimer); pushTimer = 0;
    acct = null; ls.del(P + "acct");
    if (!ls.get(dirtyKey(uid))) writeBundle(uid, {});
    changed("expired");
  }
  // 저장해 둔 계정이 있으면 서버 세션을 되살림. 한 번만 함
  function ready() {
    return readyP || (readyP = (async () => {
      if (!acct) return;
      try { await be().resume(acct); } catch (e) { if (e && e.code === "auth") expire(); else console.warn("세션 되살리기 실패", e); }
      if (acct && ls.get(dirtyKey(acct.uid))) onUserWrite();
      drain();
    })());
  }
  async function pushNow() {
    clearTimeout(pushTimer); pushTimer = 0;
    if (!acct) return true;
    const uid = acct.uid, r = rev;
    try { await ready(); if (!acct || acct.uid !== uid) return false; await be().push(uid, bundle(uid)); if (r === rev) ls.del(dirtyKey(uid)); return true; }
    catch (e) { if (e && e.code === "auth") expire(); else console.warn("기록 올리기 실패", e); return false; }
  }
  onUserWrite = () => { rev++; if (acct) ls.set(dirtyKey(acct.uid), "1"); clearTimeout(pushTimer); pushTimer = setTimeout(pushNow, 1500); };
  addEventListener("pagehide", () => { if (pushTimer) pushNow(); });

  // 판 올리기: 차례로 올리고, 서버에 닿지 못하면 남겨 뒀다가 다시(인터넷이 돌아오거나 30초~5분 뒤)
  let draining = false, retryT = 0, retryMs = 30000;
  async function drain() {
    if (draining || !acct) return;
    draining = true; clearTimeout(retryT);
    try {
      await ready();
      while (acct) {
        const uid = acct.uid, q = parse(ls.get(qKey(uid)), []);
        if (!Array.isArray(q) || !q.length) { ls.del(qKey(uid)); break; }
        try { await be().submitPlay(uid, q[0]); retryMs = 30000; }
        catch (e) {
          if (e && e.code === "auth") { expire(); break; }
          if (!e || !e.code || e.code === "net") { retryT = setTimeout(drain, retryMs); retryMs = Math.min(retryMs * 2, 300000); break; }
          console.warn("판을 올리지 못해 버려요", e.code, q[0]); // invalid·limit·forbidden: 다시 올려도 같으니 버림
        }
        const q2 = parse(ls.get(qKey(uid)), []);
        if (q2.length && q2[0].id === q[0].id) q2.shift();
        q2.length ? ls.set(qKey(uid), JSON.stringify(q2)) : ls.del(qKey(uid));
      }
    } finally { draining = false; }
  }
  addEventListener("online", () => { retryMs = 30000; drain(); if (acct && ls.get(dirtyKey(acct.uid))) pushNow(); });

  // 오래 쓰지 않으면 저절로 나가기(함께 쓰는 기기에서 앞사람 계정이 남지 않게). js/config.js 의 idleLogoutMin(분), 0 이면 끔
  //   '마지막으로 쓴 때'(seen)는 누르거나 칠 때마다 새로 적고 15초에 한 번 기기에 남겨요(mmk.seen: 페이지를 다시 열어도 이어서 셈).
  //   새로 적기 **전에** 오래 비웠는지부터 살펴요: 덮개를 닫아 잠들었던 기기를 다음 사람이 여는 순간의 첫 누름이 앞사람의 시간을 지우지 않게.
  const idleMs = () => Math.max(0, +CFG().idleLogoutMin || 0) * 60000;
  let seen = (acct && +ls.get(P + "seen")) || Date.now(), seenSaved = 0, booted = false, moving = null, leaving = null;
  const idleOver = () => !!(acct && idleMs() && Date.now() - seen >= idleMs());
  const idleCheck = () => { if (booted && idleOver()) window.ACCOUNT.logout("idle"); }; // 다른 스크립트가 다 불리기 전(booted 전)에는 기다림
  const touch = () => { if (idleOver()) return idleCheck(); seen = Date.now(); if (acct && seen - seenSaved > 15000) { seenSaved = seen; ls.set(P + "seen", String(seen)); } };
  ["pointerdown", "keydown"].forEach((t) => addEventListener(t, touch, { capture: true, passive: true }));
  setInterval(idleCheck, 20000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) idleCheck(); }); // 잠들었다 깨어난 바로 그때
  addEventListener("pageshow", idleCheck);

  window.ACCOUNT = {
    get me() { return acct; },
    get backend() { return be(); },
    use(b) { backend = b; readyP = null; },
    on(f) { listeners.push(f); },
    ready,
    // 손님 기록(이 기기)에 쌓인 것이 있는지: 경험치나 별
    guestHas() { const g = bundle(null); return !!((g.prog && g.prog.xp) || (g.rec && Object.keys(g.rec).length)); },
    guestBundle: () => bundle(null),
    // 로그인: 서버의 내 기록을 받아 이 기기에 둠. 이 기기에 아직 못 올린 내 기록이 남아 있으면 그것을 올림(더 새것)
    async login(code, num, pin) {
      const a = await be().studentLogin(code, num, pin);
      // 선생님이 이 번호의 기록을 지운 뒤라면(세대 번호가 달라짐) 이 기기에 남아 있던 옛 사본과 못 올린 판은 버려요(지운 기록이 되살아나지 않게)
      const genKey = P + "gen." + a.uid, gen = String(a.gen || 0);
      if ((ls.get(genKey) || "0") !== gen) { ls.del(dirtyKey(a.uid)); ls.del(qKey(a.uid)); writeBundle(a.uid, {}); }
      ls.set(genKey, gen);
      const keep = ls.get(dirtyKey(a.uid)) && userKeys(a.uid).length > 0;
      const remote = keep ? null : await be().pull(a.uid);
      acct = a; ls.set(P + "acct", JSON.stringify(a)); ls.set(P + "lastCode", JSON.stringify(a.code));
      readyP = Promise.resolve(); seen = Date.now(); touch();
      if (keep) pushNow(); else writeBundle(a.uid, remote || {});
      changed("login"); drain();
      return { empty: !keep && (!remote || !Object.keys(remote).length) };
    },
    // 손님 기록을 내 계정으로 옮김. 단추를 연달아 눌러도 한 번만 돌고, 이미 비워진 손님 묶음으로 계정 사본을 덮어쓰지 않아요
    moveGuest() {
      if (!acct) return Promise.resolve();
      return moving || (moving = (async () => {
        const g = bundle(null);
        if (!Object.keys(g).length) return;
        writeBundle(acct.uid, g); writeBundle(null, {}); rev++; ls.set(dirtyKey(acct.uid), "1"); await pushNow(); changed("move");
      })().finally(() => (moving = null)));
    },
    // 나가기: 마지막 기록을 올리고, 이 기기에 남은 내 기록 사본은 지움(함께 쓰는 태블릿). 올리지 못했으면 남겨 뒀다가 다음에 올림
    logout(why) {
      if (!acct) return Promise.resolve();
      return leaving || (leaving = (async () => { // 나가는 중에 또 불려도(저절로 나가기 + 누름) 한 번만
        const uid = acct.uid;
        await Promise.race([drain(), wait(3000)]);
        const ok = await pushNow();
        if (!acct || acct.uid !== uid) return; // 올리다가 세션이 끝나 이미 나감
        try { await be().studentLogout(); } catch {}
        acct = null; ls.del(P + "acct");
        if (ok && !ls.get(dirtyKey(uid))) writeBundle(uid, {});
        changed(why === "idle" ? "idle" : "logout");
      })().finally(() => (leaving = null)));
    },
    flush: pushNow,
    bundle, // 시험·선생님 화면용
    // 한 판 올리기(순위표용). 손님이면 아무 일도 안 함
    submitPlay(play) {
      if (!acct) return;
      const q = parse(ls.get(qKey(acct.uid)), []); q.push(play);
      ls.set(qKey(acct.uid), JSON.stringify(q.slice(-100)));
      drain();
    },
    drain, newId, labelOf,
    get lastCode() { return parse(ls.get(P + "lastCode"), ""); },
  };
  // 페이지를 다시 열었을 때: 마지막으로 쓴 지 오래됐으면 나가고, 아니면 세션을 되살림(다른 스크립트가 다 불린 뒤)
  addEventListener("DOMContentLoaded", () => { booted = true; ready().then(idleCheck); });
})();
