// 지도 마스터 코리아 — 본체(지도 그리기·게임 진행·화면 전환).
// 2026-12-15 index.html 안에 있던 스크립트를 그대로 옮긴 파일이에요. 배포 때 보안 머리말(CSP)로
// '문서 안에 적힌 스크립트는 실행 금지'를 걸 수 있게 하려는 것이라, index.html 에 <script>…</script> 로
// 코드를 직접 적지 마세요(시험 tests/csp_test.js 가 막아요). 맨 위 const 들은 다른 파일(js/*.js)에서도 이름 그대로 써요.
"use strict";
// ───────── 준비 ─────────
// 지도집(atlas): 우리나라(data/korea.js)·세계(data/world.js)가 같은 꼴 — 묶음(groups: 시도·대륙) → 단위(units: 시군구·나라)
// 세계 지도는 처음 쓸 때 불러옴
const NS = "http://www.w3.org/2000/svg";
const $ = (s) => document.querySelector(s);
const el = (t, a = {}) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); return e; };
// store(기록·설정 저장)는 js/account.js가 만듦: 로그인하면 내 기록을 계정별로 따로 담음
let M = null, unitBy = {}, groupBy = {}, groupByName = {}, nameCount = {}, members = {};
const isQuiz = (x) => x.quiz !== false; // 세계 지도에는 문제로 내지 않는 작은 곳·속령이 있음

// 못 불러왔을 때의 「다시 시도」(13번 ③): 실패하면 약속(Promise)을 거부하지 않고 기다려요. 「다시 시도」를 눌러 불러오면 그때 이어서 풀려
//   → 부른 쪽(openGame·setAtlas…)이 그대로 이어 가요. 화면을 바꾸거나(show) 다른 지도를 불러 달라고 하면 기다리던 것은 버려요(나간 화면에 뒤늦게 그리지 않게).
//   첫 화면에서 불리는 코드는 지도(M)가 없을 때도 돌아야 하는 규칙(DEVNOTES 8절)대로, 여기서는 M 을 읽지 않아요.
let loadRetry = null;
function loadFailPaint(fail) {
  $("#loading").querySelector(".boot-bar").hidden = fail; $("#loadingTip").hidden = fail; $("#loadRetry").hidden = !fail;
}
function loadGiveUp() { if (!loadRetry) return; loadRetry = null; loadFailPaint(false); $("#loading").hidden = true; }
$("#loadRetry").onclick = () => { if (loadRetry) loadRetry(); };
function loadAtlas(id) {
  if (window.ATLAS && window.ATLAS[id]) return Promise.resolve(window.ATLAS[id]);
  return new Promise((ok) => {
    const src = id.startsWith("dong") ? `data/dong/${id.slice(4)}.js` : `data/${id}.js`;
    const attempt = () => {
      loadRetry = attempt; loadFailPaint(false);
      $("#loadingMsg").textContent = "지도를 불러오는 중이에요"; $("#loadingTip").textContent = pickTip().t; $("#loading").hidden = false;
      const s = document.createElement("script"); s.src = src;
      s.onload = () => { if (loadRetry === attempt) loadRetry = null; $("#loading").hidden = true; ok(window.ATLAS[id]); };
      s.onerror = () => {
        s.remove(); if (loadRetry !== attempt) return; // 그 사이 다른 것을 불러 달라고 했으면 그쪽이 맡아요
        [$("#loadingMsg"), $("#bootMsg")].forEach((m) => m && (m.textContent = "지도를 불러오지 못했어요. 인터넷을 확인하고 「다시 시도」를 눌러 주세요.")); loadFailPaint(true);
        const rb = $("#loadRetry"); if (document.body.dataset.screen !== "home") rb.focus({ preventScroll: true });
      };
      document.head.appendChild(s);
    };
    attempt();
  });
}
async function useAtlas(id) {
  if (M && M.id === id) return;
  const A = await loadAtlas(id);
  M = A;
  unitBy = Object.fromEntries(A.units.map((u) => [u.c, u]));
  groupBy = Object.fromEntries(A.groups.map((g) => [g.c, g]));
  groupByName = Object.fromEntries(A.groups.map((g) => [g.n, g]));
  nameCount = {}; members = {};
  A.units.forEach((u) => { nameCount[u.n] = (nameCount[u.n] || 0) + 1; (members[u.g] = members[u.g] || []).push(u); });
  drawAtlas();
}
const unitsOf = (g) => members[g] || [];

// ───────── 지도 그리기 ─────────
const svg = $("#map");
let gUnits, gTags, gMain, gUnder, WRAP = 0, wrapUse = []; // gUnder: 땅 아래에 그리는 표시(바다 정답 자리 등)
// 세계 지도는 좌우가 이어지게: 지도 전체(gMain)를 왼쪽·오른쪽에 한 벌씩 복사(<use>)해 그림.
// 복사본은 원본의 색·이름표 바뀜을 그대로 따라 그림. 화면 가운데가 끝을 넘으면 한 바퀴(WRAP) 돌려 놓음
function drawAtlas() {
  svg.innerHTML = "";
  svg.setAttribute("aria-label", M.name + " 지도"); svg.setAttribute("class", "atlas-" + M.id);
  gMain = el("g", { id: "atlas-main" }); svg.append(gMain);
  gUnits = el("g");
  M.units.forEach((u) => { u.el = el("path", { d: u.d, class: "u", "data-c": u.c }); u.bb = null; gUnits.appendChild(u.el); });
  gUnder = el("g", { class: "under" });
  // 해안선(coast)은 땅 '아래'에 깔아요: 굵은 선의 안쪽 절반은 땅이 덮고 바깥 절반만 바다 위에 보여서, 채점 색(초록·노랑·빗금·주홍)을 가리지 않아요. 누름은 받지 않아요(css: pointer-events none)
  gMain.append(...(M.coast ? [el("path", { d: M.coast, class: "coast" })] : []), gUnder, gUnits, el("path", { d: M.uline, class: "uline" }), el("path", { d: M.sline, class: "sline" }));
  M.marks.forEach((m) => {
    const g = el("g", { class: "mark" });
    g.append(el("circle", { cx: m.x, cy: m.y, r: 4 }));
    const t = el("text", { x: m.x, y: m.y, "text-anchor": "middle", "data-fs": 13, "data-ay": m.y, "data-off": 9 });
    t.textContent = m.n; g.append(t); gMain.append(g);
  });
  gTags = el("g"); gMain.append(gTags);
  WRAP = M.id === "world" ? M.w : 0;
  wrapUse = WRAP ? [-WRAP, WRAP].map((dx) => { const u = el("use", { href: "#atlas-main", x: dx, "data-dx": dx }); svg.append(u); return u; }) : [];
  gMain.setAttribute("class", svg.getAttribute("class"));
  vb = { x: 0, y: 0, w: M.w, h: M.h }; req = null; home = { x: 0, y: 0, width: M.w, height: M.h };
}

// 화면 비율에 맞춘 보기 영역(viewBox)
let vb = { x: 0, y: 0, w: 1000, h: 1000 }, home = { x: 0, y: 0, width: 1000, height: 1000 };
let atHome = false; // 지금 화면이 '전체 보기'(fitHome이 맞춘 그대로)인지. 손으로 옮기거나 확대하면 거짓
// 마지막으로 '여기를 보여 달라'고 한 상자(fitBox 가 받은 범위, 손으로 확대·끌기를 한 뒤의 화면). 지도 칸 크기가 바뀌면 여기서부터 다시 맞춰요(refit).
// setVB 는 화면 비율에 맞추느라 vb 의 한쪽을 늘리기만 해서, 이미 늘어난 vb 에서 또 맞추면 진행판 높이가 바뀔 때마다 지도가 조금씩 작아졌어요.
let req = null;
// 글자 크기 설정(「가」 단추)의 배율. 지도 위 이름표도 같은 배율로 키움(진행판은 css zoom 으로 커짐). paintView()가 바꿔요
let UIZ = 1; function uiZoom() { return UIZ; }
const HOME_PAD = 0.03, COVER_GAP = 8; // 전체 보기의 둘레 여백(범위 크기에 대한 비율), 지도 위 단추와 누를 자리 사이에 둘 틈(px)
function aspect() { const r = svg.getBoundingClientRect(); return r.width / Math.max(1, r.height); }
function setVB() {
  if (!M) return;
  const R0 = svg.getBoundingClientRect(); if (!R0.width || !R0.height) return; // 지도 칸이 안 보일 때(인쇄 중 등)는 그대로 둠. 크기 0 으로 셈하면 vb 가 Infinity·NaN 이 되어 다시 보일 때 지도가 사라져요
  const ar = aspect(); const cx = vb.x + vb.w / 2, cy = vb.y + vb.h / 2;
  if (vb.w / vb.h > ar) vb.h = vb.w / ar; else vb.w = vb.h * ar;
  // 세계 지도: 화면 폭이 지구 한 바퀴(지도 가로 하나)를 넘지 않게. 넘으면 같은 나라가 두 번 보임(선생님 제보 12-09)
  // 우리나라 지도는 진행판 밑까지 이어져 보이지만(css: #map overflow visible), 세계 지도는 지도 칸 안에만 그림(밖까지 그리면 같은 나라가 또 보이거나 진행판에 가려짐)
  svg.style.overflow = WRAP ? "hidden" : "";
  if (WRAP && vb.w > WRAP) { vb.w = WRAP; vb.h = WRAP / ar; }
  vb.x = cx - vb.w / 2; vb.y = cy - vb.h / 2;
  if (WRAP) { // 좌우 이어 붙이기: 가운데가 지도 밖이면 한 바퀴 돌림, 복사본은 화면이 끝을 넘을 때만 켬(휴대폰 성능)
    const mid = vb.x + vb.w / 2;
    if (mid < 0) vb.x += WRAP; else if (mid >= WRAP) vb.x -= WRAP;
    wrapUse[0].style.display = vb.x < 0 ? "" : "none"; wrapUse[1].style.display = vb.x + vb.w > WRAP ? "" : "none";
  }
  svg.setAttribute("viewBox", `${vb.x} ${vb.y} ${vb.w} ${vb.h}`);
  // 글씨·표시는 확대해도 화면에서 늘 같은 크기(화면 1픽셀 = upp 지도 단위)
  const upp = vb.w / Math.max(1, svg.clientWidth);
  svg.querySelectorAll(".pin").forEach((c) => c.setAttribute("r", c.dataset.r * upp));
  svg.querySelectorAll(".mark text, .tag text, .glab").forEach((t) => {
    t.setAttribute("font-size", t.dataset.fs * UIZ * upp);
    t.setAttribute("y", t.dataset.ay - t.dataset.off * upp);
    t.setAttribute("stroke-width", 3 * UIZ * upp);
  });
  svg.querySelectorAll(".mark circle").forEach((c) => { c.setAttribute("r", 4 * upp); c.setAttribute("stroke-width", 1.2 * upp); });
  declutter(upp); paintKb();
}
// 이름표가 서로 겹치면 뒤에 온 것을 아래로 한 줄씩 내림(가까운 곳 여러 개에 이름표를 붙이는 게임: 순서대로 놓기·연표 등)
function declutter(upp) {
  if (!gTags) return; const T = [...gTags.querySelectorAll(".tag text")]; if (T.length < 2 || T.length > 14) return;
  const boxes = [];
  T.forEach((t) => {
    if (t.dataset.off0 == null) t.dataset.off0 = t.dataset.off;
    let off = +t.dataset.off0, b = null;
    for (let k = 0; k < 6; k++) {
      t.setAttribute("y", t.dataset.ay - off * upp); b = t.getBBox();
      if (!boxes.some((o) => b.x < o.x + o.width && o.x < b.x + b.width && b.y < o.y + o.height && o.y < b.y + b.height)) break;
      off = k === 0 ? -(+t.dataset.fs * UIZ) - 4 : off - (+t.dataset.fs * UIZ + 3); // 처음엔 점 아래로, 그래도 겹치면 한 줄씩 더 아래
    }
    t.dataset.off = off; boxes.push(b);
  });
}
function fitBox(b, pad = 0.08) {
  atHome = false;
  vb = { x: b.x - b.width * pad, y: b.y - b.height * pad, w: b.width * (1 + 2 * pad), h: b.height * (1 + 2 * pad) };
  req = { ...vb }; setVB();
}
// 전체 보기: 범위(home)에 맞춤. 범위에 '누를 자리'(home.pts: [{ x, y }], 지도 좌표)가 딸려 있으면 그 자리들이 지도 위 단추에 가려지지 않게 맞춤(clearFit)
function fitHome() { fitBox(home, HOME_PAD); if (home.pts && home.pts.length) clearFit(); atHome = true; }
// 지도 위에 얹힌 것들이 가리는 화면 자리(지도 칸 안쪽만, 둘레에 COVER_GAP px 여유): 확대 단추, 글자·소리 단추, 범례, 진행판이 지도를 덮은 곳(휴대폰은 아래쪽 띠)
function mapCovers() {
  const R = svg.getBoundingClientRect(), out = [];
  [...document.querySelectorAll(".zoom, #viewBtn, #soundBtn, #legend"), $("#panel")].forEach((e) => {
    const r = e.getBoundingClientRect(); if (!r.width || !r.height) return;
    const x1 = Math.max(R.left, r.left - COVER_GAP), y1 = Math.max(R.top, r.top - COVER_GAP), x2 = Math.min(R.right, r.right + COVER_GAP), y2 = Math.min(R.bottom, r.bottom + COVER_GAP);
    if (x1 < x2 && y1 < y2) out.push([x1, y1, x2, y2]);
  });
  return out;
}
// 누를 자리(home.pts)가 단추 밑에 깔리지 않는 보기를 찾음(휴대폰의 「이웃은 다른 색」: 지도 오른쪽의 확대 단추 밑에 깔린 곳은 지도를 밀기 전에는 칠할 수 없었음).
// 범위를 지도 칸 안에 둔 채로 ① 남는 자리 안에서 옮겨 보고 ② 그래도 가려지면 4%씩, 60%까지 줄여 가며 다시 옮겨 봄.
// 가려지는 자리가 가장 적은 것 → 가장 크게 보이는 것 → 가운데에 가장 가까운 것 차례로 고름. 다 못 비키면 가장 덜 가려지는 보기
function clearFit() {
  const R = svg.getBoundingClientRect(), cov = mapCovers(); if (!cov.length || R.width < 2 || R.height < 2) return;
  const cx = home.x - home.width * HOME_PAD, cy = home.y - home.height * HOME_PAD, cw = home.width * (1 + 2 * HOME_PAD), ch = home.height * (1 + 2 * HOME_PAD);
  const k0 = Math.min(R.width / cw, R.height / ch), N = 16; // k: 지도 1단위가 화면에서 몇 px인지
  const hit = (x, y) => cov.some((c) => x > c[0] && x < c[2] && y > c[1] && y < c[3]);
  let best = null;
  for (let s = 1; s > 0.595 && !(best && !best.bad); s -= 0.04) {
    const k = k0 * s; if (WRAP && R.width / k > WRAP) break; // 세계 지도는 지구 한 바퀴보다 넓게 못 봄(setVB)
    const rx = R.width - cw * k, ry = R.height - ch * k, mx = Math.min(12, rx / 2), my = Math.min(12, ry / 2); // 남는 자리(px)와, 범위가 지도 칸 끝에 바짝 붙지 않게 남길 틈
    for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) {
      const ox = mx + ((rx - 2 * mx) * i) / N, oy = my + ((ry - 2 * my) * j) / N, off = (ox - rx / 2) ** 2 + (oy - ry / 2) ** 2;
      let bad = 0; for (const p of home.pts) if (hit(R.left + ox + (p.x - cx) * k, R.top + oy + (p.y - cy) * k)) bad++;
      if (!best || bad < best.bad || (bad === best.bad && s === best.s && off < best.off)) best = { bad, s, off, k, ox, oy };
    }
  }
  if (!best || (best.s === 1 && best.off < 0.01)) return; // 가운데 그대로가 가장 나음
  vb = { x: cx - best.ox / best.k, y: cy - best.oy / best.k, w: R.width / best.k, h: R.height / best.k }; req = { ...vb }; setVB();
}
function boxOf(paths) {
  let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
  paths.forEach((p) => { const b = p.getBBox(); x1 = Math.min(x1, b.x); y1 = Math.min(y1, b.y); x2 = Math.max(x2, b.x + b.width); y2 = Math.max(y2, b.y + b.height); });
  return { x: x1, y: y1, width: x2 - x1, height: y2 - y1 };
}
function toSvg(cx, cy) { return new DOMPoint(cx, cy).matrixTransform(svg.getScreenCTM().inverse()); }
const MIN_SPAN = 8;
function zoomAt(f, px, py) {
  // 가장 크게: 화면의 짧은 쪽에 지도 8단위까지. 가장 작게: 긴 쪽이 전체 지도의 1.6배까지
  const small = Math.min(vb.w, vb.h), big = Math.max(vb.w, vb.h);
  f = Math.min(Math.max(f, MIN_SPAN / small), (M.w * 1.6) / big, WRAP ? WRAP / vb.w : Infinity); // 세계 지도 가로 한계는 setVB가 진행판 자리까지 헤아려 다시 맞춤
  atHome = false;
  vb.x = px - (px - vb.x) * f; vb.y = py - (py - vb.y) * f; vb.w *= f; vb.h *= f; setVB(); req = { ...vb };
}
function zoomCenter(f) { zoomAt(f, vb.x + vb.w / 2, vb.y + vb.h / 2); }
$("#zIn").onclick = () => zoomCenter(0.7);
$("#zOut").onclick = () => zoomCenter(1 / 0.7);
$("#zFit").onclick = fitHome;
// 지도 칸 크기가 바뀌면(휴대폰: 안내 글이 생기거나 사라져 진행판 높이가 달라짐, 화면 돌리기, 글자 크기 바꾸기) 보기 영역을 다시 맞춤.
// 누를 자리가 딸린 전체 보기(home.pts)를 그대로 보고 있었다면 단추에 가려지지 않게 처음부터 다시 맞추고,
// 아니면 보여 달라고 했던 상자(req)에서 다시 맞춤(늘어난 vb 에서 또 늘리지 않게)
function refit() { if (atHome && home.pts) return fitHome(); if (req) vb = { ...req }; setVB(); }
new ResizeObserver(refit).observe(svg);
// 지도 표시 상태(lv1: 묶음 단계, play: 문제 중, atlas-world 등)를 복사되는 묶음(gMain)에도 똑같이 달아 둠.
// 복사본(<use>) 안에서는 바깥 svg의 class를 보는 CSS(.lv1 .uline 등)가 안 맞아서
new MutationObserver(() => gMain && gMain.setAttribute("class", svg.getAttribute("class") || "")).observe(svg, { attributes: true, attributeFilter: ["class"] });

