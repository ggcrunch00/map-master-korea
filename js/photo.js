// 역사 사진(역사 탐방)
//   사진 자료: data/photos.js의 HIST_PHOTO[문제 id] = { f: 파일, w: 무엇인지, by: 지은이, lic: 이용 허락, u: 원본 쪽 주소 }
//   사진 파일은 img/hist/에 있고, 그 문제를 낼 때만 불러옴(앱을 처음 열 때는 받지 않음)
//   모든 사진은 배포해도 되는 것만: 퍼블릭 도메인·CC0·CC BY·CC BY-SA·공공누리 제1유형. 지은이와 이용 허락을 사진 아래에 꼭 적음
const HIST_PHOTO_DIR = "img/hist/";
const histPhoto = (id) => (id && window.HIST_PHOTO ? window.HIST_PHOTO[id] : null);

// 문제 칸 사진. 사진이 없는 문제면 숨김. name: 사진 설명(무엇인지)까지 보여 줄지 — 이름 맞히기에서는 답한 뒤에만 보여 줌
//   core ask()가 문제마다 showPhoto(null)로 먼저 지움(앞 문제 사진이 남지 않게)
function showPhoto(id, o = {}) {
  const f = $("#pPhoto"), img = $("#pPhotoImg"), p = histPhoto(id);
  f.classList.remove("small"); closePhotoBox();
  if (!p) { f.hidden = true; img.removeAttribute("src"); $("#pPhotoCap").textContent = ""; return; }
  f.hidden = false; f.dataset.id = id;
  img.src = HIST_PHOTO_DIR + p.f;
  photoCap(id, !!o.name);
}
function photoCap(id, name) {
  const p = histPhoto(id); if (!p) return;
  $("#pPhotoImg").alt = name ? p.w : "역사 사진(무엇인지 맞혀 보세요)";
  $("#pPhotoCap").innerHTML = `${name ? `<b>${esc(p.w)}</b> ` : ""}<a href="${esc(p.u)}" target="_blank" rel="noopener">사진: ${esc(p.by)} · ${esc(p.lic)}</a>`;
}
// 사진 크게 보기: 화면 전체를 어둡게 하고 가운데에 사진을 크게. 설명·출처는 문제 칸과 같게(답하기 전이면 이름은 숨김)
//   주의: 문제 칸 안에서 키우던 예전 방식은 class "zoom"이 지도 확대 단추(.zoom)의 위치 규칙과 겹쳐 사진이 칸 밖으로 튀어나왔음
function openPhotoBox() {
  const d = $("#photoBox"); if (!d || d.open || $("#pPhoto").hidden) return;
  $("#photoBoxImg").src = $("#pPhotoImg").src; $("#photoBoxImg").alt = $("#pPhotoImg").alt;
  $("#photoBoxCap").innerHTML = $("#pPhotoCap").innerHTML;
  d.showModal(); $("#photoBoxClose").focus();
}
function closePhotoBox() { const d = $("#photoBox"); if (d && d.open) d.close(); }
document.addEventListener("DOMContentLoaded", () => {
  $("#pPhotoBtn").onclick = openPhotoBox;
  $("#photoBoxClose").onclick = closePhotoBox;
  // 사진·바깥(어두운 곳)을 눌러도 닫힘. 출처 링크는 그대로 열림
  $("#photoBox").onclick = (e) => { if (!e.target.closest("a")) closePhotoBox(); };
  $("#photoBox").addEventListener("close", () => { if (!$("#pPhoto").hidden) $("#pPhotoBtn").focus({ preventScroll: true }); });
});

