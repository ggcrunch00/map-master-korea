// 우리 고장 — 선생님이 만든 문제 꾸러미를 '문제 읽고 찾기' 엔진으로 풀기 + 문제 만들기(편집기)
// 꾸러미 꼴: { id, t: 이름, atlas: "korea"(시군구) | "dong11" 등(그 시도의 읍면동), q: [{ q: 문제, a: [정답 이름(지도 표기)], all?: 모두 찾기, ex?: 해설 }] }
// 나눠 주기: 서버 없이 링크 하나에 꾸러미를 담음 → 주소#local=<압축한 꾸러미>. 받은 꾸러미는 그 기기에 저장
// 본체(index.html)의 store, M, show, openGame 등을 씀. 이 파일은 함수만 정의함
const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
// 예시 꾸러미(고칠 수 없음, '고치기'를 누르면 복사본을 만듦). 사실 확인: 각 기관 누리집 주소(2026-12)
const LOCAL_SAMPLE = {
  id: "sample", t: "예시: 수도권 공공 기관", q: [
    { q: "서울특별시청이 있는 곳은 어디일까요?", a: ["서울 중구"], ex: "서울특별시청은 서울 중구 세종대로에 있어요. 바로 앞에 서울광장이 있어요." },
    { q: "경기도청이 있는 곳은 어디일까요?", a: ["수원시"], ex: "경기도청은 수원시 영통구 광교에 있어요. 2022년에 새 청사로 옮겼어요." },
    { q: "우리나라에서 가장 큰 공항, 인천국제공항이 있는 곳은 어디일까요?", a: ["영종구"], ex: "인천국제공항은 영종도에 있어요. 2026년 7월부터 인천 중구가 나뉘면서 영종구가 되었어요." },
  ],
};
const packsGet = () => store.get("packs", {});
const packAll = () => [LOCAL_SAMPLE, ...Object.values(packsGet()).sort((a, b) => (b.at || 0) - (a.at || 0))];
const curPack = () => packAll().find((p) => p.id === store.get("pack", "sample")) || LOCAL_SAMPLE;
const shortQ = (t) => (t.length > 18 ? t.slice(0, 17) + "…" : t);
function localBank() {
  const p = curPack();
  return p.q.filter((x) => x.a.length && x.a.every((a) => unitByLabel(a))).map((x, i) => ({
    id: `${p.id}-${i}`, cat: "우리 고장", lv: "unit", q: x.q, k: shortQ(x.q), a: x.a, all: !!x.all,
    ex: x.ex || `정답은 ${josa(x.a.join(", "), "이에요", "예요")}.`,
  }));
}
const localScope = () => curPack().id + ".";
// 꾸러미가 쓰는 지도: 우리나라(시군구) 또는 시도 하나의 읍면동
const themeAtlas = () => (G.theme === "local" ? curPack().atlas || "korea" : G.theme === "world" ? "world" : "korea");
const packAtlasName = (p) => { const a = p.atlas || "korea"; if (a === "korea") return "시군구"; const d = (typeof DONG_SIDO !== "undefined" ? DONG_SIDO : []).find(([c]) => "dong" + c === a); return (d ? d[1] : "") + " 읍면동"; };