// 끌기·확대(마우스, 터치 두 손가락)
const ptrs = new Map(); let moved = 0, pinch0 = null;
svg.addEventListener("pointerdown", (e) => {
  svg.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (ptrs.size === 1) moved = 0;
  if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch0 = Math.hypot(a.x - b.x, a.y - b.y); moved = 99; }
});
svg.addEventListener("pointermove", (e) => {
  if (!ptrs.has(e.pointerId)) { hover(e); return; }
  const last = ptrs.get(e.pointerId); const dx = e.clientX - last.x, dy = e.clientY - last.y;
  ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (ptrs.size === 1) {
    moved += Math.abs(dx) + Math.abs(dy);
    if (moved > 6) { svg.classList.add("drag"); atHome = false; const k = vb.w / svg.getBoundingClientRect().width; vb.x -= dx * k; vb.y -= dy * k; setVB(); req = { ...vb }; }
  } else if (ptrs.size === 2 && pinch0) {
    const [a, b] = [...ptrs.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y);
    const c = toSvg((a.x + b.x) / 2, (a.y + b.y) / 2); zoomAt(pinch0 / d, c.x, c.y); pinch0 = d;
  }
});
function endPtr(e) {
  if (!ptrs.has(e.pointerId)) return;
  ptrs.delete(e.pointerId); svg.classList.remove("drag");
  if (ptrs.size === 0 && moved <= 6) clickAt(e.clientX, e.clientY);
  if (ptrs.size < 2) pinch0 = null;
}
svg.addEventListener("pointerup", endPtr);
svg.addEventListener("pointercancel", (e) => { ptrs.delete(e.pointerId); pinch0 = null; });
svg.addEventListener("wheel", (e) => { e.preventDefault(); const c = toSvg(e.clientX, e.clientY); zoomAt(Math.exp(e.deltaY * 0.0015), c.x, c.y); }, { passive: false });
document.addEventListener("dblclick", (e) => e.preventDefault()); // 아이패드 두 번 눌러 확대 막기

function unitAt(cx, cy) {
  const t = document.elementFromPoint(cx, cy);
  if (t && WRAP && t.tagName === "use") { const p = toSvg(cx, cy); return unitAtPoint(p.x - +t.dataset.dx, p.y); } // 복사본을 누름
  const p = t && t.closest && t.closest("path.u");
  return p && !p.classList.contains("off") ? unitBy[p.dataset.c] : null;
}
// 지도 좌표 (x, y)가 들어 있는 단위(복사본을 눌렀을 때 원본 좌표로 되돌려 찾음)
function unitAtPoint(x, y) {
  const pt = new DOMPoint(x, y);
  for (const u of M.units) {
    if (u.el.classList.contains("off")) continue;
    const b = u.bb || (u.bb = u.el.getBBox());
    if (x >= b.x && x <= b.x + b.width && y >= b.y && y <= b.y + b.height && u.el.isPointInFill(pt)) return u;
  }
  return null;
}
// 그 곳(u)을 틀림없이 누를 수 있는 자리 { x, y }(지도 좌표). 이름표 자리(u.x, u.y)가 제 땅 안이고 겹쳐 그려진 다른 곳의 땅이 아니면 그 자리 그대로.
// 아니면(굽은 땅·둘로 나뉜 땅·섬이 딸린 땅: 사천시는 바다, 베트남은 라오스, 노르웨이는 스웨덴에 이름표 자리가 떨어짐) 제 땅 안에서 테두리와 가장 먼 눈금 점.
// 키보드 화살표가 건너뛸 자리로 씀: 이름표 자리로 건너뛰면 Enter가 이웃 땅이나 바다를 눌렀음. 한 번 셈하면 그 곳에 적어 둠(u.land)
function landAt(u) {
  if (u.land) return u.land;
  const mine = (x, y) => { // 이 점이 이 곳의 땅 안이고, 다른 곳의 땅 안은 아닌지
    const pt = new DOMPoint(x, y); if (!u.el.isPointInFill(pt)) return false;
    for (const v of M.units) { if (v === u) continue; const b = v.bb || (v.bb = v.el.getBBox()); if (x >= b.x && x <= b.x + b.width && y >= b.y && y <= b.y + b.height && v.el.isPointInFill(pt)) return false; }
    return true;
  };
  if (mine(u.x, u.y)) return (u.land = { x: u.x, y: u.y });
  const b = u.bb || (u.bb = u.el.getBBox()); let best = null;
  for (let n = 28; n <= 112 && !best; n *= 2) { // 눈금(긴 쪽을 n칸)에 땅이 하나도 안 걸리면(넓은 바다에 흩어진 작은 섬들) 더 잘게
    const st = Math.max(b.width, b.height, 1e-6) / n, nx = Math.max(1, Math.ceil(b.width / st)), ny = Math.max(1, Math.ceil(b.height / st)), W = nx + 2, d = new Float32Array(W * (ny + 2)); // 둘레 한 칸은 바깥(0)
    for (let j = 1; j <= ny; j++) for (let i = 1; i <= nx; i++) d[j * W + i] = mine(b.x + (i - 0.5) * st, b.y + (j - 0.5) * st) ? 1e9 : 0;
    // 바깥까지의 거리(칸 수, 대각선은 1.4)를 앞·뒤 두 번 훑어 셈
    for (let j = 1; j <= ny; j++) for (let i = 1; i <= nx; i++) { const k = j * W + i; if (d[k]) d[k] = Math.min(d[k], d[k - 1] + 1, d[k - W] + 1, d[k - W - 1] + 1.4, d[k - W + 1] + 1.4); }
    for (let j = ny; j >= 1; j--) for (let i = nx; i >= 1; i--) { const k = j * W + i; if (d[k]) d[k] = Math.min(d[k], d[k + 1] + 1, d[k + W] + 1, d[k + W + 1] + 1.4, d[k + W - 1] + 1.4); }
    for (let j = 1; j <= ny; j++) for (let i = 1; i <= nx; i++) { // 가장 깊은 칸. 같으면 이름표 자리와 가까운 칸
      const v = d[j * W + i]; if (!v) continue;
      const x = b.x + (i - 0.5) * st, y = b.y + (j - 0.5) * st, far = (x - u.x) ** 2 + (y - u.y) ** 2;
      if (!best || v > best.v || (v === best.v && far < best.far)) best = { v, far, x, y };
    }
  }
  return (u.land = best ? { x: best.x, y: best.y } : { x: u.x, y: u.y });
}
// 묶음(시도·대륙) 단위 문제는 묶음 전체를 한꺼번에 밝힘
let hotGroup = null;
function hover(e) {
  if (!G.on || !cur() || !cur().groupLv) return;
  const u = unitAt(e.clientX, e.clientY); const g = u ? u.g : null;
  if (g === hotGroup) return;
  if (hotGroup) unitsOf(hotGroup).forEach((x) => x.el.classList.remove("hot"));
  hotGroup = g; if (g) unitsOf(g).forEach((x) => x.el.classList.add("hot"));
}
svg.addEventListener("pointerleave", () => { if (hotGroup) unitsOf(hotGroup).forEach((x) => x.el.classList.remove("hot")); hotGroup = null; });

// 키보드로 지도 고르기: 지도에 초점을 두고 화살표로 표시(동그라미)를 옮기고 Enter·Space로 누름. +/-로 확대·축소, 0으로 전체 보기
// 화살표는 그 방향에서 가장 가까운 곳(시군구·나라)의 가운데로 건너뜀. Shift+화살표는 조금씩(자연 지형·위경도처럼 빈 곳을 짚을 때)
let kb = null; const kbCur = document.createElement("div"); kbCur.className = "kbcur"; kbCur.hidden = true; document.body.append(kbCur);
function paintKb() {
  if (kbCur.hidden || !kb) return;
  const p = new DOMPoint(kb.x, kb.y).matrixTransform(svg.getScreenCTM());
  kbCur.style.left = p.x + "px"; kbCur.style.top = p.y + "px";
}
svg.setAttribute("tabindex", "0");
svg.addEventListener("focus", () => {
  if (!svg.matches(":focus-visible")) return;
  if (!kb || kb.x < vb.x || kb.x > vb.x + vb.w || kb.y < vb.y || kb.y > vb.y + vb.h) kb = { x: vb.x + vb.w / 2, y: vb.y + vb.h / 2 };
  kbCur.hidden = false; paintKb();
});
svg.addEventListener("blur", () => { kbCur.hidden = true; });
svg.addEventListener("pointerdown", () => { kbCur.hidden = true; });
svg.addEventListener("keydown", (e) => {
  const D = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key];
  if (!kb) kb = { x: vb.x + vb.w / 2, y: vb.y + vb.h / 2 };
  if (D) {
    e.preventDefault(); kbCur.hidden = false;
    const upp = vb.w / Math.max(1, svg.clientWidth); let best = null;
    const at = G.on && ENG().kbAt; // 건너뛸 자리를 엔진이 정하는 게임(이웃은 다른 색: 기호 자리). 그 밖에는 그 곳을 틀림없이 누를 수 있는 자리(landAt)
    if (!e.shiftKey && M) for (const u of M.units) { // 그 방향 ±50° 안에서 가장 가까운 곳
      if (u.el.classList.contains("off")) continue;
      const t = (at && at(u)) || landAt(u), dx = t.x - kb.x, dy = t.y - kb.y, d = Math.hypot(dx, dy), along = dx * D[0] + dy * D[1];
      if (d < 3 * upp || along < d * 0.64 || t.x < vb.x || t.x > vb.x + vb.w || t.y < vb.y || t.y > vb.y + vb.h) continue;
      if (!best || d < best.d) best = { d, x: t.x, y: t.y };
    }
    const step = (e.shiftKey ? 6 : 28) * upp;
    kb = best ? { x: best.x, y: best.y } : { x: Math.min(vb.x + vb.w, Math.max(vb.x, kb.x + D[0] * step)), y: Math.min(vb.y + vb.h, Math.max(vb.y, kb.y + D[1] * step)) };
    paintKb();
  } else if (e.key === "Enter" || e.key === " ") {
    e.preventDefault(); kbCur.hidden = false; paintKb();
    const p = new DOMPoint(kb.x, kb.y).matrixTransform(svg.getScreenCTM()); lastPt = { x: p.x, y: p.y, t: performance.now() }; clickAt(p.x, p.y);
  } else if (e.key === "+" || e.key === "=") { zoomAt(0.7, kb.x, kb.y); }
  else if (e.key === "-" || e.key === "_") { zoomAt(1 / 0.7, kb.x, kb.y); }
  else if (e.key === "0") { fitHome(); }
});

// 지도 위 이름표
// kind: ok(○ 맞힘) · mid(△ 늦게 맞힘) · bad(✕ 틀림·놓침) — 색을 못 가려도 기호로 알 수 있게
const TAG_MARK = { ok: "○ ", mid: "△ ", bad: "✕ " };
function tag(text, x, y, kind, ms) {
  text = (TAG_MARK[kind] || "") + text;
  if (WRAP) x = ((x % WRAP) + WRAP) % WRAP; // 복사본 쪽을 눌렀어도 원본 자리에 붙이면 복사본에도 보임
  const g = el("g", { class: "tag " + (kind || "") }); const t = el("text", { x, y, "text-anchor": "middle", "data-fs": 14, "data-ay": y, "data-off": 10 });
  t.textContent = text; g.append(t); gTags.append(g); setVB();
  if (ms) setTimeout(() => g.remove(), ms);
  return g;
}

// ───────── 소리(웹 오디오) ─────────
let actx = null, soundOn = store.get("sound", true);
function beep(notes, type = "sine") {
  if (!soundOn) return;
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    let t = actx.currentTime;
    notes.forEach(([f, d]) => {
      const o = actx.createOscillator(), g = actx.createGain(); o.type = type; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.18, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(g).connect(actx.destination); o.start(t); o.stop(t + d + 0.02); t += d * 0.85;
    });
  } catch {}
}
const sfx = { ok: () => beep([[660, 0.09], [990, 0.16]], "triangle"), no: () => beep([[196, 0.14], [165, 0.18]], "triangle"), end: () => beep([[523, 0.12], [659, 0.12], [784, 0.24]], "triangle"),
  tap: () => beep([[520, 0.04]], "triangle"), star: (i) => beep([[[784, 988, 1175][i] || 784, 0.16]], "triangle"), streak: () => beep([[784, 0.07], [988, 0.07], [1319, 0.16]], "triangle") };
// 소리 단추·소리 창(효과음·배경음 켜고 끄기)은 js/bgm.js 가 맡아요. 효과음 값만 여기서 주고받아요
window.SOUND = {
  get on() { return soundOn; },
  set on(v) { soundOn = !!v; store.set("sound", soundOn); },
  ctx() { try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); } catch {} return actx; }, // 배경음이 같은 오디오 문맥을 씀(아이폰 음량 조절용)
  tap: () => sfx.tap(),
};

