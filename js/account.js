// ───────── 계정(로그인)과 저장소 ─────────
// 이 파일은 본체(index.html)의 맨 처음 스크립트보다 먼저 불려서 window.store를 만들어요.
//
// 저장소(store) 규칙
//  - 기기 설정(글자 크기·소리·고른 지도 등, DEVICE)은 누가 쓰든 이 기기에 하나만 둬요.
//  - 나머지(별·최고 점수·도감·코스·오늘의 문제·경험치·도전과제)는 '내 기록'이에요.
//    손님일 때는 예전처럼 "mmk.키", 로그인하면 "mmk.u.<계정 id>.키"에 따로 담아요.
//    그래서 교실 태블릿 하나를 여러 학생이 돌려 써도 기록이 섞이지 않아요.
//  - 로그인한 동안 내 기록이 바뀌면 잠깐 모았다가 서버(백엔드)에 통째로(bundle) 올려요.
//
// 백엔드(서버) 바꿔 끼우기
//  지금은 MockBackend(이 브라우저 안에서 서버 흉내)만 있어요. 배포할 때 같은 함수 꼴로
//  Firebase·Supabase 등 실제 서버를 붙이고 ACCOUNT.use(새 백엔드)만 부르면 화면은 그대로 써요.
//  함수 꼴(모두 Promise):
//   studentLogin(code, num, pin) → { uid, code, num, className }  (틀리면 Error(아이에게 보여 줄 말))
//   pull(uid) → { 키: 값 } | null       내 기록 묶음 받기
//   push(uid, bundle)                     내 기록 묶음 올리기
//   createClass(name, size) → { code, name, pins: { 번호: 비밀번호 } }
//   classes() → [{ code, name, size }]   (선생님)
//   roster(code) → [{ num, bundle }]      (선생님) 학생마다 기록 묶음
//   resetPin(code, num) → 새 비밀번호     (선생님)
//
// 개인 정보: 이름·전화번호·이메일을 받지 않아요. 학생은 '학급 코드 + 번호 + 비밀번호 4자리'로만 들어와요.
//   번호가 누구인지는 선생님만 알아요(종이 명렬표). 실제 서버에서는 비밀번호를 서버 쪽에서 해시로만 보관할 것.
(() => {
  "use strict";
  const P = "mmk.";
  // 기기 설정: 계정과 상관없이 기기에 하나
  const DEVICE = new Set(["atlas", "contrast", "zoom", "help", "sound", "tab", "theme", "grp", "dongSido", "prodMode", "shapeAns", "dexOpen", "editAtlas", "packs", "pack", "acct"]);
  const isDevice = (k) => DEVICE.has(k) || k.startsWith("mock.");
  const ls = {
    get(k) { try { return localStorage.getItem(k); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); return true; } catch { return false; } },
    del(k) { try { localStorage.removeItem(k); } catch {} },
    keys() { try { return Object.keys(localStorage); } catch { return []; } },
  };
  const parse = (v, d) => { if (v == null) return d; try { return JSON.parse(v); } catch { return d; } };

  let acct = parse(ls.get(P + "acct"), null); // { uid, code, num, className } | null(손님)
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

  // ── 서버 흉내(MockBackend): 이 브라우저의 localStorage를 서버처럼 씀 ──
  //  mock.classes = { 코드: { name, size, pins: { 번호: "1234" }, at } }, mock.data.<uid> = 기록 묶음
  //  같은 기기에서만 보이므로 '시험용'. 실제 학급 운영에는 진짜 서버가 있어야 해요.
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const MockBackend = {
    id: "mock", label: "시험용(이 기기 안에만 저장)",
    _cls() { return parse(ls.get(P + "mock.classes"), {}); },
    _save(c) { ls.set(P + "mock.classes", JSON.stringify(c)); },
    async studentLogin(code, num, pin) {
      await wait(150);
      const c = this._cls()[String(code).toUpperCase()];
      if (!c) throw new Error("학급 코드를 찾지 못했어요. 선생님이 알려 준 코드를 다시 봐요.");
      if (!(num >= 1 && num <= c.size)) throw new Error(`번호는 1번부터 ${c.size}번까지예요.`);
      if (c.pins[num] !== String(pin)) throw new Error("비밀번호가 맞지 않아요. 모르면 선생님께 물어봐요.");
      return { uid: `${String(code).toUpperCase()}-${num}`, code: String(code).toUpperCase(), num: +num, className: c.name };
    },
    async pull(uid) { await wait(80); return parse(ls.get(P + "mock.data." + uid), null); },
    async push(uid, b) { await wait(40); ls.set(P + "mock.data." + uid, JSON.stringify(b)); },
    async createClass(name, size) {
      const all = this._cls(); let code;
      const A = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // 헷갈리는 글자(I·O·0·1) 뺌
      do code = Array.from({ length: 6 }, () => A[Math.floor(Math.random() * A.length)]).join(""); while (all[code]);
      const pins = {}; for (let i = 1; i <= size; i++) pins[i] = newPin();
      all[code] = { name, size, pins, at: Date.now() }; this._save(all);
      return { code, name, size, pins };
    },
    async classes() { return Object.entries(this._cls()).map(([code, c]) => ({ code, name: c.name, size: c.size, pins: c.pins, at: c.at })).sort((a, b) => b.at - a.at); },
    async roster(code) { const c = this._cls()[code]; if (!c) return []; return Array.from({ length: c.size }, (_, i) => ({ num: i + 1, bundle: parse(ls.get(P + "mock.data." + code + "-" + (i + 1)), null) })); },
    async resetPin(code, num) { const all = this._cls(); all[code].pins[num] = newPin(); this._save(all); return all[code].pins[num]; },
    async deleteClass(code) { const all = this._cls(); const c = all[code]; if (!c) return; for (let i = 1; i <= c.size; i++) ls.del(P + "mock.data." + code + "-" + i); delete all[code]; this._save(all); },
  };
  function newPin() { let p; do p = String(Math.floor(Math.random() * 10000)).padStart(4, "0"); while (/^(\d)\1{3}$/.test(p) || "0123456789".includes(p) || "9876543210".includes(p)); return p; }

  // ── 계정 ──
  let backend = MockBackend, pushTimer = 0, listeners = [];
  const changed = () => listeners.forEach((f) => { try { f(acct); } catch (e) { console.error(e); } });
  async function pushNow() { clearTimeout(pushTimer); pushTimer = 0; if (acct) try { await backend.push(acct.uid, bundle(acct.uid)); } catch (e) { console.warn("기록 올리기 실패", e); } }
  onUserWrite = () => { clearTimeout(pushTimer); pushTimer = setTimeout(pushNow, 1500); };
  addEventListener("pagehide", () => { if (pushTimer) pushNow(); });

  window.ACCOUNT = {
    get me() { return acct; },
    get backend() { return backend; },
    use(b) { backend = b; },
    on(f) { listeners.push(f); },
    // 손님 기록(이 기기)에 쌓인 것이 있는지: 경험치나 별
    guestHas() { const g = bundle(null); return !!((g.prog && g.prog.xp) || (g.rec && Object.keys(g.rec).length)); },
    guestBundle: () => bundle(null),
    // 로그인: 서버의 내 기록을 받아 이 기기에 둠. moveGuest면 손님 기록을 내 계정으로 옮김(계정이 비었을 때만)
    async login(code, num, pin) {
      const a = await backend.studentLogin(code, num, pin);
      const remote = await backend.pull(a.uid);
      acct = a; ls.set(P + "acct", JSON.stringify(a));
      writeBundle(a.uid, remote || {});
      changed();
      return { empty: !remote || !Object.keys(remote).length };
    },
    async moveGuest() {
      if (!acct) return;
      const g = bundle(null); writeBundle(acct.uid, g); writeBundle(null, {}); await pushNow(); changed();
    },
    // 나가기: 마지막 기록을 올리고, 이 기기에 남은 내 기록 사본은 지움(함께 쓰는 태블릿)
    async logout() {
      if (!acct) return;
      await pushNow(); const uid = acct.uid;
      acct = null; ls.del(P + "acct"); writeBundle(uid, {}); changed();
    },
    flush: pushNow,
    bundle, // 시험·선생님 화면용
  };
})();
