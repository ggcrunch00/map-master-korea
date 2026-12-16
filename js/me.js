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
    const t = document.createElement("div"); t.className = "ach-toast show"; t.setAttribute("role", "status");
    t.innerHTML = `<span class="ach-ic t1">${icon(ic)}</span><span><small>${esc(sub || "")}</small><b>${esc(title)}</b></span>`;
    document.body.appendChild(t); setTimeout(() => t.remove(), 3200);
  }

  // ── 내 기록 창 ──
  function openMe() {
    const box = $("#meBox");
    $("#meBody").innerHTML = PROG.sheet() + (privacyLink() ? `<p class="me-note pv">${privacyLink()}</p>` : "");
    $("#acctBtn").onclick = async () => {
      if (ACCOUNT.me) {
        if (!confirm("나갈까요? 내 기록은 서버에 저장되고, 이 기기에서는 손님으로 바뀌어요.")) return;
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
  });

  // ── 로그인 창 ──
  let view = "student";
  function openLogin(v) {
    if (v) view = v;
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
            <input class="text-in code-in" id="lCode" maxlength="6" autocapitalize="characters" spellcheck="false" value="${esc(ACCOUNT.lastCode || "")}" required></label>
          <div class="acct-row">
            <label class="field"><span class="label">번호</span><input class="text-in" id="lNum" type="number" inputmode="numeric" min="1" max="60" required></label>
            <label class="field"><span class="label">비밀번호 4자리</span><input class="text-in" id="lPin" type="password" inputmode="numeric" maxlength="4" pattern="[0-9]{4}" autocomplete="off" required></label>
          </div>
          <p class="feedback" id="lMsg" aria-live="polite"></p>
          <button class="go" id="lGo">${icon("sign-in")}들어가기</button>
        </form>
        <p class="acct-note">${icon("lock-simple")}이름·전화번호·이메일은 받지 않아요. 학급 코드와 번호, 비밀번호만 써요. 다 쓰고 나면 ‘나가기’를 눌러요.${privacyLink(" ")}</p>
        ${mockNote()}`;
      bindTabs();
      $("#lCode").oninput = (e) => (e.target.value = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""));
      $("#loginForm").onsubmit = async (e) => {
        e.preventDefault();
        const msg = $("#lMsg"); msg.className = "feedback"; msg.textContent = "확인하는 중이에요…"; $("#lGo").disabled = true;
        try {
          const r = await ACCOUNT.login($("#lCode").value.trim(), +$("#lNum").value, $("#lPin").value.trim());
          if (r.empty && ACCOUNT.guestHas()) return askMove();
          done();
        } catch (err) {
          let t = say(err, "들어가지 못했어요. 다시 해 봐요.");
          if (err && err.code === "bad" && err.left != null && err.left <= 2) t += ` 앞으로 ${err.left}번 더 틀리면 잠깐 잠겨요.`;
          msg.className = "feedback no"; msg.textContent = t; $("#lGo").disabled = false; $("#lPin").value = "";
        }
      };
      setTimeout(() => (ACCOUNT.lastCode ? $("#lNum") : $("#lCode")).focus(), 50);
    } else paintTeacher();
  }
  // 처음 들어온 계정이 비었고 이 기기에 손님 기록이 있으면: 옮길지 물음(태블릿을 함께 쓰면 남의 기록일 수 있어 고르게 함)
  function askMove() {
    const g = ACCOUNT.guestBundle(), xp = (g.prog && g.prog.xp) || 0, lv = PROG.levelOf(xp).lv;
    $("#acctBody").innerHTML = `<div class="acct-move">
      <p class="acct-h">이 기기에 손님으로 한 기록이 있어요</p>
      <p>Lv ${lv} · 경험치 ${xp}. <b>내가 한 기록일 때만</b> 내 계정으로 옮겨요. 옮기면 이 기기의 손님 기록은 비워져요.</p>
      <div class="row"><button class="go" id="mvYes">내 계정으로 옮기기</button><button class="ghost" id="mvNo">옮기지 않기</button></div></div>`;
    $("#mvYes").onclick = async () => { await ACCOUNT.moveGuest(); done(); };
    $("#mvNo").onclick = done;
  }
  function done() {
    $("#acctBox").close();
    const me = ACCOUNT.me; if (me) note(`${me.num}번으로 들어왔어요`, me.className, "user-circle");
  }
  function bindTabs() { $("#acctBody").querySelectorAll(".acct-tabs [data-v]").forEach((b) => (b.onclick = () => { view = b.dataset.v; paintLogin(); })); }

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
    setTimeout(() => $(email ? "#tOtp" : "#tMail").focus(), 50);
  }
  // 쉼표로 나눈 학급 이름들(겹친 것은 한 번만, 한 번에 12개까지)
  const namesOf = (s) => [...new Set(String(s || "").split(/[,，、]/).map((x) => x.replace(/[\r\n<>]/g, "").trim().slice(0, 12)).filter(Boolean))].slice(0, 12);
  const clsMeta = (c) => [c.school ? c.school.name : "학교 없음", `학생 ${c.size}명`, c.board ? "순위표 참여" : "순위표 안 함"].join(" · ");
  let picked = undefined; // 학급 만들기에서 고른 학교(이 기기에 기억)

  async function paintTeacher() {
    const body = $("#acctBody");
    body.innerHTML = `${tabs()}<p class="hint">불러오는 중이에요…</p>`; bindTabs();
    let who, list;
    try {
      who = await B().teacher();
      if (B().caps && B().caps.teacherAuth && !who.signedIn) return paintSignIn();
      list = await B().classes();
    } catch (e) { if (e && e.code === "auth") return paintSignIn(); body.innerHTML = `${tabs()}<p class="feedback no">${esc(say(e))}</p>`; bindTabs(); return; }
    if (view !== "teacher") return;
    if (picked === undefined) picked = store.get("tSchool", null);
    body.innerHTML = `${tabs()}
      ${mockNote()}
      ${who.email ? `<div class="t-who">${icon("chalkboard-teacher")}<div><b>${esc(who.email)}</b><small>${who.verified ? "확인된 선생님 · 학급이 학교 순위에 들어가요" : "확인 전 · 학급은 쓸 수 있지만 학교 순위에는 들어가지 않아요"}</small></div><button class="ghost sm" id="tOut">${icon("sign-out")}나가기</button></div>` : ""}
      <form class="acct-form" id="clsForm" autocomplete="off">
        <p class="acct-h">학급 만들기</p>
        <div id="schMount"></div>
        <div class="acct-row">
          <label class="field"><span class="label">학년 <small>비워도 돼요</small></span><input class="text-in" id="cGrade" maxlength="8" placeholder="예: 5, 5~6, 특수"></label>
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
        <div class="row"><button class="ghost sm" data-act="roster">${icon("users")}학급 기록</button><button class="ghost sm" data-act="board">${icon("trophy")}순위표</button><button class="ghost sm" data-act="pins">${icon("key")}비밀번호 새로</button>
          <button class="ghost sm" data-act="add">${icon("user-plus")}번호 더하기</button><button class="ghost sm" data-act="edit">${icon("pencil-simple")}고치기</button><button class="ghost sm" data-act="del" aria-label="${esc(c.label)} 지우기">${icon("trash")}지우기</button></div></li>`).join("")}</ul>` : '<p class="hint">아직 만든 학급이 없어요.</p>'}
      <div id="clsView"></div>
      <p class="acct-note">${icon("info")}번호가 누구인지는 선생님 명렬표에만 적어 두세요. 화면과 서버에는 번호만 남아요. 순위표는 학급·학교 단위만 보여 주고 학생 개인 순위는 없어요.</p>
      ${who.email ? '<p class="acct-note t-leave"><button class="link-btn" id="tDel" type="button">선생님 계정 지우기(탈퇴)</button> 내 전자우편 주소와 만든 학급, 학생 기록이 서버에서 모두 지워져요.</p>' : ""}`;
    bindTabs();
    if ($("#tOut")) $("#tOut").onclick = async () => { try { await B().teacherSignOut(); } catch {} paintTeacher(); };
    if ($("#tDel")) $("#tDel").onclick = async () => {
      if (!confirm(`선생님 계정과 만든 학급 ${list.length}개, 학생 기록을 모두 지울까요?\n되돌릴 수 없어요.`)) return;
      if ((prompt("정말 지우려면 아래 칸에 지우기 라고 적어 주세요.") || "").trim() !== "지우기") return;
      try { await B().teacherDelete(); } catch (e) { return alert(say(e)); }
      paintTeacher();
    };
    SCHOOL.mount($("#schMount"), { value: picked, onChange: (s) => { picked = s; store.set("tSchool", s); } });
    const prev = () => { const ns = namesOf($("#cName").value); $("#cPrev").textContent = ns.length ? "만들 학급: " + ns.map((n) => ACCOUNT.labelOf($("#cGrade").value, n)).join(", ") : ""; };
    $("#cGrade").oninput = prev; $("#cName").oninput = prev;
    $("#clsForm").onsubmit = async (e) => {
      e.preventDefault();
      const msg = $("#cMsg"), go = $("#clsForm .go"), names = namesOf($("#cName").value), size = Math.max(1, Math.min(60, Math.floor(+$("#cSize").value) || 25));
      if (!names.length) return;
      msg.className = "feedback"; msg.textContent = "만드는 중이에요…"; go.disabled = true;
      const made = [];
      try { for (const name of names) made.push(await B().createClass({ school: picked || null, grade: $("#cGrade").value.trim(), name, size, board: $("#cBoard").checked })); }
      catch (err) { if (!made.length) { msg.className = "feedback no"; msg.textContent = say(err); go.disabled = false; return; } alert(say(err) + ` (${made.length}개는 만들었어요.)`); }
      await paintTeacher(); showPins(made, "만든 학급의 비밀번호 카드");
    };
    body.querySelectorAll(".cls [data-act]").forEach((b) => (b.onclick = () => act(b.dataset.act, list.find((c) => c.code === b.closest(".cls").dataset.c))));
  }
  async function act(a, c) {
    if (!c) return;
    try {
      if (a === "roster") return await showRoster(c);
      if (a === "board") { $("#acctBox").close(); return BOARD.open({ code: c.code, label: c.label }); }
      if (a === "pins") {
        if (!confirm(`${c.label} 학생 ${c.size}명의 비밀번호를 모두 새로 만들까요?\n예전 비밀번호로는 들어올 수 없게 돼요.`)) return;
        const r = await B().resetPins(c.code); return showPins([{ cls: c, pins: r.pins }], "새 비밀번호 카드");
      }
      if (a === "add") return showAdd(c);
      if (a === "edit") return showEdit(c);
      if (a === "del" && confirm(`${c.label}(${c.code}) 학급과 학생 기록을 모두 지울까요? 되돌릴 수 없어요.`)) { await B().deleteClass(c.code); paintTeacher(); }
    } catch (e) { alert(say(e)); }
  }
  // 비밀번호 카드: 만들 때·새로 만들 때 한 번만 보여요(서버에는 해시만 남아 다시 볼 수 없음)
  function showPins(sets, title) {
    const v = $("#clsView"); if (!v || !sets.length) return;
    v.innerHTML = `<div class="cls-view">
      <p class="pin-warn">${icon("warning")}<span>비밀번호는 <b>지금 한 번만</b> 보여요. 인쇄하거나 적어 두세요. 다시 보려면 ‘비밀번호 새로’를 눌러 새로 만들어야 해요.</span></p>
      ${sets.map(({ cls, pins }) => `<section class="pin-sheet"><p class="acct-h">${esc(cls.label)} ${esc(title)} <small>잘라서 한 장씩 나눠 줘요</small></p>
        <div class="pin-cards">${Object.keys(pins).map(Number).sort((x, y) => x - y).map((n) => `<div class="pin-card"><small>지도 마스터 코리아 · ${esc(cls.label)}</small><span>학급 코드 <b>${esc(cls.code)}</b></span><span>번호 <b>${n}</b></span><span>비밀번호 <b>${esc(pins[n])}</b></span></div>`).join("")}</div></section>`).join("")}
      <button class="ghost" id="pinPrint" type="button">${icon("printer")}인쇄하기</button></div>`;
    $("#pinPrint").onclick = () => { document.body.classList.add("print-pins"); window.print(); setTimeout(() => document.body.classList.remove("print-pins"), 500); };
    v.scrollIntoView({ block: "start", behavior: "smooth" });
  }
  function showAdd(c) {
    const v = $("#clsView"), room = 60 - c.size;
    if (room < 1) { v.innerHTML = `<div class="cls-view"><p class="hint">${esc(c.label)}은(는) 이미 60명이에요. 더 더할 수 없어요.</p></div>`; return; }
    v.innerHTML = `<form class="cls-view acct-form" id="addForm"><p class="acct-h">${esc(c.label)} 번호 더하기 <small>지금 ${c.size}번까지 있어요</small></p>
      <div class="acct-row"><label class="field"><span class="label">더할 학생 수</span><input class="text-in" id="addN" type="number" inputmode="numeric" min="1" max="${room}" value="1" required></label></div>
      <p class="feedback" id="addMsg" aria-live="polite"></p><button class="go">${icon("user-plus")}더하기</button></form>`;
    $("#addForm").onsubmit = async (e) => {
      e.preventDefault();
      try { const r = await B().addStudents(c.code, Math.max(1, Math.min(room, Math.floor(+$("#addN").value) || 1))); await paintTeacher(); showPins([r], "새 번호의 비밀번호 카드"); }
      catch (err) { $("#addMsg").className = "feedback no"; $("#addMsg").textContent = say(err); }
    };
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
    SCHOOL.mount($("#eSch"), { value: sch, onChange: (s) => (sch = s) });
    $("#editForm").onsubmit = async (e) => {
      e.preventDefault();
      try { await B().updateClass(c.code, { grade: $("#eGrade").value.trim(), name: $("#eName").value.trim(), board: $("#eBoard").checked, school: sch }); paintTeacher(); }
      catch (err) { $("#eMsg").className = "feedback no"; $("#eMsg").textContent = say(err); }
    };
    v.scrollIntoView({ block: "start", behavior: "smooth" });
  }
  async function showRoster(c) {
    const rows = await B().roster(c.code), N = PROG.ACH.length;
    // 학생 기록(prog)은 학생 기기가 올린 값이라 믿지 않아요: 숫자는 숫자로 바꿔서만 쓰고, 글은 그대로 화면에 넣지 않아요
    const cnt = (x) => { const n = Math.floor(+x); return Number.isFinite(n) && n > 0 ? Math.min(n, 1e9) : 0; };
    const row = (r) => {
      const p = r.prog && typeof r.prog === "object" ? r.prog : null, num = cnt(r.num), lock = r.locked ? `<span class="tag-lock">${icon("lock-simple")}잠김</span>` : "";
      const btn = `<button class="link-btn" data-n="${num}">새 비밀번호</button>`, wipe = `<button class="link-btn" data-wipe="${num}">지우기</button>`;
      if (!p) return `<tr class="none"><td>${num}</td><td colspan="4">아직 안 들어옴 ${lock}</td><td>${btn}</td><td>${r.last ? wipe : ""}</td></tr>`;
      const L = PROG.levelOf(cnt(p.xp)), ach = p.ach && typeof p.ach === "object" ? Math.min(Object.keys(p.ach).length, N) : 0;
      return `<tr><td>${num}</td><td>Lv ${cnt(L.lv)} <small>${esc(PROG.titleOf(L.lv).replace(" 탐험가", ""))}</small> ${lock}</td><td>${cnt(p.plays)}</td><td>${ach} / ${N}</td><td>${/^\d{4}-\d{2}-\d{2}$/.test(r.last || "") ? r.last.slice(5).replace("-", ".") : "-"}</td><td>${btn}</td><td>${wipe}</td></tr>`;
    };
    const v = $("#clsView");
    v.innerHTML = `<div class="cls-view"><p class="acct-h">${esc(c.label)} 학급 기록</p>
      <p class="pin-new" id="pinNew" aria-live="polite" hidden></p>
      <div class="tbl-wrap"><table class="roster"><thead><tr><th>번호</th><th>레벨</th><th>판</th><th>도전과제</th><th>마지막</th><th>비밀번호</th><th>기록</th></tr></thead><tbody>${rows.map(row).join("")}</tbody></table></div>
      <p class="hint">학생이 나가기를 누르거나 판이 끝날 때 기록이 올라와요. ‘잠김’은 비밀번호를 여러 번 틀려 잠깐 막힌 번호예요(새 비밀번호를 만들면 풀려요).</p>
      <p class="hint">‘지우기’는 그 번호의 기록(경험치·도전과제·올린 판)을 서버에서 모두 지워요. 보호자가 지워 달라고 하거나, 전학 간 번호를 새 학생에게 줄 때 써요.</p></div>`;
    v.querySelectorAll("[data-n]").forEach((b) => (b.onclick = async () => {
      const n = +b.dataset.n;
      if (!confirm(`${n}번 비밀번호를 새로 만들까요? 예전 비밀번호로는 들어올 수 없게 돼요.`)) return;
      try { const r = await B().resetPin(c.code, n); await showRoster(c); const box = $("#pinNew"); box.hidden = false; box.innerHTML = `${icon("key")}${esc(c.label)} <b>${n}번</b>의 새 비밀번호는 <b class="pin-num">${esc(r.pin)}</b>이에요. 지금만 보여요.`; }
      catch (e) { alert(say(e)); }
    }));
    v.querySelectorAll("[data-wipe]").forEach((b) => (b.onclick = async () => {
      const n = +b.dataset.wipe;
      if (!confirm(`${n}번의 기록(경험치·도전과제·올린 판)을 모두 지울까요? 되돌릴 수 없어요.\n비밀번호도 새로 만들어져요.`)) return;
      try {
        // 이 기기에서 그 번호로 들어와 있으면 먼저 내보내요(남은 사본이 다시 올라가지 않게)
        if (ACCOUNT.me && ACCOUNT.me.uid === `${c.code}-${n}`) await ACCOUNT.logout();
        const r = await B().clearStudent(c.code, n); await showRoster(c);
        const box = $("#pinNew"); box.hidden = false; box.innerHTML = `${icon("check")}${esc(c.label)} <b>${n}번</b>의 기록을 지웠어요. 새 비밀번호는 <b class="pin-num">${esc(r.pin)}</b>이에요. 지금만 보여요.`;
      } catch (e) { alert(say(e)); }
    }));
    v.scrollIntoView({ block: "start", behavior: "smooth" });
  }

  window.ME = { openMe, openLogin, paintTeacher, note };
})();