// ── 링크에 담기(압축 + base64url) ──
const b64u = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64u = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
async function streamBytes(bytes, T) { return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(T)).arrayBuffer()); }
async function packEncode(p) {
  const raw = new TextEncoder().encode(JSON.stringify({ t: p.t, ...(p.atlas && p.atlas !== "korea" ? { m: p.atlas } : {}), q: p.q.map((x) => ({ q: x.q, a: x.a, ...(x.all ? { all: 1 } : {}), ...(x.ex ? { ex: x.ex } : {}) })) }));
  try { return "z" + b64u(await streamBytes(raw, new CompressionStream("deflate-raw"))); } catch { return "j" + b64u(raw); }
}
async function packDecode(code) {
  const bytes = unb64u(code.slice(1));
  const raw = code[0] === "z" ? await streamBytes(bytes, new DecompressionStream("deflate-raw")) : bytes;
  const o = JSON.parse(new TextDecoder().decode(raw));
  if (!o || typeof o.t !== "string" || !Array.isArray(o.q)) throw new Error("bad");
  // 받은 글은 길이를 자르고 꼴을 확인(링크는 누구나 만들 수 있으니)
  const q = o.q.slice(0, 60).map((x) => ({ q: String(x.q || "").slice(0, 140), a: (Array.isArray(x.a) ? x.a : []).map(String).slice(0, 12), all: !!x.all, ex: String(x.ex || "").slice(0, 240) })).filter((x) => x.q && x.a.length);
  const atlas = /^dong\d\d$/.test(o.m || "") ? o.m : "korea";
  return { t: o.t.slice(0, 30) || "받은 문제", atlas, q };
}
const linkOf = (code) => location.href.split("#")[0] + "#local=" + code;
// 링크로 열었을 때: 꾸러미를 저장하고 우리 고장 설정을 엶
async function openLocalLink(code) {
  let msg = "";
  try {
    const p = await packDecode(code);
    const id = "l" + [...code].reduce((h, c) => ((h * 31 + c.charCodeAt(0)) >>> 0), 7).toString(36);
    const all = packsGet(); all[id] = { ...(all[id] || {}), ...p, id, at: Date.now(), got: true }; store.set("packs", all); store.set("pack", id);
    msg = `'${p.t}' 문제 꾸러미를 받았어요.`;
  } catch { msg = "링크에서 문제를 읽지 못했어요. 선생님께 링크를 다시 받아 주세요."; }
  await openGame("quiz", { theme: "local" });
  const m = $("#pkMsg"); if (m) { m.textContent = msg; m.className = "feedback " + (msg.startsWith("링크") ? "no" : "ok"); }
}
async function showLink(p) {
  const box = $("#pkLinkBox"); if (!box) return;
  const url = linkOf(await packEncode(p));
  box.hidden = false; $("#pkLinkIn").value = url;
  try { await navigator.clipboard.writeText(url); $("#pkMsg").textContent = "링크를 복사했어요. 학생에게 나눠 주세요."; $("#pkMsg").className = "feedback ok"; }
  catch { $("#pkMsg").textContent = "아래 링크를 길게 눌러(또는 Ctrl+C) 복사해 주세요."; $("#pkMsg").className = "feedback"; }
}
function localMenu(box) {
  const cur = curPack();
  box.innerHTML = `
    <div><p class="label">문제 꾸러미</p><div class="packs" id="packs">${packAll().map((p) =>
      `<button class="pack" data-id="${esc(p.id)}" aria-pressed="${p.id === cur.id}"><b>${esc(p.t)}</b><span>${p.q.length}문제 · ${packAtlasName(p)}${p.id === "sample" ? " · 예시" : p.got ? " · 링크로 받음" : " · 내가 만듦"}</span></button>`).join("")}</div></div>
    <div class="pack-tools">
      <button class="ghost" id="pkNew">새로 만들기</button><button class="ghost" id="pkEdit">${cur.id === "sample" ? "복사해서 고치기" : "고치기"}</button>
      <button class="ghost" id="pkLink">링크 만들기</button><button class="ghost" id="pkDel" ${cur.id === "sample" ? "disabled" : ""}>지우기</button>
    </div>
    <p class="feedback" id="pkMsg" aria-live="polite" style="min-height:0"></p>
    <div class="link-box" id="pkLinkBox" hidden><p class="label">학생에게 나눠 줄 링크</p><input class="text-in" id="pkLinkIn" readonly></div>`;
  $("#packs").onclick = async (e) => { const b = e.target.closest(".pack"); if (!b) return; store.set("pack", b.dataset.id); G.atlas = themeAtlas(); await useAtlas(G.atlas); paintMenu(); };
  $("#pkNew").onclick = () => EDIT.open({ id: "p" + Date.now().toString(36), t: "", atlas: store.get("editAtlas", "korea"), q: [] });
  $("#pkEdit").onclick = () => EDIT.open(cur.id === "sample" ? { ...JSON.parse(JSON.stringify(cur)), id: "p" + Date.now().toString(36), t: cur.t.replace("예시: ", "") + " (내 것)" } : JSON.parse(JSON.stringify(cur)));
  $("#pkLink").onclick = () => showLink(cur);
  $("#pkDel").onclick = async () => {
    if (!(await ASK.yes({ title: `'${cur.t}' 꾸러미를 이 기기에서 지울까요?`, yes: "지우기", danger: true }))) return;
    const all = packsGet(); delete all[cur.id]; store.set("packs", all); store.set("pack", "sample"); G.atlas = "korea"; useAtlas("korea").then(paintMenu);
  };
  $("#pkLinkIn").onfocus = (e) => e.target.select();
}