// ───────── 게임 목록 (안 C: 놀이 방식으로 묶고, 교과서 연결은 수업 코스로) ─────────
// 첫 화면 세 갈래: 지도 탐험(놀이 묶음별 모든 게임) · 교과서 탐구(수업 코스) · 역사 탐방(시대별)
// 새 게임은 GAMES에 한 줄 넣으면 '지도 탐험'의 그 놀이 묶음(kind)에 나와요.
//   engine: "name"(이름·단서 보고 찾기) | "quiz"(문제 읽고 찾기) | "fill"(이름 써서 채우기) | js/*.js의 엔진(hot, route, latlon, nbr, bigger, dist, puzzle, climate)
//   atlases: 고를 수 있는 지도("korea" 우리나라, "dong" 시도별 읍면동, "world" 세계). 하나면 지도 고르기를 감춤
//   clue: 단서 게임(shape 모양, flag 국기, capital 수도, where 칠한 곳, cho 초성) — js/shape.js의 답하는 방법(지도·보기·쓰기)을 씀
//   lvs: 고를 수 있는 단계(지도마다 다르면 함수). how: '어떻게 해요?' 글
const TABS = [
  { id: "play", title: "지도 탐험", desc: "놀이 방식을 골라 우리나라와 세계 지도를 누벼요" },
  { id: "course", title: "교과서 탐구", desc: "2022 개정 교육과정의 단원에 맞춰 골라 둔 코스예요. 단원 이름과 학기는 교과서에 따라 조금 다를 수 있어요" },
  { id: "hist", title: "역사 탐방", desc: "시대를 골라 역사의 현장을 지도에서 찾아요" },
];
const KINDS = [
  { id: "pos", title: "위치", desc: "지도에서 찾아 눌러요" },
  { id: "name", title: "이름", desc: "이름을 쓰거나 맞혀요" },
  { id: "clue", title: "추리", desc: "단서를 모아 좁혀 가요" },
  { id: "cmp", title: "비교", desc: "넓이·인구·거리·방위를 견주고 자료 지도를 읽어요" },
  { id: "puz", title: "퍼즐", desc: "조각을 맞추고 색을 칠해 지도를 완성해요" },
  { id: "day", title: "오늘의 문제", desc: "날마다 새로 나오는 문제" },
];
const KD = ["korea", "dong", "world"];
const GAMES = [
  { id: "find", kind: "pos", engine: "name", atlases: KD, title: "이름 찾기", desc: "이름을 보고 지도에서 찾아요. 시도부터 세계 나라까지." },
  { id: "quiz", kind: "pos", engine: "quiz", atlases: ["korea", "world"], themed: true, title: "문제로 찾기", desc: "국토·세계 지리, 특산물, 역사 문제를 읽고 지도에서 정답을 찾아요." },
  { id: "latlon", kind: "pos", engine: "latlon", atlases: ["korea", "world"], title: "위도·경도 찾기", desc: "위도와 경도를 보고 지도에서 그 자리를 콕 짚어요." },
  { id: "spot", kind: "pos", engine: "spot", atlases: ["korea", "world"], title: "자연 지형 찾기", desc: "산·강·평야·바다, 세계의 대양과 사막을 지도에서 짚어요." },
  { id: "memory", kind: "pos", engine: "memory", atlases: KD, title: "기억해서 찾기", desc: "칠한 곳의 이름과 자리를 외운 뒤 다시 찾아요." },
  { id: "nbr", kind: "pos", engine: "nbr", atlases: KD, lvs: () => (M.id === "world" ? [2, 3] : [1, 2, 3]), title: "이웃 모두 찾기", desc: "한 곳과 맞닿은 이웃을 지도에서 모두 찾아요." },
  { id: "fill", kind: "name", engine: "fill", atlases: KD, title: "빈 지도 채우기", desc: "생각나는 이름을 써서 빈 지도를 모두 채워요." },
  { id: "shape", kind: "name", engine: "name", clue: "shape", atlases: KD, title: "모양 보고 맞히기", desc: "땅 모양만 보고 어디인지 맞혀요." },
  { id: "where", kind: "name", engine: "name", clue: "where", atlases: KD, title: "칠한 곳 이름 맞히기", desc: "지도에 칠한 곳이 어디인지 이름을 고르거나 써요." },
  { id: "cho", kind: "name", engine: "name", clue: "cho", atlases: KD, title: "초성 보고 찾기", desc: "이름의 첫소리(ㄱ·ㄴ·ㄷ)만 보고 어디인지 맞혀요." },
  { id: "flagpick", kind: "name", engine: "flagpick", atlases: ["world"], title: "국기 고르기", desc: "지도에 칠한 나라의 국기를 보기 4개 중에서 골라요." },
  { id: "flag", kind: "name", engine: "name", clue: "flag", atlases: ["world"], lvs: () => [2, 3], title: "국기 보고 맞히기", desc: "국기를 보고 어느 나라인지 맞혀요." },
  { id: "capital", kind: "name", engine: "name", clue: "capital", atlases: ["world"], lvs: () => [2, 3], title: "수도 보고 맞히기", desc: "수도 이름을 보고 어느 나라인지 맞혀요." },
  { id: "rush", kind: "pos", engine: "rush", atlases: KD, note: (log) => `60초 동안 ${log.filter((l) => l.ok).length}곳을 찾았어요!${log.some((l) => !l.ok) ? ` (넘긴 곳 ${log.filter((l) => !l.ok).length}곳)` : ""}`, title: "60초 빨리 찾기", desc: "60초 동안 나오는 이름을 지도에서 최대한 많이 찾아요." },
  { id: "hot", kind: "clue", engine: "hot", atlases: KD, title: "숨은 고장 찾기", desc: "누른 곳이 숨은 곳과 가까울수록 붉게, 멀수록 파랗게 칠해져요." },
  { id: "route", kind: "clue", engine: "route", atlases: KD, lvs: () => (M.id === "world" ? [2, 3] : [1, 2, 3]), title: "이웃 따라 여행", desc: "맞닿은 곳만 지나서 목적지까지 가요. 짧을수록 점수가 높아요." },
  { id: "climate", kind: "clue", engine: "climate", atlases: ["korea", "world"], title: "기후 그래프 보고 찾기", desc: "기온·강수량 그래프를 보고 어느 도시인지 지도에서 찾아요." },
  { id: "twenty", kind: "clue", engine: "twenty", atlases: ["korea", "world"], title: "단서 모아 찾기", desc: "자리·넓이·이웃·첫 글자 단서를 하나씩 열며 숨은 곳을 찾아요." },
  { id: "between", kind: "clue", engine: "between", atlases: KD, title: "두 곳 사이 찾기", desc: "두 곳 모두와 맞닿은, 사이에 낀 곳을 찾아요." },
  { id: "season", kind: "clue", engine: "season", atlases: ["korea"], title: "계절과 날씨", desc: "기상청 자료 그래프를 읽고 계절별 날씨와 자연재해를 알아봐요." },
  { id: "bigger", kind: "cmp", engine: "bigger", atlases: ["korea", "world"], title: "어느 쪽이 더 넓을까", desc: "두 곳 중 더 넓은 곳, 사람이 더 많은 곳을 골라요." },
  { id: "dist", kind: "cmp", engine: "dist", atlases: ["korea", "world"], title: "거리 어림하기", desc: "두 곳 사이 직선거리가 약 몇 km인지 어림해요." },
  { id: "order", kind: "cmp", engine: "order", atlases: ["korea", "world"], title: "순서대로 놓기", desc: "네 곳을 넓이나 인구가 큰 차례로 줄 세워요." },
  { id: "top", kind: "cmp", engine: "top", atlases: ["korea", "world"], title: "으뜸 찾기", desc: "가장 넓은 곳, 인구가 가장 많은 곳을 지도에서 찾아요." },
  { id: "choro", kind: "cmp", engine: "choro", atlases: ["korea", "world"], title: "색깔 지도 읽기", desc: "인구를 색으로 나타낸 지도를 범례와 함께 읽어요." },
  { id: "dir", kind: "cmp", engine: "dir", atlases: ["korea", "world"], title: "방위 맞히기", desc: "한 곳에서 보면 다른 곳이 어느 쪽인지 4방위·8방위로 골라요." },
  { id: "cont", kind: "name", engine: "cont", atlases: ["world"], title: "어느 대륙일까", desc: "지도에 칠한 나라가 6대륙 중 어디에 있는지 골라요." },
  { id: "hemi", kind: "name", engine: "hemi", atlases: ["world"], title: "어느 반구일까", desc: "칠한 나라가 적도와 본초 자오선의 어느 쪽에 있는지 골라요." },
  { id: "belong", kind: "name", engine: "cont", atlases: ["korea"], title: "어느 시도일까", desc: "지도에 칠한 시군구가 어느 시도에 속하는지 골라요." },
  { id: "era", kind: "hist", icon: "clue", engine: "era", atlases: ["korea"], title: "어느 시대일까", desc: "유적·사건 이름과 지도 속 자리를 보고 일곱 시대 중 언제인지 골라요." },
  { id: "odd", kind: "hist", icon: "clue", engine: "odd", atlases: ["korea"], title: "시대가 다른 하나", desc: "역사의 현장 넷 가운데 시대가 다른 하나를 골라요. 셋은 같은 시대예요." },
  { id: "photo", kind: "hist", icon: "clue", engine: "photo", atlases: ["korea"], title: "사진으로 보는 역사", desc: "유적·유물 사진을 보고 이름이나 시대를 맞혀요. 답하면 지도에 그 자리가 나와요." },
  { id: "timeline", kind: "hist", icon: "clue", engine: "timeline", atlases: ["korea"], title: "연표 놓기", desc: "역사 속 네 가지 일을 일어난 차례대로 놓아요. 지도에 그 일이 일어난 곳이 나와요." },
  { id: "puzzle", kind: "puz", engine: "puzzle", atlases: KD, lvs: () => [1, 2], title: "지도 퍼즐", desc: "조각을 끌어 제자리에 놓아 지도를 완성해요." },
  { id: "color", kind: "puz", engine: "color", atlases: ["korea", "world"], note: (lg) => window.ENGINES.color.note(lg), title: "이웃은 다른 색", desc: "맞닿은 곳은 다른 색으로 지도를 칠해요." },
  { id: "label", kind: "puz", engine: "label", atlases: KD, lvs: () => [1, 2], note: (lg) => window.ENGINES.label.note(lg), title: "이름표 붙이기", desc: "이름표를 골라 빈 지도의 제자리에 붙여요." },
  { id: "pair", kind: "puz", engine: "pair", atlases: ["korea", "world"], note: (lg) => window.ENGINES.pair.note(lg), title: "짝 맞추기", desc: "카드를 두 장씩 뒤집어 이름과 땅 모양·국기·수도의 짝을 찾아요." },
  { id: "bingo", kind: "puz", engine: "bingo", atlases: ["korea", "world"], note: (lg) => window.ENGINES.bingo.note(lg), title: "지도 빙고", desc: "지도에 칠한 곳의 이름을 빙고 판에서 눌러 줄을 만들어요." },
  { id: "land", kind: "puz", engine: "land", atlases: ["korea", "world"], note: (lg) => window.ENGINES.land.note(lg), title: "땅따먹기 대결", desc: "두 팀이 번갈아 땅의 이름을 맞혀 지도를 차지해요. 전자칠판에서 함께 해요." },
  { id: "ox", kind: "cmp", engine: "ox", atlases: ["korea", "world"], title: "OX 지리 퀴즈", desc: "넓이·인구·이웃·방위를 말한 문장이 맞는지 ○·✕로 답해요." },
  { id: "words", kind: "name", engine: "words", atlases: ["korea", "world"], note: (lg) => window.ENGINES.words.note(lg), title: "지명 낱말 찾기", desc: "지도에 칠한 곳들의 이름을 글자판에서 찾아요." },
  { id: "swap", kind: "name", engine: "swap", atlases: ["korea", "world"], title: "바뀐 이름표 찾기", desc: "지도에 붙은 이름표 여섯 개 가운데 서로 바뀐 두 개를 찾아요." },
  { id: "trip", kind: "cmp", engine: "trip", atlases: ["korea"], title: "짧은 길 여행", desc: "출발지에서 네 곳을 모두 들르는 가장 짧은 차례를 찾아요." },
  { id: "cappin", kind: "pos", engine: "cappin", atlases: ["world"], title: "수도 콕 짚기", desc: "칠한 나라에서 수도가 있는 자리를 지도에 콕 짚어요." },
  { id: "arrive", kind: "pos", engine: "arrive", atlases: ["korea"], title: "방위와 거리로 찾기", desc: "출발한 곳에서 방위와 거리를 따라가면 닿는 곳을 찾아요." },
  { id: "jumble", kind: "name", engine: "jumble", atlases: ["korea", "world"], title: "섞인 글자 이름", desc: "글자가 뒤섞인 이름을 바로잡고 그곳을 지도에서 찾아요." },
  { id: "missing", kind: "name", engine: "missing", atlases: ["korea", "world"], title: "빠진 이름 찾기", desc: "이름 목록에서 빠진 한 곳을 지도에서 찾아요." },
  { id: "sort", kind: "name", engine: "sort", atlases: ["korea", "world"], title: "갈래 나누기", desc: "섞여 있는 이름들을 두 시도나 두 대륙으로 나눠요." },
  { id: "cross", kind: "clue", engine: "cross", atlases: ["korea"], title: "곧은 길이 지나는 곳", desc: "두 곳을 곧게 이은 길이 어디를 지나는지 맞혀요." },
  { id: "near", kind: "cmp", engine: "near", atlases: ["korea", "world"], title: "가장 가까운 곳", desc: "한 곳에서 가장 가까운 곳을 네 곳 가운데에서 골라요." },
  { id: "edge", kind: "cmp", engine: "edge", atlases: ["korea", "world"], title: "가장 북쪽은 어디", desc: "네 곳 가운데 가장 북쪽·남쪽·동쪽·서쪽에 있는 곳을 골라요." },
  { id: "gather", kind: "cmp", engine: "gather", atlases: ["korea", "world"], title: "인구 모으기", desc: "맞닿은 곳을 모아 인구의 합을 목표에 가깝게 맞춰요." },
  { id: "snake", kind: "puz", engine: "snake", atlases: ["korea", "world"], title: "한 번씩만 지나기", desc: "맞닿은 곳으로만 옮겨 가며, 간 곳은 다시 가지 않고 최대한 많이 지나요." },
  { id: "daily", kind: "day", engine: "name", daily: true, note: dailyNote, share: dailyShare, atlases: ["korea"], title: "오늘의 문제", desc: "날마다 새로 나오는 10문제예요. 모두 같은 문제를 풀고 결과를 나눠요." },
];
// 예전 주소(#product 등)는 문제로 찾기의 주제로
const GAME_ALIAS = { product: ["quiz", { theme: "product" }], histmap: ["quiz", { theme: "hist" }], local: ["quiz", { theme: "local" }] };
const gameBy = Object.fromEntries(GAMES.map((g) => [g.id, g]));
GAMES.filter((g) => g.clue).forEach((g) => Object.assign(g, { menu: shapeMenu, onStart: shapeStart, onAsk: g.clue === "where" ? whereAsk : shapeAsk, onDone: shapeDone }));
const ENG = () => (window.ENGINES && window.ENGINES[G.mode]) || {};
// 엔진·자료가 아직 없는 게임은 '준비 중'
const ready = (g) => !!g.engine && (!g.engine.match(/^(latlon|nbr|bigger|dist|puzzle|climate|dir|order|cont|spot|timeline|flagpick|rush|era|hemi|odd|photo|between|top|twenty|memory|color|label|pair|bingo|land|ox|words|swap|trip|cappin|arrive|jumble|missing|sort|cross|near|edge|gather|snake)$/) || !!(window.ENGINES && window.ENGINES[g.engine] && (!window.ENGINES[g.engine].ready || window.ENGINES[g.engine].ready())))
  && (!g.clue || g.clue === "shape" || clueReady(g.clue));

// 문제로 찾기의 주제: 내용은 게임이 아니라 주제로 고름(안 C)
const THEMES = [
  { id: "geo", title: "국토 지리", bank: () => (window.GEO_Q || []).concat(typeof hallBank === "function" ? hallBank() : []) },
  { id: "world", title: "세계 지리", bank: () => window.WORLD_Q || [] }, // 세계 지도(대륙·나라)에서 찾기
  { id: "product", title: "특산물", bank: productBank, scope: productScope, menu: productMenu, onFound: productFound, note: productNote,
    how: "특산물 이름을 보고 그 고장을 지도에서 눌러요. 맞히면 도감에 들어가요. '고장 이름 가리기'를 고르면 고장 이름 대신 지리 힌트(기후·땅)를 보고 찾아요. 한 문제에 기회는 세 번이에요." },
  { id: "hist", title: "역사의 현장", bank: () => (window.HIST_Q || []).map((q) => ({ ...q, cat: q.era })) },
  { id: "local", title: "우리 고장", bank: localBank, scope: localScope, menu: localMenu, teacher: true,
    how: "선생님이 만든 문제를 읽고 정답인 곳을 지도에서 눌러요. 선생님은 '새로 만들기'로 문제를 쓰고 정답 시군구·읍면동을 지도에서 눌러 고른 뒤 '저장하고 링크 만들기'를 누르면 돼요. 링크 안에 문제가 담겨 있어서 가입하거나 파일을 올릴 필요가 없어요." },
];
const themeBy = Object.fromEntries(THEMES.map((t) => [t.id, t]));
const TH = () => themeBy[G.theme] || THEMES[0];
// quiz 게임은 지금 주제의 꾸러미·설정을 씀
Object.assign(gameBy.quiz, {
  bank: () => TH().bank(), scope: () => TH().id + "." + (TH().scope ? TH().scope() : ""),
  onFound: (q) => (TH().onFound ? TH().onFound(q) : false), note: (lg) => (TH().note ? TH().note(lg) : ""),
  menu: (box) => { if (TH().menu) TH().menu(box); },
});

// ── 기록(별) ── 게임마다 받은 별(0~3)과 해 본 횟수를 한곳에 모아 둠. 나중에 계정·배지로 옮길 때 이 꼴 그대로 옮김
//   rec[게임 id] = { stars: 가장 많이 받은 별, plays: 끝까지 한 횟수, at: 마지막으로 한 날(ms) }
const starsOf = (ratio) => (ratio >= 0.9 ? 3 : ratio >= 0.6 ? 2 : 1);
const recAll = () => store.get("rec", {});
function recPlay(id, ratio) {
  const R = recAll(), r = R[id] || { stars: 0, plays: 0 }, st = starsOf(ratio);
  const up = st > r.stars; R[id] = { stars: Math.max(r.stars, st), plays: r.plays + 1, at: Date.now() }; store.set("rec", R);
  return { stars: st, up };
}
const starRow = (n, cls = "") => `<span class="starrow ${cls}" role="img" aria-label="별 ${n}개">${[0, 1, 2].map((i) => icon("star", i < n ? "on" : "")).join("")}</span>`;

// ── 첫 화면(허브) ──
// 게임 아이콘(Phosphor)과 놀이 묶음 색. 새 게임을 넣을 때 여기에 아이콘 이름 하나만 더하면 됨(tools/icons/build.py의 NAMES에도)
const GICON = { choro: "palette", season: "cloud-lightning", find: "magnifying-glass", quiz: "chat-circle-text", latlon: "crosshair", spot: "mountains", nbr: "circles-three-plus", fill: "pencil-simple-line", shape: "polygon", where: "paint-bucket",
  flagpick: "flag-banner", flag: "flag", capital: "bank", rush: "timer", hot: "thermometer-hot", route: "path", climate: "cloud-sun", bigger: "scales", dist: "ruler", order: "sort-ascending", dir: "compass",
  cont: "globe-hemisphere-east", hemi: "circle-half", belong: "tree-structure", era: "hourglass-medium", odd: "detective", timeline: "calendar-dots", puzzle: "puzzle-piece", daily: "calendar-star", photo: "camera",
  cho: "text-t", between: "intersect", top: "ranking", twenty: "list-magnifying-glass", memory: "brain", color: "paint-bucket", label: "tag", pair: "copy", bingo: "target", land: "crown", ox: "check-circle", words: "binoculars", swap: "shuffle", trip: "footprints",
  cappin: "map-pin", arrive: "compass", jumble: "shuffle", missing: "question", sort: "stack", cross: "path", near: "ruler", edge: "flag-checkered", gather: "users-three", snake: "footprints" };
