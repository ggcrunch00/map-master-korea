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

  // 한 날·한 주 세기 (연속을 따지지 않아요: 주말·방학에 쉬어도 깎이지 않게)
  //   total: 한 판 이상 한 날의 수(이어지지 않아도 됨) · bestWeek: 월~일 한 주 안에 한 날 수의 가장 큰 값 · thisWeek: 이번 주(월~일)에 한 날 수
  const weekOf = (d) => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return day(x); };
  function dayStats(days) {
    const wk = {}; let total = 0;
    Object.keys(days || {}).forEach((k) => {
      if (!(days[k] > 0) || !/^\d{4}-\d\d-\d\d$/.test(k)) return;
      total++; const w = weekOf(new Date(k + "T00:00:00")); wk[w] = (wk[w] || 0) + 1;
    });
    return { total, bestWeek: Math.max(0, ...Object.values(wk)), thisWeek: wk[weekOf(new Date())] || 0 };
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
    // days3·days7·days20 는 예전에 '연속'으로 셌어요. 이미 받은 것은 그대로 남기려고 id 는 그대로 두고(받은 기록 s.ach 는 지워지지 않아요) 셈법만 느슨하게 바꿨어요
    { id: "days3", grp: "꾸준함", icon: "flame", t: "한 주에 3일", d: "월요일부터 일요일까지 한 주 안에 3일 이상 한 판씩 해요", n: 3, val: (s) => dayStats(s.days).bestWeek, tier: 1 },
    { id: "days7", grp: "꾸준함", icon: "flame", t: "7일 하기", d: "한 판 이상 한 날이 모두 7일이 돼요. 이어서 하지 않아도 돼요", n: 7, val: (s) => dayStats(s.days).total, tier: 2 },
    { id: "days20", grp: "꾸준함", icon: "flame", t: "20일 하기", d: "한 판 이상 한 날이 모두 20일이 돼요. 쉬어도 깎이지 않아요", n: 20, val: (s) => dayStats(s.days).total, tier: 3 },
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
  // ── 지난 판보다 나아진 정도(결과 화면) ──
  //  같은 놀이·같은 설정(본체의 bestKey)의 바로 앞 판과 견줘요. 기기에만 저장하고 서버로는 올리지 않아요.
  //  저장: 기기 키 "lastg.<계정 uid 또는 guest>" 하나에 { 설정 키: { n, ok, miss: [놓친 이름 8개까지], at } } (60가지 설정까지, 오래된 것부터 버림).
  //   내 기록 키가 아니라 기기 키(js/account.js 의 isDevice)라 서버 묶음에 안 실려요. 계정 uid 를 키에 넣어 같은 기기를 함께 쓰는 친구의 지난 판이 섞이지 않게 해요.
  //  말하는 법: 나아졌을 때만 말해요. 맞힌 수가 같거나 줄었으면 그 줄은 숨기고, 지난번에 놓쳤다가 이번에 맞힌 것이 있으면 그 줄만 보여 줘요. 첫 판이면 아무것도 안 보여요.
  //  견주지 않는 판: 그만둔 판·틀린 곳만 다시·두 팀 대결·오늘의 문제(날마다 문제가 달라서)·문제 수가 없는 판. 이런 판은 저장도 안 해요(앞 판의 기록이 그대로).
  const LAST_KEEP = 60, MISS_KEEP = 8;
  const lastKey = () => "lastg." + (window.ACCOUNT && ACCOUNT.me ? ACCOUNT.me.uid : "guest");
  const betterBox = () => {
    let b = $("#rBetter");
    if (!b) { const x = $("#rXp"); if (!x) return null; b = document.createElement("div"); b.id = "rBetter"; b.className = "r-better"; b.hidden = true; x.after(b); }
    return b;
  };
  const quote = (a) => a.map((x) => `‘${esc(x)}’`).join("·");
  // info = { n, ok, okNames: [이번에 맞힌 이름], missNames: [이번에 놓친 이름], unit: "문제" | "곳" } 또는 null(견주지 않는 판). 돌려줌: 보여 준 줄 글(시험용)
  function better(key, info) {
    const box = betterBox(); if (box) { box.hidden = true; box.innerHTML = ""; } // 앞 판의 글이 남지 않게 먼저 비움
    if (!key || !info || !(info.n > 0)) return [];
    const uk = lastKey(), all = store.get(uk, {}) || {}, prev = all[key], lines = [];
    const clean = (a) => [...new Set((a || []).map((x) => String(x == null ? "" : x).trim().slice(0, 24)).filter(Boolean))];
    if (prev && typeof prev === "object") {
      const was = new Set(Array.isArray(prev.miss) ? prev.miss : []), got = clean(info.okNames).filter((x) => was.has(x)), unit = info.unit || "문제";
      if (prev.n === info.n && info.ok > prev.ok) lines.push(["trend-up", `지난번보다 ${info.ok - prev.ok}${unit} 더 ${unit === "곳" ? "채웠어요" : "맞혔어요"}`]);
      if (got.length) {
        const shown = got.slice(0, 3), more = got.length - shown.length, last = shown[shown.length - 1];
        const jo = typeof josa === "function" ? josa(more ? "개" : last, "을", "를").slice(String(more ? "개" : last).length) : "를";
        lines.push(["check-circle", `지난번에 ${unit === "곳" ? "못 채운" : "놓친"} ${quote(shown)}${more ? ` 외 ${more}개` : ""}${jo} 이번엔 ${unit === "곳" ? "채웠어요" : "맞혔어요"}`]);
      }
    }
    // 이번 판을 '지난 판'으로 저장(견주기를 끝낸 뒤에)
    all[key] = { n: info.n | 0, ok: info.ok | 0, miss: clean(info.missNames).slice(0, MISS_KEEP), at: Date.now() };
    const ks = Object.keys(all); if (ks.length > LAST_KEEP) ks.sort((x, y) => (all[x].at || 0) - (all[y].at || 0)).slice(0, ks.length - LAST_KEEP).forEach((k) => delete all[k]);
    store.set(uk, all);
    if (box && lines.length) { box.hidden = false; box.innerHTML = lines.map(([ic, t]) => `<p>${icon(ic)}<span>${t}</span></p>`).join(""); }
    return lines.map((l) => l[1].replace(/<[^>]+>/g, ""));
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
  // 내 기록 창: 맨 위에 지금 단계(배지)와 '다음 단계까지', 그 아래를 요약 · 도전 과제 · 놀이별 기록 세 칸(탭)으로 나눠요
  //   세 칸은 모두 한 번에 그려 두고 hidden 으로 가려요(탭을 눌러도 다시 그리지 않아서, 펼친 묶음이 그대로 남아요). 탭 누름은 bindSheet 가 달아요.
  const ME_TABS = [["sum", "요약"], ["ach", "도전 과제"], ["games", "놀이별 기록"]];
  const SOON = 3; // 곧 이룰 도전 과제 개수
  const achState = (a, s) => { const n = goal(a, s), v = Math.min(n, a.val(s)); return { n, v, on: !!s.ach[a.id], r: n > 0 ? v / n : 0 }; };
  const achCard = (a, s) => {
    const { n, v, on } = achState(a, s);
    return `<li class="ach${on ? " on" : ""}"><span class="ach-ic t${a.tier}">${icon(on ? a.icon : "lock-simple")}</span><span class="ach-tx"><b>${esc(a.t)}</b><small>${esc(a.d)}</small>
      ${on ? `<span class="ach-done">${icon("seal-check")}이뤘어요</span>` : `<span class="ach-prog"><i style="width:${Math.round((v / n) * 100)}%"></i></span><span class="ach-num">${v} / ${n}</span>`}</span></li>`;
  };
  // 아직 못 이룬 것 가운데 달성률이 높은 순 SOON 개(같으면 쉬운 것, 원래 차례). 아무것도 못 했으면 쉬운 것부터
  const soonList = (s) => A.map((a, i) => ({ a, i, ...achState(a, s) })).filter((x) => !x.on).sort((x, y) => y.r - x.r || x.a.tier - y.a.tier || x.i - y.i).slice(0, SOON).map((x) => x.a);
  const starRow = (n) => `<span class="starrow me-stars" role="img" aria-label="별 ${n}개">${[0, 1, 2].map((i) => icon("star", i < n ? "on" : "")).join("")}</span>`;
  function panelSum(s, L, t, me) {
    const dy = dayStats(s.days);
    return `<div class="me-stats">
        <div><small>끝까지 한 판</small><strong>${s.plays}</strong></div>
        <div><small>한 번에 맞힘</small><strong>${s.firsts}</strong></div>
        <div><small>이번 주에 한 날</small><strong>${dy.thisWeek}일</strong></div>
        <div><small>해 본 놀이</small><strong>${kindsTried(s)}가지</strong></div>
      </div>
      <ol class="tier-row" aria-label="단계 일곱 가지">${TIERS.map(([lv, name], k) => `<li class="${k + 1 <= t ? "on" : "off"}${k + 1 === t ? " cur" : ""}"${k + 1 === t ? ' aria-current="true"' : ""}>${badge(k + 1, "s")}<b>${esc(name.replace(" 탐험가", "").replace("지도 ", ""))}</b><small>Lv ${lv}${k + 1 > t ? '<span class="sr-only"> (아직 못 감)</span>' : ""}</small></li>`).join("")}</ol>
      <button class="board-link card" id="boardOpen" type="button">${icon("trophy")}<span><b>순위표</b><small>우리 반 목표와 학교 순위를 봐요</small></span>${icon("caret-right")}</button>
      <p class="me-note">경험치는 맞힌 만큼, 끝까지 하면 조금 더 받아요. 같은 놀이를 하루에 다섯 번째 하면 반만 받으니 여러 놀이를 골고루 해 봐요.</p>
      ${testNote()}`;
  }
  function panelAch(s) {
    const soon = soonList(s), skip = new Set(soon.map((a) => a.id)), got = A.filter((a) => s.ach[a.id]).length;
    const groups = [...new Set(A.map((a) => a.grp))];
    return `<h3 class="me-h">도전 과제 <small>${got} / ${A.length}</small></h3>
      ${soon.length ? `<section class="ach-soon" aria-labelledby="achSoonH"><h4 id="achSoonH">곧 이룰 수 있어요</h4><ul class="ach-list">${soon.map((a) => achCard(a, s)).join("")}</ul></section>` : `<p class="me-note">도전 과제를 모두 이뤘어요. 대단해요!</p>`}
      <div class="ach-more">${groups.map((g) => {
        const rest = A.filter((a) => a.grp === g && !skip.has(a.id)); if (!rest.length) return "";
        return `<details class="ach-grp"><summary><b>${esc(g)}</b><span>${rest.filter((a) => s.ach[a.id]).length} / ${rest.length}</span></summary><ul class="ach-list">${rest.map((a) => achCard(a, s)).join("")}</ul></details>`;
      }).join("")}</div>`;
  }
  // 놀이별 기록: 별(가장 많이 받은 것)·끝까지 한 판·마지막으로 한 날. GAMES·KINDS·ready 는 본체(js/app.js)의 const 라 이름으로 바로 씀
  function panelGames(s) {
    if (typeof GAMES === "undefined" || typeof KINDS === "undefined") return "";
    const rec = store.get("rec", {}) || {}, all = GAMES.filter((g) => ready(g));
    const plays = (g) => Math.max(+s.tried[g.id] || 0, +(rec[g.id] || {}).plays || 0);
    const done = all.filter((g) => plays(g) > 0), none = all.filter((g) => !plays(g));
    const at = (g) => { const t = +(rec[g.id] || {}).at; if (!t) return ""; const d = new Date(t); return `${d.getMonth() + 1}월 ${d.getDate()}일`; };
    const row = (g) => `<li class="gr-row"><b>${esc(g.title)}</b>${starRow(Math.max(0, Math.min(3, +(rec[g.id] || {}).stars || 0)))}<span class="gr-n">${plays(g)}판${at(g) ? `<small>${at(g)}</small>` : ""}</span></li>`;
    const open = done.length <= 12 ? " open" : "";
    const sections = KINDS.map((k) => { const gs = done.filter((g) => g.kind === k.id).sort((x, y) => plays(y) - plays(x)); return gs.length ? `<details class="gr-grp"${open}><summary><b>${esc(k.title)}</b><span>${gs.length}가지 · 별 ${gs.reduce((a, g) => a + (+(rec[g.id] || {}).stars || 0), 0)}개</span></summary><ul class="gr-list">${gs.map(row).join("")}</ul></details>` : ""; }).join("");
    return `<h3 class="me-h">놀이별 기록 <small>${done.length} / ${all.length}가지 해 봤어요</small></h3>
      ${done.length ? sections : `<p class="me-note">아직 끝까지 한 놀이가 없어요. 한 판을 끝까지 하면 여기에 쌓여요.</p>`}
      ${none.length ? `<details class="gr-grp gr-none"><summary><b>아직 안 해 본 놀이</b><span>${none.length}가지</span></summary><p class="gr-names">${none.map((g) => esc(g.title)).join(" · ")}</p></details>` : ""}`;
  }
  // 내 기록 창(맨 위: 단계 배지·레벨·다음 단계까지, 아래: 세 칸). tab: 처음 보일 칸
  function sheet(tab) {
    const s = load(), L = levelOf(s.xp), me = window.ACCOUNT && ACCOUNT.me, t = tierOf(L.lv), nx = TIERS[t];
    if (!ME_TABS.some(([k]) => k === tab)) tab = "sum";
    return `<div class="me-head">
        <div class="me-id">${icon("user-circle")}<div><b>${me ? `${esc(me.className)} ${esc(me.num)}번` : "손님"}</b><small>${me ? `${me.school ? esc(me.school.name) + " · " : ""}학급 코드 ${esc(me.code)}` : "로그인하지 않으면 기록이 이 기기에만 남아요"}</small></div>
          <button class="ghost sm" id="acctBtn">${me ? icon("sign-out") + "나가기" : icon("sign-in") + "로그인"}</button></div>
        <div class="me-level">${badge(t, "m", "me-tier")}
          <div class="me-lvtx"><span class="me-big">Lv ${L.lv}</span><span class="me-title">${esc(titleOf(L.lv))}</span>
            <p class="tier-next">${nx ? `다음 단계 ‘${esc(nx[1])}’까지 <b>${nx[0] - L.lv}레벨</b>` : "가장 높은 단계 ‘지도 마스터’예요"}</p>
            ${bar(L)}
            <small>경험치 ${s.xp.toLocaleString("ko-KR")} · ${nextText(L)}</small></div></div>
      </div>
      <div class="seg me-tabs" role="tablist" aria-label="내 기록 보기">${ME_TABS.map(([k, name]) => `<button class="chip" type="button" role="tab" id="meTab-${k}" data-t="${k}" aria-controls="mePanel-${k}" aria-selected="${k === tab}" tabindex="${k === tab ? 0 : -1}">${name}</button>`).join("")}</div>
      <div class="me-panel" id="mePanel-sum" role="tabpanel" aria-labelledby="meTab-sum" tabindex="0"${tab === "sum" ? "" : " hidden"}>${panelSum(s, L, t, me)}</div>
      <div class="me-panel" id="mePanel-ach" role="tabpanel" aria-labelledby="meTab-ach" tabindex="0"${tab === "ach" ? "" : " hidden"}>${panelAch(s)}</div>
      <div class="me-panel" id="mePanel-games" role="tabpanel" aria-labelledby="meTab-games" tabindex="0"${tab === "games" ? "" : " hidden"}>${panelGames(s)}</div>`;
  }
  // 탭 누름·화살표 키(← → Home End)로 칸을 바꿔요. 화살표로 옮기면 초점도 그 탭으로(자동으로 칸이 바뀜). root: 내 기록 창 안쪽(#meBody)
  function bindSheet(root) {
    const tabs = [...root.querySelectorAll(".me-tabs [role=tab]")]; if (!tabs.length) return;
    const pick = (b, focus) => {
      tabs.forEach((x) => { const on = x === b; x.setAttribute("aria-selected", String(on)); x.tabIndex = on ? 0 : -1; const p = root.querySelector("#" + x.getAttribute("aria-controls")); if (p) p.hidden = !on; });
      if (focus) b.focus();
    };
    tabs.forEach((b) => { b.onclick = () => pick(b, false); });
    root.querySelector(".me-tabs").onkeydown = (e) => {
      const i = tabs.indexOf(document.activeElement); if (i < 0) return;
      const to = e.key === "ArrowRight" || e.key === "ArrowDown" ? (i + 1) % tabs.length : e.key === "ArrowLeft" || e.key === "ArrowUp" ? (i + tabs.length - 1) % tabs.length : e.key === "Home" ? 0 : e.key === "End" ? tabs.length - 1 : -1;
      if (to < 0) return; e.preventDefault(); pick(tabs[to], true);
    };
  }
  const sheetTab = (root) => { const b = root && root.querySelector(".me-tabs [aria-selected=true]"); return b ? b.dataset.t : "sum"; };

  window.PROG = { game, xpOf, load, levelOf, titleOf, tierOf, badge, showTier, dayStats, paintResult, chip, sheet, bindSheet, sheetTab, better, toast, ACH: A, REWARD, TIERS, MAX_LV, blank };
})();
