// ───────── 내 기록 창 · 로그인 창 · 선생님 학급 창 ─────────
// 계정·저장은 js/account.js(ACCOUNT), 경험치·도전과제는 js/progress.js(PROG).
// 본체(index.html)의 #meBox·#acctBox(<dialog>)를 채워요.
(() => {
  "use strict";
  const $ = (q, r = document) => r.querySelector(q);
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const B = () => ACCOUNT.backend;
  const isMock = () => B().id === "mock";
  const mockNote = () => (isMock() ? `<p class="acct-note mock">${icon("info")}지금은 <b>시험용</b>이에요. 학급과 기록이 이 기기(브라우저) 안에만 저장돼요. 배포할 때 학교용 서버에 연결해요.</p>` : "");

  // ── 내 기록 창 ──
  function openMe() {
    const box = $("#meBox");
    $("#meBody").innerHTML = PROG.sheet();
    $("#acctBtn").onclick = async () => {
      if (ACCOUNT.me) {
        if (!confirm("나갈까요? 내 기록은 서버에 저장되고, 이 기기에서는 손님으로 바뀌어요.")) return;
        await ACCOUNT.logout(); openMe();
      } else { box.close(); openLogin(); }
    };
    if (!box.open) box.showModal();
    $("#meBody").scrollTop = 0;
  }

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
            <input class="text-in code-in" id="lCode" maxlength="6" autocapitalize="characters" spellcheck="false" required></label>
          <div class="acct-row">
            <label class="field"><span class="label">번호</span><input class="text-in" id="lNum" type="number" inputmode="numeric" min="1" max="40" required></label>
            <label class="field"><span class="label">비밀번호 4자리</span><input class="text-in" id="lPin" type="password" inputmode="numeric" maxlength="4" pattern="[0-9]{4}" required></label>
          </div>
          <p class="feedback" id="lMsg" aria-live="polite"></p>
          <button class="go" id="lGo">${icon("sign-in")}들어가기</button>
        </form>
        <p class="acct-note">${icon("lock-simple")}이름·전화번호·이메일은 받지 않아요. 학급 코드와 번호, 비밀번호만 써요.</p>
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
        } catch (err) { msg.className = "feedback no"; msg.textContent = err.message || "들어가지 못했어요. 다시 해 봐요."; $("#lGo").disabled = false; }
      };
      setTimeout(() => $("#lCode").focus(), 50);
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
    const me = ACCOUNT.me; if (!me) return;
    const t = document.createElement("div"); t.className = "ach-toast show"; t.setAttribute("role", "status");
    t.innerHTML = `<span class="ach-ic t1">${icon("user-circle")}</span><span><small>${esc(me.className)}</small><b>${esc(me.num)}번으로 들어왔어요</b></span>`;
    document.body.appendChild(t); setTimeout(() => t.remove(), 2600);
  }
  function bindTabs() { $("#acctBody").querySelectorAll(".acct-tabs [data-v]").forEach((b) => (b.onclick = () => { view = b.dataset.v; paintLogin(); })); }

  // ── 선생님: 학급 만들기·비밀번호 카드·학급 기록 ──
  async function paintTeacher(open) {
    const body = $("#acctBody");
    const list = await B().classes();
    body.innerHTML = `${tabs()}
      ${mockNote()}
      <form class="acct-form" id="clsForm">
        <p class="acct-h">학급 만들기</p>
        <div class="acct-row">
          <label class="field grow"><span class="label">학급 이름 (예: 5학년 3반)</span><input class="text-in" id="cName" maxlength="20" required></label>
          <label class="field"><span class="label">학생 수</span><input class="text-in" id="cSize" type="number" inputmode="numeric" min="1" max="40" value="25" required></label>
        </div>
        <button class="go">${icon("plus")}만들기</button>
      </form>
      <p class="acct-h">내 학급 <small>${list.length}개</small></p>
      ${list.length ? `<ul class="cls-list">${list.map((c) => `<li class="cls" data-c="${c.code}"><div><b>${esc(c.name)}</b><small>학생 ${c.size}명</small></div><span class="cls-code">${c.code}</span>
        <div class="row"><button class="ghost sm" data-act="pins">${icon("key")}비밀번호 카드</button><button class="ghost sm" data-act="roster">${icon("users")}학급 기록</button><button class="ghost sm" data-act="del" aria-label="${esc(c.name)} 지우기">${icon("x")}</button></div></li>`).join("")}</ul>` : '<p class="hint">아직 만든 학급이 없어요.</p>'}
      <div id="clsView"></div>
      <p class="acct-note">${icon("info")}번호가 누구인지는 선생님 명렬표에만 적어 두세요. 화면과 서버에는 번호만 남아요. 순위표는 두지 않았어요.</p>`;
    bindTabs();
    $("#clsForm").onsubmit = async (e) => {
      e.preventDefault();
      const size = Math.max(1, Math.min(40, +$("#cSize").value || 25));
      const c = await B().createClass($("#cName").value.trim() || "우리 반", size);
      await paintTeacher(); showPins(c.code);
    };
    body.querySelectorAll(".cls [data-act]").forEach((b) => (b.onclick = async () => {
      const code = b.closest(".cls").dataset.c, act = b.dataset.act;
      if (act === "pins") showPins(code);
      if (act === "roster") showRoster(code);
      if (act === "del" && confirm(`${code} 학급과 학생 기록을 모두 지울까요? 되돌릴 수 없어요.`)) { await B().deleteClass(code); paintTeacher(); }
    }));
    if (open) open();
  }
  async function showPins(code) {
    const c = (await B().classes()).find((x) => x.code === code); if (!c) return;
    const v = $("#clsView");
    v.innerHTML = `<div class="cls-view"><p class="acct-h">${esc(c.name)} 비밀번호 카드 <small>잘라서 한 장씩 나눠 줘요</small></p>
      <div class="pin-cards">${Array.from({ length: c.size }, (_, i) => i + 1).map((n) => `<div class="pin-card"><small>지도 마스터 코리아</small><span>학급 코드 <b>${c.code}</b></span><span>번호 <b>${n}</b></span><span>비밀번호 <b>${c.pins[n]}</b></span>
        <button class="link-btn" data-n="${n}">새 비밀번호</button></div>`).join("")}</div>
      <button class="ghost" id="pinPrint">${icon("printer")}인쇄하기</button></div>`;
    v.querySelectorAll(".pin-card [data-n]").forEach((b) => (b.onclick = async () => { if (!confirm(`${b.dataset.n}번 비밀번호를 새로 만들까요? 예전 비밀번호로는 들어올 수 없게 돼요.`)) return; await B().resetPin(code, +b.dataset.n); showPins(code); }));
    $("#pinPrint").onclick = () => { document.body.classList.add("print-pins"); window.print(); setTimeout(() => document.body.classList.remove("print-pins"), 500); };
    v.scrollIntoView({ block: "start", behavior: "smooth" });
  }
  async function showRoster(code) {
    const c = (await B().classes()).find((x) => x.code === code), rows = await B().roster(code);
    const N = PROG.ACH.length;
    const row = (r) => {
      const p = (r.bundle && r.bundle.prog) || null;
      if (!p) return `<tr class="none"><td>${r.num}</td><td colspan="5">아직 안 들어옴</td></tr>`;
      const L = PROG.levelOf(p.xp || 0), last = Object.keys(p.days || {}).filter((k) => /^\d/.test(k)).sort().pop() || "-";
      const stars = Object.values((r.bundle && r.bundle.rec) || {}).reduce((a, x) => a + (x.stars || 0), 0);
      return `<tr><td>${r.num}</td><td>Lv ${L.lv}</td><td>${p.plays || 0}</td><td>${stars}</td><td>${Object.keys(p.ach || {}).length} / ${N}</td><td>${last.slice(5).replace("-", ".")}</td></tr>`;
    };
    $("#clsView").innerHTML = `<div class="cls-view"><p class="acct-h">${esc(c.name)} 학급 기록</p>
      <div class="tbl-wrap"><table class="roster"><thead><tr><th>번호</th><th>레벨</th><th>판</th><th>별</th><th>도전과제</th><th>마지막</th></tr></thead><tbody>${rows.map(row).join("")}</tbody></table></div>
      <p class="hint">학생이 나가기를 누르거나 판이 끝날 때 기록이 올라와요.</p></div>`;
    $("#clsView").scrollIntoView({ block: "start", behavior: "smooth" });
  }

  window.ME = { openMe, openLogin, paintTeacher };
})();
