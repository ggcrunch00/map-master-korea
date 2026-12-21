// 화면 안에서 묻는 창(브라우저 기본 confirm·alert·prompt 대신). 12-19
// 까닭: 미리보기처럼 다른 페이지 안에 들어가 도는 곳에서는 기본 확인창이 막혀서, 누른 단추가 아무 일도 안 했어요.
// 쓰는 법(모두 Promise):
//   await ASK.yes("물음\n덧붙이는 말")                       → true/false
//   await ASK.yes({ title, warn, items: [..], yes: "삭제", danger: true })
//   await ASK.tell("알릴 말")                                → 확인을 누를 때까지 기다림
//   await ASK.text("물음", { value, copy: true })           → 적은 글(취소면 null). copy 면 읽기 전용, 복사용
// 처음 초점은 '취소'(위험한 일일 때)나 입력 칸이라 Enter 한 번으로 지워지지 않아요.
window.ASK = (() => {
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const ic = (n) => `<svg class="ic" aria-hidden="true"><use href="#i-${n}"/></svg>`;
  let seq = 0;
  function open({ title, body, warn, items, yes, no, danger, input }) {
    return new Promise((done) => {
      const d = document.createElement("dialog"), id = "askT" + ++seq;
      d.className = "sheet-box ask-box"; d.setAttribute("aria-labelledby", id);
      const lines = String(body || "").split("\n").filter(Boolean);
      d.innerHTML = `<form class="ask-in" method="dialog"><p class="ask-t" id="${id}">${esc(title)}</p>
        ${warn ? `<p class="ask-warn">${esc(warn)}</p>` : ""}${lines.map((t) => `<p class="ask-p">${esc(t)}</p>`).join("")}
        ${items && items.length ? `<ul class="ask-list">${items.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>` : ""}
        ${input ? (input.copy ? `<textarea class="text-in ask-input" id="askIn" rows="4" readonly>${esc(input.value || "")}</textarea>` : `<input class="text-in ask-input" id="askIn" autocomplete="off" value="${esc(input.value || "")}">`) : ""}
        <div class="ask-acts">${no === false ? "" : `<button class="ghost" type="button" id="askNo">${esc(no || "취소")}</button>`}<button class="${danger ? "ghost danger" : "go"}" type="submit" id="askYes">${danger ? ic("trash") : ""}${esc(yes || "확인")}</button></div></form>`;
      let val = null;
      d.addEventListener("close", () => { d.remove(); done(val); }, { once: true });
      d.querySelector("form").onsubmit = (e) => { e.preventDefault(); const i = d.querySelector("#askIn"); val = i && !input.copy ? i.value : true; d.close(); };
      const n = d.querySelector("#askNo"); if (n) n.onclick = () => d.close();
      document.body.appendChild(d); d.showModal();
      const i = d.querySelector("#askIn");
      if (i) { i.focus(); i.select(); } else (n && danger ? n : d.querySelector("#askYes")).focus();
    });
  }
  const split = (t) => { const [h, ...r] = String(t).split("\n"); return { title: h, body: r.join("\n") }; };
  return {
    async yes(q) { return (await open(typeof q === "string" ? { ...split(q), yes: "네" } : q)) === true; },
    async tell(t) { await open({ ...split(t), no: false }); },
    async text(q, o = {}) {
      const r = await open({ ...split(q), input: o, yes: o.copy ? "닫기" : o.yes || "확인", no: o.copy ? false : undefined, danger: o.danger });
      return typeof r === "string" ? r : null;
    },
  };
})();