const TAB_ICON = { play: "map-trifold", course: "books", hist: "scroll" };
const ATLAS_WORD = { korea: "우리나라", dong: "읍면동", world: "세계" };
const gicon = (g, cls = "") => `<span class="gicon ${cls}" data-k="${g.kind}" aria-hidden="true">${icon(GICON[g.id] || "map-pin")}</span>`;
// 게임 타일: 아이콘 + 이름 + 한 줄 설명 + 지도 종류·받은 별. p: 미리 고른 설정(주소 꼴), o: 이름·설명·오른쪽 글 바꾸기
function tile(g, p = "", o = {}) {
  const ok = ready(g), r = recAll()[g.id];
  const meta = o.meta != null ? o.meta : !ok ? "준비 중" : g.themed ? `주제 ${THEMES.length}가지` : g.atlases.map((a) => ATLAS_WORD[a]).join(" · ");
  return `<button class="gtile card" data-g="${g.id}" data-k="${o.kind || g.kind}" ${p ? `data-p="${p}"` : ""} ${ok ? "" : "disabled"}>${o.icon || gicon(g)}
    <b>${o.title || g.title}</b><small>${o.desc || g.desc}</small><span class="gmeta"><span>${meta}</span>${o.stars === false || !ok ? "" : starRow(r ? r.stars : 0)}</span></button>`;
}
let curTab = TABS.some((x) => x.id === store.get("tab")) ? store.get("tab") : TABS[0].id;
const DAYS = ["일", "월", "화", "수", "목", "금", "토"];
function paintHero() {
  const d = new Date(), day = store.get("daily." + todayKey()), daily = gameBy.daily, last = store.get("last", null), lg = last && gameBy[last.g] && ready(gameBy[last.g]) ? gameBy[last.g] : null;
  const R = recAll(), total = GAMES.filter(ready).length * 3, got = GAMES.reduce((n, g) => n + ((R[g.id] || {}).stars || 0), 0);
  $("#hubStars").innerHTML = `${icon("star")}<b>${got}</b><small>/ ${total}</small><span class="sr-only">모은 별</span>`;
  $("#meBtn").innerHTML = PROG.chip();
  const first = lg || gameBy.find; // 처음 온 학생에게는 이름 찾기를 권함
  $("#hero").innerHTML = `
    <button class="daily card" data-g="daily" ${ready(daily) ? "" : "disabled"}>
      <span class="eyebrow">${icon("calendar-star")}오늘의 문제 · ${d.getMonth() + 1}월 ${d.getDate()}일 ${DAYS[d.getDay()]}요일</span>
      <b class="daily-t">${day ? "오늘 문제를 풀었어요" : "오늘의 10문제"}</b>
      <span class="daily-s">${day ? `오늘 점수 ${day.score != null ? day.score + "점" : "기록됨"} · 다시 풀어 볼 수도 있어요` : "날마다 새로 나와요. 누가 풀어도 같은 문제예요."}</span>
      <span class="cta">${icon("play")}${day ? "다시 풀기" : "도전하기"}</span>
    </button>
    <button class="resume card" data-g="${first.id}" ${lg && last.p ? `data-p="${last.p}"` : ""}>
      <span class="eyebrow">${lg ? "이어서 하기" : "처음이라면 여기부터"}</span>
      ${gicon(first)}<b>${first.title}</b><small>${lg && last.sub ? last.sub : first.desc}</small>
      <span class="go-arrow" aria-hidden="true">${icon("caret-right")}</span>
    </button>
    <div class="tipcard"><span class="eyebrow">${icon("lightbulb")}알고 있나요?</span><p id="hubTip">${pickTip("fact").t}</p><button class="tip-more" id="tipMore">다른 것 보기</button></div>`;
}
function paintTabs() {
  paintHero();
  $("#tabs").innerHTML = TABS.map((t) => `<button class="tab" role="tab" id="tab-${t.id}" data-t="${t.id}" aria-selected="${t.id === curTab}" tabindex="${t.id === curTab ? 0 : -1}">${icon(TAB_ICON[t.id])}<span>${t.title}</span></button>`).join("");
  $("#groups").setAttribute("aria-labelledby", "tab-" + curTab);
  $("#tabDesc").textContent = TABS.find((x) => x.id === curTab).desc;
  if (curTab === "play") {
    // 놀이 묶음마다 색 띠 제목 + 게임 타일(할 수 있는 게임 먼저). 오늘의 문제는 맨 위 큰 칸에 있어 여기서는 뺌
    $("#groups").innerHTML = KINDS.filter((k) => k.id !== "day").map((k) => {
      const list = GAMES.filter((g) => g.kind === k.id).sort((a, b) => ready(b) - ready(a));
      return list.length ? `<section class="kind" data-k="${k.id}"><header class="kind-head"><h3>${k.title}</h3><p>${k.desc}</p><span class="kind-n">${list.length}가지</span></header>
        <div class="gtiles">${list.map((g) => tile(g)).join("")}</div></section>` : "";
    }).join("");
  } else if (curTab === "course") paintCourses();
  else paintHistTab();
}
// 교과서 탐구: 수업 코스(js/courses.js). 단계를 누르면 그 게임이 미리 고른 설정으로 열림. 끝낸 단계는 ✓
function paintCourses() {
  const done = store.get("courseDone", {});
  const terms = [...new Set((window.COURSES || []).map((c) => c.grade))];
  $("#groups").innerHTML = terms.map((t) => `<section class="term"><h3 class="term-h">${t}</h3><div class="courses">${COURSES.filter((c) => c.grade === t).map((c) => {
    const n = c.steps.filter((st, i) => done[c.id + "." + i]).length;
    return `<article class="course"><header><p class="course-unit">${c.unit || ""}</p><h4>${c.title}</h4><p class="course-desc">${c.desc}</p>
      <div class="course-prog" role="img" aria-label="${c.steps.length}단계 중 ${n}단계 해 봄"><i style="width:${(n / c.steps.length) * 100}%"></i></div><span class="course-n">${n} / ${c.steps.length}</span></header>
      <ol class="steps">${c.steps.map((st, i) => { const g = gameBy[st.g], ok = g && ready(g), dn = done[c.id + "." + i]; return `<li><button class="step${dn ? " done" : ""}" data-c="${c.id}" data-i="${i}" ${ok ? "" : "disabled"}>
        <span class="step-n" aria-hidden="true">${dn ? icon("check") : i + 1}</span><b>${st.t}</b><span>${g ? g.title : ""}${ok ? "" : " · 준비 중"}${dn ? " · 해 봤어요" : ""}</span></button></li>`; }).join("")}</ol>
      ${c.more ? `<div class="course-more"><p>더 해 보기 <small>교과서 밖까지 넓혀 보고 싶을 때</small></p><ul>${c.more.map((st, i) => { const g = gameBy[st.g], ok = g && ready(g); return `<li><button class="step more" data-c="${c.id}" data-m="${i}" ${ok ? "" : "disabled"}>${icon("plus")}<b>${st.t}</b></button></li>`; }).join("")}</ul></div>` : ""}</article>`; }).join("")}</div></section>`).join("")
    + `<section class="term teacher"><h3 class="term-h">선생님 도구</h3><div class="gtiles">${tile(gameBy.quiz, "theme=local", { title: "우리 고장 문제 만들기", desc: "우리 고장 문제를 만들어 링크로 학생에게 나눠 줘요.", meta: "문제 만들기 · 링크 나누기", stars: false, icon: `<span class="gicon" data-k="teach" aria-hidden="true">${icon("chalkboard-teacher")}</span>` })}</div>
      <p class="hint">설정 화면의 '같이 하기 → 두 팀 대결'을 고르면 전자칠판 한 화면에서 두 팀이 번갈아 풀어요.</p></section>`;
}
// 역사 탐방: 시대 익히기 게임 3가지 + 시대별 역사의 현장(문제로 찾기 · 역사 주제)
function paintHistTab() {
  const H = window.HIST_Q || [], eras = [...new Set(H.map((q) => q.era))];
  const era = (e, n, d, i) => `<button class="era-tile card" data-g="quiz" data-p="theme=hist&cat=${encodeURIComponent(e)}"><span class="era-o" aria-hidden="true">${i ? i : icon("shuffle")}</span><b>${e === "전체" ? "모든 시대" : e}</b><span class="era-n">${n}문제</span><small>${d}</small></button>`;
  const tl = gameBy.timeline;
  $("#groups").innerHTML = `<section class="kind" data-k="hist"><header class="kind-head"><h3>시대 익히기</h3><p>언제 일어난 일인지 가려내요</p></header>
      <div class="gtiles">${tile(tl, "", { meta: ready(tl) ? H.filter((q) => q.t != null).length + "가지 일" : "준비 중" })}${tile(gameBy.era, "", { meta: H.length + "곳" })}${tile(gameBy.odd, "", { meta: "8문제" })}</div></section>
    <section class="kind" data-k="hist"><header class="kind-head"><h3>사진으로 보는 역사</h3><p>유적·유물 사진을 보고 무엇인지, 언제 것인지 맞혀요</p></header>
      <div class="gtiles">${tile(gameBy.photo, "", { meta: ready(gameBy.photo) ? Object.keys(window.HIST_PHOTO || {}).length + "장" : "준비 중" })}</div></section>
    <section class="kind" data-k="hist"><header class="kind-head"><h3>역사의 현장</h3><p>문제를 읽고 그 일이 일어난 곳을 지도에서 찾아요</p></header>
      <div class="eras">${era("전체", H.length, "선사부터 광복 이후까지 섞어서 풀어요")}${eras.map((e, i) => era(e, H.filter((q) => q.era === e).length, H.filter((q) => q.era === e).slice(0, 3).map((q) => q.k).join(" · "), i + 1)).join("")}</div></section>
    <p class="note">지도에는 대한민국(남한)만 있어서, 북한·만주에서 일어난 일은 문제로 내지 않았어요.</p>`;
}
function pickTab(id, focus) { curTab = id; store.set("tab", id); paintTabs(); if (focus) $("#tab-" + id).focus(); }
$("#tabs").onclick = (e) => { const b = e.target.closest(".tab"); if (b) pickTab(b.dataset.t); };
$("#tabs").onkeydown = (e) => {
  const i = TABS.findIndex((x) => x.id === curTab), n = TABS.length;
  const j = { ArrowRight: i + 1, ArrowLeft: i - 1 + n, Home: 0, End: n - 1 }[e.key];
  if (j == null) return; e.preventDefault(); pickTab(TABS[j % n].id, true);
};

// ───────── 게임 설정 ─────────
const G = { game: null, mode: null, atlas: store.get("atlas", "korea"), lv: 1, timed: true, grp: store.get("grp", {}), cat: "전체", n: 10, on: false,
  ans: store.get("shapeAns", "map"), theme: store.get("theme", "geo"), team: false, from: null, pairWith: store.get("pairWith", "flag") };
const bank = () => gameBy[G.game].bank();
// 분야 칩: 문제 꾸러미의 분야(cat)로 만듦
function paintCats() {
  const B = bank(), cats = ["전체", ...new Set(B.map((q) => q.cat))];
  if (!cats.includes(G.cat)) G.cat = "전체";
  // 교과서 탐구 코스가 고른 작은 묶음(tag)이 있으면 칩을 하나 더 보임. 다른 분야를 누르면 풀림
  const tagN = G.tag ? B.filter((q) => q.tag === G.tag).length : 0; if (!tagN) G.tag = null;
  $("#catChips").innerHTML = cats.map((c) => `<button class="chip" data-c="${c}" aria-pressed="${!G.tag && c === G.cat}">${c} <small>${c === "전체" ? B.length : B.filter((q) => q.cat === c).length}</small></button>`).join("")
    + (G.tag ? `<button class="chip" data-tag="1" aria-pressed="true">${G.tag} <small>${tagN}</small></button>` : "");
  $("#quizOpts").hidden = cats.length <= 2;
}
function pressed(box, attr, val) { box.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset[attr] === String(val)))); }
const atlasKind = (id) => (String(id).startsWith("dong") ? "dong" : id);
const curGrp = () => (groupBy[G.grp[M.id]] ? G.grp[M.id] : M.id === "korea" ? "11" : M.id === "world" ? "as" : M.groups[0].c); // 주소의 grp=zzz 처럼 이 지도에 없는 묶음이면 기본 묶음(전에는 그대로 써서 빈 묶음 → 지도 보기 범위가 NaN)
function bestKey() {
  const own = ENG().lv; // 단계를 엔진이 따로 정하는 게임(이웃은 다른 색): 그 단계로 기록을 나눔. G.lv·고른 시도와는 상관없음
  const scope = M.id + "." + (own ? own() : G.lv === 2 ? "2." + curGrp() : G.lv);
  const g = gameBy[G.game];
  if (G.mode === "quiz") return G.theme === "geo" ? "bestQ." + G.cat : `bestQ.${g.scope()}${G.tag || G.cat}`;
  if (G.mode === "fill") return "fill." + scope + (G.timed ? "" : ".free");
  if (g.daily) return "daily.best";
  return (G.game === "find" ? "best." : G.game + "." + (g.clue ? G.ans + "." : "")) + (ENG().scope ? ENG().scope() + "." : "") + scope;
}
function setHash(h) { try { if (location.hash.slice(1) !== h) history.replaceState(null, "", h ? "#" + h : location.pathname + location.search); } catch {} }
// 주소에 담는 미리 고른 설정: #find?atlas=world&lv=2&grp=as (수업 코스·선생님 링크용)
function parseHash(h) {
  const [id, qs] = h.split("?"), p = Object.fromEntries(new URLSearchParams(qs || ""));
  const al = GAME_ALIAS[id]; return al ? [al[0], { ...al[1], ...p }] : [id, p];
}
// 주소·코스에서 온 값 가운데 고를 수 있는 것이 정해진 키. 이 밖의 값(#order?scope=zzz, %, -1 …)은 읽지 않아 기본값이 그대로 남아요(DEVNOTES 1절: 모르는 값은 기본값으로).
// 글로 이름을 정하는 키(cat·tag·era·grp·theme)는 설정 화면이 모르는 값을 기본값으로 되돌려요. applyPreset 에 새 키를 더하면 여기에도 넣어요(tests/core_test.js 의 '주소 값 훑기'가 키를 applyPreset 에서 읽어 모든 게임에 넣어 봐요).
const PRESET_OK = { lv: ["1", "2", "3"], n: ["10", "20", "0"], timed: ["0", "1"], ans: ["map", "pick", "type"], pmode: ["show", "hide"], metric: ["area", "pop", "dens"], dirs: ["4", "8"], scope: ["sido", "unit"], ask: ["name", "era"], hide: ["0", "1"], plain: ["0", "1"], hemi: ["1", "2"], with: ["shape", "flag", "capital"] };
const presetOk = (p, k) => p[k] != null && PRESET_OK[k].includes(String(p[k]));
const atlasOk = (a) => ["korea", "world", "dong"].includes(a) || (String(a).startsWith("dong") && DONG_SIDO.some(([c]) => "dong" + c === a));
function applyPreset(p) {
  if (p.atlas && atlasOk(p.atlas)) G.atlas = p.atlas === "dong" ? "dong" + store.get("dongSido", "11") : p.atlas; // 읍면동은 시도마다 지도가 따로 있음(마지막에 고른 시도)
  if (presetOk(p, "lv")) { if (ENG().setLv) ENG().setLv(+p.lv); else G.lv = +p.lv; } // 단계를 따로 두는 엔진(이웃은 다른 색)은 G.lv를 건드리지 않음(다른 게임의 범위 단계가 바뀌지 않게)
  if (p.grp) { G.grp[p.atlas || G.atlas] = p.grp; }
  if (p.theme && themeBy[p.theme]) { G.theme = p.theme; store.set("theme", G.theme); }
  if (p.cat) { G.cat = p.cat; G.spotCat = p.cat; } // 자연 지형 찾기도 같은 키(산·강 등)
  if (p.tag) G.tag = p.tag; // 문제로 찾기: 코스가 고른 작은 묶음
  if (presetOk(p, "ans")) G.ans = p.ans;
  if (presetOk(p, "n")) G.n = +p.n;
  if (presetOk(p, "timed")) G.timed = String(p.timed) === "1";
  if (presetOk(p, "pmode")) { prodMode = p.pmode; store.set("prodMode", prodMode); }
  if (presetOk(p, "metric")) G.metric = p.metric;
  if (presetOk(p, "dirs")) G.dirN = +p.dirs; // 방위 맞히기 4·8방위
  if (presetOk(p, "scope")) { G.dirScope = p.scope; G.ordScope = p.scope; } // 방위·순서: 시도(sido)·시군구(unit)
  if (p.era) G.tlEra = p.era; // 연표 놓기 시대
  if (presetOk(p, "ask")) G.photoAsk = String(p.ask); // 사진으로 보는 역사: name(이름)·era(시대)
  if (presetOk(p, "hide")) G.contHide = +p.hide; // 코스는 숫자 0도 넘김(if (p.hide)로는 0이 무시되던 오류) // 어느 대륙일까: 나라 이름 가리기
  if (presetOk(p, "plain")) G.spotPlain = String(p.plain) === "1"; // 코스는 숫자 1, 주소는 글자 "1" // 자연 지형 찾기: 백지도
  if (presetOk(p, "with")) G.pairWith = String(p.with); // 짝 맞추기: 이름과 짝지을 것(세계 지도)
  if (presetOk(p, "hemi")) G.hemiMode = +p.hemi; // 어느 반구일까: 1 남북만, 2 남북+동서
}
async function openGame(id, preset = {}, from = null) {
  const g = gameBy[id]; if (!g || !ready(g)) return goHome();
  if (G.game !== id) { G.cat = "전체"; G.team = false; }
  G.game = id; G.mode = g.engine; G.from = from; G.tag = null;
  // 게임마다 따로인 설정은 프리셋에 없으면 기본값·저장값으로 되돌림(앞 게임·앞 코스 단계에서 넘어오지 않게)
  if (from && from.tab === "course") { G.spotPlain = false; G.contHide = 0; }
  if (g.clue) G.ans = store.get("shapeAns", "map");
  applyPreset(preset);
  if (!g.atlases.includes(atlasKind(G.atlas))) G.atlas = g.atlases[0] === "dong" ? "dong" + store.get("dongSido", "11") : g.atlases[0];
  if (g.themed) G.atlas = themeAtlas(); // 우리 고장 꾸러미는 그 꾸러미의 지도(시군구·읍면동)
  const qs = new URLSearchParams(preset).toString(); setHash(id + (qs ? "?" + qs : ""));
  $("#setTitle").textContent = g.title; $("#setDesc").textContent = g.desc;
  $("#setIcon").innerHTML = icon(GICON[g.id] || "map-pin"); $("#setIcon").dataset.k = g.kind;
  const tab = from ? from.tab : g.kind === "hist" ? "hist" : "play";
  $("#crumbGroup").textContent = TABS.find((x) => x.id === tab).title; $("#crumbGame").textContent = g.title;
  if (!g.daily) store.set("last", { g: id, p: new URLSearchParams(preset).toString(), sub: g.desc }); // 첫 화면 '이어서 하기'
  $("#crumbGroup").dataset.t = tab;
  show("setup");
  await useAtlas(G.atlas); paintMenu();
}
async function goHome(tab) {
  if (tab) { curTab = tab; store.set("tab", tab); }
  G.game = null; G.mode = null; setHash("");
  $("#brandSub").textContent = "2026년 7월 행정구역";
  paintTabs(); show("home");
  await useAtlas(atlasKind(G.atlas) === "world" ? "world" : "korea");
  clearMap(); svg.classList.remove("lv1"); setRelief(false); home = { x: 0, y: 0, width: M.w, height: M.h }; fitHome();
  const gridEl = gMain.querySelector(".grid"); if (gridEl) gridEl.remove(); // 위도·경도 찾기의 경위선
}
$("#home").onclick = (e) => {
  if (e.target.closest("#tipMore")) { const now = $("#hubTip").textContent; let t = now; for (let i = 0; i < 20 && t === now; i++) t = pickTip("fact").t; $("#hubTip").textContent = t; return; } // 방금 본 것은 다시 안 뽑음
  const st = e.target.closest(".step");
  if (st && !st.disabled) {
    const c = COURSES.find((x) => x.id === st.dataset.c), m = st.dataset.m != null, s = m ? c.more[+st.dataset.m] : c.steps[+st.dataset.i];
    sfx.tap(); return openGame(s.g, s.p || {}, m ? { tab: "course" } : { tab: "course", course: c.id, step: +st.dataset.i }); // 더 해 보기는 진행 표시에 세지 않음
  }
  const b = e.target.closest(".card"); if (!b || b.disabled) return;
  const p = Object.fromEntries(new URLSearchParams(b.dataset.p || ""));
  sfx.tap();
  openGame(b.dataset.g, p, curTab === "play" || b.closest("#hero") ? null : { tab: curTab });
};
$("#backBtn").onclick = () => goHome($("#crumbGroup").dataset.t); // 게임을 연 탭으로 돌아감
window.addEventListener("hashchange", () => {
  if (G.on || F.on) return; const h = location.hash.slice(1);
  if (h.startsWith("local=")) return openLocalLink(h.slice(6));
  const [id, p] = parseHash(h);
  if (id && gameBy[id] && h !== (G.game || "")) openGame(id, p); else if (!h && G.game) goHome();
});
// 코스에서 연 게임을 끝까지 하면 그 단계에 ✓
function markCourse() {
  if (!G.from || !G.from.course) return;
  const d = store.get("courseDone", {}); d[G.from.course + "." + G.from.step] = 1; store.set("courseDone", d);
}