// ── 문제 만들기(편집기) ──
var EDIT = {
  on: false, pack: null, form: null, idx: -1, dirty: false,
  async open(pack) {
    this.pack = pack; pack.atlas = pack.atlas || "korea";
    await useAtlas(pack.atlas);
    this.on = true; this.dirty = false; show("edit"); this.on = true;
    $("#eAtlas").innerHTML = `<option value="korea">우리나라 (시군구)</option>` + DONG_SIDO.map(([c, n]) => `<option value="dong${c}">${n} (읍면동)</option>`).join("");
    $("#eAtlas").value = pack.atlas;
    clearMap(); svg.classList.add("play"); svg.classList.remove("lv1"); home = { x: 0, y: 0, width: M.w, height: M.h }; fitHome();
    $("#eTitle").value = pack.t; this.reset(); this.list();
    setTimeout(() => (pack.t ? $("#eQ") : $("#eTitle")).focus(), 50);
  },
  close() { this.on = false; svg.classList.remove("play"); M.units.forEach((u) => u.el.classList.remove("pick")); gTags.innerHTML = ""; },
  reset() { this.form = { q: "", a: [], all: false, ex: "" }; this.idx = -1; this.fill(); },
  fill() {
    const f = this.form; $("#eQ").value = f.q; $("#eEx").value = f.ex; $("#eAll").checked = f.all;
    $("#eFormL").textContent = this.idx < 0 ? `새 문제 (${this.pack.q.length + 1}번)` : `${this.idx + 1}번 문제 고치기`;
    $("#eSaveQ").textContent = this.idx < 0 ? "문제 넣기" : "고친 것 저장";
    this.picks();
  },
  picks() {
    M.units.forEach((u) => u.el.classList.remove("pick")); gTags.innerHTML = "";
    this.form.a.forEach((a) => { const u = unitByLabel(a); if (u) { u.el.classList.add("pick"); tag(a, u.x, u.y, ""); } });
    $("#eAns").innerHTML = this.form.a.length ? this.form.a.map((a, i) => `<button class="chip ans" data-i="${i}" aria-label="${esc(a)} 빼기">${esc(a)}</button>`).join("") : '<span class="hint">아직 고른 곳이 없어요.</span>';
    $("#eAll").closest(".check").hidden = this.form.a.length < 2;
  },
  click(u) {
    const l = dupLabel(u), a = this.form.a, i = a.indexOf(l);
    if (i >= 0) a.splice(i, 1); else if (a.length < 12) a.push(l);
    this.dirty = true; this.picks();
  },
  list() {
    const q = this.pack.q; $("#eCount").textContent = q.length ? `(${q.length})` : "";
    $("#eList").innerHTML = q.map((x, i) => `<li><p>${esc(x.q)}<small>정답: ${esc(x.a.join(", "))}${x.all && x.a.length > 1 ? " (모두)" : ""}</small></p><div><button data-e="${i}">고치기</button><button data-d="${i}">지우기</button></div></li>`).join("");
  },
  msg(t, kind) { $("#eMsg").textContent = t; $("#eMsg").className = "feedback " + (kind || ""); },
  saveQ() {
    const f = this.form; f.q = $("#eQ").value.trim(); f.ex = $("#eEx").value.trim(); f.all = $("#eAll").checked && f.a.length > 1;
    if (!f.q) return this.msg("문제를 써 주세요.", "no"), $("#eQ").focus();
    if (!f.a.length) return this.msg("정답 지역을 지도에서 한 곳 이상 눌러 주세요.", "no");
    if (this.idx < 0) this.pack.q.push({ ...f }); else this.pack.q[this.idx] = { ...f };
    this.msg(`${this.idx < 0 ? this.pack.q.length : this.idx + 1}번 문제를 넣었어요.`, "ok");
    this.dirty = true; this.reset(); this.list(); $("#eQ").focus();
  },
  // 지도 바꾸기: 정답 이름이 지도마다 달라서 이미 넣은 문제가 있으면 확인
  async setAtlas(a) {
    if (a === this.pack.atlas) return;
    if (this.pack.q.length && !(await ASK.yes({ title: "지도를 바꿀까요?", body: "지금까지 넣은 문제의 정답이 맞지 않을 수 있어요.", yes: "바꾸기" }))) { $("#eAtlas").value = this.pack.atlas; return; }
    this.pack.atlas = a; store.set("editAtlas", a); await useAtlas(a); svg.classList.add("play");
    home = { x: 0, y: 0, width: M.w, height: M.h }; fitHome(); this.form.a = []; this.dirty = true; this.picks();
  },
  done() {
    const t = $("#eTitle").value.trim();
    if ($("#eQ").value.trim() || this.form.a.length) return this.msg("쓰던 문제가 있어요. '문제 넣기'를 누르거나 '새로 쓰기'로 비워 주세요.", "no");
    if (!t) return this.msg("꾸러미 이름을 써 주세요.", "no"), $("#eTitle").focus();
    if (!this.pack.q.length) return this.msg("문제를 한 개 이상 넣어 주세요.", "no");
    const p = { ...this.pack, t, at: Date.now() }; delete p.got;
    const all = packsGet(); all[p.id] = p; store.set("packs", all); store.set("pack", p.id);
    this.dirty = false; openGame("quiz", { theme: "local" }).then(() => showLink(p));
  },
};
window.EDIT = EDIT;
// 편집기 단추들(본체 마크업이 이 파일보다 뒤에 있어서, 문서를 다 읽은 뒤 연결)
document.addEventListener("DOMContentLoaded", () => {
  $("#eSaveQ").onclick = () => EDIT.saveQ();
  $("#eNewQ").onclick = () => { EDIT.reset(); EDIT.msg(""); };
  $("#eDone").onclick = () => EDIT.done();
  $("#eBack").onclick = async () => { if (EDIT.dirty && !(await ASK.yes({ title: "나갈까요?", body: "저장하지 않은 것은 사라져요.", yes: "나가기" }))) return; openGame("quiz", { theme: "local" }); };
  $("#eAtlas").onchange = (e) => EDIT.setAtlas(e.target.value);
  $("#eAns").onclick = (e) => { const b = e.target.closest("button"); if (b) { EDIT.form.a.splice(+b.dataset.i, 1); EDIT.picks(); } };
  $("#eList").onclick = async (e) => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.e != null) { EDIT.idx = +b.dataset.e; EDIT.form = JSON.parse(JSON.stringify(EDIT.pack.q[EDIT.idx])); EDIT.form.ex = EDIT.form.ex || ""; EDIT.fill(); $("#eQ").focus(); }
    else if (await ASK.yes({ title: "이 문제를 지울까요?", yes: "지우기", danger: true })) { EDIT.pack.q.splice(+b.dataset.d, 1); EDIT.dirty = true; if (EDIT.idx === +b.dataset.d) EDIT.reset(); EDIT.list(); }
  };
  ["eQ", "eEx", "eTitle"].forEach((id) => $("#" + id).addEventListener("input", () => (EDIT.dirty = true)));
});
