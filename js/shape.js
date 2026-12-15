// 모양 보고 맞히기 — 답하는 방법 세 가지
//   map(지도에서 찾기): 본체의 지도 누르기 그대로
//   pick(보기에서 고르기): 이름 보기 4개 중 고르기. 하나는 정답과 맞닿은 이웃(헷갈리게), 나머지는 무작위
//   type(이름 쓰기): 이름을 써서 맞히기. 빈 지도 채우기와 같은 이름 알아듣기(영어·다른 이름·작은 오타) 사용
// 틀리면 고른 곳을 지도에 빨갛게 잠깐 보여 줌(모양과 이름을 함께 익히게). 본체의 answerHit·answerMiss로 점수를 매김
const SH = { items: [], idx: null, ans: -1 };
function shapeMenu(box) {
  const noMap = gameBy[G.game].clue === "where"; // 칠한 곳 이름 맞히기: 지도에서 찾기는 없음
  if (noMap && G.ans === "map") G.ans = "pick";
  box.innerHTML = `<div><p class="label">답하는 방법</p><div class="chips seg seg3" id="ansSeg">
    <button class="chip" data-a="map">지도에서 찾기</button><button class="chip" data-a="pick">보기에서 고르기</button><button class="chip" data-a="type">이름 쓰기</button></div></div>`;
  if (noMap) { $('#ansSeg [data-a="map"]').remove(); $("#ansSeg").classList.remove("seg3"); }
  pressed($("#ansSeg"), "a", G.ans);
  $("#ansSeg").onclick = (e) => { const b = e.target.closest("button"); if (!b) return; G.ans = b.dataset.a; store.set("shapeAns", G.ans); paintMenu(); };
}
// 시도·대륙끼리 맞닿았는지(보기에 이웃을 넣으려고)
function groupNb(c) {
  const out = new Set();
  unitsOf(c).forEach((u) => u.nb.forEach((n) => { const v = unitBy[n]; if (v && v.g !== c) out.add(v.g); }));
  return [...out];
}
function shapeStart() {
  $("#ansBox").hidden = G.ans === "map";
  $("#ansOpts").hidden = G.ans !== "pick"; $("#ansType").hidden = G.ans !== "type";
  if (G.ans === "map") return;
  // 보기 누름 처리는 게임을 시작할 때마다 연결(국기 고르기·어느 대륙일까 등이 같은 칸을 쓰며 덮어쓰기 때문)
  $("#ansOpts").onclick = (e) => { const b = e.target.closest(".opt"); if (b && !b.disabled) shapeChoose(+b.dataset.i); };
  SH.items = G.lv === 1
    ? M.groups.filter(isQuiz).map((s) => ({ key: s.c, codes: unitsOf(s.c).map((u) => u.c), name: s.n, keys: groupKeys(s), u: unitsOf(s.c)[0], x: s.x, y: s.y, nb: groupNb(s.c) }))
    : (G.lv === 2 ? unitsOf(curGrp()) : M.units).filter(isQuiz).map((u) => ({ key: u.c, codes: [u.c], name: G.lv === 3 ? dupLabel(u) : u.n, keys: unitKeys(u), u, x: u.x, y: u.y, nb: u.nb }));
  SH.idx = nameIndex(SH.items);
  $("#sInput").placeholder = M.id === "world" ? "예: 브라질, Brazil" : "예: " + SH.items[0].name;
}
function shapeAsk(q) {
  if (G.ans === "map") return;
  SH.ans = SH.items.findIndex((it) => it.codes[0] === q.groups[0][0]);
  if (G.ans === "pick") {
    const ok = new Set(q.groups.flat()); // 초성 문제처럼 정답이 여럿이면 다른 정답은 보기에 넣지 않음
    const a = SH.items[SH.ans], rest = SH.items.map((_, i) => i).filter((i) => i !== SH.ans && !ok.has(SH.items[i].codes[0]));
    const near = shuffle(rest.filter((i) => a.nb.includes(SH.items[i].key))).slice(0, 1);
    const opts = shuffle([SH.ans, ...near, ...shuffle(rest.filter((i) => !near.includes(i))).slice(0, 3 - near.length)]);
    $("#ansOpts").innerHTML = opts.map((i) => `<button class="opt" data-i="${i}">${esc(SH.items[i].name)}</button>`).join("");
  } else {
    $("#sInput").value = ""; $("#sInput").disabled = false; $("#sOk").disabled = false;
    setTimeout(() => $("#sInput").focus({ preventScroll: true }), 30);
  }
}
// 한 문제가 끝나면(맞힘·놓침) 보기와 입력 칸을 잠그고, 보기에서는 정답을 초록으로
function shapeDone() {
  if (G.ans === "map") return;
  $("#ansOpts").querySelectorAll(".opt").forEach((b) => { b.disabled = true; if (+b.dataset.i === SH.ans) b.classList.add("right"); });
  $("#sInput").disabled = true; $("#sOk").disabled = true;
}
function shapeChoose(i, note) {
  if (!G.on || busy) return;
  const it = SH.items[i], gi = cur().groups.findIndex((g) => g.includes(it.codes[0]));
  if (gi >= 0) return answerHit(gi, it.x, it.y, note || ""); // 초성 문제는 같은 초성인 곳이 모두 정답
  const b = $(`#ansOpts .opt[data-i="${i}"]`); if (b) { b.classList.add("wrong"); b.disabled = true; }
  answerMiss(it.u, it.x, it.y);
}
function shapeType() {
  if (!G.on || busy) return;
  const t = $("#sInput").value.trim(); if (!norm(t)) return;
  const r = SH.idx.find(t); $("#sInput").value = "";
  if (!r) { // 목록에 없는 이름은 기회를 쓰지 않음
    $("#feedback").textContent = `'${t}'${/[가-힣a-z0-9]$/i.test(t) ? josa(t, "은", "는").slice(t.length) : "은(는)"} ${G.lv === 2 ? "이 범위에" : "목록에"} 없어요. 다시 써 봐요.`;
    $("#feedback").className = "feedback no"; sfx.no(); shake($("#sInput")); return;
  }
  const okC = new Set(cur().groups.flat()), hit = r.idx.find((i) => okC.has(SH.items[i].codes[0]));
  const pick = hit != null ? hit : r.idx[0], name = SH.items[pick].name;
  shapeChoose(pick, r.fuzzy ? ` ('${t}'${josa(t, "은", "는").slice(t.length)} ${josa(name, "으로", "로")} 알아들었어요.)` : "");
}
document.addEventListener("DOMContentLoaded", () => {
  bindEnter($("#sInput"), shapeType);
  $("#sOk").onclick = () => { shapeType(); if (G.on && !busy) $("#sInput").focus({ preventScroll: true }); };
});