// 범위(단계) 이름은 지도마다 다름
function stageRows() {
  const qg = M.groups.filter(isQuiz), qu = M.units.filter(isQuiz);
  const all = M.allName || (M.id === "korea" ? "전국" : "전 세계");
  const g = gameBy[G.game], lvs = ENG().lvs ? ENG().lvs() : g.lvs ? g.lvs() : [1, 2, 3];
  return [
    [1, `${all} ${M.groupName}`, `${qg.length}개 ${M.groupName}`],
    [2, `${M.groupName} 안 ${M.unitName}`, `${M.groupName} 하나를 골라 그 안에서`],
    [3, `${all} ${M.unitName}`, M.id === "korea" ? "227개 시군구 + 세종·제주시·서귀포시" : `${qu.length}개 ${M.unitName}`],
  ].filter(([lv]) => lvs.includes(lv));
}
const BY_LV = ["name", "fill", "hot", "route", "nbr", "puzzle", "bigger", "rush", "between", "twenty", "memory", "label", "pair", "bingo", "land", "ox", "words", "swap", "trip", "cappin", "arrive", "jumble", "missing", "sort", "cross", "near", "edge", "gather", "snake"]; // 범위를 단계로 고르는 게임
const HOW = {
  quiz: "문제를 읽고 정답인 곳을 지도에서 눌러요. 맞히거나 놓치면 해설이 나와요. 한 문제에 기회는 세 번이에요.",
  name: "이름을 보고 지도에서 그곳을 눌러요. 한 문제에 기회는 세 번이에요.",
  shape: "문제 카드에 나온 땅 모양을 보고 맞혀요. '지도에서 찾기'는 지도에서 같은 곳을 누르고, '보기에서 고르기'는 이름 4개 중에 고르고, '이름 쓰기'는 이름을 써요(영어 이름이나 작은 오타도 알아들어요). 크기는 실제와 달라요. 한 문제에 기회는 세 번이에요.",
  flag: "국기를 보고 어느 나라인지 맞혀요. 지도에서 찾기·보기에서 고르기·이름 쓰기 중에 골라요. 한 문제에 기회는 세 번이에요.",
  cho: "이름의 첫소리(초성)만 보고 어디인지 맞혀요. 예를 들어 'ㄱㅇㄷ'은 강원도예요. 같은 범위에 초성이 같은 곳이 또 있으면 어느 곳을 골라도 정답이에요. 지도에서 찾기·보기에서 고르기·이름 쓰기 중에 골라요. 한 문제에 기회는 세 번이에요.",
  capital: "수도 이름을 보고 그 수도가 있는 나라를 맞혀요. 지도에서 찾기·보기에서 고르기·이름 쓰기 중에 골라요. 한 문제에 기회는 세 번이에요.",
  daily: "오늘 날짜로 정해진 10문제예요(시군구 찾기·국토 지리·역사). 누가 풀어도 같은 문제라 결과를 견줘 볼 수 있어요. 끝나면 결과를 복사해 나눌 수 있어요.",
  hot: "아무 곳이나 눌러 보세요. 숨은 곳과 가까울수록 붉게, 멀수록 파랗게 칠해지고 거리(km)도 알려 줘요. 적게 눌러 찾을수록 점수가 높아요. 한 판에 다섯 곳을 찾아요.",
  route: "출발한 곳에서 맞닿은 곳을 한 칸씩 눌러 도착할 곳까지 가요. 잘못 갔으면 지나온 곳을 눌러 되돌아가요. 가장 짧은 길로 가면 100점이에요. 한 판에 다섯 번 여행해요.",
};
function paintMenu() {
  const g = gameBy[G.game], ak = atlasKind(M.id);
  const byLv = BY_LV.includes(G.mode) && !g.daily;
  $("#atlasOpts").hidden = g.atlases.length < 2;
  $("#atlasSeg").querySelectorAll("button").forEach((b) => (b.hidden = !g.atlases.includes(b.dataset.a)));
  $("#atlasSeg").classList.toggle("seg3", g.atlases.length > 2);
  pressed($("#atlasSeg"), "a", ak);
  $("#dongPick").hidden = ak !== "dong";
  if (ak === "dong") { $("#dongChips").innerHTML = DONG_SIDO.map(([c, n]) => `<button class="chip" data-d="${c}" aria-pressed="${"dong" + c === M.id}">${n}</button>`).join(""); }
  $("#themeOpts").hidden = !g.themed;
  if (g.themed) { $("#themeChips").innerHTML = THEMES.map((t) => `<button class="chip" data-t="${t.id}" aria-pressed="${t.id === G.theme}">${t.title}</button>`).join(""); }
  $("#lvOpts").hidden = !byLv; $("#quizOpts").hidden = G.mode !== "quiz";
  if (G.mode === "quiz") paintCats();
  const rows = stageRows(); if (byLv && !rows.some(([lv]) => lv === G.lv)) G.lv = rows[0][0];
  $("#stages").innerHTML = rows.map(([lv, t, m]) => `<button class="stage" data-lv="${lv}" aria-pressed="${G.lv === lv}"><span class="lv">${lv}</span><b>${t}</b><span>${m}</span></button>`).join("");
  const G2 = M.groups.filter((x) => isQuiz(x) && unitsOf(x.c).filter(isQuiz).length > 1 && (!ENG().groupOk || ENG().groupOk(x)));
  if (byLv && G.lv === 2 && G2.length && !G2.some((x) => x.c === curGrp())) G.grp[M.id] = G2[0].c;
  $("#groupPickLabel").textContent = `어느 ${M.groupName}에서 할까요?`;
  $("#groupChips").innerHTML = G2.map((x) => `<button class="chip" data-s="${x.c}" aria-pressed="${x.c === curGrp()}">${x.short}</button>`).join("");
  $("#groupPick").hidden = !byLv || G.lv !== 2;
  $("#countOpts").hidden = !["name", "quiz"].includes(G.mode) || !!g.daily; $("#timeOpts").hidden = G.mode !== "fill";
  $("#teamOpts").hidden = !["name", "quiz", "ox"].includes(G.mode);
  pressed($("#timeSeg"), "t", G.timed ? 1 : 0); pressed($("#countSeg"), "n", G.n); pressed($("#teamSeg"), "m", G.team ? 1 : 0);
  $("#brandSub").textContent = ak === "world" ? "세계 지도" : ak === "dong" ? `${M.name} 읍면동 · 2026년 7월` : "2026년 7월 행정구역";
  $("#howTo").textContent = G.mode === "fill"
    ? (ak === "world" ? "이름을 쓰고 Enter를 눌러요. '호주', '남아공', 'Brazil'처럼 흔히 쓰는 이름이나 영어 이름도 돼요. 작은 오타는 알아듣고 바른 이름을 알려 줘요." : "이름을 쓰고 Enter를 눌러요. '경기', '수원'처럼 줄여 써도 돼요. 같은 이름이 여러 곳이면(중구 등) 한꺼번에 채워져요. 작은 오타는 알아듣고 바른 이름을 알려 줘요.")
    : (g.themed && TH().how) || g.how || ENG().how || HOW[g.daily ? "daily" : g.clue || G.mode];
  // 게임마다 더하는 설정(주제별 설정, 답하는 방법, 비교할 것 등)
  $("#extraOpts").innerHTML = ""; if (g.menu) g.menu($("#extraOpts")); if (ENG().menu) ENG().menu($("#extraOpts"));
  const b = store.get(bestKey(), null);
  const unitWord = ENG().unitWord || "문제";
  $("#bestLine").textContent = !b ? "" : G.mode === "fill" ? `여기 최고 기록: ${b.found}/${b.total}곳 (${fmtT(b.t)})` : `여기 최고 기록: ${b.score}점 (${b.of}${unitWord}, ${fmtT(b.t)})`;
  $("#goBtn").disabled = (G.mode === "quiz" || g.clue) && !pool().length;
  $("#goBtn").textContent = g.daily && store.get("daily." + todayKey()) ? "오늘 문제 다시 풀기" : "시작하기";
  preview();
}
// 읍면동 지도: 시도마다 파일 하나(data/dong/<코드>.js)
const DONG_SIDO = [["11", "서울"], ["26", "부산"], ["27", "대구"], ["28", "인천"], ["12", "전남광주"], ["30", "대전"], ["31", "울산"], ["36", "세종"], ["41", "경기"], ["51", "강원"], ["43", "충북"], ["44", "충남"], ["52", "전북"], ["47", "경북"], ["48", "경남"], ["50", "제주"]];
async function setAtlas(id) { G.atlas = id; store.set("atlas", id); if (id.startsWith("dong")) store.set("dongSido", id.slice(4)); await useAtlas(id); paintMenu(); }
$("#atlasSeg").onclick = (e) => { const b = e.target.closest("button"); if (!b) return; setAtlas(b.dataset.a === "dong" ? "dong" + store.get("dongSido", "11") : b.dataset.a); };
$("#dongChips").onclick = (e) => { const b = e.target.closest("button"); if (b) setAtlas("dong" + b.dataset.d); };
$("#themeChips").onclick = async (e) => { const b = e.target.closest("button"); if (!b) return; G.theme = b.dataset.t; G.cat = "전체"; G.tag = null; store.set("theme", G.theme); G.atlas = themeAtlas(); await useAtlas(G.atlas); paintMenu(); };
$("#teamSeg").onclick = (e) => { const b = e.target.closest("button"); if (b) { G.team = b.dataset.m === "1"; paintMenu(); } };
$("#stages").onclick = (e) => { const b = e.target.closest("button"); if (b) { G.lv = +b.dataset.lv; paintMenu(); } };
$("#groupChips").onclick = (e) => { const b = e.target.closest("button"); if (b) { G.grp[M.id] = b.dataset.s; store.set("grp", G.grp); paintMenu(); } };
$("#catChips").onclick = (e) => { const b = e.target.closest("button"); if (b && !b.dataset.tag) { G.cat = b.dataset.c; G.tag = null; paintMenu(); } };
$("#timeSeg").onclick = (e) => { const b = e.target.closest("button"); if (b) { G.timed = b.dataset.t === "1"; paintMenu(); } };
$("#countSeg").onclick = (e) => { const b = e.target.closest("button"); if (b) { G.n = +b.dataset.n; paintMenu(); } };
function clearMap() {
  M.units.forEach((u) => { u.el.className.baseVal = "u"; u.el.removeAttribute("style"); }); gTags.innerHTML = ""; if (gUnder) gUnder.innerHTML = "";
}
// 지형 지도: 높낮이 색 + 음영을 미리 그려 둔 그림 한 장(assets/relief_*.webp, tools/relief/build.py)을 땅 위에 깔아요.
//   벡터 등고선 대신 그림 한 장이라 느린 기기에서도 가볍고(그림 1장 = 요소 1개), 지형을 보는 게임에서만 불러와요.
//   엔진이 relief: true 이고 우리나라·세계 지도일 때만. 엔진의 reliefExtra(g)로 강줄기 같은 선을 더 그릴 수 있어요.
function setRelief(on) {
  on = !!on && !!M && (M.id === "korea" || M.id === "world");
  let g = gMain.querySelector(".relief");
  svg.classList.toggle("terrain", on); gMain.classList.toggle("terrain", on);
  if (!on) { if (g) g.remove(); return; }
  if (g) return;
  g = el("g", { class: "relief" });
  g.append(el("image", { href: `assets/relief_${M.id}.webp`, x: 0, y: 0, width: M.w, height: M.h, preserveAspectRatio: "none" }));
  gUnits.after(g);
  if (ENG().reliefExtra) ENG().reliefExtra(g);
}
// 고른 놀이를 지도에 미리 보여 줌
function preview() {
  const byLv = BY_LV.includes(G.mode);
  const gridEl = gMain.querySelector(".grid"); // 경위선은 위도·경도 찾기에서만
  if (G.mode === "latlon") { if (!gridEl) window.ENGINES.latlon.drawGrid(); } else if (gridEl) gridEl.remove();
  clearMap(); svg.classList.toggle("lv1", byLv && G.lv === 1);
  setRelief(ENG().relief && ENG().relief());
  if (byLv && G.lv === 2) {
    M.units.forEach((u) => u.g !== curGrp() && u.el.classList.add("off"));
    home = boxOf(unitsOf(curGrp()).map((u) => u.el));
  } else home = { x: 0, y: 0, width: M.w, height: M.h };
  fitHome();
  if (ENG().preview) ENG().preview(); // 색깔 지도처럼 설정 화면에서 지도를 미리 칠하는 게임
}

// ───────── 문제 만들기 ─────────
// 모든 문제를 같은 꼴로: title(크게 보일 글), sub, groupLv(묶음 단위), groups(정답 묶음마다 단위 코드들), all, label, ex, key
function unitByLabel(a) {
  const m = a.match(/^(\S+) (.+)$/);
  if (m) return M.units.find((u) => u.n === m[2] && groupBy[u.g].short === m[1]);
  return M.units.find((u) => u.n === a);
}
const dupLabel = (u) => (nameCount[u.n] > 1 ? `${groupBy[u.g].short} ${u.n}` : u.n);
function fromName(kind, c) {
  const clue = gameBy[G.game].clue || null; // 단서 게임: 이름 대신 모양·국기·수도를 보여 줌
  if (kind === "group") { const s = groupBy[c], q = { title: s.n, groupLv: true, groups: [unitsOf(c).map((u) => u.c)], label: s.n, key: "g" + c, clue }; return clue === "cho" ? choQ(q) : q; }
  const u = unitBy[c];
  const dup = G.lv === 3 && nameCount[u.n] > 1;
  // 모양 문제는 시도 이름을 미리 알려 주면 너무 쉬워서, 2단계(범위)만 알려 줌
  const sub = G.lv === 2 ? groupBy[curGrp()].n : dup && !clue ? groupBy[u.g].n : "";
  const q = { title: u.n, sub, groupLv: false, groups: [[c]], label: dup ? dupLabel(u) : u.n, key: "u" + c, clue };
  return clue === "cho" ? choQ(q) : q;
}
// 땅 모양(실루엣): 정답 지역의 경계를 문제 카드에 흰색으로 그림. 크기는 카드에 맞춰 늘이거나 줄임
function silhouette(codes) {
  const els = codes.map((c) => unitBy[c].el), b = boxOf(els), p = Math.max(b.width, b.height) * 0.04;
  return `<svg class="sil" viewBox="${b.x - p} ${b.y - p} ${b.width + 2 * p} ${b.height + 2 * p}" role="img" aria-label="찾을 곳의 땅 모양">${codes.map((c) => `<path d="${unitBy[c].d}"/>`).join("")}</svg>`;
}
// 한국어 조사: 받침이 있으면 앞, 없으면 뒤 (예: josa("보성군", "이에요", "예요") → "보성군이에요")
function josa(w, withB, without) {
  const ch = String(w).trim().replace(/\s*\([^()]*\)$/, "").slice(-1), c = ch.charCodeAt(0); // 끝 괄호 풀이는 건너뜀: 병인양요(정족산성) → 병인양요
  const jong = c >= 0xac00 && c <= 0xd7a3 ? (c - 0xac00) % 28 : /[0-9LMNRlmnr]$/.test(ch) && !/[2459]$/.test(ch) ? (/[lL]/.test(ch) ? 8 : 1) : 0;
  return w + (jong && !(withB === "으로" && jong === 8) ? withB : without); // ㄹ 받침 뒤에는 '으로' 대신 '로'
}
// big: 문제 글 대신 큰 이름(특산물 등), ask: 문제 카드 아래 안내 글, src: 원래 문제(도감 등에 씀)
function fromQuiz(q) {
  const groups = q.a.map((a) => (q.lv === "sido" ? unitsOf(groupByName[a].c).map((u) => u.c) : [unitByLabel(a).c]));
  return { quiz: true, title: q.q, sub: q.cat, groupLv: q.lv === "sido", groups, all: !!q.all, label: q.k, ex: q.ex, answers: q.a, key: q.id, big: !!q.big, askText: q.ask, src: q };
}
function pool() {
  if (G.mode === "quiz") return bank().filter((q) => (G.tag ? q.tag === G.tag : G.cat === "전체" || q.cat === G.cat)).map(fromQuiz);
  if (ENG().pool) return ENG().pool();
  const g = gameBy[G.game];
  if (g.daily) return dailyPool();
  if (G.lv === 1) return M.groups.filter(isQuiz).map((s) => fromName("group", s.c));
  const us = (G.lv === 2 ? unitsOf(curGrp()) : M.units).filter((u) => isQuiz(u) && (!g.clue || clueOk(g.clue, u)));
  return us.map((u) => fromName("unit", u.c));
}

// ───────── 게임 ─────────
let TEAM = [0, 0]; // 두 팀 대결: 문제마다 번갈아(짝수 번째 1팀, 홀수 번째 2팀)
const scoreText = () => (G.team ? `${TEAM[0]} : ${TEAM[1]}` : String(score));
let lastPt = null; // 방금 누른 화면 자리(점수 글자가 떠오를 곳)
document.addEventListener("pointerdown", (e) => { lastPt = { x: e.clientX, y: e.clientY, t: performance.now() }; }, true);
function addScore(pts) {
  score += pts; if (G.team) TEAM[qi % 2] += pts;
  if (pts > 0) { popScore(pts); const sc = $("#score"); sc.classList.remove("bump"); void sc.offsetWidth; sc.classList.add("bump"); }
}
function popScore(pts) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const r = $("#score").getBoundingClientRect(), fresh = lastPt && performance.now() - lastPt.t < 1500;
  const e = document.createElement("span"); e.className = "pop"; e.textContent = "+" + pts;
  e.style.left = (fresh ? lastPt.x : r.left + r.width / 2) + "px"; e.style.top = (fresh ? lastPt.y : r.top) + "px";
  document.body.append(e); setTimeout(() => e.remove(), 900);
}
// 진행 점: 문제마다 한 칸(○ 한 번에 · △ 늦게 · ✕ 놓침). 문제가 많으면(20 넘음) 막대로
function paintPips() {
  const n = Q.length, use = n > 1 && n <= 20 && !ENG().clock;
  $("#pips").hidden = !use; $("#progBar").hidden = use;
  if (use) $("#pips").innerHTML = Q.map((q, i) => { const l = log[i]; return `<i class="${l ? (!l.ok ? "miss" : l.tries > 0 ? "late" : "ok") : i === qi && G.on ? "now" : ""}"></i>`; }).join("");
  // 연속으로 한 번에 맞힌 수(3번부터 알림)
  let k = 0; for (let i = log.length - 1; i >= 0 && log[i].ok && log[i].tries === 0; i--) k++;
  const st = $("#streak"), was = +st.dataset.k || 0; st.dataset.k = k; st.hidden = k < 3 || G.team;
  if (k >= 3 && !G.team) { st.innerHTML = `${icon("flame")}${k}번 연속 한 번에!`; if (k > was) { st.classList.remove("in"); void st.offsetWidth; st.classList.add("in"); if (k === 3 || k % 5 === 0) sfx.streak(); } }
}
let Q = [], qi = 0, tries = 0, score = 0, t0 = 0, timer = 0, log = [], busy = false, found = new Set();
const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
const fmtT = (ms) => { const s = Math.round(ms / 1000); return `${(s / 60) | 0}:${String(s % 60).padStart(2, "0")}`; };
const PTS = [100, 50, 20];
const cur = () => Q[qi];

