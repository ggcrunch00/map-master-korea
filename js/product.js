// 특산물 고향 찾기 — 지리적표시 특산물(data/products.js)을 '문제 읽고 찾기' 엔진의 문제 꾸러미로 바꿈 + 도감
// 문제 모양 두 가지
//   보기(쉬움): "보성 녹차" → 보성군 찾기(지명 찾기 + 특산물 익히기)
//   가리기(어려움): "○○ 녹차" + 지리 힌트(기후·땅) → 같은 품목으로 등록된 고장은 모두 정답
// 본체(index.html)의 store, M, unitByLabel 등을 씀. 이 파일은 함수만 정의함
let prodMode = null;
const pMode = () => ((prodMode = prodMode || store.get("prodMode", "show")) === "hide" ? "hide" : "show"); // 저장된 값이 이상해도 보여 주기
const prodList = () => window.PRODUCTS || [];
const itemOf = (p) => p.n.split(" ").slice(1).join(" ");
const escRx = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// 지역 이름(앞말, 시군구 이름, '군·시' 뗀 이름)을 ○○로 가림
function masker(list) {
  const w = new Set();
  list.forEach((p) => {
    w.add(p.n.split(" ")[0]);
    p.a.forEach((a) => { const n = a.split(" ").pop(); w.add(n); const b = n.replace(/(시|군|구)$/, ""); if (b.length >= 2) w.add(b); });
  });
  const rx = new RegExp([...w].sort((a, b) => b.length - a.length).map(escRx).join("|"), "g");
  return (t) => t.replace(rx, "○○");
}
function productBank() {
  const L = prodList(), hide = pMode() === "hide";
  return L.map((p) => {
    if (!hide) return { id: p.id, cat: p.kind, lv: "unit", q: p.n, big: true, ask: "이 특산물의 고향을 지도에서 찾아요.", k: p.n, a: p.a, ex: p.ex, dex: p.id };
    const same = L.filter((o) => itemOf(o) === itemOf(p)), mask = masker(same);
    const also = same.length > 1 ? ` ${same.map((o) => o.n).join(", ")} 모두 지리적표시로 등록되어 있어서 어느 곳을 눌러도 정답이에요.` : "";
    return { id: p.id, cat: p.kind, lv: "unit", q: "○○ " + itemOf(p), big: true, ask: "힌트: " + mask(p.ex), k: p.n, a: [...new Set(same.flatMap((o) => o.a))], ex: p.ex + also, dex: p.id };
  });
}
const productScope = () => pMode() + ".";
const dexGet = () => store.get("dex", []);
// 맞힌 특산물을 도감에 넣음. 새로 넣었으면 true
function productFound(q) {
  const d = dexGet(); if (d.includes(q.src.dex)) return false;
  d.push(q.src.dex); store.set("dex", d); q.newDex = true; return true;
}
function productNote(lg) {
  const n = lg.filter((l) => l.q.newDex).length, have = dexGet().length;
  return (n ? `도감에 새 특산물 ${n}가지를 넣었어요. ` : "") + `도감 ${have}/${prodList().length}`;
}
function productMenu(box) {
  const have = new Set(dexGet()), L = prodList();
  box.innerHTML = `
    <div><p class="label">문제 모양</p><div class="chips seg" id="pmSeg">
      <button class="chip" data-m="show">고장 이름 보기</button><button class="chip" data-m="hide">고장 이름 가리기</button></div></div>
    <details class="help dex-box" id="dexBox"><summary>내 특산물 도감 <b>${[...have].filter((id) => L.some((p) => p.id === id)).length}/${L.length}</b></summary>
      <p class="dex-ex" id="dexEx"></p>
      <div class="dex" id="dex">${L.map((p) => have.has(p.id)
        ? `<button data-id="${p.id}"><b>${p.n}</b><span>${p.a.join(", ")} · ${p.kind}</span></button>`
        : `<button disabled><b>? ? ?</b><span>${p.kind}</span></button>`).join("")}</div></details>`;
  pressed($("#pmSeg"), "m", pMode());
  $("#pmSeg").onclick = (e) => { const b = e.target.closest("button"); if (!b) return; prodMode = b.dataset.m; store.set("prodMode", prodMode); paintMenu(); };
  $("#dexBox").open = store.get("dexOpen", false);
  $("#dexBox").addEventListener("toggle", () => store.set("dexOpen", $("#dexBox").open));
  // 도감 카드를 누르면 지도에서 고장을 보여 줌
  $("#dex").onclick = (e) => {
    const b = e.target.closest("button[data-id]"); if (!b) return; const p = L.find((x) => x.id === b.dataset.id);
    clearMap(); const us = p.a.map(unitByLabel); us.forEach((u) => u.el.classList.add("look"));
    us.forEach((u) => tag(dupLabel(u), u.x, u.y)); fitBox(boxOf(us.map((u) => u.el)), us.length > 1 ? 0.6 : 2.5);
    $("#dexEx").textContent = `${p.n} — ${p.ex}`;
  };
}
