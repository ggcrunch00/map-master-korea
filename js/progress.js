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
//  - 학생끼리 견주는 개인 순위는 두지 않아요. 순위표(js/board.js)는 학급·학교 단위만 보여 줘요.
// 레벨은 Lv 40 '지도 마스터'가 가장 높아요(시험 운영 기간, js/config.js 의 testUntil). 그 위로는 경험치만 쌓여요.
//   배포 뒤 쓰임새를 보고 레벨을 더 잘게 나누거나 이야기·캐릭터·아이템·꾸미기를 넣을지 살펴보기로 했어요.
// 로그인한 학생의 판은 서버에도 올려요(sendPlay → ACCOUNT.submitPlay). 순위표는 서버가 다시 셈한 경험치만 써요.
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
  //  가장 높은 레벨은 40(지도 마스터, 경험치 42,900). 그 뒤로는 막대가 가득 찬 채 경험치만 쌓여요
  const MAX_LV = 40;
  const need = (lv) => 150 + 50 * (lv - 1);
  function levelOf(xp) {
    let lv = 1, base = 0; while (lv < MAX_LV && xp >= base + need(lv)) { base += need(lv); lv++; }
    const max = lv >= MAX_LV;
    return { lv, into: max ? need(lv) : xp - base, need: need(lv), base, max };
  }
  // 단계(레벨 이름): 지도의 넓이(동네 → 지구)로 커져요. 이야기·캐릭터 없이 범위만. 단계마다 배지 그림(assets/badge/t1~t7)
  const TIERS = [[1, "동네 탐험가"], [5, "고장 탐험가"], [10, "시도 탐험가"], [15, "국토 탐험가"], [20, "대륙 탐험가"], [30, "지구 탐험가"], [40, "지도 마스터"]];
  const tierOf = (lv) => TIERS.filter(([l]) => lv >= l).length; // 1~7
  const titleOf = (lv) => TIERS[tierOf(lv) - 1][1];
  // 배지 그림. size: "s"(작게, 96px 그림) · "m"(256px) · "l"(크게 볼 때, 화면이 촘촘하면 512px)
  const badge = (t, size = "m", cls = "") => {
    const f = `assets/badge/t${t}`, px = { s: 40, m: 104, l: 200 }[size];
    return `<img class="tier-img ${cls}" src="${f}${size === "s" ? "s" : ""}.webp"${size === "l" ? ` srcset="${f}.webp 1x, ${f}@2x.webp 2x"` : ""} width="${px}" height="${px}" alt="" decoding="async">`;
  };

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

  // ── 판 경험치(도전과제 보상은 빼고) ──
  //  서버가 순위표용으로 다시 셈하는 규칙과 똑같아요(server/CONTRACT.md). 서버 흉내(js/account.js)도 이것을 불러요.
  //  i = { fill, ok, first, n, team, quit, retry }, ctx = { firstGame(이 놀이를 처음 끝냄), firstDaily(오늘의 문제를 오늘 처음 끝냄), reps(오늘 이 놀이를 끝낸 판 수) }
  //  반올림은 정수로만 셈해요(소수 계산은 서버와 끝자리가 달라질 수 있어서)
  function xpOf(i, ctx) {
    const parts = [];
    let base;
    if (i.fill) { const tot = Math.max(1, i.fill.total); base = Math.min(150, Math.floor((i.fill.found * 200 + tot) / (2 * tot)) + Math.min(50, i.fill.found)); }
    else base = Math.min(150, (i.ok || 0) * 8 + (i.first || 0) * 4);
    if (i.team) base = Math.min(base, 40);
    if (base) parts.push([i.fill ? "채운 곳" : "맞힌 문제", base]);
    if (!i.quit && (i.n || i.fill)) parts.push(["끝까지 함", 20]);
    if (ctx.firstGame) parts.push(["새 놀이 첫 도전", 30]);
    if (ctx.firstDaily) parts.push(["오늘의 문제", 50]);
    let xp = parts.reduce((a, [, v]) => a + v, 0);
    if (i.retry) { xp = Math.floor((xp + 1) / 2); parts.push(["틀린 곳 다시(반만)", null]); }
    else if (ctx.reps >= 4) { xp = Math.floor((xp + 1) / 2); parts.push(["오늘 이 놀이 5판째부터 반만", null]); }
    return { xp, parts };
  }
  // 순위표용: 로그인한 학생의 판을 서버에 올려요(계약서의 Play 꼴로 다듬어서). 손님이면 아무 일도 안 함
  function sendPlay(i) {
    if (!window.ACCOUNT || !ACCOUNT.me) return;
    const int = (x, hi) => Math.max(0, Math.min(hi, Math.round(+x || 0)));
    const fill = i.fill ? { found: int(i.fill.found, 1000), total: Math.max(1, int(i.fill.total, 1000)) } : null;
    if (fill) fill.found = Math.min(fill.found, fill.total);
    const n = fill ? 0 : int(i.n, 1000), ok = fill ? 0 : Math.min(n, int(i.ok, 1000)), first = fill ? 0 : Math.min(ok, int(i.first, 1000));
    // 맞힌 곳은 우리나라·세계 지도만 올려요(학급이 '함께 찾은 곳'). 읍면동 지도는 내 기록에만 남아요
    const map = i.atlas === "korea" || i.atlas === "world";
    const codes = (a) => (map ? [...new Set(a || [])].filter((c) => /^[A-Za-z0-9_-]{1,12}$/.test(c)).slice(0, 300) : []);
    ACCOUNT.submitPlay({ id: ACCOUNT.newId(), at: Date.now(), game: String(i.game), kind: String(i.kind), atlas: String(i.atlas), lv: int(i.lv, 9),
      n, ok, first, fill, quit: !!i.quit, retry: !!i.retry, team: !!i.team, daily: !!i.daily, ms: int(i.ms, 864e5), g: codes(i.g), u: codes(i.u) });
  }

  // ── 한 판이 끝남 ──
  //  i = { game, kind, atlas, lv, ms(걸린 시간), n(문제 수), ok(맞힘), first(한 번에), quit, retry, team, daily, fill: { found, total } | null, g, u, tot }
  //  돌려줌: { xp(받은 경험치), parts: [[글, 값]], before, after(levelOf), ach: [새 도전과제] }
  function game(i) {
    const s = load(), before = levelOf(s.xp), td = day();
    if (s.today.d !== td) s.today = { d: td, n: {} };
    s.dailyDays = s.dailyDays || {};
    const done = !i.quit && !i.retry, reps = s.today.n[i.game] || 0;
    let { xp, parts } = xpOf(i, { firstGame: done && !s.tried[i.game], firstDaily: done && !!i.daily && !s.dailyDays[td], reps });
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
    try { sendPlay(i); } catch (e) { console.warn("판 올리기 준비 실패", e); }
    return { xp: xp + bonus, parts, before, after: levelOf(s.xp), ach };
  }

  // ── 화면 ──
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const $ = (q) => document.querySelector(q);
  const pct = (L) => Math.round((L.into / L.need) * 100);
  const reduce = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  const nextText = (L) => (L.max ? "가장 높은 레벨이에요" : `다음 레벨까지 ${L.need - L.into}`);
  const bar = (L, w) => `<div class="xpbar${L.max ? " full" : ""}" role="progressbar" aria-label="${L.max ? "가장 높은 레벨" : "다음 레벨까지"}" aria-valuemin="0" aria-valuemax="${L.need}" aria-valuenow="${L.into}"><i style="width:${w == null ? pct(L) : w}%"></i></div>`;

  // 결과 화면의 경험치 줄
  function paintResult(r) {
    const box = $("#rXp"); if (!box) return;
    if (!r) { box.hidden = true; return; }
    const up = r.after.lv > r.before.lv, tierUp = tierOf(r.after.lv) > tierOf(r.before.lv);
    box.hidden = false;
    box.innerHTML = `<div class="xp-top">${badge(tierOf(r.after.lv), "s", "xp-badge")}<b class="xp-gain">+${r.xp} 경험치</b>${up ? `<span class="lvup">${icon("arrow-fat-up")}레벨 ${r.after.lv} · ${esc(titleOf(r.after.lv))}</span>` : `<span class="xp-lv">Lv ${r.after.lv}</span>`}</div>
      ${bar(r.after, up || reduce() ? pct(r.after) : pct(r.before))}
      <p class="xp-parts">${r.parts.map(([t, v]) => (v == null ? esc(t) : `${esc(t)} +${v}`)).join(" · ")} · ${nextText(r.after)}</p>`;
    if (!up && !reduce()) requestAnimationFrame(() => requestAnimationFrame(() => { const i = box.querySelector(".xpbar i"); if (i) i.style.width = pct(r.after) + "%"; }));
    // 늦게 뜨는 창·알림은 그동안 결과 화면을 떠났으면 띄우지 않아요(다시 하기를 바로 누르면 새 판 위에 창이 떠 누름을 막았어요)
    const still = () => document.body.dataset.screen === "result" && box.isConnected && !box.hidden;
    if (tierUp) setTimeout(() => { if (still()) showTier(tierOf(r.after.lv)); }, 900);
    r.ach.forEach((a, k) => setTimeout(() => { if (still()) toast(a); }, (tierUp ? 2600 : 600) + k * 1400));
  }
  // 새 단계에 올랐을 때: 배지를 크게 보여 주는 창(닫기 단추·바깥·Esc 로 닫힘)
  function showTier(t) {
    let d = $("#tierBox");
    if (!d) {
      d = document.createElement("dialog"); d.id = "tierBox"; d.className = "tier-box"; d.setAttribute("aria-labelledby", "tierT");
      d.addEventListener("click", (e) => { if (e.target === d || e.target.closest("[data-close]")) d.close(); });
      document.body.appendChild(d);
    }
    const [lv, name] = TIERS[t - 1], nx = TIERS[t];
    d.innerHTML = `<div class="tier-in"><p class="tier-eyebrow">${icon("sparkle")}새 단계에 올랐어요</p>
      <div class="tier-shine">${badge(t, "l")}</div>
      <h2 id="tierT">${esc(name)}</h2>
      <p class="tier-desc">레벨 ${lv}${"2459".includes(String(lv).slice(-1)) ? "가" : "이"} 되었어요. ${nx ? `다음 단계는 ‘${esc(nx[1])}’(레벨 ${nx[0]})예요.` : "가장 높은 단계예요. 대단해요!"}</p>
      <button class="go" type="button" data-close>좋아요</button></div>`;
    if (!d.open) d.showModal();
    if (typeof sfx !== "undefined" && sfx.streak) sfx.streak();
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
  // 첫 화면 오른쪽 위: 레벨 칩(단계 배지 + 레벨 + 막대)
  function chip() {
    const s = load(), L = levelOf(s.xp), me = window.ACCOUNT && ACCOUNT.me;
    return `${badge(tierOf(L.lv), "s", "me-badge")}<span class="me-lv">Lv <b>${L.lv}</b></span><span class="me-bar" aria-hidden="true"><i style="width:${pct(L)}%"></i></span>${me ? `<span class="me-who">${esc(me.num)}번</span>` : ""}`;
  }
  // 시험 운영 기간 안내(js/config.js 의 testUntil 까지만 보임)
  function testNote() {
    const until = (window.MMK_CONFIG || {}).testUntil; if (typeof until !== "string" || !/^\d{4}-\d\d-\d\d$/.test(until) || day() > until) return "";
    const [y, m, d] = until.split("-").map(Number);
    return `<p class="me-note test">${icon("flask")}지금은 시험 운영 기간이에요(${y}년 ${m}월 ${d}일까지). 가장 높은 단계는 ‘지도 마스터’(레벨 ${MAX_LV})예요. 시험 기간이 끝나면 레벨이나 단계가 더 생길 수도 있어요.</p>`;
  }
  // 내 기록 창(단계 배지·레벨·숫자·도전과제)
  function sheet() {
    const s = load(), L = levelOf(s.xp), st = streak(s.days), me = window.ACCOUNT && ACCOUNT.me, t = tierOf(L.lv), nx = TIERS[t];
    const got = A.filter((a) => s.ach[a.id]).length;
    const groups = [...new Set(A.map((a) => a.grp))];
    const card = (a) => {
      const n = goal(a, s), v = Math.min(n, a.val(s)), on = !!s.ach[a.id];
      return `<li class="ach${on ? " on" : ""}"><span class="ach-ic t${a.tier}">${icon(on ? a.icon : "lock-simple")}</span><span class="ach-tx"><b>${esc(a.t)}</b><small>${esc(a.d)}</small>
        ${on ? `<span class="ach-done">${icon("seal-check")}이뤘어요</span>` : `<span class="ach-prog"><i style="width:${Math.round((v / n) * 100)}%"></i></span><span class="ach-num">${v} / ${n}</span>`}</span></li>`;
    };
    return `<div class="me-head">
        <div class="me-id">${icon("user-circle")}<div><b>${me ? `${esc(me.className)} ${esc(me.num)}번` : "손님"}</b><small>${me ? `${me.school ? esc(me.school.name) + " · " : ""}학급 코드 ${esc(me.code)}` : "로그인하지 않으면 기록이 이 기기에만 남아요"}</small></div>
          <button class="ghost sm" id="acctBtn">${me ? icon("sign-out") + "나가기" : icon("sign-in") + "로그인"}</button></div>
        <div class="me-level">${badge(t, "m", "me-tier")}
          <div class="me-lvtx"><span class="me-big">Lv ${L.lv}</span><span class="me-title">${esc(titleOf(L.lv))}</span>
            ${bar(L)}
            <small>경험치 ${s.xp.toLocaleString("ko-KR")} · ${nextText(L)}</small></div></div>
        <ol class="tier-row" aria-label="단계 일곱 가지">${TIERS.map(([lv, name], k) => `<li class="${k + 1 <= t ? "on" : "off"}${k + 1 === t ? " cur" : ""}"${k + 1 === t ? ' aria-current="true"' : ""}>${badge(k + 1, "s")}<b>${esc(name.replace(" 탐험가", ""))}</b><small>Lv ${lv}${k + 1 > t ? '<span class="sr-only"> (아직 못 감)</span>' : ""}</small></li>`).join("")}</ol>
        <p class="tier-next">${nx ? `다음 단계 ‘${esc(nx[1])}’까지 ${nx[0] - L.lv}레벨 남았어요.` : "가장 높은 단계 ‘지도 마스터’에 올랐어요!"}</p>
      </div>
      <div class="me-stats">
        <div><small>끝까지 한 판</small><strong>${s.plays}</strong></div>
        <div><small>한 번에 맞힘</small><strong>${s.firsts}</strong></div>
        <div><small>연속으로 한 날</small><strong>${st.cur}일</strong></div>
        <div><small>해 본 놀이</small><strong>${kindsTried(s)}가지</strong></div>
      </div>
      <button class="board-link card" id="boardOpen" type="button">${icon("trophy")}<span><b>순위표</b><small>우리 반이 함께 모은 경험치, 학급·학교 순위를 봐요</small></span>${icon("caret-right")}</button>
      <h3 class="me-h">도전과제 <small>${got} / ${A.length}</small></h3>
      ${groups.map((g) => `<section class="ach-grp"><h4>${g}</h4><ul class="ach-list">${A.filter((a) => a.grp === g).map(card).join("")}</ul></section>`).join("")}
      <p class="me-note">경험치는 맞힌 만큼, 끝까지 하면 조금 더 받아요. 같은 놀이를 하루에 다섯 번째 하면 반만 받으니 여러 놀이를 골고루 해 봐요.</p>
      ${testNote()}`;
  }

  window.PROG = { game, xpOf, load, levelOf, titleOf, tierOf, badge, showTier, streak, paintResult, chip, sheet, toast, ACH: A, REWARD, TIERS, MAX_LV, blank };
})();