// 사진으로 보는 역사: 역사의 현장 사진을 보고 이름(보기 넷) 또는 시대(일곱 시대)를 고르기. 답하면 지도에 그 자리가 나옴
(() => {
  const ERAS = ["선사", "삼국·가야", "남북국", "고려", "조선", "개항·일제 강점기", "광복 이후"];
  const ask = () => (G.photoAsk === "era" ? "era" : "name");
  // 사진이 있는 문제. ready()는 지도를 불러오기 전(첫 화면)이나 다른 지도(세계·읍면동)가 떠 있을 때도 불리므로
  //   지도 자리(at) 검사는 시군구 지도가 떠 있을 때만 함(12-16 고친 오류: 세계 지도 게임을 한 뒤에는 자리를 하나도 못 찾아
  //   '준비 중'으로 잠기고 주소로도 안 열리던 것). 게임을 열면 본체가 시군구 지도로 바꾼 뒤 pool()을 부르므로 그때는 늘 검사됨
  const H = () => (window.HIST_Q || []).filter((q) => histPhoto(q.id) && ERAS.includes(q.era) && (!M || M.id !== "korea" || at(q)));
  const at = (q) => { const u = q.lv === "sido" ? null : unitByLabel(q.a[0]); if (u) return { codes: [u.c], x: u.x, y: u.y }; const g = groupByName[q.a[0]]; return g ? { codes: unitsOf(g.c).map((x) => x.c), x: g.x, y: g.y } : null; };
  const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  // 이름 보기 넷: 정답 + 같은 시대에서 먼저, 모자라면 가까운 시대에서
  function choices(q) {
    const r = ERAS.indexOf(q.era), seen = new Set([q.k]);
    const others = shuffle(H().filter((x) => x.id !== q.id)).sort((a, b) => Math.abs(ERAS.indexOf(a.era) - r) - Math.abs(ERAS.indexOf(b.era) - r));
    const out = [q.k];
    for (const x of others) { if (out.length >= 4) break; if (!seen.has(x.k)) { seen.add(x.k); out.push(x.k); } }
    return shuffle(out);
  }
  window.ENGINES.photo = {
    rounds: 10, free: true, fresh: true, wait: true, unitWord: "문제", ready: () => H().length >= 10,
    scope: () => ask(),
    menu(box) {
      const items = [["name", "이름 고르기"], ["era", "시대 고르기"]];
      box.innerHTML = `<div><p class="label">사진을 보고 무엇을 맞힐까요?</p><div class="chips seg" id="photoSeg">${items.map(([v, t]) => `<button class="chip" data-v="${v}" aria-pressed="${v === ask()}">${t}</button>`).join("")}</div></div>` +
        `<p class="hint">사진 ${H().length}장 가운데 열 장이 나와요. 사진을 누르면 크게 볼 수 있어요. 사진마다 찍은 사람과 이용 허락을 아래에 적었어요.</p>`;
      $("#photoSeg").onclick = (e) => { const b = e.target.closest("button"); if (b) { G.photoAsk = b.dataset.v; paintMenu(); } };
    },
    pool() { return H().map((q) => ({ title: ask() === "era" ? q.k : "이 사진은 무엇일까요?", sub: ask() === "era" ? "시대" : q.era, groupLv: false, groups: [at(q).codes], label: q.k, ex: q.ex, key: "ph" + q.id, ph: q })); },
    mark(q) { const p = at(q.ph); elsOf(p.codes).forEach((e) => e.classList.add("here")); gTags.append(el("circle", { cx: p.x, cy: p.y, class: "pin a", "data-r": 5 })); fitHome(); return p; },
    ask(q) {
      const era = ask() === "era";
      showPhoto(q.ph.id, { name: era });
      $("#app").classList.add("photo-big"); // 휴대폰·세로 태블릿: 지도는 답과 상관없으니 접고 사진을 판 폭 가득 3:2 로(css/shell.css). 답하면 풀어서 지도에 그 자리를 보여 줘요
      $("#pPhoto").classList.toggle("small", era); // 보기가 일곱이라 휴대폰에서는 사진을 작게
      $("#pName").classList.toggle("mid", era && q.ph.k.length > 8);
      $("#pAsk").textContent = era ? "사진 속 장소·유물은 어느 시대와 관련 있을까요?" : "알맞은 이름을 골라요. 답하면 지도에 그 자리가 나와요.";
      $("#triesT").textContent = "한 번에 하나만 골라요";
      if (era) this.mark(q);
      $("#ansBox").hidden = false; $("#ansType").hidden = true; $("#ansOpts").hidden = false;
      const opts = era ? ERAS : (q.opts = q.opts || choices(q.ph));
      $("#ansOpts").innerHTML = era ? `<div class="era-opts">${ERAS.map((e, i) => `<button class="opt" data-i="${i}"><small>${i + 1}</small> ${e}</button>`).join("")}</div>`
        : opts.map((t, i) => `<button class="opt" data-i="${i}"><small>${i + 1}</small> ${esc(t)}</button>`).join("");
      $("#ansOpts").onclick = (e) => { const b = e.target.closest("button"); if (b && !b.disabled && G.on && !busy) this.answer(+b.dataset.i); };
    },
    answer(i) {
      const c = cur(), q = c.ph, era = ask() === "era";
      const r = era ? ERAS.indexOf(q.era) : c.opts.indexOf(q.k), ok = i === r, near = era && i != null && Math.abs(i - r) === 1;
      $("#ansOpts").querySelectorAll(".opt").forEach((b) => { b.disabled = true; if (+b.dataset.i === r) b.classList.add("right"); else if (+b.dataset.i === i) b.classList.add("wrong"); });
      photoCap(q.id, true);
      $("#app").classList.remove("photo-big"); // 답했으니 지도를 다시 펴서 그 자리를 보여 줌
      if (!era) this.mark(c);
      const p = at(q); tag(q.k, p.x, p.y, ok ? "ok" : "bad"); setVB(); ok ? sfx.ok() : sfx.no();
      endRound({ pts: ok ? 100 : near ? 30 : 0, ok, tries: ok ? 0 : near ? 1 : 3, badge: ok ? null : near ? ["late", "△ 바로 옆 시대"] : ["miss", "✕ 틀림"],
        msg: `${ok ? "맞아요!" : near ? "아깝네요, 바로 옆 시대예요." : "아쉬워요."} ${q.k}: ${q.era} (${q.ty || q.y})`, kind: ok ? "ok" : "no" });
    },
    skip() { this.answer(null); },
    review(q) { clearMap(); const p = this.mark(q); tag(q.ph.k, p.x, p.y, "ok"); setVB(); },
    cleanup() { showPhoto(null); $("#app").classList.remove("photo-big"); },
    legend: '<span><i class="k-here"></i>사진 속 장소</span>',
    how: "역사의 현장 사진을 보고 이름(보기 넷) 또는 시대(일곱 시대)를 골라요. 답하면 지도에 그 자리가 나오고 해설이 나와요. 시대 고르기에서 바로 옆 시대를 고르면 점수를 조금 받아요. 사진을 누르면 크게 볼 수 있어요.",
  };
})();
