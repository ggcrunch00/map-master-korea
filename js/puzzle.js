// 지도 퍼즐 — 빈 지도(테두리만)에 조각을 끌어 제자리에 놓기
// 진행판에서 이름을 누르면 그 조각이 실제 크기로 지도 가운데에 나옴 → 끌어서 제자리 가까이 놓으면 딱 붙음
// 조각을 잡으면 지도 끌기는 멈춤(조각의 pointerdown에서 전파를 막음). 1단계: 시도·대륙, 2단계: 고른 시도·대륙 안
// 점수: 기준 시간(조각 수 × 8초) 안에 끝내면 100점, 늦을수록 줄어 30점까지
(window.ENGINES = window.ENGINES || {}).puzzle = (() => {
  let P = null; // { items, placed:Set, piece:{g, it, dx, dy}, t0 }
  function items() {
    if (G.lv === 1) return M.groups.filter(isQuiz).map((s) => ({ key: s.c, name: s.n, codes: unitsOf(s.c).map((u) => u.c), x: s.x, y: s.y }));
    return unitsOf(curGrp()).filter(isQuiz).map((u) => ({ key: u.c, name: u.n, codes: [u.c], x: u.x, y: u.y }));
  }
  function pool() { return [{ title: "지도 퍼즐", sub: G.lv === 2 ? groupBy[curGrp()].n : M.allName || (M.id === "korea" ? "전국" : "전 세계"), groupLv: G.lv === 1, groups: [[]], label: "지도 퍼즐", key: "puzzle", puz: true }]; }
  function paintTray() {
    $("#ansOpts").innerHTML = P.items.map((it, i) => `<button class="opt ${P.placed.has(it.key) ? "right" : ""}" data-i="${i}" ${P.placed.has(it.key) ? "disabled" : ""}>${esc(it.name)}</button>`).join("");
    $("#triesT").textContent = `${P.items.length}조각 중 ${P.placed.size}조각 맞춤`;
  }
  function ask() {
    P = { items: shuffle(items()), placed: new Set(), piece: null, t0: performance.now(), drops: 0 };
    clearMap();
    M.units.forEach((u) => u.el.classList.add(P.items.some((it) => it.codes.includes(u.c)) ? "slot" : "off"));
    $("#pName").classList.add("mid");
    $("#pAsk").textContent = "이름을 누르면 조각이 나와요. 조각을 끌어 제자리에 놓아요.";
    $("#ansBox").hidden = false; $("#ansType").hidden = true; $("#ansOpts").hidden = false; $("#ansOpts").classList.add("tray");
    $("#ansOpts").onclick = (e) => { const b = e.target.closest(".opt"); if (b && !b.disabled) spawn(P.items[+b.dataset.i]); };
    home = G.lv === 2 ? boxOf(unitsOf(curGrp()).map((u) => u.el)) : { x: 0, y: 0, width: M.w, height: M.h }; fitHome();
    paintTray();
  }
  // 조각 꺼내기: 지금 보이는 지도 가운데에, 진짜 자리에서 (dx, dy)만큼 옮겨 그림
  function spawn(it) {
    if (P.piece) P.piece.g.remove();
    const g = el("g", { class: "piece" }); it.codes.forEach((c) => g.append(el("path", { d: unitBy[c].d })));
    svg.append(g);
    // 조각의 '가운데'는 이름표 자리(it.x, it.y)로 봄. 테두리 상자는 지도 끝에서 잘린 땅(그린란드 등) 때문에 지도 전체만큼 넓어질 수 있음
    const b = boxOf(it.codes.map((c) => unitBy[c].el)), size = Math.hypot(b.width, b.height);
    let tx = vb.x + vb.w / 2; const ty = vb.y + vb.h * 0.45;
    // 진짜 자리와 너무 가까이 나오면 화면의 반대쪽으로 비켜 둠(그냥 놓기만 해도 붙지 않게, 화면 밖으로 나가지 않게)
    if (Math.hypot(tx - it.x, ty - it.y) < Math.min(size * 0.5, vb.w * 0.3) + vb.w * 0.05) tx = vb.x + vb.w * (it.x > tx ? 0.28 : 0.72);
    const piece = { g, it, dx: tx - it.x, dy: ty - it.y, size };
    P.piece = piece; move(); drag(piece);
    $("#ansOpts").querySelectorAll(".opt").forEach((x) => x.classList.toggle("now", P.items[+x.dataset.i] === it));
    $("#feedback").textContent = `${it.name} 조각을 끌어 제자리에 놓아요.`; $("#feedback").className = "feedback";
  }
  const move = () => P.piece.g.setAttribute("transform", `translate(${P.piece.dx} ${P.piece.dy})`);
  function drag(piece) {
    let last = null;
    piece.g.addEventListener("pointerdown", (e) => { e.stopPropagation(); e.preventDefault(); piece.g.setPointerCapture(e.pointerId); last = [e.clientX, e.clientY]; piece.g.classList.add("hold"); });
    piece.g.addEventListener("pointermove", (e) => {
      if (!last) return; e.stopPropagation();
      const k = vb.w / svg.getBoundingClientRect().width;
      piece.dx += (e.clientX - last[0]) * k; piece.dy += (e.clientY - last[1]) * k; last = [e.clientX, e.clientY]; move();
    });
    const up = (e) => { if (!last) return; e.stopPropagation(); last = null; piece.g.classList.remove("hold"); drop(piece); };
    piece.g.addEventListener("pointerup", up); piece.g.addEventListener("pointercancel", up);
  }
  function drop(piece) {
    const d = Math.hypot(piece.dx, piece.dy), tol = Math.max(piece.size * 0.22, vb.w * 0.025);
    if (d <= tol) {
      piece.g.remove(); P.piece = null; P.placed.add(piece.it.key); sfx.ok();
      elsOf(piece.it.codes).forEach((e) => { e.classList.remove("slot"); e.classList.add("g1"); });
      tag(piece.it.name, piece.it.x, piece.it.y, "ok", 1500);
      paintTray();
      if (P.placed.size === P.items.length) return finishP(true);
      $("#feedback").textContent = `딱 맞았어요! ${P.items.length - P.placed.size}조각 남았어요.`; $("#feedback").className = "feedback ok";
    } else {
      P.drops++;
      $("#feedback").textContent = d <= tol * 3 ? "거의 다 왔어요! 조금만 더 옮겨 봐요." : "여기는 제자리가 아니에요. 모양을 보고 다시 옮겨 봐요.";
      $("#feedback").className = "feedback " + (d <= tol * 3 ? "ok" : "no");
    }
  }
  function finishP(all) {
    const n = P.items.length, t = (performance.now() - P.t0) / 1000, par = n * 8;
    const pts = all ? Math.round(Math.max(30, Math.min(100, 100 - ((t - par) / par) * 50))) : Math.round((100 * P.placed.size) / n * 0.5);
    $("#ansOpts").querySelectorAll(".opt").forEach((b) => (b.disabled = true));
    endRound({ pts, ok: all, tries: all ? 0 : 3, badge: all ? null : ["miss", `✕ ${P.placed.size}/${n}조각`],
      msg: all ? `퍼즐 완성! ${Math.round(t)}초 걸렸어요. (+${pts}점)` : `남은 조각을 제자리에 채워 보여 줬어요. (+${pts}점)`, kind: all ? "ok" : "no" });
  }
  function skip() {
    if (P.piece) { P.piece.g.remove(); P.piece = null; }
    P.items.filter((it) => !P.placed.has(it.key)).forEach((it) => { elsOf(it.codes).forEach((e) => { e.classList.remove("slot"); e.classList.add("way"); }); tag(it.name, it.x, it.y, ""); });
    sfx.no(); finishP(false);
  }
  return { rounds: 1, free: true, fresh: true, wait: true, pool, ask, skip, unitWord: "판", skipText: "정답 보기",
    cleanup() { if (P && P.piece) { P.piece.g.remove(); P.piece = null; } $("#ansOpts").classList.remove("tray"); },
    legend: '<span><i class="k-ok"></i>맞춘 조각</span>',
    how: "진행판에서 이름을 누르면 그 조각이 실제 크기로 지도에 나와요. 조각을 끌어서 제자리에 가까이 놓으면 딱 붙어요. 지도는 조각이 없는 곳을 끌어서 옮길 수 있어요. 빨리 끝낼수록 점수가 높아요." };
})();
