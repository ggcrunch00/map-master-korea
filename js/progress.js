// ───────── 성장: 경험치·레벨·도전과제 ─────────
// 한 판이 끝날 때 본체(finish·fillEnd)가 PROG.game(정보)를 불러요. 여기서 경험치를 셈하고 도전과제를 살펴요.
// 기록은 store "prog" 하나(내 기록이라 계정마다 따로, js/account.js).
//   prog = { v, xp, plays, firsts, perfect, days: { "2026-12-15": 판 수 }, today: { d, n: { 게임: 판 수 } },
//            dailyDays: { 날: 1 }, tried: { 게임: 판 수 }, atl: { korea: 1, world: 1, dong: 1 }, hist, team, fillAll, daily,
//            found: { korea: { g: {}, u: {} }, world: { g: {}, u: {} }, dong: { u: {} } }, tot: { korea: { g, u }, world: { g, u } },
//            ach: { 도전과제 id: 받은 때(ms) } }
// 경험치 원칙(초등 수업용)
//  - 맞힌 만큼 받고, 끝까지 하면 조금 더 받아요. 점수가 낮아도 끝까지 하면 받는 몫이 있어요.
//  - 같은 놀이를 하루에 여러 번 되풀이하면 반만 받아요(쉬운 판 되풀이로 레벨만 올리는 것 막기). 다른 놀이를 권해요.
//  - 다른 학생과 견주는 순위표는 두지 않아요(자기 성장만 보여 줌).
(() => {
  "use strict";
  const KEY = "prog";
  const blank = () => ({ v: 1, xp: 0, plays: 0, firsts: 0, perfect: 0, days: {}, today: { d: "", n: {} }, tried: {}, atl: {}, hist: 0, team: 0, fillAll: 0, daily: 0,
    found: { korea: { g: {}, u: {} }, world: { g: {}, u: {} }, dong: { u: {} } }, tot: {}, ach: {} });
  const load = () => { const s = store.get(KEY, null); if (!s) return blank(); const b = blank(); return { ...b, ...s, found: { ...b.found, ...(s.found || {}) } }; };
  const save = (s) => store.set(KEY, s);
  const day = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

  // ── 레벨: 다음 레벨까지 150, 200, 250 …(50씩 늘어남) ──
  //  수업 한 시간(8판쯤, 약 800)이면 4~5레벨, 열 시간쯤이면 15레벨 언저리
  const need = (lv) => 150 + 50 * (lv - 1);
  function levelOf(xp) { let lv = 1, base = 0; while (xp >= base + need(lv)) { base += need(lv); lv++; } return { lv, into: xp - base, need: need(lv), base }; }
  // 레벨 이름: 지도의 넓이(동네 → 지구)로 커져요. 이야기·캐릭터 없이 범위만
  const TITLES = [[1, "동네 탐험가"], [5, "고장 탐험가"], [10, "시도 탐험가"], [15, "국토 탐험가"], [20, "대륙 탐험가"], [30, "지구 탐험가"], [40, "지도 마스터"]];
  const titleOf = (lv) => TITLES.filter(([l]) => lv >= l).pop()[1];

  // 연속으로 한 날
  function streak(days) {
    const has = (d) => days[day(d)] > 0; const d = new Date(); let cur = 0;
    if (!has(d)) d.setDate(d.getDate() - 1); // 오늘 아직 안 했으면 어제까지 이어진 것을 셈
    while (has(d)) { cur++; d.setDate(d.getDate() - 1); }
    // 가장 긴 연속
    const ks = Object.keys(days).filter((k) => days[k] > 0).sort(); let best = 0, run = 0, prev = null;
    ks.forEach((k) => { const t = new Date(k + "T00:00:00"); run = prev && (t - prev) / 864e5 === 1 ? run + 1 : 1; best = Math.max(best, run); prev = t; });
    return { cur, best: Math.max(best, cur) };
  }
  const cnt = (o) => Object.keys(o || {}).length;
  const kindsTried = (s) => cnt(s.tried);
  // GAMES·ready·sfx는 본체의 const라 window에 없음 → 이름으로 바로 씀(불릴 때는 이미 있음)
  const readyGames = () => (typeof GAMES === "undefined" ? 40 : GAMES.filter((g) => ready(g)).length);
  const stars3 = () => Object.values(store.get("rec", {})).filter((r) => r.stars >= 3).length;

  // ── 도전과제 ── val(s): 지금 값, n: 목표. 목표가 지도 크기에 따라 다르면 n이 함수
  //  tier: 1(쉬움, +30) 2(보통, +60) 3(어려움, +120)
  const A = [
    // 꾸준함
    { id: "first", grp: "꾸준함", icon: "footprints", t: "첫걸음", d: "놀이 한 판을 끝까지 해요", n: 1, val: (s) => s.plays, tier: 1 },
    { id: "plays10", grp: "꾸준함", icon: "stack", t: "열 판", d: "놀이를 10판 끝까지 해요", n: 10, val: (s) => s.plays, tier: 1 },
    { id: "plays50", grp: "꾸준함", icon: "stack", t: "쉰 판", d: "놀이를 50판 끝까지 해요", n: 50, val: (s) => s.plays, tier: 2 },
    { id: "plays200", grp: "꾸준함", icon: "stack", t: "이백 판", d: "놀이를 200판 끝까지 해요", n: 200, val: (s) => s.plays, tier: 3 },
    { id: "days3", grp: "꾸준함", icon: "flame", t: "사흘 연속", d: "3일 동안 날마다 한 판 이상 해요", n: 3, val: (s) => streak(s.days).best, tier: 1 },
    { id: "days7", grp: "꾸준함", icon: "flame", t: "일주일 연속", d: "7일 동안 날마다 한 판 이상 해요", n: 7, val: (s) => streak(s.days).best, tier: 2 },
    { id: "days20", grp: "꾸준함", icon: "flame", t: "스무 날 연속", d: "20일 동안 날마다 한 판 이상 해요", n: 20, val: (s) => streak(s.days).best, tier: 3 },
    { id: "daily7", grp: "꾸준함", icon: "calendar-check", t: "오늘의 문제 7번", d: "오늘의 문제를 서로 다른 날 7번 끝내요", n: 7, val: (s) => s.daily, tier: 2 },
    // 정확함
    { id: "perfect", grp: "정확함", icon: "target", t: "모두 한 번에", d: "다섯 문제 넘는 판을 모두 한 번에 맞혀요", n: 1, val: (s) => s.perfect, tier: 1 },
    { id: "perfect10", grp: "정확함", icon: "target", t: "모두 한 번에 10번", d: "모두 한 번에 맞힌 판이 10번", n: 10, val: (s) => s.perfect, tier: 3 },
    { id: "firsts100", grp: "정확함", icon: "check-circle", t: "한 번에 100문제", d: "한 번에 맞힌 문제가 모두 100개", n: 100, val: (s) => s.firsts, tier: 1 },
    { id: "firsts500", grp: "정확함", icon: "check-circle", t: "한 번에 500문제", d: "한 번에 맞힌 문제가 모두 500개", n: 500, val: (s) => s.firsts, tier: 2 },
    { id: "firsts2000", grp: "정확함", icon: "check-circle", t: "한 번에 2000문제", d: "한 번에 맞힌 문제가 모두 2000개", n: 2000, val: (s) => s.firsts, tier: 3 },
    { id: "stars5", grp: "정확함", icon: "star", t: "별 셋 다섯 놀이", d: "별 3개를 받은 놀이가 5가지", n: 5, val: () => stars3(), tier: 2 },
    { id: "stars20", grp: "정확함", icon: "star", t: "별 셋 스무 놀이", d: "별 3개를 받은 놀이가 20가지", n: 20, val: () => stars3(), tier: 3 },
    // 지도 탐험: 맞힌 곳 모으기(한 곳은 한 번만 셈)
    { id: "sidoAll", grp: "지도 탐험", icon: "map-trifold", t: "시도 한 바퀴", d: "우리나라 시도를 모두 한 번 이상 맞혀요", n: (s) => (s.tot.korea || {}).g || 17, val: (s) => cnt(s.found.korea.g), tier: 1 },
    { id: "sgg50", grp: "지도 탐험", icon: "map-pin", t: "시군구 50곳", d: "서로 다른 시군구 50곳을 맞혀요", n: 50, val: (s) => cnt(s.found.korea.u), tier: 1 },
    { id: "sgg150", grp: "지도 탐험", icon: "map-pin", t: "시군구 150곳", d: "서로 다른 시군구 150곳을 맞혀요", n: 150, val: (s) => cnt(s.found.korea.u), tier: 2 },
    { id: "sggAll", grp: "지도 탐험", icon: "map-pin", t: "시군구 모두", d: "우리나라 시군구를 모두 한 번 이상 맞혀요", n: (s) => (s.tot.korea || {}).u || 250, val: (s) => cnt(s.found.korea.u), tier: 3 },
    { id: "dong100", grp: "지도 탐험", icon: "binoculars", t: "읍면동 100곳", d: "서로 다른 읍면동 100곳을 맞혀요", n: 100, val: (s) => cnt(s.found.dong.u), tier: 2 },
    { id: "contAll", grp: "지도 탐험", icon: "globe-hemisphere-east", t: "대륙 한 바퀴", d: "세계 대륙을 모두 한 번 이상 맞혀요", n: (s) => (s.tot.world || {}).g || 6, val: (s) => cnt(s.found.world.g), tier: 1 },
    { id: "nation50", grp: "지도 탐험", icon: "globe-stand", t: "나라 50곳", d: "서로 다른 나라 50곳을 맞혀요", n: 50, val: (s) => cnt(s.found.world.u), tier: 2 },
    { id: "nationAll", grp: "지도 탐험", icon: "globe-stand", t: "세계 일주", d: "세계 지도의 나라를 모두 한 번 이상 맞혀요", n: (s) => (s.tot.world || {}).u || 170, val: (s) => cnt(s.found.world.u), tier: 3 },
    { id: "maps3", grp: "지도 탐험", icon: "compass", t: "세 지도", d: "우리나라·읍면동·세계 지도를 모두 써 봐요", n: 3, val: (s) => cnt(s.atl), tier: 1 },
    // 골고루
    { id: "kinds10", grp: "골고루", icon: "shuffle", t: "열 가지 놀이", d: "서로 다른 놀이 10가지를 끝까지 해요", n: 10, val: kindsTried, tier: 1 },
    { id: "kinds25", grp: "골고루", icon: "shuffle", t: "스물다섯 가지 놀이", d: "서로 다른 놀이 25가지를 끝까지 해요", n: 25, val: kindsTried, tier: 2 },
    { id: "kindsAll", grp: "골고루", icon: "crown", t: "모든 놀이", d: "할 수 있는 놀이를 모두 끝까지 해 봐요", n: () => readyGames(), val: kindsTried, tier: 3 },
    { id: "hist10", grp: "골고루", icon: "scroll", t: "역사 탐방 10판", d: "역사 탐방 놀이를 10판 해요", n: 10, val: (s) => s.hist, tier: 1 },
    { id: "dex10", grp: "골고루", icon: "treasure-chest", t: "특산물 도감 10", d: "특산물 도감에 10가지를 모아요", n: 10, val: () => (store.get("dex", []) || []).length, tier: 1 },
    { id: "dex40", grp: "골고루", icon: "treasure-chest", t: "특산물 도감 40", d: "특산물 도감에 40가지를 모아요", n: 40, val: () => (store.get("dex", []) || []).length, tier: 2 },
    { id: "course1", grp: "골고루", icon: "books", t: "코스 한 단계", d: "교과서 탐구 코스의 단계를 하나 끝내요", n: 1, val: () => cnt(store.get("courseDone", {})), tier: 1 },
    { id: "course15", grp: "골고루", icon: "books", t: "코스 열다섯 단계", d: "교과서 탐구 코스의 단계를 15개 끝내요", n: 15, val: () => cnt(store.get("courseDone", {})), tier: 2 },
    { id: "fillAll", grp: "골고루", icon: "pencil-simple-line", t: "빈칸 없이", d: "빈 지도 채우기에서 한 곳도 빠짐없이 채워요", n: 1, val: (s) => s.fillAll, tier: 2 },
    { id: "team", grp: "골고루", icon: "handshake", t: "함께하기", d: "두 팀 대결을 한 판 해요", n: 1, val: (s) => s.team, tier: 1 },
  ];
  const REWARD = { 1: 30, 2: 60, 3: 120 };
  const goal = (a, s) => (typeof a.n === "function" ? a.n(s) : a.n);
  function check(s) {
    const got = [];
    A.forEach((a) => { if (s.ach[a.id]) return; if (a.val(s) >= goal(a, s)) { s.ach[a.id] = Date.now(); got.push(a); } });
    return got;
  }

  // 지도에서 맞힌 곳 모으기. info.found = [{ atlas, g: [묶음 코드], u: [단위 코드] }]
  function collect(s, info) {
    const k = info.atlas && info.atlas.startsWith("dong") ? "dong" : info.atlas;
    if (!s.found[k]) return;
    (info.g || []).forEach((c) => s.found[k].g && (s.found[k].g[c] = 1));
    (info.u || []).forEach((c) => (s.found[k].u[c] = 1));
    if (info.tot && (k === "korea" || k === "world")) s.tot[k] = info.tot;
  }

  // ── 한 판이 끝남 ──
  //  i = { game, kind, atlas, n(문제 수), ok(맞힘), first(한 번에), quit, retry, team, daily, fill: { found, total } | null, g, u, tot }
  //  돌려줌: { xp(받은 경험치), parts: [[글, 값]], before, after(levelOf), ach: [새 도전과제] }
  function game(i) {
    const s = load(), before = levelOf(s.xp), td = day();
    if (s.today.d !== td) s.today = { d: td, n: {} };
    const parts = [];
    let base;
    if (i.fill) base = Math.min(150, Math.round((i.fill.found / Math.max(1, i.fill.total)) * 100) + Math.min(50, i.fill.found));
    else base = Math.min(150, i.ok * 8 + i.first * 4);
    if (i.team) base = Math.min(base, 40);
    if (base) parts.push([i.fill ? "채운 곳" : "맞힌 문제", base]);
    if (!i.quit && (i.n || i.fill)) parts.push(["끝까지 함", 20]);
    const done = !i.quit && !i.retry;
    if (done && !s.tried[i.game]) parts.push(["새 놀이 첫 도전", 30]);
    s.dailyDays = s.dailyDays || {};
    if (done && i.daily && !s.dailyDays[td]) parts.push(["오늘의 문제", 50]);
    let xp = parts.reduce((a, [, v]) => a + v, 0);
    const reps = s.today.n[i.game] || 0;
    if (i.retry) { xp = Math.round(xp / 2); parts.push(["틀린 곳 다시(반만)", null]); }
    else if (reps >= 4) { xp = Math.round(xp / 2); parts.push(["오늘 이 놀이 5판째부터 반만", null]); }
    // 기록
    s.xp += xp;
    if (i.u || i.g) collect(s, i);
    if (done) {
      s.plays++; s.tried[i.game] = (s.tried[i.game] || 0) + 1; s.today.n[i.game] = reps + 1;
      s.days[td] = (s.days[td] || 0) + 1;
      if (i.atlas) s.atl[i.atlas.startsWith("dong") ? "dong" : i.atlas] = 1;
      if (i.kind === "hist") s.hist++;
      if (i.team) s.team++;
      if (i.daily && !s.dailyDays[td]) { s.dailyDays[td] = 1; s.daily++; }
      if (i.fill && i.fill.found === i.fill.total) s.fillAll++;
      if (!i.fill && i.n >= 5 && i.first === i.n) s.perfect++;
    }
    if (!i.retry) s.firsts += i.first || 0;
    const ach = check(s);
    const bonus = ach.reduce((a, x) => a + REWARD[x.tier], 0);
    if (bonus) { s.xp += bonus; parts.push([`도전과제 ${ach.length}개`, bonus]); }
    save(s);
    return { xp: xp + bonus, parts, before, after: levelOf(s.xp), ach };
  }

  // ── 화면 ──
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const $ = (q) => document.querySelector(q);
  const pct = (L) => Math.round((L.into / L.need) * 100);
  const reduce = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

  // 결과 화면의 경험치 줄
  function paintResult(r) {
    const box = $("#rXp"); if (!box) return;
    if (!r) { box.hidden = true; return; }
    const up = r.after.lv > r.before.lv;
    box.hidden = false;
    box.innerHTML = `<div class="xp-top"><b class="xp-gain">+${r.xp} 경험치</b>${up ? `<span class="lvup">${icon("arrow-fat-up")}레벨 ${r.after.lv} · ${esc(titleOf(r.after.lv))}</span>` : `<span class="xp-lv">Lv ${r.after.lv}</span>`}</div>
      <div class="xpbar" role="progressbar" aria-label="다음 레벨까지" aria-valuemin="0" aria-valuemax="${r.after.need}" aria-valuenow="${r.after.into}"><i style="width:${up || reduce() ? pct(r.after) : pct(r.before)}%"></i></div>
      <p class="xp-parts">${r.parts.map(([t, v]) => (v == null ? esc(t) : `${esc(t)} +${v}`)).join(" · ")} · 다음 레벨까지 ${r.after.need - r.after.into}</p>`;
    if (!up && !reduce()) requestAnimationFrame(() => requestAnimationFrame(() => { const i = box.querySelector(".xpbar i"); if (i) i.style.width = pct(r.after) + "%"; }));
    r.ach.forEach((a, k) => setTimeout(() => toast(a), 600 + k * 1400));
  }
  // 도전과제 알림(잠깐 떴다 사라짐)
  function toast(a) {
    let t = $("#achToast");
    if (!t) { t = document.createElement("div"); t.id = "achToast"; t.className = "ach-toast"; t.setAttribute("role", "status"); document.body.appendChild(t); }
    t.innerHTML = `<span class="ach-ic t${a.tier}">${icon(a.icon)}</span><span><small>도전과제 · 경험치 +${REWARD[a.tier]}</small><b>${esc(a.t)}</b></span>`;
    t.classList.remove("show"); void t.offsetWidth; t.classList.add("show");
    clearTimeout(toast.tm); toast.tm = setTimeout(() => t.classList.remove("show"), 3200);
    if (typeof sfx !== "undefined" && sfx.star) sfx.star(2);
  }
  // 첫 화면 오른쪽 위: 레벨 칩
  function chip() {
    const s = load(), L = levelOf(s.xp), me = window.ACCOUNT && ACCOUNT.me;
    return `<span class="me-lv">Lv <b>${L.lv}</b></span><span class="me-bar" aria-hidden="true"><i style="width:${pct(L)}%"></i></span>${me ? `<span class="me-who">${esc(me.num)}번</span>` : ""}`;
  }
  // 내 기록 창(레벨·숫자·도전과제)
  function sheet() {
    const s = load(), L = levelOf(s.xp), st = streak(s.days), me = window.ACCOUNT && ACCOUNT.me;
    const got = A.filter((a) => s.ach[a.id]).length;
    const groups = [...new Set(A.map((a) => a.grp))];
    const card = (a) => {
      const n = goal(a, s), v = Math.min(n, a.val(s)), on = !!s.ach[a.id];
      return `<li class="ach${on ? " on" : ""}"><span class="ach-ic t${a.tier}">${icon(on ? a.icon : "lock-simple")}</span><span class="ach-tx"><b>${esc(a.t)}</b><small>${esc(a.d)}</small>
        ${on ? `<span class="ach-done">${icon("seal-check")}이뤘어요</span>` : `<span class="ach-prog"><i style="width:${Math.round((v / n) * 100)}%"></i></span><span class="ach-num">${v} / ${n}</span>`}</span></li>`;
    };
    return `<div class="me-head">
        <div class="me-id">${icon("user-circle")}<div><b>${me ? `${esc(me.className)} ${esc(me.num)}번` : "손님"}</b><small>${me ? `학급 코드 ${esc(me.code)}` : "로그인하지 않으면 기록이 이 기기에만 남아요"}</small></div>
          <button class="ghost sm" id="acctBtn">${me ? icon("sign-out") + "나가기" : icon("sign-in") + "로그인"}</button></div>
        <div class="me-level"><span class="me-big">Lv ${L.lv}</span><span class="me-title">${esc(titleOf(L.lv))}</span>
          <div class="xpbar" role="progressbar" aria-label="다음 레벨까지" aria-valuemin="0" aria-valuemax="${L.need}" aria-valuenow="${L.into}"><i style="width:${pct(L)}%"></i></div>
          <small>경험치 ${s.xp} · 다음 레벨까지 ${L.need - L.into}</small></div>
      </div>
      <div class="me-stats">
        <div><small>끝까지 한 판</small><strong>${s.plays}</strong></div>
        <div><small>한 번에 맞힘</small><strong>${s.firsts}</strong></div>
        <div><small>연속으로 한 날</small><strong>${st.cur}일</strong></div>
        <div><small>해 본 놀이</small><strong>${kindsTried(s)}가지</strong></div>
      </div>
      <h3 class="me-h">도전과제 <small>${got} / ${A.length}</small></h3>
      ${groups.map((g) => `<section class="ach-grp"><h4>${g}</h4><ul class="ach-list">${A.filter((a) => a.grp === g).map(card).join("")}</ul></section>`).join("")}
      <p class="me-note">경험치는 맞힌 만큼, 끝까지 하면 조금 더 받아요. 같은 놀이를 하루에 다섯 번째 하면 반만 받으니 여러 놀이를 골고루 해 봐요.</p>`;
  }

  window.PROG = { game, load, levelOf, titleOf, streak, paintResult, chip, sheet, toast, ACH: A, REWARD, blank };
})();