function start(list) {
  const all = list || (gameBy[G.game].daily ? pool() : shuffle(pool())); // 오늘의 문제는 날짜로 정한 차례 그대로
  const n = ENG().rounds || G.n;
  Q = n && !list ? all.slice(0, n) : all;
  if (!Q.length) return;
  if (list) list.forEach((q) => delete q.newDex); // 특산물 도감: 앞 판의 '새로 넣음' 표시가 다시 세어지지 않게
  roundId++; G.retry = !!list; // 틀린 곳만 다시 하기(list)는 기록(별·최고 점수·코스·오늘의 문제)에 넣지 않음
  qi = 0; score = 0; log = []; G.on = true; busy = false; TEAM = [0, 0]; $("#streak").dataset.k = 0;
  $("#scoreL").textContent = G.team ? "1팀 : 2팀" : "점수";
  preview();
  show("play"); $("#app").classList.add("play-mode"); svg.classList.add("play");
  $("#legend").innerHTML = ENG().legend || LEGEND; $("#legend").hidden = false;
  $("#skipBtn").textContent = ENG().skipText || "모르겠어요";
  $("#tries").classList.toggle("free", !!ENG().free);
  // 보기 칸은 여러 게임이 같이 씀 → 앞 게임의 보기·누름 처리가 남지 않게 비우고, 게임마다 시작(onStart)이나 문제(ask)에서 다시 연결
  const ao = $("#ansOpts"); ao.onclick = null; ao.innerHTML = ""; ao.className = "opts4"; ao.hidden = false;
  $("#ansBox").hidden = true; const gh = gameBy[G.game]; if (gh.onStart) gh.onStart();
  const gridEl = gMain.querySelector(".grid"); if (gridEl && G.mode !== "latlon") gridEl.remove();
  t0 = performance.now(); clearInterval(timer);
  timer = setInterval(() => ($("#clock").textContent = ENG().clock ? ENG().clock(performance.now() - t0) : fmtT(performance.now() - t0)), 250); // clock: 남은 시간을 보이는 게임(빨리 찾기)
  ask();
}
// 문제 번호표: 문제가 바뀌거나(ask) 판이 시작·끝나면(start·finish) 하나 올라감.
// 늦게 도는 setTimeout은 자기 번호표가 지금 것과 같을 때만 일함(later) → 앞 문제·앞 판의 타이머가 새 문제에 끼어들지 않음
let roundId = 0;
const later = (fn, ms) => { const id = roundId; return setTimeout(() => { if (id === roundId) fn(); }, ms); };
window.later = later;
function ask() {
  roundId++;
  const q = cur(); tries = 0; busy = false; found = new Set();
  $("#qNum").textContent = `${qi + 1}/${Q.length}`; $("#score").textContent = scoreText();
  $("#prog").style.width = (qi / Q.length) * 100 + "%"; paintPips();
  $("#pName").classList.remove("chart-box");
  const pr = document.querySelector("#play .prompt"); pr.classList.remove("in"); void pr.offsetWidth; pr.classList.add("in"); // 새 문제가 들어오는 움직임
  if (q.clue) $("#pName").innerHTML = clueHTML(q); else $("#pName").textContent = q.title;
  $("#pName").classList.toggle("long", !!q.quiz && !q.big);
  $("#pName").classList.toggle("mid", !q.quiz && !q.clue && q.title.length > 9);
  $("#pName").classList.toggle("shape", !!q.clue);
  $("#pSub").textContent = (G.team ? `${(qi % 2) + 1}팀 차례${q.sub ? " · " : ""}` : "") + (q.sub || "");
  paintAsk();
  showPhoto(q.quiz && q.src && /^H\d+$/.test(q.src.id) ? q.src.id : null); // 역사 문제에 사진이 있으면 보여 줌. 사진 설명은 자리를 알려 줄 수 있어 답한 뒤에(사진 게임은 엔진이 다시 정함)
  $("#feedback").textContent = ""; $("#feedback").className = "feedback";
  $("#nextBtn").hidden = true; $("#skipBtn").disabled = false;
  // 묶음 단위 문제면 단위 경계선을 숨김
  svg.classList.toggle("lv1", q.groupLv); gTags.innerHTML = "";
  if (q.quiz || ENG().fresh) { clearMap(); if (BY_LV.includes(G.mode) && G.lv === 2) M.units.forEach((u) => u.g !== curGrp() && u.el.classList.add("off")); } // 문제마다 지도를 비움(이름 찾기는 색이 쌓임). 2단계는 바깥을 다시 흐리게
  paintTries();
  if (ENG().ask) ENG().ask(q);
  if (gameBy[G.game].onAsk) gameBy[G.game].onAsk(q);
  $("#app").classList.toggle("has-opts", !$("#ansBox").hidden || !!$("#pName").querySelector("svg") || !$("#pPhoto").hidden); // 휴대폰: 보기 단추·그래프·사진이 있으면 아래 판을 더 높게
  // 진행판 높이가 다 정해진 지금 보기 영역을 다시 맞춤. 엔진의 ask는 문제 글·보기가 채워지는 도중에 맞췄고,
  // 그 도중의 크기는 ResizeObserver가 못 봄(앞 문제와 끝 크기가 같으면 안 불림) → 도중 크기에 맞춘 보기가 그대로 남았음
  refit();
}
function paintAsk() {
  const q = cur();
  $("#pAsk").textContent = q.all ? `${q.groups.length}곳 중 ${found.size}곳 찾았어요.` : q.askText || (q.quiz ? "지도에서 눌러요." : q.clue ? clueAsk(q.clue) : "어디에 있을까요? 지도에서 눌러요.");
}
function paintTries() {
  $("#tries").querySelectorAll("i").forEach((d, i) => d.classList.toggle("used", i < tries));
  $("#triesT").textContent = tries < 3 ? `기회 ${3 - tries}번` : "기회 없음";
}
const elsOf = (codes) => codes.map((c) => unitBy[c].el);
function groupCenter(codes) {
  if (codes.length > 1) { const s = groupBy[unitBy[codes[0]].g]; if (codes.length === unitsOf(s.c).length) return [s.x, s.y]; }
  const u = unitBy[codes[0]]; return [u.x, u.y];
}
function groupName(q, gi) { return q.answers ? q.answers[gi] : q.label; }
function placeName(u) { return cur().groupLv ? groupBy[u.g].n : dupLabel(u); }

function clickAt(cx, cy) {
  if (window.EDIT && EDIT.on) { const u = unitAt(cx, cy); if (u) EDIT.click(u); return; } // 우리 고장 문제 만들기
  if (!G.on || busy) return;
  if (ENG().clickAny) { const p = toSvg(cx, cy); if (WRAP) p.x = ((p.x % WRAP) + WRAP) % WRAP; return ENG().clickAny(p); } // 바다도 누를 수 있는 게임(위도·경도)
  const u = unitAt(cx, cy);
  if (!u) { if (ENG().clickNone && ENG().clickNone(toSvg(cx, cy))) return; return offHint(cx, cy); } // clickNone: 땅이 아닌 곳(바다·흐린 곳)을 누른 것도 엔진이 먼저 살핌(이름표 붙이기: 아주 작게 보이는 곳의 둘레). true 를 돌려주면 맡은 것
  const q = cur(); const p = toSvg(cx, cy);
  if (ENG().click) return ENG().click(u, p);
  if (ENG().wait) return; // 보기 고르기·퍼즐처럼 자기 누름 처리가 없는 '기다리는' 게임: 지도는 보기만(누르면 채점하던 오류, 12-14)
  if (q.clue && G.ans !== "map") return; // 단서 보고 이름 고르기·쓰기: 지도는 보기만
  const gi = q.groups.findIndex((g) => g.includes(u.c));
  if (gi >= 0 && found.has(gi)) return; // 이미 찾은 곳
  if (gi >= 0) answerHit(gi, p.x, p.y); else answerMiss(u, p.x, p.y);
}
// 흐리게 한 곳(문제 범위 밖, class off)을 누르면 아무 일도 없어서 아이가 고장 난 줄 앎(12-15) → 깎지 않고 알려만 줌
function offHint(cx, cy) {
  if (busy || (ENG().wait && !ENG().click) || (cur().clue && G.ans !== "map")) return; // 지도가 보기만인 게임은 그대로
  // off는 css에서 pointer-events: none이라 elementFromPoint로는 안 잡힘 → 좌표로 찾음
  let { x, y } = toSvg(cx, cy); if (WRAP) x = ((x % WRAP) + WRAP) % WRAP;
  const pt = new DOMPoint(x, y);
  const u = M.units.find((v) => { if (!v.el.classList.contains("off")) return false; const b = v.bb || (v.bb = v.el.getBBox()); return x >= b.x && x <= b.x + b.width && y >= b.y && y <= b.y + b.height && v.el.isPointInFill(pt); });
  if (!u) return;
  if (ENG().clickOff) return ENG().clickOff(u);
  $("#feedback").textContent = "흐린 곳은 이번 문제의 범위 밖이에요. 밝은 곳에서 골라요."; $("#feedback").className = "feedback no";
}
// 보여 줄 곳(els)이 화면 밖이면, 지금 보던 자리와 그곳이 함께 보이게 넓힘(놓친 정답·남은 곳을 알려 줄 때)
function seeEls(els) {
  if (!els.length) return;
  const b = boxOf(els);
  if (b.x >= vb.x && b.y >= vb.y && b.x + b.width <= vb.x + vb.w && b.y + b.height <= vb.y + vb.h) return;
  const x1 = Math.min(b.x, vb.x), y1 = Math.min(b.y, vb.y), x2 = Math.max(b.x + b.width, vb.x + vb.w), y2 = Math.max(b.y + b.height, vb.y + vb.h);
  fitBox({ x: x1, y: y1, width: x2 - x1, height: y2 - y1 }, 0.04);
}
// 정답(gi번째 정답 묶음)을 맞힘. x, y: 이름표 자리. note: 덧붙일 말(비슷한 이름으로 알아들었을 때 등)
function answerHit(gi, x, y, note = "") {
  const q = cur();
  {
    found.add(gi); sfx.ok();
    elsOf(q.groups[gi]).forEach((e) => e.classList.add(tries === 0 ? "g1" : "g2"));
    tag(groupName(q, gi), x, y, tries === 0 ? "ok" : "mid", q.quiz ? 0 : 1100);
    if (q.all && found.size < q.groups.length) {
      paintAsk();
      $("#feedback").textContent = `맞아요! ${q.groups.length - found.size}곳 더 찾아요.`; $("#feedback").className = "feedback ok";
      return;
    }
    paintAsk(); busy = true; addScore(PTS[tries]); log.push({ q, tries, ok: true });
    const g = gameBy[G.game]; const isNew = g.onFound ? g.onFound(q) : false;
    const what = q.clue ? ` ${josa(groupName(q, gi), "이에요", "예요")}.` : ""; // 초성 문제는 정답이 여럿일 수 있어 맞힌 곳 이름으로
    const how = q.clue && G.ans !== "map" ? "맞혔어요" : "찾았어요";
    done((tries === 0 ? `맞아요! 한 번에 ${how}.` : "맞아요!") + what + note + (isNew ? " 도감에 새로 넣었어요!" : ""), "ok");
  }
}
// 틀린 곳(u)을 골랐음: 그곳을 잠깐 빨갛게 보여 주고 기회를 하나 씀
function answerMiss(u, x, y) {
  const q = cur();
  tries++; paintTries(); sfx.no();
  const wrongEls = q.groupLv ? unitsOf(u.g).map((v) => v.el) : [u.el];
  wrongEls.forEach((e) => { e.classList.add("wrong"); setTimeout(() => e.classList.remove("wrong"), 900); });
  tag(placeName(u), x, y, "bad", 1500);
  if (tries >= 3) return miss();
  $("#feedback").textContent = q.clue && G.ans !== "map"
    ? `아니에요. ${josa(placeName(u), "은", "는")} 지도에 빨갛게 보여 준 곳이에요. 다시 해 봐요 (기회 ${3 - tries}번 남음).`
    : `여기는 ${josa(placeName(u), "이에요", "예요")}. 다시 찾아봐요 (기회 ${3 - tries}번 남음).`;
  $("#feedback").className = "feedback no";
}
// 한 문제가 끝남: 지리 문제는 해설을 보여 주고 '다음 문제'를 기다림, 지명 찾기는 바로 넘어감
function done(msg, kind) {
  const q = cur();
  $("#feedback").className = "feedback " + kind;
  if (q.clue) $("#pSub").textContent = "정답: " + q.label + clueAfter(q);
  if (gameBy[G.game].onDone) gameBy[G.game].onDone();
  if (!$("#pPhoto").hidden) photoCap($("#pPhoto").dataset.id, true); // 답한 뒤에는 사진 설명까지
  if (q.quiz || ENG().wait) {
    $("#feedback").innerHTML = `<b>${esc(msg)}</b>${q.ex ? `<span class="ex">${esc(q.ex)}</span>` : ""}`;
    $("#nextBtn").hidden = false; $("#skipBtn").disabled = true;
    if ($("#app").classList.contains("sheet-min")) setSheet(false); // 휴대폰에서 판을 접은 채 풀었으면 펴서 '다음 문제'가 보이게
    $("#nextBtn").textContent = qi + 1 >= Q.length ? "결과 보기" : "다음 문제";
    $("#nextBtn").focus({ preventScroll: true });
    $("#nextBtn").scrollIntoView({ block: "nearest" });
  } else {
    $("#feedback").textContent = msg;
    later(() => G.on && next(), kind === "ok" ? 750 : 2000);
  }
}
function miss() {
  const q = cur(); busy = true; log.push({ q, tries: 3, ok: false });
  const rest = q.groups.map((g, i) => i).filter((i) => !found.has(i));
  const els = rest.flatMap((i) => elsOf(q.groups[i]));
  // 정답이 화면 밖이면 정답이 다 보이게 옮김
  const b = boxOf(els);
  if (b.x < vb.x || b.y < vb.y || b.x + b.width > vb.x + vb.w || b.y + b.height > vb.y + vb.h) fitBox(boxOf(q.groups.flat().map((c) => unitBy[c].el)), q.groupLv ? 0.3 : 1.2);
  els.forEach((e) => e.classList.add("reveal"));
  rest.forEach((i) => { const [x, y] = groupCenter(q.groups[i]); tag(groupName(q, i), x, y, "", q.quiz ? 0 : 1900); });
  later(() => els.forEach((e) => { e.classList.remove("reveal"); e.classList.add("g0"); }), 2000);
  done(q.quiz ? "정답은 깜빡이는 곳이에요." : `정답은 깜빡이는 곳이에요. ${josa(q.label, "을", "를")} 기억해 둬요.`, "no");
}
// 한 판(라운드)을 끝냄: 숨은 고장·이웃 여행처럼 점수를 엔진이 정하는 게임이 씀
//   r: { pts, ok, tries, badge: [종류, 글], msg, kind, sub }
//   sub: 한 문제(장)에 채점할 것이 여럿인 게임(이름표 붙이기: 한 장에 이름표 6개까지)이 넘김 → { n, ok, first, g, u }.
//        결과의 '한 번에 맞힘'·'맞힘'과 성장 기록(PROG.game 의 n·ok·first, 맞힌 곳 g·u)은 문제 수 대신 이 수로 셈(tally·foundOf). 점수·최고 기록의 of 는 그대로 장 수
function endRound(r) {
  busy = true; addScore(r.pts); log.push({ q: cur(), tries: r.tries, ok: r.ok, badge: r.badge, sub: r.sub });
  $("#score").textContent = scoreText();
  done(r.msg, r.kind);
}
// 연타 막기: 화면이 바뀌는 단추를 두 번 두드리면 둘째 누름이 새 화면의 같은 자리 단추(모르겠어요·그만하기·게임 목록 등)에 떨어졌어요(12-16·12-17)
// → 아래 단추를 누른 때·자리를 기억했다가, 0.7초 안에 30px 안의 자리를 다시 눌렀는데 그 단추가 아니면 그 click 을 버려요(capture 단계: 다른 처리기보다 먼저).
// 키보드로 누른 것·el.click()(좌표 0,0)은 막지도 기억하지도 않고, 버린 누름은 기억을 지우지 않아요(세 번째 두드림도 버림). 화면을 바꾸는 단추를 새로 만들면 여기에 넣어요.
// 뺐을 때 새는 곳(12-17, tests/core_test.js): #homeBtn 390×844 이상(첫 화면 카드가 눌려 설정 화면이 열림)·#backBtn 360×640(첫 화면의 '이어서 하기' 카드)·#fGiveUp 390×844(결과의 '다시 볼 곳' 줄이 눌림, 해롭지는 않음). 다른 크기에서는 새지 않지만 해롭지 않아 그대로 둠.
const TAP_ARM = "#goBtn, #againBtn, #retryWrongBtn, #nextBtn, #skipBtn, #quitBtn, #fGiveUp, #homeBtn, #backBtn";
let tapAt = null;
document.addEventListener("click", (e) => {
  if (!(e.clientX || e.clientY)) return;
  if (tapAt && performance.now() - tapAt.t < 700 && Math.hypot(e.clientX - tapAt.x, e.clientY - tapAt.y) < 30 && !tapAt.el.contains(e.target)) { e.preventDefault(); e.stopImmediatePropagation(); return; }
  const el = e.target.closest && e.target.closest(TAP_ARM);
  tapAt = el ? { t: performance.now(), x: e.clientX, y: e.clientY, el } : null;
}, true);
$("#skipBtn").onclick = () => { if (!G.on || busy) return; if (ENG().skip) return ENG().skip(); tries = 3; paintTries(); sfx.no(); miss(); };
$("#quitBtn").onclick = () => { if (G.on) finish(true); };
$("#nextBtn").onclick = () => { if (G.on && busy) { gTags.innerHTML = ""; next(); } };
document.addEventListener("keydown", (e) => { if (e.defaultPrevented || e.target === svg || document.querySelector("dialog[open]")) return; if (e.key === "Enter" && !$("#nextBtn").hidden && G.on) { e.preventDefault(); $("#nextBtn").click(); } });
function next() { qi++; if (qi >= Q.length) finish(); else ask(); }

