// ───────── 실제 서버(Supabase) 연결 ─────────
// 서버 계약서(server/CONTRACT.md)의 함수 꼴을 그대로 지키는 백엔드예요.
// js/config.js 의 backend 가 "supabase" 이고 supabase.url·anonKey 가 채워져 있을 때만 쓰여요(기본은 시험용 MockBackend).
//
// 서버와 주고받는 길은 두 가지뿐이에요(Supabase 라이브러리 없이 fetch 로 직접).
//   · POST {url}/rest/v1/rpc/mmk_…  : 서버 함수(server/sql/03_api.sql). 표를 직접 읽고 쓰는 길은 서버에서 막혀 있어요.
//   · {url}/auth/v1/…               : 선생님 로그인(구글 계정). 구글 로그인 창으로 갔다가 돌아오는 PKCE 방식이에요
//       (teacherSignIn: 이 탭에서 구글로 이동 → teacherFinish: 돌아온 주소의 ?code= 를 POST 본문으로 보내 세션을 받음)
// 지키는 것
//   · 비밀번호·토큰은 주소(URL)에 싣지 않고 늘 POST 본문으로만 보내요(주소는 기록에 남을 수 있어서).
//     구글에서 돌아올 때 주소에 붙는 1회용 ?code= 만 예외예요. 읽자마자 주소창에서 지우고, 이 탭에 둔 verifier 가 없으면 쓸모없는 값이에요.
//   · 여기 들어가는 열쇠(anonKey)는 공개용 열쇠예요. 서버 관리 열쇠(service_role·secret)는 절대 넣지 않아요.
//   · 학생 세션 토큰은 계정 정보(mmk.acct)에, 선생님 세션은 이 탭(sessionStorage)에만 둬요.
//   · 선생님이 학급 관리를 한동안(js/config.js 의 teacherIdleMin 분, 기본 30) 쓰지 않으면 저절로 나가요.
//     이 시간을 0 으로 꺼 둔 배포에서만 '이 기기에서 로그인 유지'(localStorage 의 mmk.tsess)를 고를 수 있어요.
(() => {
  "use strict";
  const TS = "mmk.tsess", TSEEN = "mmk.tseen", TIMEOUT = 15000;
  const parse = (v) => { try { return JSON.parse(v); } catch { return null; } };

  window.SupabaseBackend = function (cfg) {
    const BASE = String((cfg && cfg.url) || "").replace(/\/+$/, ""), KEY = String((cfg && cfg.anonKey) || "");
    const fail = (...a) => window.MMK_ERR.fail(...a), MSG = () => window.MMK_ERR.MSG;
    // 서버 관리 열쇠(sb_secret_… 또는 role 이 service_role 인 JWT)가 들어 있으면 쓰지 않고 멈춰요
    const secret = (k) => { if (/^sb_secret_/.test(k)) return true; try { return JSON.parse(atob(k.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).role === "service_role"; } catch { return false; } };
    if (secret(KEY)) throw new Error("js/config.js 에 서버 관리 열쇠가 들어 있어요. 공개용 열쇠(anon·publishable)만 넣어야 해요. 그 열쇠는 바로 바꿔(다시 만들어) 주세요.");
    if (location.protocol === "https:" && !/^https:\/\//.test(BASE)) throw new Error("서버 주소는 https:// 로 시작해야 해요.");

    let me = null; // 지금 들어와 있는 학생(Acct, token 포함)

    // 서버 함수가 돌려준 오류 { code, left?, wait?, msg?, bundle?, rev? } → 화면에 그대로 보일 문장을 붙인 Error
    //   stale(올리기의 판 번호가 다름)은 지금 서버의 묶음·판 번호(bundle·rev)를 함께 실어요. 화면이 그것과 합쳐 다시 올려요
    function errOf(e) {
      const M = MSG(), code = M[e.code] ? e.code : "invalid";
      const text = e.msg || (code === "locked" ? M.locked(e.wait || 300)
        : code === "limit" && e.wait ? `너무 여러 번 했어요. ${Math.max(1, Math.ceil(e.wait / 60))}분쯤 뒤에 다시 해 봐요.` : M[code]);
      const x = {}; if (e.left != null) x.left = e.left; if (e.wait != null) x.wait = e.wait;
      if (code === "stale") { x.bundle = e.bundle == null ? null : e.bundle; x.rev = e.rev; }
      return fail(code, text, x);
    }
    async function http(path, body, bearer) {
      const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), TIMEOUT);
      try {
        return await fetch(BASE + path, { method: "POST", signal: ctl.signal, cache: "no-store", credentials: "omit", referrerPolicy: "no-referrer",
          headers: { apikey: KEY, Authorization: "Bearer " + (bearer || KEY), "Content-Type": "application/json" }, body: JSON.stringify(body || {}) });
      } catch { throw fail("net", MSG().net); } finally { clearTimeout(t); }
    }
    // 서버 함수 부르기. 함수는 { ok: 값 } 또는 { err: {…} } 를 돌려줘요
    async function rpc(fn, args, bearer) {
      const res = await http("/rest/v1/rpc/" + fn, args, bearer);
      let j = null; try { j = await res.json(); } catch {}
      if (!res.ok) {
        if (res.status === 401 || res.status === 403) throw Object.assign(fail("auth", MSG().auth), { http: res.status });
        if (res.status === 429) throw fail("limit", MSG().limit);
        if (res.status === 400 || res.status === 422) throw fail("invalid", MSG().invalid);
        throw fail("net", MSG().net); // 404(서버 함수가 아직 없음)·5xx(서버가 바쁨·시간 넘김): 나중에 다시
      }
      if (j && j.err) throw errOf(j.err);
      return j && "ok" in j ? j.ok : null;
    }
    const need = (uid) => { if (!me || me.uid !== uid || !me.token) throw fail("auth", MSG().auth); return me.token; };

    // ── 선생님 세션(구글 로그인) ──
    const ts = {
      get() { let s = null; try { s = parse(sessionStorage.getItem(TS)) || parse(localStorage.getItem(TS)); } catch {} return s && s.a && s.r ? s : null; },
      set(s) { try { sessionStorage.removeItem(TS); localStorage.removeItem(TS); (s.keep ? localStorage : sessionStorage).setItem(TS, JSON.stringify(s)); } catch {} },
      del() { try { sessionStorage.removeItem(TS); localStorage.removeItem(TS); } catch {} },
    };
    // 한동안 학급 관리를 쓰지 않으면 저절로 나가기(함께 쓰는 교실 컴퓨터에 선생님 로그인이 남지 않게).
    //   '쓴 때'는 선생님 일만 쳐요: 학급 관리 창을 누르거나 글자를 넣을 때(teacherTouch), 서버에 선생님 요청을 보낼 때.
    //   게임을 하는 것은 치지 않아요(선생님 컴퓨터로 아이들이 게임을 하는 동안에도 시간은 흘러요).
    const IDLE = (() => { const c = window.MMK_CONFIG || {}, n = c.teacherIdleMin == null ? 30 : +c.teacherIdleMin; return (Number.isFinite(n) && n > 0 ? Math.min(720, Math.max(1, n)) : 0) * 60000; })();
    const seen = {
      get() { try { return +sessionStorage.getItem(TSEEN) || 0; } catch { return 0; } },
      set() { try { sessionStorage.setItem(TSEEN, String(Date.now())); } catch {} },
      del() { try { sessionStorage.removeItem(TSEEN); } catch {} },
    };
    // 시간이 지났으면 이 기기의 세션을 지우고(서버 쪽 세션도 끊어 달라고 하고) 화면에 알림 → true
    function idleOut() {
      const s = IDLE ? ts.get() : null; if (!s) return false;
      if (Date.now() - (seen.get() || s.since || 0) < IDLE) return false;
      ts.del(); seen.del();
      http("/auth/v1/logout?scope=local", {}, s.a).catch(() => {});
      try { window.dispatchEvent(new CustomEvent("mmk:teacher-out", { detail: { why: "idle", min: IDLE / 60000 } })); } catch {}
      return true;
    }
    if (IDLE && !window.__mmkTeacherIdle) {
      window.__mmkTeacherIdle = true;
      setInterval(idleOut, 20000);
      document.addEventListener("visibilitychange", () => { if (!document.hidden) idleOut(); });
    }
    const sessOf = (j, old) => ({ a: j.access_token, r: j.refresh_token, x: Date.now() + Math.max(60, +j.expires_in || 3600) * 1000, keep: !!(old && old.keep), since: (old && old.since) || Date.now() });
    const authSay = (res) => {
      if (res.status === 429) return fail("limit", "조금 전에 시도했어요. 1분쯤 뒤에 다시 해 봐 주세요.");
      if (res.status >= 400 && res.status < 500) return fail("bad", "구글 로그인을 마치지 못했어요. 다시 해 주세요.");
      return fail("net", MSG().net);
    };
    // PKCE: 무작위 열쇠(verifier)를 이 탭에만 두고, 그것의 SHA-256(challenge)만 구글 로그인 쪽에 보내요
    const TP = "mmk.tpkce", b64u = (u8) => btoa(String.fromCharCode(...u8)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    let refreshing = null;
    async function refresh(s) {
      const res = await http("/auth/v1/token?grant_type=refresh_token", { refresh_token: s.r });
      let j = null; try { j = await res.json(); } catch {}
      if (!res.ok || !j || !j.access_token) { if (res.status >= 400 && res.status < 500) { ts.del(); throw fail("auth", MSG().auth); } throw fail("net", MSG().net); }
      const n = sessOf(j, s); ts.set(n); return n;
    }
    // 선생님 토큰(1시간짜리). 끝나 가면 새로 받아요. 로그인한 지 30일이 지났으면 다시 로그인
    async function teacherToken(force) {
      if (idleOut()) throw fail("auth", MSG().auth);
      let s = ts.get(); if (!s) throw fail("auth", MSG().auth);
      if (Date.now() - (s.since || 0) > 30 * 864e5) { ts.del(); throw fail("auth", MSG().auth); }
      seen.set(); // 선생님 요청을 보내는 것도 '쓴 때'
      if (force || Date.now() > s.x - 60000) s = await (refreshing || (refreshing = refresh(s).finally(() => (refreshing = null))));
      return s.a;
    }
    async function rpcT(fn, args) {
      try { return await rpc(fn, args, await teacherToken()); }
      catch (e) { if (!(e && e.code === "auth" && e.http === 401)) throw e; } // 토큰이 막 끝났을 수 있음: 한 번만 새로 받아 다시
      return rpc(fn, args, await teacherToken(true));
    }
    // 학교: 목록 학교는 id 만, 직접 쓴 학교는 이름만 보내요(나머지는 서버가 정함)
    const schoolArg = (s) => (!s ? null : s.custom || !/^B\d{9}$/.test(s.id || "") ? { name: String(s.name || ""), custom: true } : { id: s.id });
    const int = (x) => { const n = Math.floor(+x); return Number.isFinite(n) && Math.abs(n) < 1e9 ? n : 0; };

    return {
      id: "supabase", label: "서버",
      // teacherKeep: '이 기기에서 로그인 유지'를 고를 수 있는지(저절로 나가기를 꺼 둔 배포만). teacherIdleMin: 저절로 나가는 시간(분, 0 = 끔)
      caps: { teacherAuth: true, demo: false, teacherKeep: !IDLE, teacherIdleMin: IDLE / 60000 },

      // ── 학생 ──
      async studentLogin(code, num, pin) {
        code = String(code || "").toUpperCase().trim(); num = int(num); pin = String(pin == null ? "" : pin);
        if (!/^[A-Z0-9]{6}$/.test(code) || !(num >= 1 && num <= 99) || !/^\d{4}$/.test(pin)) throw fail("bad", MSG().bad);
        return (me = await rpc("mmk_login", { code, num, pin }));
      },
      // 페이지를 다시 열었을 때: 저장해 둔 토큰이 아직 살아 있는지 서버에 물어봄. 서버에 닿지 못하면 일단 믿고 둠(올릴 때 다시 살핌)
      async resume(a) {
        if (!a || !a.token) { me = null; throw fail("auth", MSG().auth); }
        me = a;
        // 기다리는 동안 다른 탭의 세션을 따라가(adopt) me 가 바뀌었으면 그것은 두어요
        try { await rpc("mmk_resume", { token: a.token }); } catch (e) { if (e && e.code === "auth" && me === a) me = null; throw e; }
      },
      // 다른 탭이 바꾼 세션(mmk.acct)을 이 탭도 따라 씀. 서버에 묻지 않아요(끝난 토큰이면 다음 요청이 auth). null 이면 이 탭의 세션 기억만 지움
      adopt(a) { me = a && a.uid && a.token ? a : null; },
      async studentLogout() { const t = me && me.token; me = null; if (t) try { await rpc("mmk_logout", { token: t }); } catch {} },
      // 내려받기: { bundle, rev }(rev: 서버 묶음의 판 번호, 올릴 때마다 +1)
      //   대답이 이 꼴이 아니면(자기 키가 bundle·rev 뿐이고, rev 는 0 이상의 정수, bundle 은 null 이나 객체) 서버 규칙이 아직 옛것이에요.
      //   옛 서버는 묶음을 그대로(없으면 null) 줘서, 예전에는 그것을 '빈 묶음·판 번호 0'으로 읽어 이 기기 사본을 비우고 서버 기록까지 덮었어요 → 'old' 로 멈춤
      async pull(uid) {
        const r = await rpc("mmk_pull", { token: need(uid) }), ks = r && typeof r === "object" && !Array.isArray(r) ? Object.keys(r).sort().join(",") : "";
        const okB = (b) => b === null || (!!b && typeof b === "object" && !Array.isArray(b));
        if (ks !== "bundle,rev" || !Number.isInteger(r.rev) || r.rev < 0 || !okB(r.bundle)) throw fail("old", MSG().old);
        return { bundle: r.bundle, rev: r.rev };
      },
      // 올리기: base 는 이 기기가 마지막으로 받은(올린) 판 번호. 서버 것과 다르면 stale 오류에 지금 서버 것이 실려 와요
      //   대답에 새 판 번호(1 이상의 정수 rev)가 없으면 옛 서버: 올린 것으로 치지 않아요('old')
      async push(uid, b, base) {
        const token = need(uid), bundle = b || {};
        if (JSON.stringify(bundle).length > 256 * 1024) throw fail("limit", "기록이 너무 커서 올리지 못했어요.");
        const r = await rpc("mmk_push", { token, bundle, base: Number.isInteger(base) ? base : null });
        if (!r || !Number.isInteger(r.rev) || r.rev < 1) throw fail("old", MSG().old);
        return { rev: r.rev };
      },
      async submitPlay(uid, play) { return rpc("mmk_play", { token: need(uid), play }); },

      // ── 순위표 ──
      async board(q) {
        q = q || {};
        if (q.code) return rpcT("mmk_board", { token: null, q }); // 선생님이 자기 학급을 볼 때
        return rpc("mmk_board", { token: me ? me.token : null, q });
      },

      // ── 제보(손님도): 누가 보냈는지는 싣지 않아요. 다듬기·횟수 제한은 서버(mmk.report)가 해요 ──
      async report(r) { await rpc("mmk_report", { rep: r || {} }); return true; },

      // ── 선생님 ──
      async teacher() {
        idleOut();
        if (!ts.get()) return { signedIn: false };
        try { const r = await rpcT("mmk_teacher", {}); if (!r || !r.signedIn) { ts.del(); return { signedIn: false }; } return r; }
        catch (e) { if (e && e.code === "auth") { ts.del(); return { signedIn: false }; } throw e; }
      },
      // 구글로 로그인하러 가기. keep: 이 기기에서 로그인 유지(내 컴퓨터일 때만, 저절로 나가기를 꺼 둔 배포에서만). 안 고르면 이 탭을 닫을 때 로그인이 풀려요
      async teacherSignIn(keep) {
        let v, c;
        try {
          v = b64u(crypto.getRandomValues(new Uint8Array(48)));
          c = b64u(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(v))));
          sessionStorage.setItem(TP, JSON.stringify({ v, keep: !!keep, at: Date.now() }));
        } catch { throw fail("net", "이 브라우저에서는 구글 로그인을 쓸 수 없어요. 다른 브라우저로 열어 주세요."); }
        location.assign(BASE + "/auth/v1/authorize?provider=google&redirect_to=" + encodeURIComponent(location.origin + location.pathname) + "&code_challenge=" + c + "&code_challenge_method=s256");
        return { redirect: true };
      },
      // 구글에서 돌아온 페이지에서 한 번 불러요. 주소에 code·error 가 없으면 null.
      //   주소의 code·error 는 읽자마자(기다리기 전에) 지워서 기록·새로고침에 남지 않게 해요
      async teacherFinish() {
        let q; try { q = new URLSearchParams(location.search); } catch { return null; }
        const code = q.get("code"), err = q.get("error") || q.get("error_code");
        if (!code && !err) return null;
        ["code", "error", "error_code", "error_description"].forEach((k) => q.delete(k));
        try { const r = q.toString(); history.replaceState(history.state, "", location.pathname + (r ? "?" + r : "") + location.hash); } catch {}
        let st = null; try { st = parse(sessionStorage.getItem(TP)); sessionStorage.removeItem(TP); } catch {}
        if (err || !code) throw fail("bad", "구글 로그인을 마치지 못했어요. 다시 해 주세요.");
        if (!st || !st.v || Date.now() - (st.at || 0) > 10 * 60000) throw fail("bad", "로그인 시간이 지났어요. ‘구글로 로그인’을 다시 눌러 주세요.");
        const res = await http("/auth/v1/token?grant_type=pkce", { auth_code: String(code), code_verifier: st.v });
        let j = null; try { j = await res.json(); } catch {}
        if (!res.ok || !j || !j.access_token) throw authSay(res);
        ts.set(sessOf(j, { keep: !!st.keep && !IDLE })); seen.set();
        const who = await this.teacher();
        if (!who.signedIn) throw fail("auth", MSG().auth);
        return { signedIn: true, verified: !!who.verified };
      },
      // 학급 관리 창을 누르거나 글자를 넣을 때마다 화면(js/me.js)이 불러요: 쓴 때 적어 두기. 이미 시간이 지났으면 나가요
      teacherTouch() { if (IDLE && ts.get() && !idleOut() && Date.now() - seen.get() > 3000) seen.set(); },
      async teacherSignOut() { const s = ts.get(); ts.del(); seen.del(); if (s) try { await http("/auth/v1/logout?scope=local", {}, s.a); } catch {} },
      async teacherDelete() { await rpcT("mmk_teacher_delete", {}); ts.del(); seen.del(); },

      async createClass(o) {
        o = o || {};
        return rpcT("mmk_class_create", { school: schoolArg(o.school), grade: String(o.grade == null ? "" : o.grade), name: String(o.name == null ? "" : o.name), size: int(o.size), board: o.board !== false });
      },
      async classes() { return (await rpcT("mmk_classes", {})) || []; },
      async updateClass(code, patch) {
        const p = {}; patch = patch || {};
        if ("grade" in patch) p.grade = String(patch.grade == null ? "" : patch.grade);
        if ("name" in patch) p.name = String(patch.name == null ? "" : patch.name);
        if ("board" in patch) p.board = !!patch.board;
        if ("school" in patch) p.school = schoolArg(patch.school);
        return rpcT("mmk_class_update", { code: String(code || ""), patch: p });
      },
      async addStudents(code, n) { return rpcT("mmk_students_add", { code: String(code || ""), n: int(n) }); },
      async setNums(code, nums) { return rpcT("mmk_nums_set", { code: String(code || ""), nums: Array.isArray(nums) ? nums : [] }); },
      async roster(code) { return (await rpcT("mmk_roster", { code: String(code || "") })) || []; },
      async resetPin(code, num) { return rpcT("mmk_pin_reset", { code: String(code || ""), num: int(num) }); },
      async resetPins(code) { return rpcT("mmk_pins_reset", { code: String(code || "") }); },
      async clearStudent(code, num) { return rpcT("mmk_student_clear", { code: String(code || ""), num: int(num) }); },
      async deleteClass(code) { await rpcT("mmk_class_delete", { code: String(code || "") }); },
    };
  };
})();
