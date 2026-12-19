// ───────── 내 기록 창 · 로그인 창 · 선생님 학급 창 ─────────
// 계정·저장은 js/account.js(ACCOUNT), 경험치·도전과제는 js/progress.js(PROG), 학교 찾기는 js/school.js(SCHOOL), 순위표는 js/board.js(BOARD).
// 본체(index.html)의 #meBox·#acctBox(<dialog>)를 채워요. 서버와 주고받는 꼴은 server/CONTRACT.md.
(() => {
  "use strict";
  const $ = (q, r = document) => r.querySelector(q);
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const B = () => ACCOUNT.backend;
  const isMock = () => B().id === "mock";
  const mockNote = () => (isMock() ? `<p class="acct-note mock">${icon("info")}지금은 <b>시험용</b>이에요. 학급과 기록이 이 기기(브라우저) 안에만 저장돼요. 배포할 때 학교용 서버에 연결해요.</p>` : "");
  // 서버가 준 오류를 아이에게 보일 말로(서버 말이 있으면 그대로)
  const say = (e, d) => (e && e.code === "net" ? "서버에 닿지 못했어요. 인터넷을 확인하고 다시 해 봐요." : (e && e.message) || d || "잘 안 됐어요. 다시 해 봐요.");
  // 개인정보 처리방침 글(js/config.js 의 privacyUrl): https 주소나 이 사이트 안의 .html 파일만 받아요(다른 꼴은 버림)
  const privacyUrl = () => {
    const u = String((window.MMK_CONFIG || {}).privacyUrl || "").trim();
    return /^https:\/\/[^\s"'<>\\]+$/.test(u) || (/^[\w][\w./-]*\.html$/.test(u) && !u.includes("..") && !u.includes("//")) ? u : "";
  };
  const privacyLink = (pre = "") => (privacyUrl() ? `${pre}<a class="pv-link" href="${esc(privacyUrl())}" target="_blank" rel="noopener noreferrer">개인정보 처리방침${icon("caret-right")}</a>` : "");
  // 위에서 잠깐 내려오는 알림(도전과제 알림과 같은 모양)
  function note(title, sub, ic = "info") {
    const k = title + "\n" + (sub || ""); // 같은 알림이 떠 있으면 또 띄우지 않음(다른 탭에서 바뀐 것을 단추와 follow 가 함께 알릴 때)
    if ([...document.querySelectorAll(".ach-toast")].some((x) => x.dataset.k === k)) return;
    const t = document.createElement("div"); t.dataset.k = k; t.className = "ach-toast show"; t.setAttribute("role", "status");
    t.innerHTML = `<span class="ach-ic t1">${icon(ic)}</span><span><small>${esc(sub || "")}</small><b>${esc(title)}</b></span>`;
    document.body.appendChild(t); setTimeout(() => t.remove(), 3200);
  }

  // 특정 계정을 보고 띄운 창·단추는 누르는 순간 세션이 여전히 그 계정인지 다시 봐요(uid: 띄울 때의 계정, 손님이면 null).
  //   같은 브라우저의 다른 탭이 그사이 나가거나 다른 학생으로 들어왔으면(storage 사건이 안 와서 창이 그대로 남았어도) 그 단추의 일을 하지 않아요
  const sameAcct = (uid) => { const m = ACCOUNT.me; return (m ? m.uid : null) === (uid || null); };
  const tabMoved = () => { const m = ACCOUNT.me; note(m ? `${m.num}번으로 들어와 있어요` : "손님으로 바뀌었어요", "다른 탭에서 로그인이 바뀌었어요", m ? "user-circle" : "sign-out"); };

  // ── 내 기록 창 ──
  function openMe() {
    const box = $("#meBox"), shown = ACCOUNT.me ? ACCOUNT.me.uid : null; // 이 창이 보여 주는 계정
    // 창이 열려 있는 채로 다시 그릴 때(다른 탭에서 로그인이 바뀜 등)는 보던 칸(요약·도전 과제·놀이별 기록)을 그대로 둬요
    $("#meBody").innerHTML = PROG.sheet(box.open ? PROG.sheetTab($("#meBody")) : "sum") + (privacyLink() ? `<p class="me-note pv">${privacyLink()}</p>` : "");
    PROG.bindSheet($("#meBody"));
    // 누르기 시작할 때 보고 있던 계정을 단추에 적어 둬요. 누르는 사이(pointerdown → click) 다른 탭의 바뀐 세션으로 창이 다시 그려져도 그 계정으로 견줘요
    const btn = $("#acctBtn");
    btn.onpointerdown = () => { btn.dataset.for = shown || "-"; };
    btn.onclick = async () => {
      const want = btn.dataset.for ? (btn.dataset.for === "-" ? null : btn.dataset.for) : shown; delete btn.dataset.for;
      if (!sameAcct(want)) { tabMoved(); openMe(); return; } // 창을 띄운 뒤 다른 탭에서 로그인이 바뀜: 다른 학생을 내보내지 않음
      if (ACCOUNT.me) {
        if (!confirm("나갈까요? 내 기록은 서버에 저장되고, 이 기기에서는 손님으로 바뀌어요.")) return;
        if (!sameAcct(want)) { tabMoved(); openMe(); return; } // 묻는 동안 바뀜
        await ACCOUNT.logout(); openMe();
      } else { box.close(); openLogin(); }
    };
    $("#boardOpen").onclick = () => { box.close(); BOARD.open(); };
    if (!box.open) box.showModal();
    $("#meBody").scrollTop = 0;
  }
  // 저절로 나갔거나 로그인이 끝났을 때 알려 줌
  ACCOUNT.on((a, why) => {
    if (why === "idle") note("저절로 나갔어요", "오랫동안 쓰지 않았어요. 다시 하려면 로그인해요", "sign-out");
    if (why === "expired") note("다시 로그인해 주세요", "로그인이 끝났어요", "sign-in");
    if ((why === "idle" || why === "expired") && $("#meBox").open) openMe();
    // 같은 브라우저의 다른 탭에서 나가거나 다른 학생으로 들어옴: 이 탭도 그 세션을 따라가요(js/account.js 의 follow). 열린 창을 바뀐 세션으로 다시 그림
    if (why === "tab") {
      if ($("#meBox").open) openMe();
      if (a && $("#acctBox").open && view === "student") $("#acctBox").close();
      note(a ? `${a.num}번으로 들어와 있어요` : "손님으로 바뀌었어요", "다른 탭에서 로그인이 바뀌었어요", a ? "user-circle" : "sign-out");
    }
  });

  // ── 로그인 창 ──
  let view = "student", tabKey = false; // tabKey: 탭을 키보드로 골랐으면 다시 그린 뒤에도 초점을 그 탭에 둠
  // 한글 자판인 채로 친 학급 코드를 영문 글쇠로 되돌림(두벌식): "ㅏ7ㅡ2ㅔㅂ" → "K7M2PQ", "가" → "RK"
  const K_CHO = "rRseEfaqQtTdwWczxvg", K_JUNG = ["k", "o", "i", "O", "j", "p", "u", "P", "h", "hk", "ho", "hl", "y", "n", "nj", "np", "nl", "b", "m", "ml", "l"],
    K_JONG = ["", "r", "R", "rt", "s", "sw", "sg", "e", "f", "fr", "fa", "fq", "ft", "fx", "fv", "fg", "a", "q", "qt", "t", "T", "d", "w", "c", "z", "x", "v", "g"],
    K_JAMO = ["r", "R", "rt", "s", "sw", "sg", "e", "E", "f", "fr", "fa", "fq", "ft", "fx", "fv", "fg", "a", "q", "Q", "qt", "t", "T", "d", "w", "W", "c", "z", "x", "v", "g", ...K_JUNG]; // ㄱ(U+3131)~ㅎ, ㅏ~ㅣ(U+3163)
  const hanKeys = (t) => String(t).replace(/[가-힣ㄱ-ㅣ]/g, (ch) => {
    const c = ch.charCodeAt(0);
    if (c >= 0xac00) { const i = c - 0xac00; return K_CHO[Math.floor(i / 588)] + K_JUNG[Math.floor((i % 588) / 28)] + K_JONG[i % 28]; }
    return K_JAMO[c - 0x3131] || "";
  });
  const fixCode = (t) => hanKeys(t).toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
  function openLogin(v) {
    if (v) view = v;
    tabKey = false;
    const box = $("#acctBox");
    paintLogin();
    if (!box.open) box.showModal();
  }
  function tabs() {
    return `<div class="seg seg2 acct-tabs" role="tablist">
      <button class="chip" role="tab" data-v="student" aria-selected="${view === "student"}" aria-pressed="${view === "student"}">학생</button>
      <button class="chip" role="tab" data-v="teacher" aria-selected="${view !== "student"}" aria-pressed="${view !== "student"}">선생님</button></div>`;
  }
  function paintLogin() {
    const body = $("#acctBody");
    $("#acctTitle").textContent = view === "student" ? "학생 로그인" : "선생님 · 학급 관리";
    if (view === "student") {
      body.innerHTML = `${tabs()}
        <form class="acct-form" id="loginForm" autocomplete="off">
          <label class="field"><span class="label">학급 코드 (선생님이 알려 준 여섯 글자)</span>
            <input class="text-in code-in" id="lCode" maxlength="6" inputmode="email" lang="en" autocapitalize="characters" autocorrect="off" spellcheck="false" value="${esc(ACCOUNT.lastCode || "")}" required></label>
          <div class="acct-row">
            <label class="field"><span class="label">번호</span><input class="text-in" id="lNum" type="number" inputmode="numeric" min="1" max="99" required></label>
            <label class="field"><span class="label">비밀번호 4자리</span><input class="text-in" id="lPin" type="password" inputmode="numeric" maxlength="4" pattern="[0-9]{4}" autocomplete="off" required></label>
          </div>
          <p class="feedback" id="lMsg" aria-live="polite"></p>
          <button class="go" id="lGo">${icon("sign-in")}들어가기</button>
        </form>
        <p class="acct-note">${icon("lock-simple")}이름·전화번호·이메일은 받지 않아요. 학급 코드와 번호, 비밀번호만 써요. 다 쓰고 나면 ‘나가기’를 눌러요.${privacyLink(" ")}</p>
        ${mockNote()}`;
      bindTabs();
      // 학급 코드 칸: 영문 대문자·숫자만 남김. 한글 자판으로 쳤으면 같은 글쇠의 영문으로 되돌려요(지우지 않음).
      //   한글을 짜 맞추는 중(조합 중)이나 빠르게 이어 치는 동안에는 칸의 값을 건드리지 않아요 — 건드리면 기기에 따라 글자가 겹치거나 사라져요.
      //   잠깐 멈췄을 때·칸을 떠날 때·보낼 때 바꿔요(보낼 때는 언제나 바꾼 값으로 보냄).
      const code = $("#lCode"); let composing = false, fixT = 0;
      const fix = () => { const v = fixCode(code.value); if (v !== code.value) code.value = v; };
      const soon = () => { clearTimeout(fixT); fixT = setTimeout(() => { if (!composing) fix(); }, 350); };
      code.addEventListener("compositionstart", () => { composing = true; clearTimeout(fixT); });
      code.addEventListener("compositionend", () => { composing = false; soon(); });
      code.oninput = (e) => { if (composing || e.isComposing) return; /[가-힣ㄱ-ㅣ]/.test(code.value) ? soon() : fix(); };
      code.onblur = () => { composing = false; clearTimeout(fixT); fix(); };
      $("#loginForm").onsubmit = async (e) => {
        e.preventDefault();
        clearTimeout(fixT); fix();
        const msg = $("#lMsg"); msg.className = "feedback"; msg.textContent = "확인하는 중이에요…"; $("#lGo").disabled = true;
        try {
          const r = await ACCOUNT.login(fixCode(code.value), +$("#lNum").value, $("#lPin").value.trim());
          if (r.empty && ACCOUNT.guestHas()) return askMove(r.uid);
          done();
        } catch (err) {
          let t = say(err, "들어가지 못했어요. 다시 해 봐요.");
          if (err && err.code === "bad" && err.left != null && err.left <= 2) t += ` 앞으로 ${err.left}번 더 틀리면 잠깐 잠겨요.`;
          msg.className = "feedback no"; msg.textContent = t; $("#lGo").disabled = false; $("#lPin").value = "";
        }
      };
      setTimeout(() => { const t = ACCOUNT.lastCode ? $("#lNum") : $("#lCode"); if (t && !tabKey) t.focus(); }, 50);
    } else paintTeacher();
  }
  // 처음 들어온 계정이 비었고 이 기기에 손님 기록이 있으면: 옮길지 물음(태블릿을 함께 쓰면 남의 기록일 수 있어 고르게 함)
  //   uid: 이 물음을 띄운 계정(방금 들어온 계정). 누르는 순간 세션이 그 계정이 아니면 어느 단추든 아무것도 바꾸지 않고(손님 기록도 그대로) 창을 닫고 알려요
  function askMove(uid) {
    const g = ACCOUNT.guestBundle(), xp = (g.prog && g.prog.xp) || 0, lv = PROG.levelOf(xp).lv;
    $("#acctBody").innerHTML = `<div class="acct-move">
      <p class="acct-h">이 기기에 손님으로 한 기록이 있어요</p>
      <p>Lv ${lv} · 경험치 ${xp}. <b>내가 한 기록일 때만</b> 내 계정으로 옮겨요. 옮기면 이 기기의 손님 기록은 비워져요.</p>
      <div class="row"><button class="go" id="mvYes">내 계정으로 옮기기</button><button class="ghost" id="mvNo">옮기지 않기</button></div></div>`;
    $("#mvYes").onclick = async () => { // 두 번 눌러도 한 번만
      if (!sameAcct(uid)) { $("#acctBox").close(); return tabMoved(); }
      $("#mvYes").disabled = $("#mvNo").disabled = true;
      if (!(await ACCOUNT.moveGuest(uid))) { $("#acctBox").close(); return tabMoved(); }
      done();
    };
    $("#mvNo").onclick = () => { if (!sameAcct(uid)) { $("#acctBox").close(); return tabMoved(); } done(); };
  }
  function done() {
    $("#acctBox").close();
    const me = ACCOUNT.me; if (me) note(`${me.num}번으로 들어왔어요`, me.className, "user-circle");
  }
  // 탭을 누르면 창 안을 통째로 다시 그려서 눌렀던 단추가 없어져요. 키보드(Enter·Space)로 골랐을 때는 새로 그린 같은 탭에 초점을 돌려줘요
  function bindTabs() {
    const body = $("#acctBody");
    body.querySelectorAll(".acct-tabs [data-v]").forEach((b) => (b.onclick = (e) => { view = b.dataset.v; tabKey = e.detail === 0; paintLogin(); }));
    if (tabKey && !body.contains(document.activeElement)) { const t = body.querySelector(`.acct-tabs [data-v="${view}"]`); if (t) t.focus(); }
  }
  $("#acctBody").addEventListener("focusin", (e) => { if (!e.target.closest(".acct-tabs")) tabKey = false; });

  // ── 선생님 ──
  // 한동안 학급 관리를 쓰지 않아 선생님 로그인이 저절로 풀렸을 때(js/backend-supabase.js 가 알림): 학급 화면이 떠 있으면 로그인 칸으로
  let tLeft = 0; // 저절로 나간 뒤 아직 다시 들어오지 않았으면 그 시간(분)
  addEventListener("mmk:teacher-out", (e) => {
    tLeft = (e.detail && e.detail.min) || 30;
    if ($("#acctBox").open && view === "teacher") paintSignIn();
    note("선생님 로그인이 풀렸어요", "한동안 학급 관리를 쓰지 않았어요", "sign-out");
  });
  // 학급 관리 창을 만지는 동안에는 '쓰는 중'으로 침
  ["pointerdown", "keydown"].forEach((t) => $("#acctBox").addEventListener(t, () => { if (view === "teacher" && B().teacherTouch) B().teacherTouch(); }, { capture: true, passive: true }));
  const caps = () => B().caps || {};
  // 실제 서버: 전자우편으로 받은 6자리 숫자로 로그인(시험용은 로그인 없음)
  function paintSignIn(email) {
    const body = $("#acctBody"), idle = caps().teacherIdleMin || 0;
    body.innerHTML = `${tabs()}
      <form class="acct-form" id="tForm" autocomplete="off">
        <p class="acct-h">선생님 로그인</p>
        ${tLeft && !email ? `<p class="acct-note t-idle" role="status">${icon("clock")}학급 관리를 ${tLeft}분 동안 쓰지 않아 로그인이 저절로 풀렸어요. 다시 로그인해 주세요.</p>` : ""}
        ${email ? `<p class="hint"><b>${esc(email)}</b>(으)로 6자리 숫자를 보냈어요. 몇 분 안에 오지 않으면 스팸함을 살펴보세요.</p>
          <label class="field"><span class="label">받은 6자리 숫자</span><input class="text-in code-in" id="tOtp" inputmode="numeric" maxlength="6" pattern="[0-9]{6}" autocomplete="one-time-code" required></label>
          ${caps().teacherKeep === false ? "" : '<label class="check"><input type="checkbox" id="tKeep"><span>이 기기에서 로그인 유지<small>내 컴퓨터일 때만 켜세요. 끄면 이 창을 닫을 때 로그인이 풀려요</small></span></label>'}`
          : `<label class="field"><span class="label">전자우편 주소</span><input class="text-in" id="tMail" type="email" maxlength="120" autocomplete="email" placeholder="학교·교육청 전자우편을 권해요" required></label>`}
        <p class="feedback" id="tMsg" aria-live="polite"></p>
        <div class="row"><button class="go">${email ? icon("sign-in") + "들어가기" : icon("envelope-simple") + "숫자 받기"}</button>${email ? '<button class="ghost" type="button" id="tBack">주소 다시 쓰기</button>' : ""}</div>
      </form>
      <p class="acct-note">${icon("shield-check")}비밀번호 없이 전자우편으로 받은 숫자로 들어와요. 교육청·학교 전자우편으로 확인된 선생님의 학급만 ‘학교 순위’에 들어가요(다른 주소로도 학급은 만들고 쓸 수 있어요).${idle ? ` 학급 관리를 ${idle}분 동안 쓰지 않거나 이 창(탭)을 닫으면 로그인이 저절로 풀려요.` : ""}${privacyLink(" ")}</p>`;
    bindTabs();
    if (email) $("#tBack").onclick = () => paintSignIn();
    $("#tForm").onsubmit = async (e) => {
      e.preventDefault();
      const msg = $("#tMsg"), go = $("#tForm .go"); msg.className = "feedback"; msg.textContent = "잠깐만요…"; go.disabled = true;
      try {
        if (email) { await B().teacherVerify(email, $("#tOtp").value.trim(), !!($("#tKeep") && $("#tKeep").checked)); tLeft = 0; paintTeacher(); }
        else { const m = $("#tMail").value.trim(); await B().teacherSignIn(m); paintSignIn(m); }
      } catch (err) { msg.className = "feedback no"; msg.textContent = say(err); go.disabled = false; }
    };
    setTimeout(() => { const t = $(email ? "#tOtp" : "#tMail"); if (t && !tabKey) t.focus(); }, 50);
  }
  // 쉼표로 나눈 학급 이름들(겹친 것은 한 번만, 한 번에 12개까지, 이름은 12자까지). cut: 넘쳐서 잘린 것이 있는지
  function namesInfo(s) {
    const raw = String(s || "").split(/[,，、]/).map((x) => x.replace(/[\r\n<>]/g, "").trim()).filter(Boolean), all = [...new Set(raw.map((x) => x.slice(0, 12)))];
    return { names: all.slice(0, 12), cut: all.length > 12 || raw.some((x) => x.length > 12) };
  }
  const namesOf = (s) => namesInfo(s).names;
  // ── 학생 번호 ── 학급의 번호 목록(c.nums, 작은 것부터). 옛 서버가 nums 를 주지 않으면 1~size
  const numsOf = (c) => (Array.isArray(c.nums) ? c.nums.filter((n) => Number.isInteger(n) && n >= 1 && n <= 99) : Array.from({ length: Math.max(0, Math.min(60, Math.floor(+c.size) || 0)) }, (_, i) => i + 1));
  const plain = (ns) => ns.every((n, i) => n === i + 1); // 1번부터 빈틈없이
  // [1,2,3,4,6,31,32] → "1~4, 6, 31~32"
  function fmtNums(ns) {
    const out = []; let a = null, b = null;
    for (const n of ns) { if (a !== null && n === b + 1) { b = n; continue; } if (a !== null) out.push(a === b ? `${a}` : `${a}~${b}`); a = b = n; }
    if (a !== null) out.push(a === b ? `${a}` : `${a}~${b}`);
    return out.join(", ");
  }
  // "1~4, 6-13 31~43" → { nums: [...], bad: ["…"] }  쉼표·띄어쓰기로 나누고, 이어지는 번호는 ~ 나 - 로
  function parseNums(str) {
    const nums = new Set(), bad = [];
    String(str || "").split(/[,，、\s]+/).map((x) => x.trim()).filter(Boolean).forEach((t) => {
      const m = t.match(/^(\d{1,2})(?:번)?(?:\s*[~\-–～]\s*(\d{1,2})(?:번)?)?$/);
      if (!m) { bad.push(t); return; }
      let a = +m[1], b = m[2] ? +m[2] : a; if (a > b) [a, b] = [b, a];
      if (a < 1 || b > 99) { bad.push(t); return; }
      for (let n = a; n <= b; n++) nums.add(n);
    });
    return { nums: [...nums].sort((x, y) => x - y), bad };
  }
  const clsMeta = (c) => [c.school ? c.school.name : "학교 없음", `학생 ${c.size}명` + (numsOf(c).length && !plain(numsOf(c)) ? ` (${fmtNums(numsOf(c))})` : ""), c.board ? "순위표 참여" : "순위표 안 함"].join(" · ");
  let picked = undefined; // 학급 만들기에서 고른 학교(이 기기에 기억). "none" 은 '학교 없이'를 고른 것

  async function paintTeacher() {
    const body = $("#acctBody");
    body.innerHTML = `${tabs()}<p class="hint">불러오는 중이에요…</p>`; bindTabs();
    let who, list;
    try {
      who = await B().teacher();
      if (B().caps && B().caps.teacherAuth && !who.signedIn) return paintSignIn();
      list = await B().classes();
    } catch (e) {
      if (e && e.code === "auth") return paintSignIn();
      if (view !== "teacher") return;
      // 목록을 못 불러와도, 방금 만든 학급의 비밀번호 카드는 보여 줘요(로그인한 것이 확인됐을 때만)
      body.innerHTML = `${tabs()}<p class="feedback no">${esc(say(e))}</p><button class="ghost" id="tRetry" type="button">${icon("arrow-clockwise")}다시 불러오기</button>${who ? '<div id="pinView"></div>' : ""}`;
      bindTabs(); $("#tRetry").onclick = () => paintTeacher(); paintPins(); return;
    }
    if (view !== "teacher") return;
    if (picked === undefined) picked = store.get("tSchool", null);
    // 들고 있는 비밀번호 카드: 지금 내 학급의 것만 남기고 이름표를 새것으로
    pend = pend.filter((x) => list.some((c) => c.code === x.cls.code)); pend.forEach((x) => (x.cls = list.find((c) => c.code === x.cls.code)));
    body.innerHTML = `${tabs()}
      ${mockNote()}
      ${who.email ? `<div class="t-who">${icon("chalkboard-teacher")}<div><b>${esc(who.email)}</b><small>${who.verified ? "확인된 선생님 · 학급이 학교 순위에 들어가요" : "확인 전 · 학급은 쓸 수 있지만 학교 순위에는 들어가지 않아요"}</small></div><button class="ghost sm" id="tOut">${icon("sign-out")}나가기</button></div>` : ""}
      <form class="acct-form" id="clsForm" autocomplete="off">
        <p class="acct-h">학급 만들기</p>
        <div id="schMount"></div>
        <div class="acct-row">
          <label class="field"><span class="label">학년 <small>비워도 돼요</small></span><input class="text-in" id="cGrade" maxlength="8" placeholder="예: 5" title="예: 5, 5~6, 특수"></label>
          <label class="field grow"><span class="label">학급 <small>쉼표로 여러 반을 한 번에</small></span><input class="text-in" id="cName" maxlength="120" placeholder="예: 3 · 1, 2, 3 · 가람, 누리" required></label>
        </div>
        <div class="acct-row">
          <label class="field"><span class="label">학생 수 <small>반마다</small></span><input class="text-in" id="cSize" type="number" inputmode="numeric" min="1" max="60" value="25" required></label>
          <label class="check grow"><input type="checkbox" id="cBoard" checked><span>순위표에 우리 학급 넣기<small>끄면 우리 반 현황만 보이고 학급·학교 순위에는 나오지 않아요</small></span></label>
        </div>
        <p class="cls-prev" id="cPrev" aria-live="polite"></p>
        <p class="feedback" id="cMsg" aria-live="polite"></p>
        <button class="go">${icon("plus")}만들기</button>
      </form>
      <p class="acct-h">내 학급 <small>${list.length}개</small></p>
      ${list.length ? `<ul class="cls-list">${list.map((c) => `<li class="cls" data-c="${esc(c.code)}"><div><b>${esc(c.label)}</b><small>${esc(clsMeta(c))}</small></div><span class="cls-code" title="학급 코드">${esc(c.code)}</span>
        <div class="row"><button class="ghost sm" data-act="roster">${icon("users")}학생 목록</button><button class="ghost sm" data-act="board">${icon("trophy")}순위표</button><button class="ghost sm" data-act="pins">${icon("key")}비밀번호 새로</button>
          <button class="ghost sm" data-act="edit">${icon("pencil-simple")}고치기</button><button class="ghost sm" data-act="del" aria-label="${esc(c.label)} 지우기">${icon("trash")}지우기</button></div></li>`).join("")}</ul>` : '<p class="hint">아직 만든 학급이 없어요.</p>'}
      <div id="clsView"></div>
      <div id="pinView"></div>
      <p class="acct-note">${icon("info")}번호가 누구인지는 선생님 명렬표에만 적어 두세요. 화면과 서버에는 번호만 남아요. 순위표는 학급·학교 단위만 보여 주고 학생 개인 순위는 없어요.</p>
      ${who.email ? '<p class="acct-note t-leave"><button class="link-btn" id="tDel" type="button">선생님 계정 지우기(탈퇴)</button> 내 전자우편 주소와 만든 학급, 학생 기록이 서버에서 모두 지워져요.</p>' : ""}`;
    bindTabs();
    if ($("#tOut")) $("#tOut").onclick = async () => {
      if (pend.length && !confirm("아직 지우지 않은 비밀번호 카드가 있어요. 나가면 카드가 사라져요.\n나갈까요?")) return;
      pend = []; try { await B().teacherSignOut(); } catch {} paintTeacher();
    };
    if ($("#tDel")) $("#tDel").onclick = async () => {
      if (!confirm(`선생님 계정과 만든 학급 ${list.length}개, 학생 기록을 모두 지울까요?\n되돌릴 수 없어요.`)) return;
      if ((prompt("정말 지우려면 아래 칸에 지우기 라고 적어 주세요.") || "").trim() !== "지우기") return;
      try { await B().teacherDelete(); } catch (e) { return alert(say(e)); }
      pend = []; paintTeacher();
    };
    const sch = SCHOOL.mount($("#schMount"), { value: picked === "none" ? null : picked, none: picked === "none", onChange: (s, m) => { picked = s || (m === "none" ? "none" : null); store.set("tSchool", picked); } });
    const prev = () => {
      const { names: ns, cut } = namesInfo($("#cName").value);
      $("#cPrev").textContent = ns.length ? "만들 학급: " + ns.map((n) => ACCOUNT.labelOf($("#cGrade").value, n)).join(", ") + (cut ? " (한 번에 12개까지, 이름은 12자까지만 들어가요)" : "") : "";
    };
    $("#cGrade").oninput = prev; $("#cName").oninput = prev;
    $("#clsForm").onsubmit = async (e) => {
      e.preventDefault();
      const msg = $("#cMsg"), go = $("#clsForm .go"), names = namesOf($("#cName").value), size = Math.max(1, Math.min(60, Math.floor(+$("#cSize").value) || 25)), grade = $("#cGrade").value.trim();
      if (!names.length || go.disabled) return;
      // 학교: 화면에 '고른 학교'(또는 '학교 없음')로 보이는 것만 써요. 찾다가 만 채로는 만들지 않아요(안 보이는 예전 학교로 만들어지지 않게)
      const sc = sch.resolve();
      if (!sc.ok) { msg.className = "feedback no"; msg.textContent = sc.msg; return; }
      const schName = (x) => (x ? x.name : ""), dup = names.map((n) => ACCOUNT.labelOf(grade, n)).filter((lb) => list.some((c) => c.label === lb && schName(c.school) === schName(sc.value)));
      if (dup.length && !confirm(`${dup.join(", ")}: 같은 이름의 학급이 이미 있어요.\n그래도 하나 더 만들까요?`)) return;
      msg.className = "feedback"; msg.textContent = "만드는 중이에요…"; go.disabled = true;
      const made = [];
      try { for (const name of names) made.push(await B().createClass({ school: sc.value, grade, name, size, board: $("#cBoard").checked })); }
      catch (err) { if (!made.length) { msg.className = "feedback no"; msg.textContent = say(err); go.disabled = false; return; } alert(say(err) + ` (${made.length}개는 만들었어요.)`); }
      keepPins(made); await paintTeacher(); paintPins(true);
    };
    body.querySelectorAll(".cls [data-act]").forEach((b) => (b.onclick = () => act(b.dataset.act, list.find((c) => c.code === b.closest(".cls").dataset.c))));
    paintPins();
  }
  async function act(a, c) {
    if (!c) return;
    try {
      if (a === "roster") return await showRoster(c);
      if (a === "board") { $("#acctBox").close(); return BOARD.open({ code: c.code, label: c.label }); }
      if (a === "pins") {
        if (!confirm(`${c.label} 학생 ${c.size}명(${fmtNums(numsOf(c))}번)의 비밀번호를 모두 새로 만들까요?\n예전 비밀번호로는 들어올 수 없게 돼요.`)) return;
        const r = await B().resetPins(c.code); keepPins([{ cls: c, pins: r.pins }]); return paintPins(true);
      }
      if (a === "edit") return showEdit(c);
      if (a === "del" && confirm(`${c.label}(${c.code}) 학급과 학생 기록을 모두 지울까요? 되돌릴 수 없어요.`)) { await B().deleteClass(c.code); paintTeacher(); }
    } catch (e) { alert(say(e)); }
  }
  // ── 비밀번호 카드 ──
  // 비밀번호는 만들 때·새로 만들 때 서버가 한 번만 알려 줘요(서버에는 해시만 남아 다시 볼 수 없음).
  // 그래서 받은 카드는 선생님이 ‘다 적었어요’를 누를 때까지 들고 있어요(pend): 창을 닫았다 열어도, 다른 단추를 눌러도, 목록 불러오기가 실패해도 남아요.
  // 페이지를 닫거나 새로 고치면 사라지므로 그때는 브라우저가 한 번 물어요. 기기에 저장하지는 않아요(비밀번호라서).
  let pend = []; // [{ cls, pins: { 번호: 비밀번호 } }]  학급마다 하나. 같은 번호를 다시 받으면 새것으로 바꿈
  function keepPins(sets) {
    sets.forEach(({ cls, pins }) => {
      const at = pend.find((x) => x.cls.code === cls.code);
      if (at) { at.cls = cls; Object.assign(at.pins, pins); } else pend.push({ cls, pins: { ...pins } });
    });
  }
  const pinSheets = () => pend.map(({ cls, pins }) => `<section class="pin-sheet"><p class="acct-h">${esc(cls.label)} 비밀번호 카드 <small>잘라서 한 장씩 나눠 줘요</small></p>
        <div class="pin-cards">${Object.keys(pins).map(Number).sort((x, y) => x - y).map((n) => `<div class="pin-card"><small>지도 마스터 코리아 · ${esc(cls.label)}</small><span>학급 코드 <b>${esc(cls.code)}</b></span><span>번호 <b>${n}</b></span><span>비밀번호 <b>${esc(pins[n])}</b></span></div>`).join("")}</div></section>`).join("");
  function paintPins(scroll) {
    const v = $("#pinView"); if (!v) return;
    if (!pend.length) { v.innerHTML = ""; endPrint(); return; }
    const n = pend.reduce((a, x) => a + Object.keys(x.pins).length, 0);
    v.innerHTML = `<div class="cls-view pin-view">
      <p class="pin-warn">${icon("warning")}<span>비밀번호는 <b>지금만</b> 볼 수 있어요. 인쇄하거나 적어 둔 뒤 ‘다 적었어요’를 눌러요. 그 전에는 이 창을 닫았다 열어도 남아 있지만, 페이지를 닫거나 새로 고치면 사라져요(그때는 ‘비밀번호 새로’로 새로 만들어야 해요).</span></p>
      ${pinSheets()}
      <div class="row pin-acts"><button class="ghost" id="pinPrint" type="button">${icon("printer")}인쇄하기</button><button class="ghost" id="pinDone" type="button">${icon("check")}다 적었어요 · 카드 지우기</button></div></div>`;
    $("#pinPrint").onclick = printPins;
    $("#pinDone").onclick = () => { if (confirm(`비밀번호 카드 ${n}장을 화면에서 지울까요?\n지우면 다시 볼 수 없어요.`)) { pend = []; paintPins(); } };
    if (scroll) v.scrollIntoView({ block: "start", behavior: "smooth" });
  }
  // 인쇄: 카드만 담은 판(#printArea)을 body 바로 아래에 만들어 그것만 찍어요(css/shell.css 의 인쇄 규칙).
  //   창(<dialog>) 안에 둔 채로는 창이 화면 가운데 떠 있어서 첫 쪽이 잘리거나 빈 종이가 나와요.
  //   휴대폰에서는 print() 가 인쇄 창을 띄워 놓고 바로 돌아오기도 해서, 판은 바로 치우지 않고 카드를 지우거나 창을 닫을 때 치워요.
  function printPins() {
    endPrint();
    const a = document.createElement("div"); a.id = "printArea"; a.innerHTML = pinSheets();
    document.body.appendChild(a); document.documentElement.classList.add("print-pins");
    window.print();
  }
  function endPrint() { const a = $("#printArea"); if (a) a.remove(); document.documentElement.classList.remove("print-pins"); }
  $("#acctBox").addEventListener("close", () => { endPrint(); if (pend.length && view === "teacher") note("비밀번호 카드가 남아 있어요", "‘선생님 · 학급 관리’를 다시 열면 볼 수 있어요", "key"); });
  addEventListener("beforeunload", (e) => { if (pend.length) { e.preventDefault(); e.returnValue = ""; } });
  // 번호 고치기: 번호 목록을 적으면 그대로 맞춰요(서버 setNums). 여학생 1~13·남학생 31~43, 전출한 5번 삭제 같은 학급을 위해.
  //   새로 생기는 번호는 새 비밀번호 카드가 나오고, 빠지는 번호는 그 번호의 기록을 지워요(되돌릴 수 없어서 기록이 있는 번호는 따로 알려요)
  // 들고 있던 비밀번호 카드 가운데 빠진 번호의 것은 버려요
  // 되돌릴 수 없는 일을 묻는 창(브라우저 기본 confirm 대신). 처음에는 '취소'에 초점이 있어 Enter 로는 실행되지 않아요.
  function askDel({ title, warn, items, yes }) {
    return new Promise((done) => {
      const d = document.createElement("dialog");
      d.className = "sheet-box ask-box"; d.setAttribute("aria-labelledby", "askT");
      d.innerHTML = `<div class="ask-in"><p class="ask-t" id="askT">${esc(title)}</p><p class="ask-warn">${esc(warn)}</p>
        <ul class="ask-list">${items.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>
        <div class="ask-acts"><button class="ghost" type="button" id="askNo">취소</button><button class="ghost danger" type="button" id="askYes">${icon("trash")}${esc(yes)}</button></div></div>`;
      let ok = false;
      const end = () => { d.remove(); done(ok); };
      d.addEventListener("close", end, { once: true });
      d.querySelector("#askNo").onclick = () => d.close();
      d.querySelector("#askYes").onclick = () => { ok = true; d.close(); };
      document.body.appendChild(d); d.showModal(); d.querySelector("#askNo").focus();
    });
  }
  function dropPins(code, removed) {
    pend.forEach((x) => { if (x.cls.code === code) (removed || []).forEach((n) => delete x.pins[n]); });
    pend = pend.filter((x) => Object.keys(x.pins).length);
  }
  async function showNums(c) {
    const v = $("#clsView"), cur = numsOf(c);
    let rec = null; // 기록이 있는 번호들(학급 기록을 못 불러오면 모름)
    try { rec = new Set((await B().roster(c.code)).filter((r) => r.last || r.prog).map((r) => Math.floor(+r.num))); } catch {}
    v.innerHTML = `<form class="cls-view acct-form" id="numForm"><p class="acct-h">${esc(c.label)} 번호 한꺼번에 고치기 <small>지금 ${cur.length}명 · ${esc(fmtNums(cur))}번</small></p>
      <p class="hint"><button class="link-btn" type="button" id="numBack">${icon("arrow-left")}학생 목록으로</button> 한두 명은 학생 목록에서 바로 추가·삭제하는 것이 쉬워요.</p>
      <label class="field"><span class="label">학생 번호 <small>쉼표로 나누고, 이어지는 번호는 1~13 처럼 써요</small></span>
        <textarea class="text-in" id="numIn" rows="2" spellcheck="false" autocomplete="off">${esc(fmtNums(cur))}</textarea></label>
      <p class="hint">예: 여학생 1~13번, 남학생 31~43번이고 5번이 전학 갔으면 <b>1~4, 6~13, 31~43</b> 처럼 적어요. 1번부터 99번까지, 한 학급 60명까지예요.</p>
      <div class="num-prev" id="numPrev" aria-live="polite"></div>
      <p class="feedback" id="numMsg" aria-live="polite"></p>
      <button class="go" id="numGo">${icon("check")}번호 고치기</button>
    </form>`;
    const diff = () => {
      const { nums, bad } = parseNums($("#numIn").value), add = nums.filter((n) => !cur.includes(n)), del = cur.filter((n) => !nums.includes(n));
      return { nums, bad, add, del, lost: rec ? del.filter((n) => rec.has(n)) : null };
    };
    const paint = () => {
      const d = diff(), out = [];
      if (d.bad.length) out.push(`<p class="num-bad">${icon("warning")}알아볼 수 없는 것: <b>${esc(d.bad.slice(0, 5).join(" "))}</b></p>`);
      else if (!d.nums.length) out.push(`<p class="num-bad">${icon("warning")}번호를 하나 넘게 적어 주세요.</p>`);
      else if (d.nums.length > 60) out.push(`<p class="num-bad">${icon("warning")}${d.nums.length}명이에요. 한 학급은 60명까지예요.</p>`);
      else {
        out.push(`<p><b>${cur.length}명 → ${d.nums.length}명</b>${!d.add.length && !d.del.length ? " · 바뀌는 번호가 없어요" : ""}</p>`);
        if (d.add.length) out.push(`<p class="num-add-l">${icon("plus")}새로 생기는 번호 <b>${esc(fmtNums(d.add))}</b> (${d.add.length}명) · 새 비밀번호 카드가 나와요</p>`);
        if (d.del.length) out.push(`<p class="num-del-l">${icon("minus")}빠지는 번호 <b>${esc(fmtNums(d.del))}</b> (${d.del.length}명) · 그 번호로는 들어올 수 없어요</p>`);
        if (d.lost && d.lost.length) out.push(`<p class="num-bad">${icon("warning")}빠지는 번호 가운데 <b>${esc(fmtNums(d.lost))}</b>번은 기록이 있어요. 기록(경험치·도전과제·올린 판)이 모두 지워져요.</p>`);
        else if (d.del.length && !d.lost) out.push(`<p class="num-bad">${icon("warning")}빠지는 번호에 기록이 있으면 모두 지워져요.</p>`);
      }
      $("#numPrev").innerHTML = out.join("");
      $("#numGo").disabled = !!(d.bad.length || !d.nums.length || d.nums.length > 60 || (!d.add.length && !d.del.length));
    };
    $("#numIn").oninput = paint; paint();
    $("#numForm").onsubmit = async (e) => {
      e.preventDefault();
      const d = diff(), msg = $("#numMsg"); if ($("#numGo").disabled) return;
      if (d.del.length && !(await askDel({ title: `${fmtNums(d.del)}번을 삭제할까요?`, warn: "삭제하면 되돌릴 수 없어요.", yes: "삭제",
        items: [d.lost && d.lost.length ? `${fmtNums(d.lost)}번의 기록(경험치·도전과제·올린 판)이 모두 지워져요.` : "그 번호의 기록이 있으면 모두 지워져요.", "삭제한 번호로는 들어올 수 없어요."] }))) return;
      try {
        // 이 기기에서 빠지는 번호로 들어와 있으면 먼저 내보내요(남은 사본이 다시 올라가지 않게)
        if (ACCOUNT.me && ACCOUNT.me.code === c.code && d.del.includes(ACCOUNT.me.num)) await ACCOUNT.logout();
        $("#numGo").disabled = true; msg.className = "feedback"; msg.textContent = "고치는 중이에요…";
        const r = await B().setNums(c.code, d.nums);
        const got = Object.keys(r.pins || {}).length;
        // 들고 있던 비밀번호 카드 가운데 빠진 번호의 것은 버려요(그 번호로는 이제 못 들어와요)
        dropPins(c.code, r.removed);
        if (got) keepPins([{ cls: r.cls, pins: r.pins }]);
        await paintTeacher(); await showRoster(r.cls); if (got) paintPins(true);
        note(`${r.cls.label} 번호를 고쳤어요`, `${r.cls.size}명 · ${fmtNums(numsOf(r.cls))}번`, "check");
      } catch (err) { msg.className = "feedback no"; msg.textContent = say(err); $("#numGo").disabled = false; }
    };
    $("#numBack").onclick = () => showRoster(c).catch((e) => alert(say(e)));
    v.scrollIntoView({ block: "start", behavior: "smooth" });
  }
  function showEdit(c) {
    const v = $("#clsView"); let sch = c.school || null;
    v.innerHTML = `<form class="cls-view acct-form" id="editForm"><p class="acct-h">${esc(c.label)} 고치기 <small>학급 코드 ${esc(c.code)}는 그대로예요</small></p>
      <div id="eSch"></div>
      <div class="acct-row"><label class="field"><span class="label">학년</span><input class="text-in" id="eGrade" maxlength="8" value="${esc(c.grade)}"></label>
        <label class="field grow"><span class="label">학급</span><input class="text-in" id="eName" maxlength="12" value="${esc(c.name)}" required></label></div>
      <label class="check"><input type="checkbox" id="eBoard" ${c.board ? "checked" : ""}><span>순위표에 우리 학급 넣기</span></label>
      <p class="feedback" id="eMsg" aria-live="polite"></p><button class="go">${icon("check")}고치기</button></form>`;
    const eSch = SCHOOL.mount($("#eSch"), { value: sch, none: !sch, onChange: (s) => (sch = s) });
    $("#editForm").onsubmit = async (e) => {
      e.preventDefault();
      const sc = eSch.resolve();
      if (!sc.ok) { $("#eMsg").className = "feedback no"; $("#eMsg").textContent = sc.msg; return; }
      try { await B().updateClass(c.code, { grade: $("#eGrade").value.trim(), name: $("#eName").value.trim(), board: $("#eBoard").checked, school: sc.value }); paintTeacher(); }
      catch (err) { $("#eMsg").className = "feedback no"; $("#eMsg").textContent = say(err); }
    };
    v.scrollIntoView({ block: "start", behavior: "smooth" });
  }
  async function showRoster(c) {
    const rows = await B().roster(c.code), N = PROG.ACH.length;
    const cur = rows.map((r) => Math.floor(+r.num)).filter((n) => n >= 1 && n <= 99).sort((a, b) => a - b), top = cur.length ? cur[cur.length - 1] : 0;
    const gaps = Array.from({ length: top }, (_, i) => i + 1).filter((n) => !cur.includes(n)); // 가장 큰 번호 앞의 빈 번호
    // 학생 기록(prog)은 학생 기기가 올린 값이라 믿지 않아요: 숫자는 숫자로 바꿔서만 쓰고, 글은 그대로 화면에 넣지 않아요
    const cnt = (x) => { const n = Math.floor(+x); return Number.isFinite(n) && n > 0 ? Math.min(n, 1e9) : 0; };
    const row = (r) => {
      const p = r.prog && typeof r.prog === "object" ? r.prog : null, num = cnt(r.num), lock = r.locked ? `<span class="tag-lock">${icon("lock-simple")}잠김</span>` : "";
      const btn = `<button class="link-btn" data-n="${num}">새 비밀번호</button>`, wipe = `<button class="link-btn" data-wipe="${num}">지우기</button>`, out = `<button class="del-btn" data-out="${num}" data-rec="${r.last || p ? 1 : 0}" aria-label="${num}번 학생 삭제">${icon("trash")}삭제</button>`;
      if (!p) return `<tr class="none"><td>${num}</td><td colspan="4">아직 안 들어옴 ${lock}</td><td>${btn}</td><td>${r.last ? wipe : ""}</td><td>${out}</td></tr>`;
      const L = PROG.levelOf(cnt(p.xp)), ach = p.ach && typeof p.ach === "object" ? Math.min(Object.keys(p.ach).length, N) : 0;
      return `<tr><td>${num}</td><td>Lv ${cnt(L.lv)} <small>${esc(PROG.titleOf(L.lv).replace(" 탐험가", ""))}</small> ${lock}</td><td>${cnt(p.plays)}</td><td>${ach} / ${N}</td><td>${/^\d{4}-\d{2}-\d{2}$/.test(r.last || "") ? r.last.slice(5).replace("-", ".") : "-"}</td><td>${btn}</td><td>${wipe}</td><td>${out}</td></tr>`;
    };
    const v = $("#clsView");
    v.innerHTML = `<div class="cls-view"><p class="acct-h">${esc(c.label)} 학생 목록 <small>${cur.length}명 · ${esc(fmtNums(cur))}번</small></p>
      <p class="pin-new" id="pinNew" aria-live="polite" hidden></p>
      <div class="tbl-wrap"><table class="roster"><thead><tr><th>번호</th><th>레벨</th><th>판</th><th>도전과제</th><th>마지막</th><th>비밀번호</th><th>기록</th><th>삭제</th></tr></thead><tbody>${rows.map(row).join("")}
        <tr class="r-add-row"><td colspan="8">${cur.length >= 60 ? `<p class="hint">한 학급은 60명까지라 더 추가할 수 없어요.</p>` : `<button class="add-tile" type="button" id="rAddOpen">${icon("user-plus")}학생 추가</button>`}</td></tr></tbody></table></div>
      <form class="r-add" id="rAdd" autocomplete="off" hidden>
        <label class="field"><span class="label">추가할 번호 <small>여러 명은 44~46 이나 5, 44 처럼</small></span>
          <input class="text-in" id="rAddIn" inputmode="text" maxlength="60" value="${top < 99 ? top + 1 : ""}"></label>
        <button class="go" id="rAddGo">추가</button><button class="ghost" type="button" id="rAddNo">취소</button>
        <p class="hint r-gap">${gaps.length ? `비어 있는 번호: <b>${esc(fmtNums(gaps))}</b> · 다음 번호: <b>${top + 1}</b>` : `다음 번호: <b>${top + 1}</b>`}</p>
      </form>
      <p class="feedback" id="rMsg" aria-live="polite"></p>
      <p class="hint"><button class="link-btn" type="button" id="rBulk">여러 번호 한꺼번에 고치기</button> 학년 초에 1~13, 31~43 처럼 번호를 통째로 맞출 때 써요.</p>
      <p class="hint">학생이 나가기를 누르거나 판이 끝날 때 기록이 올라와요. ‘잠김’은 비밀번호를 여러 번 틀려 잠깐 막힌 번호예요(새 비밀번호를 만들면 풀려요).</p>
      <p class="hint">‘지우기’는 그 번호의 기록(경험치·도전과제·올린 판)을 서버에서 모두 지워요. 보호자가 지워 달라고 하거나, 전학 간 번호를 새 학생에게 줄 때 써요.</p>
      <p class="hint">‘삭제’는 전학 간 학생처럼 그 번호를 학급에서 없애요. 기록도 함께 지워지고 그 번호로는 들어올 수 없어요. 잘못 삭제했으면 같은 번호를 다시 추가하면 돼요(기록은 돌아오지 않아요).</p></div>`;
    // 목록을 바꾼 뒤: 학급 줄(학생 수)과 이 목록을 새로 그리고 알림을 보여 줘요
    const redo = async (r, html) => {
      dropPins(c.code, r.removed);
      const got = Object.keys(r.pins || {}).length; if (got) keepPins([{ cls: r.cls, pins: r.pins }]);
      await paintTeacher(); await showRoster(r.cls); paintPins();
      const box = $("#pinNew"); if (box) { box.hidden = false; box.innerHTML = html; }
    };
    v.querySelectorAll("[data-out]").forEach((b) => (b.onclick = async () => {
      const n = +b.dataset.out, rec = b.dataset.rec === "1";
      if (cur.length <= 1) return alert("학생이 한 명뿐이라 삭제할 수 없어요. 학급을 없애려면 학급의 ‘지우기’를 눌러요.");
      const ok = await askDel({ title: `${n}번 학생을 삭제할까요?`, warn: "삭제하면 되돌릴 수 없어요.", yes: "삭제",
        items: [rec ? `${n}번의 기록(경험치·도전과제·올린 판)이 모두 지워져요.` : `${n}번은 아직 들어온 적이 없어요.`, `${n}번 비밀번호로는 더 들어올 수 없어요.`, "같은 번호를 다시 추가하면 새 비밀번호가 나와요(기록은 돌아오지 않아요)."] });
      if (!ok) return;
      try {
        if (ACCOUNT.me && ACCOUNT.me.uid === `${c.code}-${n}`) await ACCOUNT.logout(); // 이 기기에서 그 번호로 들어와 있으면 먼저 내보내요
        const r = await B().setNums(c.code, cur.filter((x) => x !== n));
        await redo(r, `${icon("check")}${esc(c.label)} <b>${n}번</b>을 삭제했어요. 이제 ${r.cls.size}명이에요.`);
      } catch (e) { alert(say(e)); }
    }));
    $("#rAdd").onsubmit = async (e) => {
      e.preventDefault();
      const msg = $("#rMsg"), bad = (t) => { msg.className = "feedback no"; msg.textContent = t; };
      const d = parseNums($("#rAddIn").value), add = d.nums.filter((n) => !cur.includes(n)), dup = d.nums.filter((n) => cur.includes(n));
      if (d.bad.length) return bad(`알아볼 수 없는 것: ${d.bad.slice(0, 5).join(" ")} · 번호는 1번부터 99번까지예요.`);
      if (!d.nums.length) return bad("추가할 번호를 적어 주세요.");
      if (!add.length) return bad(`${fmtNums(dup)}번은 이미 있어요.`);
      if (cur.length + add.length > 60) return bad(`한 학급은 60명까지예요. 지금 ${cur.length}명이라 ${60 - cur.length}명까지 추가할 수 있어요.`);
      try {
        $("#rAddGo").disabled = true;
        const r = await B().setNums(c.code, cur.concat(add));
        await redo(r, `${icon("check")}${esc(c.label)}에 <b>${esc(fmtNums(add))}번</b>을 추가했어요${dup.length ? ` (${esc(fmtNums(dup))}번은 이미 있어서 그대로 뒀어요)` : ""}. 새 비밀번호는 아래 비밀번호 카드에 있어요.`);
      } catch (err) { bad(say(err)); $("#rAddGo").disabled = false; }
    };
    const openAdd = $("#rAddOpen");
    if (openAdd) openAdd.onclick = () => { openAdd.closest("tr").hidden = true; $("#rAdd").hidden = false; const i = $("#rAddIn"); i.focus(); i.select(); };
    $("#rAddNo").onclick = () => { $("#rAdd").hidden = true; $("#rMsg").textContent = ""; if (openAdd) { openAdd.closest("tr").hidden = false; openAdd.focus(); } };
    $("#rBulk").onclick = () => showNums(c).catch((e) => alert(say(e)));
    v.querySelectorAll("[data-n]").forEach((b) => (b.onclick = async () => {
      const n = +b.dataset.n;
      if (!confirm(`${n}번 비밀번호를 새로 만들까요? 예전 비밀번호로는 들어올 수 없게 돼요.`)) return;
      try { const r = await B().resetPin(c.code, n); keepPins([{ cls: c, pins: { [n]: r.pin } }]); paintPins(); await showRoster(c); const box = $("#pinNew"); box.hidden = false; box.innerHTML = `${icon("key")}${esc(c.label)} <b>${n}번</b>의 새 비밀번호는 <b class="pin-num">${esc(r.pin)}</b>이에요. 아래 비밀번호 카드에도 넣어 뒀어요.`; }
      catch (e) { alert(say(e)); }
    }));
    v.querySelectorAll("[data-wipe]").forEach((b) => (b.onclick = async () => {
      const n = +b.dataset.wipe;
      if (!confirm(`${n}번의 기록(경험치·도전과제·올린 판)을 모두 지울까요? 되돌릴 수 없어요.\n비밀번호도 새로 만들어져요.`)) return;
      try {
        // 이 기기에서 그 번호로 들어와 있으면 먼저 내보내요(남은 사본이 다시 올라가지 않게)
        if (ACCOUNT.me && ACCOUNT.me.uid === `${c.code}-${n}`) await ACCOUNT.logout();
        const r = await B().clearStudent(c.code, n); keepPins([{ cls: c, pins: { [n]: r.pin } }]); paintPins(); await showRoster(c);
        const box = $("#pinNew"); box.hidden = false; box.innerHTML = `${icon("check")}${esc(c.label)} <b>${n}번</b>의 기록을 지웠어요. 새 비밀번호는 <b class="pin-num">${esc(r.pin)}</b>이에요. 아래 비밀번호 카드에도 넣어 뒀어요.`;
      } catch (e) { alert(say(e)); }
    }));
    v.scrollIntoView({ block: "start", behavior: "smooth" });
  }

  window.ME = { openMe, openLogin, paintTeacher, note };
})();