// 결과의 '다시 볼 곳' 한 줄: 이름 · 상태 배지 · 지도로 가는 표시. 누른 줄은 aria-current로 표시
const reviewRow = (i, name, kind, text) => `<button data-i="${i}"><span>${esc(name)}</span><span class="badge ${kind}">${text}</span><span class="to-map" aria-hidden="true">›</span></button>`;
function pickReview(e) {
  const b = e.target.closest("button"); if (!b) return null;
  $("#review").querySelectorAll("button").forEach((x) => x.removeAttribute("aria-current")); b.setAttribute("aria-current", "true");
  return b;
}
// 결과 도장(선생님이 공책에 찍어 주는 그 도장): 90% 넘으면 '참 잘했어요', 60% 넘으면 '잘했어요', 아니면 '힘내요'. 그만하거나 두 팀 대결이면 안 찍음
function stampResult(ratio) {
  const st = $("#stamp"); st.classList.remove("pressed"); st.hidden = ratio == null;
  const box = $("#rStars"); box.hidden = ratio == null; box.innerHTML = "";
  if (ratio == null) return;
  $("#stampT").textContent = ratio >= 0.9 ? "참\n잘했어요" : ratio >= 0.6 ? "잘했어요" : "힘내요";
  void st.offsetWidth; st.classList.add("pressed");
  // 별: 90% 넘으면 3개, 60% 넘으면 2개, 끝까지 하면 1개. 이 게임에서 받은 가장 많은 별을 기록(첫 화면에 보임)
  const r = G.retry ? { stars: starsOf(ratio), up: false } : recPlay(G.game, ratio); // 틀린 곳만 다시 한 판은 별 기록에 안 넣음
  box.setAttribute("aria-label", `별 ${r.stars}개`);
  box.innerHTML = [0, 1, 2].map((i) => `<span class="rstar${i < r.stars ? " on" : ""}" style="--i:${i}">${icon("star")}</span>`).join("") + (r.up ? '<span class="newrec">별 기록 갱신</span>' : "");
  if (!matchMedia("(prefers-reduced-motion: reduce)").matches) for (let i = 0; i < r.stars; i++) setTimeout(() => sfx.star(i), 350 + i * 260);
}
function resultLabels(unit, first, ok, best, review) {
  $("#rSlash").hidden = false;
  $("#rUnit").textContent = unit; $("#rFirstL").textContent = first; $("#rOkL").textContent = ok; $("#rBestL").textContent = best; $("#reviewL").textContent = review;
}
// ── 성장(경험치·도전과제, js/progress.js)에 넘길 판 정보 ──
const playInfo = () => { const g = gameBy[G.game]; return { game: G.game, kind: g.kind, atlas: M.id, lv: (ENG().lv ? ENG().lv() : G.lv) || 1, retry: !!G.retry, team: !!G.team, daily: !!g.daily }; };
const totOf = () => ({ g: M.groups.filter(isQuiz).length, u: M.units.filter(isQuiz).length });
// 맞힌 곳: 정답이 한 곳인 문제만(여럿 중 하나를 고르는 문제는 어느 곳을 맞혔는지 log에 없음). 역사·퀴즈 문항은 장소 모으기에서 뺌
function foundOf(lg) {
  const g = new Set(), u = new Set();
  if (gameBy[G.game].kind !== "hist") lg.forEach((l) => {
    if (l.sub) { (l.sub.g || []).forEach((c) => g.add(c)); (l.sub.u || []).forEach((c) => u.add(c)); return; } // 한 장에 여럿(endRound 의 sub)
    const q = l.q; if (!l.ok || !q || q.quiz || !q.groups || q.groups.length !== 1) return;
    const cs = q.groups[0]; if (!cs.length || !unitBy[cs[0]]) return;
    if (q.groupLv) g.add(unitBy[cs[0]].g); else if (cs.length === 1) u.add(cs[0]);
  });
  return { g: [...g], u: [...u], tot: totOf() };
}
// 결과·성장 기록에 쓰는 문제 수: 보통은 한 문제가 하나, 한 장에 채점할 것이 여럿인 게임(endRound 의 sub)은 그 수만큼
function tally(lg) {
  return lg.reduce((T, l) => (l.sub ? { n: T.n + l.sub.n, ok: T.ok + l.sub.ok, first: T.first + l.sub.first } : { n: T.n + 1, ok: T.ok + (l.ok ? 1 : 0), first: T.first + (l.ok && l.tries === 0 ? 1 : 0) }), { n: 0, ok: 0, first: 0 });
}
function finish(quit) {
  roundId++; // 아직 남은 타이머(저절로 넘어가기 등)는 이제 일하지 않음
  if (ENG().cleanup) ENG().cleanup();
  G.on = false; clearInterval(timer); busy = false; svg.classList.remove("play"); $("#nextBtn").hidden = true;
  if (Q.length && (Q[0].quiz || ENG().fresh)) { clearMap(); fitHome(); }
  else M.units.forEach((u) => u.el.classList.remove("here")); // 칠한 곳 이름 맞히기의 표시
  const t = performance.now() - t0; $("#prog").style.width = "100%"; paintPips(); $("#streak").hidden = true; $("#streak").dataset.k = 0;
  const n = log.length, max = n * 100, T = tally(log);
  $("#rTitle").textContent = quit ? "그만한 곳까지 결과" : "결과";
  resultLabels("점", "한 번에 맞힘", "맞힘(기회 안에)", "내 최고 점수", "다시 볼 곳 (누르면 지도에서 보여요)");
  $("#rScore").textContent = score; $("#rMax").textContent = max;
  $("#rFirst").textContent = `${T.first} / ${T.n}`;
  $("#rOk").textContent = `${T.ok} / ${T.n}`;
  $("#rTime").textContent = fmtT(t);
  const key = bestKey(), best = store.get(key, null);
  if (!quit && !G.retry && n && !G.team && (!best || score > best.score || (score === best.score && t < best.t))) store.set(key, { score, of: n, t });
  const g = gameBy[G.game]; $("#rNote").textContent = g.note ? g.note(log, { quit, retry: G.retry }) : "";
  if (G.team) { // 두 팀 대결: 이긴 팀
    $("#rTitle").textContent = (quit ? "그만한 곳까지 · " : "") + (TEAM[0] === TEAM[1] ? "비겼어요!" : `${TEAM[0] > TEAM[1] ? 1 : 2}팀이 이겼어요!`);
    $("#rScore").textContent = `${TEAM[0]} : ${TEAM[1]}`; $("#rMax").textContent = ""; $("#rUnit").textContent = (ENG().teamUnit || "점") + " (1팀 : 2팀)"; $("#rSlash").hidden = true;
  }
  $("#shareBtn").hidden = !(g.share && !quit && !G.retry);
  if (g.share) $("#shareBtn").onclick = async () => {
    const t = g.share(log, score);
    try { await navigator.clipboard.writeText(t); $("#rNote").textContent = "복사했어요! 채팅방에 붙여 넣어 나눠요."; } catch { ASK.text("아래 글을 복사해 나눠요.", { value: t, copy: true }); }
  };
  if (!quit && !G.retry) markCourse();
  stampResult(quit || G.team ? null : max ? score / max : 0);
  if (ENG().result) ENG().result(quit); // 결과 화면의 지도를 엔진이 그림(땅따먹기 대결: 마지막 땅 모습)
  PROG.paintResult(n ? PROG.game({ ...playInfo(), ms: Math.round(t), n: T.n, ok: T.ok, first: T.first, quit, ...foundOf(log) }) : null);
  // 지난 판보다 나아진 정도(js/progress.js better): 그만둔 판·틀린 곳만 다시·두 팀 대결·오늘의 문제는 견주지도 저장하지도 않고 앞 글도 비워요
  { const cmp = !quit && !G.retry && !G.team && !g.daily && n > 0, nm = (l) => String((l.q && (l.q.label || l.q.title)) || "");
    PROG.better(cmp ? key : null, cmp ? { n: T.n, ok: T.ok, unit: "문제", okNames: log.filter((l) => l.ok).map(nm), missNames: log.filter((l) => !l.ok).map(nm) } : null); }
  const nb = store.get(key, null); $("#rBest").textContent = nb ? `${nb.score}점` : "-";
  const wrong = log.filter((l) => !l.ok || l.tries > 0);
  $("#review").className = "rlist";
  $("#review").innerHTML = wrong.length
    ? wrong.map((l, i) => reviewRow(i, l.q.label, ...(l.badge || (l.ok ? ["late", "△ 늦게 맞힘"] : ["miss", "✕ 놓침"])))).join("")
    : '<p class="allok">○ 모두 한 번에 맞혔어요!</p>';
  $("#reviewEx").textContent = "";
  $("#review").onclick = (e) => {
    const b = pickReview(e); if (!b) return; const q = wrong[+b.dataset.i].q;
    if (ENG().review) return ENG().review(q);
    if (q.quiz || ENG().fresh) clearMap(); else M.units.forEach((u) => u.el.classList.remove("look"));
    gTags.innerHTML = ""; svg.classList.toggle("lv1", q.groupLv);
    const els = q.groups.flat().map((c) => unitBy[c].el); els.forEach((x) => x.classList.add("look"));
    fitBox(boxOf(els), q.groupLv ? 0.4 : (els.length > 1 ? 0.5 : 2.5));
    q.groups.forEach((g, i) => { const [x, y] = groupCenter(g); tag(groupName(q, i), x, y); });
    $("#reviewEx").textContent = q.ex ? `${q.title} — ${q.ex}` : "";
  };
  $("#retryWrongBtn").hidden = !wrong.length;
  $("#retryWrongBtn").onclick = () => start(shuffle(wrong.map((l) => l.q)));
  show("result"); $("#app").classList.remove("play-mode");
  if (!quit) sfx.end();
}

// ───────── 이름 알아듣기(빈 지도 채우기·모양 보고 이름 쓰기가 함께 씀) ─────────
// 띄어쓰기·문장부호·대소문자·악센트는 무시. 맞는 이름이 없으면 '비슷한 이름'이 딱 하나일 때만 그것으로 알아들음
//   (니카과라 → 니카라과, moroco → morocco). 비슷한 곳이 둘 이상이면(참비아: 감비아·잠비아) 알아듣지 않음
const norm = (t) => String(t).normalize("NFD").replace(/[\u0300-\u036f]/g, "").normalize("NFC").toLowerCase().replace(/[^0-9a-z가-힣]/g, "");
const HANGUL = /[가-힣]/;
// 한글 음절을 자모로 풀기(모음 하나 틀린 것 같은 작은 실수를 재려고)
function jamo(s) {
  let o = "";
  for (const ch of s) {
    const c = ch.charCodeAt(0) - 0xac00;
    if (c < 0 || c > 11171) { o += ch; continue; }
    o += String.fromCharCode(0x1100 + ((c / 588) | 0), 0x1161 + (((c % 588) / 28) | 0)) + (c % 28 ? String.fromCharCode(0x11a7 + (c % 28)) : "");
  }
  return o;
}
// 편집 거리: 한 글자 바꾸기·넣기·빼기, 이웃한 두 글자 자리 바꾸기를 각각 1로 셈
function osa(a, b) {
  a = [...a]; b = [...b];
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
  }
  return d[a.length][b.length];
}
// 쓴 글 v가 이름 k와 '조금만' 다른지. 다르면 null, 비슷하면 작을수록 더 비슷한 값
function closeness(v, k) {
  const hv = HANGUL.test(v), hk = HANGUL.test(k);
  if (hv !== hk || Math.abs(v.length - k.length) > 2) return null;
  if (hk) { // 한글: 글자 단위(dS)와 자모 단위(dJ)
    const dS = osa(v, k), dJ = osa(jamo(v), jamo(k)), n = k.length;
    const swap = dS === 1 && [...v].sort().join("") === [...k].sort().join(""); // 두 글자 자리만 바뀜
    const ok = dJ <= 1 || (n >= 3 && (dJ <= 2 || swap)) || (n >= 5 && dS <= 1) || (n >= 7 && dS <= 2);
    return ok ? dS * 10 + Math.min(dJ, 9) : null;
  }
  const d = osa(v, k), n = k.length; // 영어
  return (n >= 4 && d <= 1) || (n >= 7 && d <= 2) || (n >= 12 && d <= 3) ? d * 10 : null;
}
// items[i].keys(받아 줄 이름들)로 찾아보기 표를 만듦. find(글) → { idx: [items 번호], fuzzy } 또는 null
function nameIndex(items) {
  const keys = new Map();
  items.forEach((it, i) => it.keys.forEach((k) => {
    k = norm(k); if (!k) return;
    if (!keys.has(k)) keys.set(k, []);
    if (!keys.get(k).includes(i)) keys.get(k).push(i);
  }));
  return {
    keys,
    find(text) {
      const v = norm(text); if (!v) return null;
      if (keys.has(v)) return { idx: keys.get(v), fuzzy: false };
      if (v.length < 2) return null;
      let best = Infinity, hits = [];
      keys.forEach((idx, k) => { const c = closeness(v, k); if (c == null) return; if (c < best) { best = c; hits = [idx]; } else if (c === best) hits.push(idx); });
      return new Set(hits.map((h) => h.join(","))).size === 1 ? { idx: hits[0], fuzzy: true } : null;
    },
  };
}
// Enter로 제출: 한글 조합 중에 누르면(일부 브라우저) 조합이 끝난 뒤 한 번만 제출(1초 안에 끝날 때만).
// 맥 크롬처럼 Enter가 두 번 들어와도 먼저 제출한 쪽이 칸을 비우므로 두 번째는 빈 칸이라 아무 일도 없음(선생님 제보 11-17)
function bindEnter(input, submit) {
  let pending = 0;
  input.addEventListener("keydown", (e) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    if (e.isComposing || e.keyCode === 229) { pending = performance.now(); return; }
    pending = 0; submit();
  });
  input.addEventListener("compositionstart", () => (pending = 0));
  input.addEventListener("compositionend", () => { const t = pending; pending = 0; if (t && performance.now() - t < 1000) setTimeout(submit, 0); });
  input.addEventListener("input", () => input.classList.remove("shake"));
}
const shake = (i) => { i.classList.remove("shake"); void i.offsetWidth; i.classList.add("shake"); };

