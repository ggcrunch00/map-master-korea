// 이름표 붙이기 — 이름표를 골라 빈 지도의 제자리에 붙이는 퍼즐
// 한 판은 지도 3장까지(SHEETS), 한 장에 이름표 6개까지(PER). 범위: 1단계 전국 시도·6대륙(읍면동 지도는 시군구), 2단계 시도·대륙(읍면동 지도는 시군구) 하나 안
// 이번 장에 붙일 곳은 옅은 주황으로 칠해 두고, 아래(옆) 판의 이름표를 골라 지도의 제자리를 누르면 붙음. 이름표를 끌어다 지도에 놓아도 되고,
//   키보드로는 이름표 단추에서 Enter → 지도에서 화살표로 옮겨 Enter
// 이름표마다 기회 3번(100·50·20점). 세 번 다 틀리거나 '모르겠어요'면 제자리를 보여 주고 0점. 한 장의 점수는 이름표 점수의 평균(장마다 100점)
//   이번 장의 다른 이름표 자리를 누르면 기회는 줄지만 그곳 이름은 알려 주지 않음(답이 새지 않게). 이번 장에 없는 곳은 이름만 알려 주고 기회는 그대로
// 화면에서 아주 작게 보이는 곳(한 변 24px 보다 작음: 휴대폰의 세종, 섬나라)은 그 둘레 12px 까지 눌러도 그곳을 누른 것으로 침
// 결과의 '맞힘'과 경험치는 장 수가 아니라 이름표 수로 셈(본체 endRound 의 sub)
// 이름표 자리(at): 「이웃은 다른 색」의 기호 자리 셈(color.frame·spot)을 같이 씀 — 그 곳 안에서 테두리와 가장 먼 점이라 굽은 땅(베트남·사천시)도 제 땅 안
// 장마다 지도를 맞출 때 이름표 자리가 지도 위 단추·진행판에 가리지 않게(본체 clearFit + 세계 지도는 보기를 옆으로 돌리기, 그래도 가리면 그 곳 안의 다른 점으로)
(window.ENGINES = window.ENGINES || {}).label = (() => {
  const PER = 6, SHEETS = 3, CH = 3, PTS = [100, 50, 20];
  const SMALL = 24, NEAR = 12; // 작은 곳(px)과 그 둘레로 받아 주는 거리(px)
  const C = () => window.ENGINES.color; // frame·spot(범위 맞춤·이름표 자리)

  // ── 범위(단계): 1단계 묶음 전체(시도·대륙·읍면동 지도의 시군구), 2단계 고른 묶음 안의 단위 ──
  let RC = { m: null, key: "", s: null };
  function range() {
    if (!M) return null;
    const lv = G.lv === 2 ? 2 : 1, gk = lv === 2 ? curGrp() : "", key = lv + "." + gk;
    if (RC.m === M && RC.key === key) return RC.s;
    let s;
    if (lv === 1) {
      s = { key: "all", name: `${M.allName || (M.id === "korea" ? "전국" : "전 세계")} ${M.groupName}`, groupLv: true,
        nodes: M.groups.filter(isQuiz).map((g) => ({ key: g.c, name: g.n, codes: unitsOf(g.c).map((u) => u.c), x: g.x, y: g.y })) };
    } else {
      const g = groupBy[gk];
      s = { key: gk, name: `${g.n} ${M.unitName}`, groupLv: false, nodes: unitsOf(gk).filter(isQuiz).map((u) => ({ key: u.c, name: u.n, codes: [u.c], x: u.x, y: u.y })) };
    }
    s.by = Object.fromEntries(s.nodes.map((n) => [n.key, n]));
    RC = { m: M, key, s }; return s;
  }
  // 이름표가 붙을 자리(지도 좌표). 한 번 셈하면 그 곳(it.at)에 적어 둠. 이번 장을 맞춘 보기에서 그 자리가 단추에 가리면 비켜 둔 자리(st.alt)
  const at = (it, s = st ? st.s : range()) => (st && st.alt && s === st.s && st.alt[it.key]) || (C().frame(s), C().spot(s, it));
  // 세계 지도(좌우가 이어짐): 그 자리의 복사본 가운데 지금 화면 가운데와 가장 가까운 것
  const vis = (a) => { if (!WRAP) return a; const c = vb.x + vb.w / 2; let x = a.x; while (x - c > WRAP / 2) x -= WRAP; while (c - x > WRAP / 2) x += WRAP; return { x, y: a.y }; };
  const pt = (it) => vis(at(it));
  const nodeOf = (u) => { const s = st && st.s; return s ? s.by[s.groupLv ? u.g : u.c] : null; };
  const inSheet = (n) => !!(n && st.items.includes(n));

  // ── 한 장(문제) ──
  let st = null, mo = null, ghost = null, drag = null, ptrT = 0, lastVB = "";
  const fb = (t, k) => { $("#feedback").textContent = t; $("#feedback").className = "feedback" + (k ? " " + k : ""); };
  const left = () => st.items.filter((it) => !st.res.has(it.key));
  const status = () => {
    const n = st.items.length, d = st.res.size, sel = st.items.find((it) => it.key === st.sel);
    $("#triesT").textContent = `이름표 ${n}개 중 ${d}개 붙임` + (sel ? ` · 기회 ${CH - (st.tries.get(sel.key) || 0)}번` : "");
  };
  function paintTray() {
    $("#ansOpts").querySelectorAll(".lab-chip").forEach((b) => {
      const k = b.dataset.k, r = st.res.get(k);
      b.setAttribute("aria-pressed", String(k === st.sel));
      b.disabled = !!r; b.classList.toggle("done", !!r && r.ok); b.classList.toggle("miss", !!r && !r.ok);
    });
    status();
  }
  function pick(key, say) {
    if (!st || st.res.has(key)) return;
    st.sel = key; paintTray();
    if (say) fb(`「${st.items.find((it) => it.key === key).name}」 이름표를 골랐어요. 지도에서 제자리를 눌러요.`);
  }
  const pickNext = () => { const r = left(); st.sel = r.length ? r[0].key : null; paintTray(); };

  // 휴대폰에서 지도 칸이 화면의 절반보다 작으면(낮은 화면·큰 글씨) 문제 카드의 설명 두 줄을 감춰 지도를 넓힘
  function tight() {
    const pr = document.querySelector("#play .prompt"); pr.classList.remove("lab-tight");
    $("#app").classList.add("has-opts"); // 본체가 ask 뒤에 다는 표시를 먼저 달아 판 높이를 맞춘 채로 잼
    if (innerWidth <= 760 && svg.getBoundingClientRect().height < innerHeight * 0.5) pr.classList.add("lab-tight");
  }
  // 전체 보기: 범위에 맞추되 이번 장의 이름표 자리가 지도 위 단추·진행판에 가리지 않게(본체 clearFit)
  //   세계 지도 전체(6대륙)는 화면 폭이 지구 한 바퀴라 더 줄이거나 옆으로 옮길 수 없어, 휴대폰에서 지도 오른쪽 끝의 남아메리카가 확대 단추 밑에 깔렸음
  //   → 좌우가 이어진 지도라 보기를 옆으로 돌려(가운데 경도를 바꿔) 가린 자리가 가장 적은 것을 고름. 「전체 보기」도 그 보기로 돌아옴
  //   그래도 가린 자리는 그 곳 안에서 가리지 않고 보이는 다른 점으로 비켜 둠(st.alt)
  function fitView() {
    const s = st.s; C().frame(s); st.alt = null;
    const P = st.items.map((it) => at(it)), cov = () => mapCovers(), R = () => svg.getBoundingClientRect();
    const hidAt = (Rr, cv) => (x, y) => x < Rr.left + 6 || x > Rr.right - 6 || y < Rr.top + 6 || y > Rr.bottom - 6 || cv.some((c) => x > c[0] && x < c[2] && y > c[1] && y < c[3]);
    const fit = (sh) => {
      const x0 = s.box.x + sh; home = { ...s.box, x: x0, pts: P.map((a) => ({ x: !WRAP ? a.x : a.x < x0 ? a.x + WRAP : a.x >= x0 + WRAP ? a.x - WRAP : a.x, y: a.y })) }; fitHome();
      const m = svg.getScreenCTM(), hid = hidAt(R(), cov()); return P.filter((a) => { const v = vis(a), q = new DOMPoint(v.x, v.y).matrixTransform(m); return hid(q.x, q.y); }).length;
    };
    let best = { sh: 0, bad: fit(0) };
    if (WRAP && best.bad && s.box.width > WRAP * 0.6) {
      for (let i = 1; i <= 9 && best.bad; i++) for (const f of [i / 20, -i / 20]) { const bad = fit(f * WRAP); if (bad < best.bad) best = { sh: f * WRAP, bad }; }
      fit(best.sh);
    }
    const Rr = R(), m = svg.getScreenCTM(), mi = m.inverse(); if (!Rr.width || !Rr.height) return;
    const hid = hidAt(Rr, cov());
    st.items.forEach((it) => {
      const a = pt(it), q = new DOMPoint(a.x, a.y).matrixTransform(m); if (!hid(q.x, q.y)) return;
      const els = new Set(it.codes.map((c) => unitBy[c].el)), mine = (x, y) => { if (hid(x, y)) return false; const t = document.elementFromPoint(x, y); return !!t && els.has(t); };
      let r = null; els.forEach((e) => { const b = e.getBoundingClientRect(); r = r ? { l: Math.min(r.l, b.left), t: Math.min(r.t, b.top), r: Math.max(r.r, b.right), b: Math.max(r.b, b.bottom) } : { l: b.left, t: b.top, r: b.right, b: b.bottom }; });
      const l = Math.max(r.l, Rr.left), t = Math.max(r.t, Rr.top), w = Math.min(r.r, Rr.right) - l, h = Math.min(r.b, Rr.bottom) - t; if (w <= 0 || h <= 0) return;
      let best = null; const N = 24;
      for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
        const x = l + ((i + 0.5) * w) / N, y = t + ((j + 0.5) * h) / N, d = (x - q.x) ** 2 + (y - q.y) ** 2;
        if ((!best || d < best.d) && mine(x, y) && mine(x - 8, y) && mine(x + 8, y) && mine(x, y - 8) && mine(x, y + 8)) best = { d, x, y };
      }
      if (best) { const p = new DOMPoint(best.x, best.y).matrixTransform(mi); (st.alt = st.alt || {})[it.key] = { x: p.x, y: p.y }; }
    });
  }

  // ── 지도 위 이름표 놓기: 이름표끼리·단추와 겹치지 않고 지도 칸 밖으로 잘리지 않는 자리를 후보 가운데에서 고름 ──
  // 후보: 가운데·왼쪽 끝·오른쪽 끝 맞춤 × 점 위·아래(한두 줄). 앞에 놓은 이름표·단추와 안 겹치고 지도 칸 안이면 그 자리. 없으면 가장 덜 겹치는 자리
  function layout() {
    const T = [...gTags.querySelectorAll(".tag[data-k] text")]; if (!T.length) return;
    const R = svg.getBoundingClientRect(); if (!R.width || !R.height) return;
    const upp = vb.w / Math.max(1, svg.clientWidth), cov = mapCovers(), placed = [];
    const over = (a, b, m = 2) => Math.max(0, Math.min(a.right + m, b[2]) - Math.max(a.left - m, b[0])) * Math.max(0, Math.min(a.bottom + m, b[3]) - Math.max(a.top - m, b[1]));
    T.forEach((t) => {
      const fs = +t.dataset.fs * uiZoom(), OFF = [10, -fs - 4, 10 + fs + 3, -2 * fs - 7];
      let best = null;
      for (const off of OFF) for (const anc of ["middle", "start", "end"]) {
        t.setAttribute("text-anchor", anc); t.setAttribute("y", t.dataset.ay - off * upp);
        let r = t.getBoundingClientRect();
        if (WRAP && (r.right < R.left || r.left > R.right)) { const k = WRAP / upp * (r.right < R.left ? 1 : -1); r = { left: r.left + k, right: r.right + k, top: r.top, bottom: r.bottom, width: r.width, height: r.height }; } // 원본이 화면 밖이면 보이는 복사본 자리로 셈
        let bad = [...cov, ...placed].reduce((n, c) => n + over(r, c), 0);
        bad += Math.max(0, R.left + 4 - r.left) * r.height * 4 + Math.max(0, r.right - R.right + 4) * r.height * 4 + Math.max(0, R.top + 4 - r.top) * r.width * 4 + Math.max(0, r.bottom - R.bottom + 4) * r.width * 4;
        if (!best || bad < best.bad) best = { bad, off, anc, r };
        if (!bad) break;
      }
      t.setAttribute("text-anchor", best.anc); t.dataset.off = t.dataset.off0 = best.off;
      placed.push([best.r.left, best.r.top, best.r.right, best.r.bottom]);
    });
    lastVB = ""; setVB(); lastVB = svg.getAttribute("viewBox");
  }
  // 전체 보기(맞춘 보기)로 볼 때 보기 영역이 바뀌면(판 높이·화면 돌리기) 이름표 자리를 다시 고름. 손으로 밀거나 확대한 뒤에는 본체의 겹침 정리(declutter)만
  function watch() {
    stop(); lastVB = svg.getAttribute("viewBox");
    mo = new MutationObserver(() => {
      const v = svg.getAttribute("viewBox"); if (v === lastVB) return; lastVB = v;
      if (!st || G.mode !== "label" || (!G.on && !st.rev)) return stop();
      if (atHome) layout();
    });
    mo.observe(svg, { attributes: true, attributeFilter: ["viewBox"] });
  }
  const stop = () => { if (mo) { mo.disconnect(); mo = null; } };
  function putTag(it, kind) {
    const a = at(it), g = tag(it.name, a.x, a.y, kind); g.dataset.k = it.key; layout(); return g;
  }
  // 칠: 붙인 곳(한 번에 g1, 늦게 g2), 보여 준 곳(lab-miss), 아직 붙일 곳(lab-to)
  function paintNode(n, cls) { n.codes.forEach((c) => { const e = unitBy[c].el; e.classList.remove("lab-to", "g1", "g2", "lab-miss"); if (cls) e.classList.add(cls); }); }
  function stage(s, items) {
    const inS = new Set(s.nodes.flatMap((n) => n.codes));
    M.units.forEach((u) => !inS.has(u.c) && u.el.classList.add("off"));
    items.forEach((it) => paintNode(it, "lab-to"));
  }

  function ask(q) {
    const L = q.lab, s = L.s; // 장은 만들 때의 범위를 그대로 씀(틀린 곳만 다시 할 때도)
    const items = G.retry && L.bad && L.bad.length ? L.items.filter((it) => L.bad.includes(it.key)) : L.items;
    st = { q, s, items, res: new Map(), tries: new Map(), sel: null };
    stage(s, items);
    const ao = $("#ansOpts");
    $("#ansBox").hidden = false; $("#ansType").hidden = true; ao.hidden = false;
    ao.innerHTML = `<div class="lab-tray" role="group" aria-label="붙일 이름표">${shuffle(items.slice()).map((it) => `<button type="button" class="lab-chip" data-k="${it.key}" aria-pressed="false">${esc(it.name)}</button>`).join("")}</div>`;
    // 이름표 고르기: 누르기는 pointerup 에서(휴대폰에서 이름표 줄을 옆으로 민 바로 뒤의 누름은 click 이 오지 않음), 키보드(Enter·Space)는 click 에서.
    // 끌기: 6px 넘게 움직이면 이름표가 손가락을 따라오고, 놓은 자리가 지도면 그 자리를 누른 것과 같음. 보기 칸은 여러 게임이 같이 쓰니 문제마다 다시 검
    ao.onpointerdown = (e) => {
      const b = e.target.closest(".lab-chip"); if (!b || b.disabled || !G.on || busy || e.button > 0) return;
      drag = { id: e.pointerId, b, k: b.dataset.k, x: e.clientX, y: e.clientY, on: false, touch: e.pointerType !== "mouse" };
    };
    ao.onpointermove = (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (!drag.on) {
        if (Math.hypot(dx, dy) < 6) return;
        drag.on = true; try { drag.b.setPointerCapture(e.pointerId); } catch {}
        pick(drag.k); ghost = document.createElement("div"); ghost.className = "lab-ghost"; ghost.textContent = drag.b.textContent; ghost.setAttribute("aria-hidden", "true"); document.body.append(ghost);
      }
      e.preventDefault(); ghost.style.left = e.clientX + "px"; ghost.style.top = e.clientY + "px";
    };
    ao.onpointerup = (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      const d = drag; drag = null; ptrT = performance.now();
      if (ghost) { ghost.remove(); ghost = null; }
      if (!d.on) return pick(d.k, true);
      const R = svg.getBoundingClientRect();
      if (e.clientX >= R.left && e.clientX <= R.right && e.clientY >= R.top && e.clientY <= R.bottom && !$("#panel").contains(document.elementFromPoint(e.clientX, e.clientY))) {
        lastPt = { x: e.clientX, y: e.clientY, t: performance.now() }; clickAt(e.clientX, e.clientY);
      } else fb(`이름표를 지도의 제자리에 놓아요.`);
    };
    ao.onpointercancel = () => { drag = null; if (ghost) { ghost.remove(); ghost = null; } }; // 휴대폰에서 이름표 줄을 옆으로 밀면 브라우저가 끌기를 가져감
    ao.onclick = (e) => { const b = e.target.closest(".lab-chip"); if (!b || b.disabled) return; if (e.detail && performance.now() - ptrT < 700) return; pick(b.dataset.k, true); }; // 누르기로 이미 고른 것의 click 은 건너뜀(키보드는 detail 0)
    pickNext();
    $("#pName").classList.toggle("mid", q.title.length > 7);
    tight(); fitView(); watch();
  }

  // 누른 자리(p, 지도 좌표) 둘레에 아주 작게 보이는 이번 장의 곳이 있으면 그곳(가장 가까운 것)
  function nearSmall(p) {
    const upp = vb.w / Math.max(1, svg.clientWidth); let best = null;
    st.items.forEach((it) => {
      if (st.res.has(it.key)) return; // 붙인 곳은 빼고(작은 곳 옆의 이웃을 누르려는 것일 수 있음)
      const r = boxOf(it.codes.map((c) => unitBy[c].el)), size = Math.max(r.width, r.height) / upp; if (size >= SMALL) return;
      const a = at(it); let dx = p.x - a.x; if (WRAP) dx = ((((dx + WRAP / 2) % WRAP) + WRAP) % WRAP) - WRAP / 2;
      const d = Math.hypot(dx, p.y - a.y) / upp;
      if (d <= NEAR + size / 2 && (!best || d < best.d)) best = { d, it };
    });
    return best && best.it;
  }
  function click(u, p) { hit(nodeOf(u), p, u); }
  function clickNone(p) { if (!st || !G.on || busy) return false; const n = nearSmall(p); if (!n) return false; hit(null, p, null); return true; }
  function hit(n, p, u) {
    if (!st || !G.on || busy) return;
    const sel = st.items.find((it) => it.key === st.sel);
    const near = nearSmall(p); if (near && (!inSheet(n) || (sel && near.name === sel.name))) n = near; // 작은 곳: 둘레를 눌러도 그곳
    if (!sel) return fb("이름표를 먼저 골라요.", "no");
    if (n && inSheet(n) && n.name === sel.name && !st.res.has(n.key)) { if (n !== sel) swap(sel, n); return place(n, true); }
    if (n && inSheet(n) && st.res.has(n.key)) return fb("여기는 이미 이름표를 붙인 곳이에요.");
    if (n && inSheet(n)) { if (!miss(sel, n)) fb(`여기는 다른 이름표의 자리예요. (기회 ${CH - st.tries.get(sel.key)}번 남음)`, "no"); return; }
    // 이번 장에 없는 곳: 이름만 알려 주고 기회는 그대로
    const name = n ? n.name : u ? (st.s.groupLv ? groupBy[u.g].n : u.n) : null; if (!name) return;
    sfx.tap(); flash(n ? n.codes : [u.c]);
    const tg = tag(name, p.x, p.y, "bad", 1500); setVB();
    fb(`여기는 ${josa(name, "이에요", "예요")}. 칠해진 곳에 붙여요.`, "no");
    return tg;
  }
  const flash = (codes) => codes.forEach((c) => { const e = unitBy[c].el; e.classList.add("wrong"); setTimeout(() => e.classList.remove("wrong"), 900); });
  // 같은 이름의 이름표가 둘인 장(읍면동 지도 등)에서 고른 것(a)을 다른 쪽(b) 자리에 붙임: 두 이름표 단추와 쓴 기회를 맞바꿈
  function swap(a, b) {
    const ba = $("#ansOpts").querySelector(`.lab-chip[data-k="${a.key}"]`), bb = $("#ansOpts").querySelector(`.lab-chip[data-k="${b.key}"]`);
    if (ba) ba.dataset.k = b.key; if (bb) bb.dataset.k = a.key;
    const ta = st.tries.get(a.key) || 0, tb = st.tries.get(b.key) || 0; st.tries.set(a.key, tb); st.tries.set(b.key, ta); st.sel = b.key;
  }
  // 이름표를 it 자리에 붙임(ok: 맞힘, 아니면 기회를 다 써서·모르겠어요로 보여 줌)
  function place(it, ok) {
    const t = st.tries.get(it.key) || 0;
    const pts = ok ? PTS[t] : 0;
    st.res.set(it.key, { ok, t, pts });
    paintNode(it, ok ? (t ? "g2" : "g1") : "lab-miss");
    putTag(it, ok ? (t ? "mid" : "ok") : "");
    if (ok) sfx.ok();
    pickNext();
    if (!left().length) return end();
    if (ok) fb(t ? `맞아요! (+${pts}점) ${left().length}개 남았어요.` : `맞아요! 한 번에 붙였어요. ${left().length}개 남았어요.`, "ok");
  }
  // 틀린 자리: 기회 하나를 씀. 세 번째면 제자리를 보여 주고 true
  function miss(sel, n) {
    const t = (st.tries.get(sel.key) || 0) + 1; st.tries.set(sel.key, t); sfx.no();
    if (n) flash(n.codes);
    if (t < CH) { status(); return false; }
    place(sel, false); if (G.on && !busy) fb(`기회를 다 썼어요. 「${sel.name}」 자리를 보여 줬어요.`, "no");
    return true;
  }
  function end() {
    const R = st.items.map((it) => st.res.get(it.key)), n = R.length, ok = R.filter((r) => r.ok).length, first = R.filter((r) => r.ok && !r.t).length;
    const pts = Math.round(R.reduce((a, r) => a + r.pts, 0) / n);
    const okIt = st.items.filter((it) => st.res.get(it.key).ok);
    st.q.lab.bad = st.items.filter((it) => { const r = st.res.get(it.key); return !r.ok || r.t; }).map((it) => it.key);
    st.q.lab.last = { items: st.items.slice(), res: new Map(st.res) };
    endRound({ pts, ok: ok === n, tries: n - first,
      badge: ok < n ? ["miss", `✕ ${n - ok}개 놓침`] : first < n ? ["late", `△ ${n - first}개 늦게`] : null,
      msg: first === n ? `이름표 ${n}개를 모두 한 번에 붙였어요! (+${pts}점)` : `이름표 ${n}개 가운데 ${ok}개를 붙였어요. (+${pts}점)`, kind: ok === n ? "ok" : "no",
      sub: { n, ok, first, g: st.s.groupLv ? okIt.map((it) => it.key) : [], u: st.s.groupLv ? [] : okIt.map((it) => it.key) } });
    fitHome(); layout(); // 판 아래에 '다음 문제'가 생겨 지도 칸이 바뀜 → 다 붙인 지도를 다시 맞춤
  }
  // 모르겠어요: 고른 이름표의 자리를 보여 주고 0점(다음 이름표로)
  function skip() {
    const sel = st.items.find((it) => it.key === st.sel) || left()[0]; if (!sel) return;
    st.tries.set(sel.key, CH); sfx.no(); place(sel, false);
    if (st && G.on && !busy) fb(`「${sel.name}」 자리를 보여 줬어요. ${left().length}개 남았어요.`, "no");
  }
  // 결과에서 다시 보기: 그 장을 끝냈을 때의 모습
  function review(q) {
    const L = q.lab, last = L.last; if (!last) return;
    clearMap(); svg.classList.toggle("lv1", !!L.s.groupLv);
    st = { q, s: L.s, items: last.items, res: new Map(), tries: new Map(), sel: null, rev: true };
    stage(L.s, []); fitView(); // 맞춘 보기(비켜 둔 이름표 자리 포함)를 먼저 정한 뒤 이름표를 붙임
    last.items.forEach((it) => { const r = last.res.get(it.key); if (!r) return; st.res.set(it.key, r); paintNode(it, r.ok ? (r.t ? "g2" : "g1") : "lab-miss"); const a = at(it), g = tag(it.name, a.x, a.y, r.ok ? (r.t ? "mid" : "ok") : ""); g.dataset.k = it.key; });
    layout(); watch();
  }
  function pool() {
    const s = range(); if (!s || s.nodes.length < 2) return [];
    const its = shuffle(s.nodes.slice()), n = Math.min(its.length, PER * SHEETS), k = Math.ceil(n / PER), out = [];
    for (let i = 0, o = 0; i < k; i++) {
      const m = Math.floor(n / k) + (i < n % k ? 1 : 0), items = its.slice(o, o + m); o += m;
      out.push({ title: s.name, sub: `이름표 ${m}개`, groupLv: s.groupLv, groups: [[]], label: `${s.name} ${i + 1}장`, key: "lab" + s.key + "." + i,
        askText: "이름표를 고르고 칠해진 제자리를 눌러요. 끌어다 놓아도 돼요.", lab: { s, items } });
    }
    return out;
  }
  return {
    rounds: SHEETS, free: true, fresh: true, wait: true, unitWord: "장", // wait: 장이 끝나면 '다음 문제'를 기다림(지도 누름은 click 이 맡음)
    pool, ask, click, clickNone, skip, review,
    groupOk: (g) => unitsOf(g.c).filter(isQuiz).length > 4,
    // 키보드 화살표가 건너뛸 자리: 이번 장의 곳은 이름표 자리(제 땅 안), 그 밖은 본체의 landAt
    kbAt(u) { const n = G.on && st && nodeOf(u); return n && inSheet(n) ? pt(n) : null; },
    // 판이 끝남(끝까지·그만하기): 이름표 줄·끌던 이름표·지켜보기를 치움. 칠·이름표는 본체가 지도를 비울 때(clearMap) 함께 지워짐
    cleanup() {
      stop(); drag = null; if (ghost) { ghost.remove(); ghost = null; }
      const ao = $("#ansOpts"); ao.onclick = ao.onpointerdown = ao.onpointermove = ao.onpointerup = ao.onpointercancel = null; ao.innerHTML = "";
      const pr = document.querySelector("#play .prompt"); if (pr) pr.classList.remove("lab-tight");
      if (st) st.rev = false;
      if (M) home = { x: 0, y: 0, width: M.w, height: M.h };
    },
    // 결과 아래 한 줄: 한 차례로 한 장마다 붙인 이름표 수(장 이름은 섞인 차례라 쓰지 않음)
    note: (log) => (log.length ? "장마다 붙인 이름표: " + log.map((l, i) => `${i + 1}장 ${l.sub ? `${l.sub.ok}/${l.sub.n}` : "-"}`).join(" · ") : ""),
    range, at, pt, layout, nearSmall, PER, SHEETS, // 시험용(scope 는 본체가 부르는 이름이라 쓰지 않음)
    legend: '<span><i class="k-lab-to"></i>붙일 곳</span><span><i class="k-ok"></i>한 번에</span><span><i class="k-mid"></i>늦게</span>',
    how: "진행판에서 이름표를 하나 고르고, 지도에서 칠해진 제자리를 눌러 붙여요. 이름표를 끌어다 지도에 놓아도 돼요. 이름표마다 기회는 세 번이에요(100·50·20점). 한 판에 지도를 석 장까지, 한 장에 이름표를 여섯 개까지 붙여요. 아주 작은 곳은 그 둘레를 눌러도 돼요. 키보드로는 Tab 키로 이름표를 골라 Enter, 다시 Tab 키로 지도로 가서 화살표로 옮겨 Enter를 눌러요.",
  };
})();
