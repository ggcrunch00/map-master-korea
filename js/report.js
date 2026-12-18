// ───────── 제보하기 ─────────
// 오른쪽 위 확성기 단추(#reportBtn) → 제보 창(#reportBox). 문제 내용이 틀림·정답 자리가 틀림·게임이 이상함을 화면에서 바로 보내요.
// 어떤 게임·어떤 문제·어떤 화면인지는 창을 여는 순간 저절로 모아 함께 보내요(snap). 누가 보냈는지(계정·학급)는 싣지 않아요.
// 받는 곳은 백엔드의 report(server/CONTRACT.md '제보'): 시험용은 이 기기(mock.reports), 실제 서버는 mmk.reports 표.
// 관리자는 server/sql/90_analysis.sql 의 '제보 모아 보기'로 읽어요.
// 지키는 것
//   · 창에 '함께 보낼 것'을 아이가 읽을 수 있게 보여 줘요. 다만 정답(q.label)은 보여 주지 않아요(풀고 있는 문제의 답이 드러나면 안 되니까).
//   · 결과 화면에서는 이번 판 문제 가운데 하나를 고를 수 있어요(이때는 이미 답을 본 뒤라 정답도 함께 보내요).
//   · 아이가 쓰는 글에는 이름·전화번호를 쓰지 말라고 알려요. 전화번호·전자우편처럼 보이는 것은 백엔드가 (가림)으로 바꿔 둬요.
(() => {
  "use strict";
  const $ = (q, r = document) => r.querySelector(q);
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const KINDS = [
    ["fact", "문제 내용이 틀렸어요"],
    ["answer", "정답 자리가 틀렸어요"],
    ["bug", "게임이 이상해요"],
    ["etc", "그 밖의 것"],
  ];
  const SCREEN = { home: "첫 화면", setup: "게임 고르는 화면", play: "문제 푸는 화면", fill: "빈 지도 채우기", result: "결과 화면", edit: "문제 만들기" };
  const txt = (sel) => { const e = $(sel); return e ? e.textContent.replace(/\s+/g, " ").trim() : ""; };
  const g = (f, d) => { try { const v = f(); return v == null ? d : v; } catch { return d; } }; // 본체(js/app.js)의 값이 아직 없을 수 있어요

  let ctx = null, round = [], pick = -1, kind = null, busy = false;

  // 지금 화면의 상황을 모아요(창을 여는 순간). 서버는 [a-z]{1,12} 이름의 글·숫자·참거짓만 30개까지 받아요
  function snap() {
    const scr = document.body.dataset.screen || "home", c = { scr };
    c.be = g(() => ACCOUNT.backend.id, "");
    c.vw = innerWidth; c.vh = innerHeight;
    c.zoom = String(getComputedStyle(document.documentElement).getPropertyValue("--ui-zoom") || "1").trim();
    c.contrast = document.documentElement.dataset.contrast || "";
    c.ua = navigator.userAgent.slice(0, 300);
    c.hash = location.hash.slice(0, 200);
    c.data = txt("#brandSub");
    const G0 = g(() => G, null);
    if (G0 && G0.game && scr !== "home") {
      c.game = G0.game; c.mode = String(G0.mode || "");
      c.atlas = g(() => M.id, String(G0.atlas || ""));
      c.lv = +G0.lv || 0; c.cat = String(G0.cat || ""); c.theme = String(G0.theme || "");
      c.timed = !!G0.timed; c.team = !!G0.team;
      c.gtitle = txt("#setTitle");
    }
    round = [];
    if (scr === "play") {
      const q = g(() => Q[qi], null);
      if (q) {
        c.qn = `${g(() => qi, 0) + 1}/${g(() => Q.length, 0)}`;
        c.key = String(q.key || ""); c.title = String(q.title || ""); c.sub = String(q.sub || "");
        c.label = String(q.label || ""); // 정답: 창에는 보이지 않아요
        c.shown = txt("#pName"); c.ask = txt("#pAsk"); c.fb = txt("#feedback");
      }
    } else if (scr === "fill") {
      c.title = txt("#fScope"); c.qn = txt("#fCount"); c.fb = txt("#fFeedback");
    } else if (scr === "result") {
      round = g(() => log.map((x) => x.q).filter(Boolean), []).slice(0, 60);
      c.score = txt("#rScore");
    }
    return c;
  }
  // 창에 보일 '함께 보낼 것'(정답은 빼고)
  function about() {
    const where = SCREEN[ctx.scr] || "화면";
    const game = ctx.gtitle ? `${esc(ctx.gtitle)} · ` : "";
    if (ctx.scr === "play" && ctx.title) return `<b>${game}${esc(ctx.qn)}번 문제</b><span>${esc(ctx.shown || ctx.title)}</span>`;
    if (ctx.scr === "fill") return `<b>${game}${esc(where)}</b><span>${esc(ctx.title)} ${esc(ctx.qn)}</span>`;
    return `<b>${game}${esc(where)}</b>`;
  }
  function paint() {
    const mock = ctx.be === "mock";
    const roundPick = round.length
      ? `<label class="field rp-pick"><span class="label">어느 문제인가요?</span><select id="reportPick" class="text-in">
          <option value="-1">고르지 않을래요</option>${round.map((q, i) => `<option value="${i}"${i === pick ? " selected" : ""}>${i + 1}. ${esc(q.title || q.label || "")}</option>`).join("")}</select></label>`
      : "";
    $("#reportBody").innerHTML = `
      <p class="rp-lead">문제가 틀렸거나 게임이 이상하면 알려 주세요. 고치는 데 큰 도움이 돼요.</p>
      <div class="rp-ctx">${icon("paper-plane-tilt")}<div><small>함께 보내는 것</small>${about()}</div></div>
      ${roundPick}
      <div><p class="label" id="reportKindL">무엇이 이상한가요?</p>
        <div class="chips rp-kinds" role="group" aria-labelledby="reportKindL">${KINDS.map(([k, t]) => `<button type="button" class="chip" data-k="${k}" aria-pressed="${k === kind}">${t}</button>`).join("")}</div></div>
      <label class="field"><span class="label">더 알려 줄 것 <small>(안 써도 돼요)</small></span>
        <textarea id="reportText" class="text-in" rows="3" maxlength="300" placeholder="예: 정답이 ○○인데 △△(이)라고 나와요."></textarea></label>
      <p class="hint rp-warn">${icon("shield-check")}이름·전화번호 같은 내 정보는 쓰지 마세요. 누가 보냈는지는 함께 가지 않아요.</p>
      ${mock ? `<p class="acct-note mock">${icon("info")}지금은 <b>시험용</b>이라 제보가 이 기기 안에만 모여요.</p>` : ""}
      <p class="feedback rp-msg" id="reportMsg" aria-live="polite"></p>
      <button type="button" class="go" id="reportSend">보내기</button>`;
    $("#reportBody .rp-kinds").onclick = (e) => {
      const b = e.target.closest("button[data-k]"); if (!b) return;
      kind = b.dataset.k; $("#reportBody").querySelectorAll(".rp-kinds button").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
      $("#reportMsg").textContent = "";
    };
    const sel = $("#reportPick"); if (sel) sel.onchange = () => (pick = +sel.value);
    $("#reportSend").onclick = send;
  }
  async function send() {
    if (busy) return;
    const msg = $("#reportMsg");
    if (!kind) { msg.textContent = "무엇이 이상한지 하나 골라 주세요."; msg.className = "feedback rp-msg no"; $("#reportBody .rp-kinds button").focus(); return; }
    const c = { ...ctx };
    if (round.length && pick >= 0 && round[pick]) { const q = round[pick]; Object.assign(c, { qn: `${pick + 1}/${round.length}`, key: String(q.key || ""), title: String(q.title || ""), sub: String(q.sub || ""), label: String(q.label || "") }); }
    busy = true; const btn = $("#reportSend"); btn.disabled = true; msg.className = "feedback rp-msg"; msg.textContent = "보내는 중이에요…";
    try {
      await ACCOUNT.backend.report({ kind, msg: $("#reportText").value, ctx: c });
      $("#reportBody").innerHTML = `<div class="rp-done">${icon("check-circle")}<h3>고마워요! 잘 보냈어요.</h3><p>살펴보고 고칠게요.</p></div>
        <button type="button" class="go" data-close>닫기</button>`;
      $("#reportBody [data-close]").focus();
    } catch (e) {
      msg.className = "feedback rp-msg no";
      msg.textContent = e && e.code === "net" ? "서버에 닿지 못했어요. 인터넷을 살펴보고 다시 해 봐요." : (e && e.message) || "잘 안 됐어요. 다시 해 봐요.";
      btn.disabled = false;
    } finally { busy = false; }
  }
  function open() {
    ctx = snap(); pick = -1; kind = null; busy = false;
    paint();
    const box = $("#reportBox"); if (!box.open) box.showModal();
    $("#reportBody").scrollTop = 0;
  }
  $("#reportBtn").onclick = open;
  window.REPORT = { open, snap: () => snap() };
})();