// ───────── 빈 지도 ─────────
const F = { on: false, items: [], idx: null, found: 0, t0: 0, limit: 0, timer: 0 };
const ATLAS_TEXT = {
  korea: {
    labelAt: { 경기도: "용인시", 충청남도: "청양군", 인천광역시: "영종구" },
    old: {
      전라남도: "2026년 7월부터 전라남도는 광주와 합쳐져 전남광주통합특별시가 되었어요.",
      광주광역시: "2026년 7월부터 광주광역시는 전라남도와 합쳐져 전남광주통합특별시가 되었어요.",
      전라북도: "전라북도는 2024년부터 전북특별자치도가 되었어요.",
      인천중구: "2026년 7월부터 인천 중구는 제물포구와 영종구로 나뉘었어요.",
      인천동구: "2026년 7월부터 인천 동구는 제물포구가 되었어요.",
      인천서구: "2026년 7월부터 인천 서구는 서해구와 검단구로 나뉘었어요.",
    },
    oldShort: { 전남: "전라남도", 광주: "전라남도" },
    alias: {},
  },
  world: {
    labelAt: { 유럽: "벨라루스" },
    old: {
      터키: "터키는 2022년부터 튀르키예라고 불러요.",
      그루지야: "그루지야는 지금 조지아라고 불러요.",
      버마: "버마는 지금 미얀마라고 불러요.",
      스와질란드: "스와질란드는 2018년부터 에스와티니가 되었어요.",
      마케도니아: "마케도니아는 2019년부터 북마케도니아가 되었어요.",
    },
    oldShort: {},
    alias: { KOR: ["한국", "남한"], PRK: ["조선"], USA: ["미합중국"], AUS: ["호주"], ZAF: ["남아공"], TWN: ["대만"], GBR: ["잉글랜드"], COD: ["민주콩고"], COG: ["콩고"], ARE: ["아랍에미리트연합국"], CZE: ["체코공화국"], DOM: ["도미니카공화국"], CAF: ["중앙아프리카"], VAT: ["바티칸시국"], nam: ["북미"], sam: ["남미"] },
  },
};
const AT = () => ATLAS_TEXT[M.id] || { labelAt: {}, old: {}, oldShort: {}, alias: {} }; // 읍면동 지도는 바꿀 것 없음
function groupLabelAt(s) {
  const n = AT().labelAt[s.n]; const u = n && M.units.find((x) => x.n === n && x.g === s.c);
  return u ? [u.x, u.y] : [s.x, s.y];
}
function groupKeys(s) {
  const k = [s.n, s.short];
  if (/특별자치도$/.test(s.n)) k.push(s.short + "도");
  if (/(특별시|광역시|특별자치시)$/.test(s.n)) k.push(s.short + "시");
  if (s.n === "전남광주통합특별시") k.push("전남광주특별시", "전남광주시");
  if (atlasKind(M.id) === "dong") { const b = s.n.replace(/(시|군|구)$/, ""); if (b.length >= 2 && b !== s.n) k.push(b); } // 읍면동 지도의 묶음은 시군구
  return k.concat(s.alt || []); // 세계: 영어 이름(Asia 등), 북미·남미
}
function unitKeys(u) {
  const k = [u.n];
  if (M.id === "korea") {
    const base = u.n.replace(/(시|군|구)$/, "");
    if (base.length >= 2 && base !== u.n) k.push(base);
    if (u.n === "세종특별자치시") k.push("세종", "세종시");
    // 시도를 붙여 써도 받음(부산 중구, 부산광역시 중구, 경기 광주시). 이름이 겹치는 구는 이렇게 써야 한 곳만 채워짐
    const s = groupBy[u.g]; k.push(`${s.short} ${u.n}`, `${s.n} ${u.n}`); if (base.length >= 2 && base !== u.n) k.push(`${s.short} ${base}`);
  } else if (atlasKind(M.id) === "dong") { // 읍면동: '사직동'·'사직', 이름이 겹치면 '종로구 사직동'
    const base = u.n.replace(/(동|읍|면)$/, ""), s = groupBy[u.g];
    if (base.length >= 2 && base !== u.n) k.push(base);
    k.push(`${s.short} ${u.n}`);
  } else k.push(...(AT().alias[u.c] || []), ...(u.alt || [])); // 세계: 영어 이름·국가 코드·다른 이름(data/world.js)
  return k;
}
function fillStart() {
  // 채울 곳 목록: 1단계는 묶음(시도·대륙), 2·3단계는 단위(시군구·나라)
  if (G.lv === 1) F.items = M.groups.filter(isQuiz).map((s) => { const [x, y] = groupLabelAt(s); return { name: s.n, label: s.short, codes: unitsOf(s.c).map((u) => u.c), keys: groupKeys(s), x, y }; });
  else F.items = (G.lv === 2 ? unitsOf(curGrp()) : M.units).filter(isQuiz).map((u) => ({ name: G.lv === 3 ? dupLabel(u) : u.n, codes: [u.c], keys: unitKeys(u), x: u.x, y: u.y }));
  F.idx = nameIndex(F.items);
  F.items.forEach((it) => (it.done = false));
  F.found = 0; F.on = true;
  // 시간: 1단계 3분(세계 대륙 2분), 2단계 한 곳에 12초(최소 2분), 3단계 20분
  F.limit = !G.timed ? 0 : G.lv === 1 ? (M.id === "korea" ? 180 : M.id === "world" ? 120 : Math.max(120, F.items.length * 12)) : G.lv === 3 ? Math.max(1200, F.items.length * 4) : Math.max(120, F.items.length * 12);
  preview(); svg.classList.remove("play");
  $("#app").classList.add("play-mode"); $("#legend").hidden = true;
  $("#fScope").textContent = G.lv === 1 ? `전체 ${M.groupName} ${F.items.length}` : G.lv === 2 ? `${groupBy[curGrp()].n} ${M.unitName} ${F.items.length}` : `전체 ${M.unitName} ${F.items.length}`;
  $("#fInput").placeholder = M.id === "korea" ? (G.lv === 1 ? "예: 경기도" : "예: 수원시") : M.id === "world" ? (G.lv === 1 ? "예: 아시아, Asia" : "예: 브라질, Brazil") : (G.lv === 1 ? "예: " + M.groups[0].n : "예: " + M.units[0].n);
  $("#fClockL").textContent = F.limit ? "남은 시간" : "걸린 시간";
  $("#fFeedback").textContent = ""; $("#fFeedback").className = "feedback"; $("#fList").innerHTML = ""; $("#fInput").value = "";
  show("fill"); paintFill();
  F.t0 = performance.now(); clearInterval(F.timer);
  F.timer = setInterval(tickFill, 250); tickFill();
  setTimeout(() => $("#fInput").focus(), 50);
}
function paintFill() {
  $("#fCount").textContent = `${F.found}/${F.items.length}`;
  $("#fProg").style.width = (F.found / F.items.length) * 100 + "%";
}
function tickFill() {
  if (!F.on) return;
  const e = performance.now() - F.t0;
  if (F.limit) {
    const left = F.limit * 1000 - e;
    $("#fClock").textContent = fmtT(Math.max(0, left));
    if (left <= 0) fillEnd("time");
  } else $("#fClock").textContent = fmtT(e);
}
// 제출은 Enter나 확인 단추로만 받음(한글 조합 문제로 글자마다 자동 확인은 하지 않음)
function clearInput() { $("#fInput").value = ""; }
// 쓴 이름이 아직 안 채운 곳의 이름과 맞으면 채움. 비슷한 이름으로 알아들었으면 바른 이름을 알려 줌
function tryFill() {
  if (!F.on) return;
  const typed = $("#fInput").value.trim(), v = norm(typed); if (!v) return;
  const r = F.idx.find(typed);
  // 예전 이름(전라남도, 터키 등)은 채우지 않고 지금 이름을 알려 줌
  const old = AT().old[AT().oldShort[v] && G.lv === 1 ? AT().oldShort[v] : v];
  if (old && (!r || r.fuzzy)) { $("#fFeedback").textContent = old; $("#fFeedback").className = "feedback no"; return clearInput(); }
  const hit = r ? r.idx.filter((i) => !F.items[i].done) : [];
  if (hit.length) {
    hit.forEach((i) => {
      const it = F.items[i]; it.done = true; F.found++;
      it.codes.forEach((c) => unitBy[c].el.classList.add("g1"));
      tag(it.label || it.name, it.x, it.y, "ok", F.items.length <= 50 ? 0 : 1500);
      $("#fList").insertAdjacentHTML("afterbegin", `<span>${esc(it.name)}</span>`);
    });
    [...$("#fList").children].slice(10).forEach((x) => x.remove());
    sfx.ok(); paintFill();
    const name = F.items[hit[0]].name;
    $("#fFeedback").textContent = r.fuzzy ? `'${typed}'${josa(typed, "은", "는").slice(typed.length)} ${josa(name, "으로", "로")} 알아들었어요. 바른 이름은 ${josa(name, "이에요", "예요")}.`
      : hit.length > 1 ? `${hit.length}곳을 한꺼번에 채웠어요!` : `${name} 채웠어요!`;
    $("#fFeedback").className = "feedback ok";
    clearInput();
    if (F.found === F.items.length) fillEnd("all");
    return;
  }
  const eun = /[가-힣a-z0-9]$/i.test(typed) ? josa(typed, "은", "는").slice(typed.length) : "은(는)";
  $("#fFeedback").textContent = r ? `이미 채운 곳이에요${r.fuzzy ? ` (${F.items[r.idx[0]].name})` : ""}.` : `'${typed}'${eun} ${G.lv === 2 ? "이 범위에" : "목록에"} 없어요.`;
  $("#fFeedback").className = "feedback no";
  if (!r) { sfx.no(); shake($("#fInput")); }
  clearInput();
}
bindEnter($("#fInput"), tryFill);
// 확인 단추: 누르는 순간 입력 칸에서 포커스가 빠지며 조합이 끝나므로 완성된 글자로 확인
$("#fOk").onclick = () => { tryFill(); if (F.on) $("#fInput").focus({ preventScroll: true }); };
$("#fGiveUp").onclick = () => fillEnd("quit");

function fillEnd(why) {
  if (!F.on) return;
  if (why !== "quit") markCourse();
  stampResult(why === "quit" ? null : F.found / F.items.length);
  PROG.paintResult(PROG.game({ ...playInfo(), ms: Math.round(Math.min(performance.now() - F.t0, F.limit ? F.limit * 1000 : Infinity)), fill: { found: F.found, total: F.items.length }, quit: why === "quit", ok: F.found, first: 0,
    ...(G.lv === 1 ? { g: F.items.filter((it) => it.done).map((it) => unitBy[it.codes[0]].g) } : { u: F.items.filter((it) => it.done && it.codes.length === 1).map((it) => it.codes[0]) }), tot: totOf() }));
  PROG.better(why === "quit" ? null : bestKey(), why === "quit" ? null : { n: F.items.length, ok: F.found, unit: "곳", okNames: F.items.filter((it) => it.done).map((it) => it.name), missNames: F.items.filter((it) => !it.done).map((it) => it.name) });
  F.on = false; clearInterval(F.timer); $("#fInput").blur();
  const t = Math.min(performance.now() - F.t0, F.limit ? F.limit * 1000 : Infinity);
  const miss = F.items.filter((it) => !it.done);
  miss.forEach((it) => it.codes.forEach((c) => unitBy[c].el.classList.add("g0")));
  if (miss.length <= 50) miss.forEach((it) => tag(it.label || it.name, it.x, it.y, "bad"));
  $("#rTitle").textContent = why === "all" ? "모두 채웠어요!" : why === "time" ? "시간이 다 됐어요" : "결과";
  $("#rScore").textContent = F.found; $("#rMax").textContent = F.items.length;
  resultLabels("곳", "채운 비율", "못 채운 곳", "내 최고 기록", "못 채운 곳 (누르면 지도에서 보여요)");
  $("#rFirst").textContent = Math.round((F.found / F.items.length) * 100) + "%";
  $("#rOk").textContent = miss.length + "곳";
  $("#rTime").textContent = fmtT(t);
  const key = bestKey(), best = store.get(key, null);
  if (!best || F.found > best.found || (F.found === best.found && t < best.t)) store.set(key, { found: F.found, total: F.items.length, t });
  const nb = store.get(key, null); $("#rBest").textContent = nb ? `${nb.found}곳 · ${fmtT(nb.t)}` : "-";
  $("#review").className = "rlist" + (miss.length > 6 ? " dense" : "");
  $("#rNote").textContent = "";
  $("#review").innerHTML = miss.length ? miss.map((it, i) => reviewRow(i, it.name, "miss", "✕ 못 채움")).join("") : '<p class="allok">○ 한 곳도 빠짐없이 채웠어요!</p>';
  $("#reviewEx").textContent = "";
  $("#review").onclick = (e) => {
    const b = pickReview(e); if (!b) return; const it = miss[+b.dataset.i];
    M.units.forEach((u) => u.el.classList.remove("look"));
    const els = it.codes.map((c) => unitBy[c].el); els.forEach((x) => x.classList.add("look"));
    fitBox(boxOf(els), G.lv === 1 ? 0.6 : 2.5); tag(it.label || it.name, it.x, it.y);
  };
  $("#retryWrongBtn").hidden = true;
  show("result"); $("#app").classList.remove("play-mode");
  if (why === "all") sfx.end();
}
$("#goBtn").onclick = () => (G.mode === "fill" ? fillStart() : start());
$("#againBtn").onclick = () => (G.mode === "fill" ? fillStart() : start());
const LEGEND = $("#legend").innerHTML;
$("#homeBtn").onclick = () => { $("#legend").hidden = true; goHome(); };
// 내 기록·로그인 창(js/me.js). 닫기 단추, 바깥(어두운 곳) 누르면 닫힘. 로그인·나가기 하면 첫 화면 기록(별·레벨)을 다시 그림
$("#meBtn").onclick = () => ME.openMe();
$("#boardBtn").onclick = () => BOARD.open();
document.querySelectorAll(".sheet-box").forEach((d) => {
  let down = null; // 누르기 시작한 곳: 창 안의 글자를 끌다가 창 밖에서 손을 뗀 것은 '바깥 누름'으로 치지 않아요
  d.addEventListener("pointerdown", (e) => (down = e.target));
  d.addEventListener("click", (e) => { const out = e.target === d && (down === d || down == null); down = null; if (out || e.target.closest("[data-close]")) d.close(); });
  d.addEventListener("close", () => { if (document.body.dataset.screen === "home") paintHero(); });
});
ACCOUNT.on(() => { if (document.body.dataset.screen === "home") { paintHero(); paintTabs(); } });
function show(id) {
  loadGiveUp(); // 지도를 못 불러와 「다시 시도」를 기다리던 중에 화면을 바꾸면 그 기다림은 버려요
  if (window.EDIT && EDIT.on && id !== "edit") EDIT.close();
  ["home", "setup", "play", "fill", "result", "edit"].forEach((s) => ($("#" + s).hidden = s !== id));
  document.body.dataset.screen = id; // 화면마다 배치가 다름(css/shell.css)
  $("#panel").scrollTop = 0; $("#home").scrollTop = id === "home" ? $("#home").scrollTop : 0; setSheet(false);
  if (id !== "home") requestAnimationFrame(refit); // 진행판 크기가 바뀌면 지도 비율도 다시
}

// 판이 길어 아래에 더 있을 때 알리는 그림자(13번 ⑤): 판(#panel)이 스크롤되고 끝까지 안 갔으면 panel.dataset.more 를 "bar"(아래에 단추 줄 .start-bar 가 붙어 있음: 그 줄 위쪽에 그림자)
//   또는 "edge"(판 아래 가장자리 안쪽에 그림자)로. 끝까지 가거나 내용이 다 보이면 지워요. 그림은 css/shell.css 의 box-shadow(그라디언트 아님).
//   스크롤·크기·내용이 바뀔 때마다 부르되 한 프레임에 한 번만 셈해요.
(() => {
  const panel = $("#panel"); let raf = 0;
  const paint = () => {
    raf = 0;
    const more = panel.scrollHeight - panel.clientHeight - panel.scrollTop > 6;
    const bar = [...panel.querySelectorAll(".start-bar")].some((b) => b.offsetParent !== null);
    const v = more ? (bar ? "bar" : "edge") : "";
    if ((panel.dataset.more || "") !== v) panel.dataset.more = v;
  };
  const ask = () => { if (!raf) raf = requestAnimationFrame(paint); };
  panel.addEventListener("scroll", ask, { passive: true });
  new ResizeObserver(ask).observe(panel);
  new MutationObserver(ask).observe(panel, { childList: true, subtree: true, attributes: true, attributeFilter: ["hidden", "class", "style", "open"] });
  window.addEventListener("resize", ask);
  ask();
})();
// 글자·화면 설정(KRDS 방식): 글자 크기 5단계, 선명한 화면. 이 기기에 기억
// 전자칠판 같은 큰 화면(폭 1600px·높이 900px 이상)에서는 판과 글자가 작아 보여서, 사용자가 글자 크기를 고른 적이 없을 때만 저절로 1.3배(디자인 제안 2).
//   view.z 는 '고른 값'(없으면 null)이고, 실제로 쓰는 배율은 zoomNow(). 고르면(보통 포함) 그 값이 우선이고, 「저절로」를 누르면 고른 값을 지워 다시 자동으로 돌아와요.
const BIG_SCREEN = matchMedia("(min-width: 1600px) and (min-height: 900px)"), AUTO_ZOOM = 1.3;
const view = { z: store.get("zoom", null), c: store.get("contrast", "normal") };
const zoomAuto = () => view.z == null && BIG_SCREEN.matches;
const zoomNow = () => (view.z == null ? (BIG_SCREEN.matches ? AUTO_ZOOM : 1) : +view.z || 1);
function paintView() {
  UIZ = zoomNow();
  document.documentElement.style.setProperty("--ui-zoom", UIZ);
  document.documentElement.dataset.contrast = view.c;
  $("#sizeOpts").querySelectorAll("button").forEach((b) => {
    if (b.dataset.z === "auto") { b.hidden = !BIG_SCREEN.matches; b.setAttribute("aria-checked", String(zoomAuto())); }
    else b.setAttribute("aria-checked", String(!zoomAuto() && +b.dataset.z === UIZ));
  });
  $("#zoomAutoNote").hidden = !zoomAuto();
  $("#contrastOpts").querySelectorAll("button").forEach((b) => b.setAttribute("aria-checked", String(b.dataset.c === view.c)));
  refit(); // 진행판 폭이 바뀌면 지도 비율도 다시
  fitOpts();
}
BIG_SCREEN.addEventListener("change", () => paintView()); // 창 크기를 바꿔 큰 화면이 되거나 벗어날 때(고른 값이 없을 때만 배율이 달라져요)
// 보기 단추 칸(#ansOpts)은 두 칸이 기본. 글자를 키웠거나 화면이 좁아 긴 이름이 칸을 넘치면 한 줄에 하나씩(.one).
// 글자 수로 어림하지 않고 그려진 폭으로 잼 → 보기 내용·글자 크기·화면 폭이 바뀔 때마다 다시 봄.
// (ResizeObserver 로 이 칸을 지켜보면 .one 이 높이를 바꿔 스스로를 다시 부르므로, 창 크기 변화와 내용 변화만 봄)
function fitOpts() {
  const ao = $("#ansOpts"); ao.classList.remove("one");
  if (!ao.hidden && ao.scrollWidth > ao.clientWidth + 1) ao.classList.add("one");
}
new MutationObserver(fitOpts).observe($("#ansOpts"), { childList: true, subtree: true });
window.addEventListener("resize", fitOpts);
function openView(open) {
  $("#viewPop").hidden = !open; $("#viewBtn").setAttribute("aria-expanded", String(open));
  if (open) $("#sizeOpts [aria-checked=true]")?.focus();
}
$("#viewBtn").onclick = () => openView($("#viewPop").hidden);
$("#sizeOpts").onclick = (e) => {
  const b = e.target.closest("button"); if (!b) return;
  if (b.dataset.z === "auto") { view.z = null; store.del("zoom"); } else { view.z = +b.dataset.z; store.set("zoom", view.z); }
  paintView();
};
$("#contrastOpts").onclick = (e) => { const b = e.target.closest("button"); if (b) { view.c = b.dataset.c; store.set("contrast", view.c); paintView(); } };
document.addEventListener("click", (e) => { if (!$("#viewPop").hidden && !e.target.closest("#viewPop, #viewBtn")) openView(false); });
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("#viewPop").hidden) { openView(false); $("#viewBtn").focus(); } });
paintView();
// '어떻게 해요?'는 처음엔 펼쳐 두고, 접으면 그대로 기억
$("#help").open = store.get("help", true);
$("#help").addEventListener("toggle", () => store.set("help", $("#help").open));
// 휴대폰: 아래쪽 판 접기·펼치기(접으면 문제 카드만 남고 지도가 넓어짐)
function setSheet(min) {
  $("#app").classList.toggle("sheet-min", min);
  $("#sheetHandle").setAttribute("aria-expanded", String(!min));
  $("#sheetHandle").setAttribute("aria-label", min ? "진행판 펼치기" : "진행판 접기");
}
$("#sheetHandle").onclick = () => setSheet(!$("#app").classList.contains("sheet-min"));

// 주소 끝에 #quiz 처럼 게임 이름이 있으면 그 게임 설정을 바로 열어요(수업 때 링크로 나눠 주기)
const startHash = (() => { try { return decodeURIComponent(location.hash.slice(1)); } catch { return location.hash.slice(1); } })(); // 잘못된 %(#color?lv=%)도 풀지 않고 그대로 씀
if (startHash.startsWith("local=")) openLocalLink(location.hash.slice(7));
else { const [sid, sp] = parseHash(startHash); if (gameBy[sid] && ready(gameBy[sid])) openGame(sid, sp); else goHome(); }
// 로딩 화면 걷기: 첫 지도가 그려진 뒤(글꼴이 늦으면 기다리지 않음)
(async () => { try { await Promise.race([document.fonts ? document.fonts.ready : 0, new Promise((r) => setTimeout(r, 1200))]); } catch {} const b = $("#boot"); b.classList.add("out"); setTimeout(() => b.remove(), 400); })();