// ── 단서 게임 공통(모양·국기·수도) ──
const CAP = (c) => (window.CAPITALS || {})[c];
// 문제 카드에 그릴 단서
function clueHTML(q) {
  if (q.clue === "shape") return silhouette(q.groups[0]);
  const u = unitBy[q.groups[0][0]];
  if (q.clue === "flag") return `<img class="flag" src="flags/${u.a2}.svg" alt="찾을 나라의 국기" width="200" height="150">`;
  if (q.clue === "capital") return `<span class="cap-name">${esc(CAP(u.c).cap)}</span>`;
  if (q.clue === "where") return '<span class="cap-name where-q">지도에 칠한 곳은?</span>';
  if (q.clue === "cho") return `<span class="cap-name cho-q" aria-label="초성 ${esc(q.cho.split("").join(" "))}">${esc(q.cho)}</span>`;
  return esc(q.title);
}
// 이 단서로 문제를 낼 수 있는 곳인지(국기 그림·수도 자료가 있는지)
function clueOk(clue, u) {
  if (clue === "flag") return !!u.a2;
  if (clue === "capital") { const k = CAP(u.c); return !!(k && !k.skip); }
  return true;
}
const clueReady = (clue) => (clue === "capital" ? !!window.CAPITALS && Object.keys(window.CAPITALS).length > 0 : true);
function clueAsk(clue) {
  const w = { shape: ["이 모양인 곳을", "이 모양인 곳의 이름을"], flag: ["이 국기를 쓰는 나라를", "이 국기를 쓰는 나라 이름을"], capital: ["이 도시가 수도인 나라를", "이 도시가 수도인 나라 이름을"], where: ["주황으로 칠한 곳을", "주황으로 칠한 곳의 이름을"], cho: ["이 초성인 곳을", "이 초성인 곳의 이름을"] }[clue];
  return G.ans === "pick" ? `${w[0]} 골라요.` : G.ans === "type" ? `${w[1]} 써요.` : `${w[0]} 지도에서 눌러요.`;
}
// 맞히거나 놓친 뒤 덧붙이는 말
function clueAfter(q) {
  if (q.clue === "capital") { const k = CAP(q.groups[0][0]); return k ? ` · 수도 ${k.cap}` : ""; }
  if (q.clue === "cho" && q.answers && q.answers.length > 1) return ` · 같은 초성: ${q.answers.slice(1).join(", ")}`;
  return "";
}

// 칠한 곳 이름 맞히기: 문제마다 정답 곳을 주황으로 칠하고 둘레가 함께 보이게 옮긴 뒤, 보기 고르기·이름 쓰기는 모양 게임과 같음
function whereAsk(q) {
  if (G.ans === "map") G.ans = "pick";
  M.units.forEach((u) => u.el.classList.remove("here")); gTags.querySelectorAll(".where-pin").forEach((e) => e.remove());
  const els = elsOf(q.groups[0]); els.forEach((e) => e.classList.add("here"));
  const [x, y] = groupCenter(q.groups[0]); gTags.append(el("circle", { cx: x, cy: y, class: "pin a where-pin", "data-r": 5 }));
  const b = boxOf(els), side = Math.max(b.width, b.height, (G.lv === 1 ? 0.5 : M.id === "world" ? 0.3 : 0.18) * Math.max(M.w, M.h));
  fitBox({ x: b.x + b.width / 2 - side, y: b.y + b.height / 2 - side * 0.75, width: side * 2, height: side * 1.5 }, 0);
  shapeAsk(q);
}

// 초성 보고 찾기: 이름의 첫소리(ㄱ·ㄴ·ㄷ…)만 보고 찾기. 같은 범위에 초성이 같은 곳이 또 있으면 모두 정답(예: ㅁㄱ = 미국·몽골)
const CHO = "ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ";
const choOf = (s) => String(s).replace(/[가-힣]/g, (ch) => CHO[((ch.charCodeAt(0) - 0xac00) / 588) | 0]);
function choQ(q) {
  const pool = q.groupLv ? M.groups.filter(isQuiz).map((s) => ({ n: s.n, label: s.n, codes: unitsOf(s.c).map((u) => u.c) }))
    : (G.lv === 2 ? unitsOf(curGrp()) : M.units).filter(isQuiz).map((u) => ({ n: u.n, label: G.lv === 3 ? dupLabel(u) : u.n, codes: [u.c] }));
  const me = q.groups[0][0], cho = choOf(q.title);
  // 우리나라·읍면동 전체(3단계)는 시도(시군구) 이름을 함께 알려 주고 그 안에서만 같은 초성을 셈. 시군구 이름은 '○○시·군·구'라 초성이 겹치는 곳이 아주 많음
  const inG = !q.groupLv && G.lv === 3 && M.id !== "world";
  if (inG) q.sub = groupBy[unitBy[me].g].n + " 안";
  const same = pool.filter((x) => !x.codes.includes(me) && choOf(x.n) === cho && (!inG || unitBy[x.codes[0]].g === unitBy[me].g));
  return Object.assign(q, { cho, groups: [q.groups[0], ...same.map((x) => x.codes)], answers: [q.label, ...same.map((x) => x.label)] });
}
