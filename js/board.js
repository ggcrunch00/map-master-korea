// ───────── 순위표(학급·학교 단위만. 학생 개인 순위는 없음) ─────────
// 서버(백엔드)의 board(q)가 셈해 준 값을 그려요. 셈법·꼴은 server/CONTRACT.md 의 '순위표'.
//   우리 반: 순위가 아니라 '함께 이루는 목표'(이번 주·달 학급 경험치, 함께한 친구 수, 함께 찾은 곳)
//   우리 학교: 학교 안 학급 순위(한 사람 평균 경험치·참여율·한 번에 맞힌 비율·성장)
//   학교 순위: 우리 시도·전국의 학교 순위
// 본체(index.html)의 #boardBox(<dialog>)를 채워요. 여는 곳: 첫 화면 '순위표' 단추, 내 기록 창, 선생님 학급 목록.
(() => {
  "use strict";
  const $ = (q, r = document) => r.querySelector(q);
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const num = (x) => (x == null ? "-" : (+x).toLocaleString("ko-KR", { maximumFractionDigits: 1 }));
  const pct = (x) => (x == null ? "-" : Math.round(x * 100) + "%");
  const signed = (x) => (x == null ? "-" : (x > 0 ? "+" : "") + Math.round(x * 100) + "%");
  const B = () => ACCOUNT.backend;
  const VIEWS = [["class", "우리 반", "users-three"], ["school", "우리 학교", "buildings"], ["schools", "학교 순위", "trophy"]];
  const METRICS = { xp: ["한 사람 평균 경험치", (r) => num(r.per)], join: ["참여율", (r) => pct(r.join)], acc: ["한 번에 맞힌 비율", (r) => pct(r.acc)], grow: ["성장", (r) => signed(r.grow)] };
  const S = { view: "class", kind: "week", back: 0, metric: "xp", scope: "sido", sido: "", code: null, label: "", full: false }; // full: 순위 줄을 모두 펴 봤는지(아니면 우리 반과 위·아래 한 줄씩만)
  let req = 0;

  // 날짜 글: "12월 14일 ~ 20일", "2026년 12월"
  function periodText(p) {
    const [y1, m1, d1] = p.from.split("-").map(Number), [, m2, d2] = p.to.split("-").map(Number);
    return p.kind === "month" ? `${y1}년 ${m1}월` : `${m1}월 ${d1}일 ~ ${m1 === m2 ? "" : m2 + "월 "}${d2}일`;
  }
  const unit = () => (S.kind === "month" ? "달" : "주");
  const leftText = (p) => (p.back ? `지난 ${unit()}` : p.left <= 1 ? "오늘까지예요" : `${p.left}일 남았어요`);
  // 등수 움직임: 앞 기간과 견줌(색만으로 구분하지 않게 화살표와 숫자를 함께)
  function move(r) {
    if (r.rank == null) return "";
    if (r.prevRank == null) return `<span class="bd-mv new">새로</span>`;
    const d = r.prevRank - r.rank;
    return d > 0 ? `<span class="bd-mv up" aria-label="${d}계단 올랐어요">${icon("caret-up")}${d}</span>` : d < 0 ? `<span class="bd-mv down" aria-label="${-d}계단 내려갔어요">${icon("caret-down")}${-d}</span>` : `<span class="bd-mv same" aria-label="그대로예요">–</span>`;
  }
  const rankBox = (r) => (r.rank == null ? `<span class="bd-rank none" aria-label="순위 밖">-</span>` : `<span class="bd-rank r${Math.min(r.rank, 4)}" aria-label="${r.rank}등">${r.rank}</span>`);
  const demoTag = (r) => (r.demo ? ` <span class="bd-demo-tag">${r.demo === "mix" ? "예시 포함" : "예시"}</span>` : "");
  // 지도에 있는 곳 수(함께 찾은 곳의 분모). 세계 지도는 아직 안 불렸을 수 있어 내 기록에 적힌 수를 대신 씀
  function totals() {
    const A = window.ATLAS || {}, t = (PROG.load().tot || {}), q = (x) => x.quiz !== false, of = (k) => (A[k] ? { g: A[k].groups.filter(q).length, u: A[k].units.filter(q).length } : t[k] || {});
    return { korea: of("korea"), world: of("world") };
  }

  function shell() {
    const me = ACCOUNT.me, mock = B().id === "mock";
    $("#boardTitle").textContent = S.code ? `${S.label} 순위표` : "순위표";
    $("#boardBody").innerHTML = `
      <div class="seg bd-tabs" role="tablist" aria-label="순위표 종류">${VIEWS.map(([v, t, ic]) => `<button class="chip" role="tab" data-v="${v}" aria-selected="${S.view === v}" aria-pressed="${S.view === v}">${icon(ic)}${t}</button>`).join("")}</div>
      <div class="bd-ctl">
        <div class="seg seg2" role="group" aria-label="기간 길이"><button class="chip" data-k="week" aria-pressed="${S.kind === "week"}">주간</button><button class="chip" data-k="month" aria-pressed="${S.kind === "month"}">월간</button></div>
        <div class="seg seg2" role="group" aria-label="어느 기간"><button class="chip" data-b="0" aria-pressed="${S.back === 0}">이번 ${unit()}</button><button class="chip" data-b="1" aria-pressed="${S.back === 1}">지난 ${unit()}</button></div>
      </div>
      <div id="bdMain" aria-live="polite"><p class="hint">불러오는 중이에요…</p></div>
      <details class="bd-how"><summary>${icon("question")}순위는 이렇게 매겨요</summary><ul>
        <li><b>학생 한 사람 한 사람의 순위는 없어요.</b> 학급과 학교만 보여 줘요.</li>
        <li>점수는 <b>한 사람 평균 경험치</b>예요(학급이 모은 경험치 ÷ 학급 학생 수). 학생 수가 많다고 유리하지 않아요.</li>
        <li>한 사람이 하루에 보탤 수 있는 경험치는 <b>500</b>까지예요. 몇 사람이 몰아서 하기보다 여럿이 꾸준히 할수록 올라가요.</li>
        <li><b>참여율</b>은 그 기간에 한 판이라도 끝까지 한 친구의 비율이에요. <b>한 번에 맞힌 비율</b>은 문제를 100개 이상 풀었을 때 보여요. <b>성장</b>은 바로 앞 기간보다 얼마나 늘었는지예요.</li>
        <li>한두 명의 점수가 드러나지 않게, <b>3명부터 함께한 학급</b>만 점수가 보이고 순위에 들어요. 학교 점수도 그런 학급들로만 셈하고, 그 학급들의 사람 수를 더해 <b>5명부터</b> 학교 순위에 들어요.</li>
        <li>주간은 월요일에, 월간은 1일에 새로 시작해요. 순위표에 넣을지는 선생님이 학급마다 정해요.</li></ul></details>
      ${mock && B().demoBoard ? `<div class="bd-demo" id="bdDemoBox" hidden>${icon("flask")}<span id="bdDemoTx"></span><button class="ghost sm" id="bdDemo" type="button"></button></div>` : ""}`;
    const body = $("#boardBody");
    body.querySelectorAll("[data-v]").forEach((b) => (b.onclick = () => { S.view = b.dataset.v; S.full = false; paint(); }));
    body.querySelectorAll("[data-k]").forEach((b) => (b.onclick = () => { S.kind = b.dataset.k; S.full = false; paint(); }));
    body.querySelectorAll("[data-b]").forEach((b) => (b.onclick = () => { S.back = +b.dataset.b; S.full = false; paint(); }));
    if ($("#bdDemo")) {
      B().demoBoard().then((on) => { $("#bdDemoBox").hidden = false; $("#bdDemoTx").innerHTML = on ? "지금은 <b>시험용</b>이에요. <b>예시</b>가 붙은 학교·학급은 화면을 미리 보여 주려고 만든 가짜 자료예요." : "지금은 <b>시험용</b>이에요. 이 기기에서 만든 학급만 보여요."; $("#bdDemo").textContent = on ? "예시 숨기기" : "예시 보기"; $("#bdDemo").onclick = async () => { await B().demoBoard(!on); paint(); }; });
    }
    return me;
  }
  const needLogin = (what) => `<div class="bd-empty">${icon("sign-in")}<p><b>로그인하면 ${what} 볼 수 있어요.</b><br>학급 코드와 번호, 비밀번호로 들어와요.</p><button class="go" id="bdLogin" type="button">${icon("sign-in")}로그인</button></div>`;

  // 탭·칩을 누르면 창 안을 다시 그려서 눌렀던 단추가 없어져요. 초점이 있던 단추를 기억했다가(data-* 로 알아봄) 새로 그린 같은 단추에 돌려줘요(키보드·화면 낭독기)
  const focusKey = () => { const a = document.activeElement; if (!a || !$("#boardBody").contains(a)) return null; for (const k of ["v", "k", "b", "m", "s"]) if (a.dataset[k] != null) return `[data-${k}="${a.dataset[k]}"]`; return a.id ? "#" + a.id : null; };
  const refocus = (sel) => { const box = $("#boardBody"); if (!sel || box.contains(document.activeElement)) return; const t = box.querySelector(sel); if (t) t.focus(); };
  async function paint() {
    const fk = focusKey(), my = ++req, me = shell(), main = $("#bdMain");
    refocus(fk);
    if (!S.code && !me && S.view !== "schools") {
      main.innerHTML = needLogin(S.view === "class" ? "우리 반이 함께 모은 경험치를" : "우리 학교의 학급 순위를");
      $("#bdLogin").onclick = () => { $("#boardBox").close(); ME.openLogin("student"); };
      return;
    }
    const metric = S.view === "schools" && S.metric === "acc" ? "xp" : S.metric;
    let r;
    try { await ACCOUNT.ready(); r = await B().board({ view: S.view, period: S.kind, back: S.back, metric, scope: S.scope, ...(S.code ? { code: S.code } : {}) }); }
    catch (e) {
      if (my !== req) return;
      main.innerHTML = `<div class="bd-empty">${icon("warning")}<p>${esc(e && e.code === "net" ? "서버에 닿지 못했어요. 인터넷을 확인하고 다시 해 봐요." : (e && e.message) || "순위표를 불러오지 못했어요.")}</p><button class="ghost" id="bdRetry" type="button">${icon("arrow-clockwise")}다시 해 보기</button></div>`;
      $("#bdRetry").onclick = paint; return;
    }
    if (my !== req) return; // 그사이 다른 것을 골랐으면 버림
    const head = `<p class="bd-period"><b>${periodText(r.period)}</b><span>${leftText(r.period)}</span></p>`;
    // 로그인하지 않은 손님은 학교 순위만 볼 수 있어요. 우리 반 목표가 맨 먼저라는 것을 알려 주는 안내를 맨 위에
    const guest = !S.code && !me ? `<div class="bd-login">${icon("users-three")}<p><b>로그인하면 우리 반 목표를 맨 먼저 볼 수 있어요.</b></p><button class="go" id="bdLogin" type="button">${icon("sign-in")}로그인</button></div>` : "";
    main.innerHTML = guest + head + (r.view === "class" ? classView(r) : r.view === "school" ? schoolView(r, metric) : schoolsView(r, metric));
    if ($("#bdLogin")) $("#bdLogin").onclick = () => { $("#boardBox").close(); ME.openLogin("student"); };
    main.querySelectorAll("[data-m]").forEach((b) => (b.onclick = () => { S.metric = b.dataset.m; paint(); }));
    main.querySelectorAll("[data-s]").forEach((b) => (b.onclick = () => { S.scope = b.dataset.s; S.full = false; paint(); }));
    if ($("#bdAll")) $("#bdAll").onclick = () => { S.full = !S.full; paint(); };
    refocus(fk);
  }

  // 우리 반: 함께 이루는 목표
  //   함께한 친구가 3명 못 되면(low) 서버가 반 점수를 주지 않아요(우리 반 합 − 내가 보탠 것 = 짝의 점수가 되지 않게). 그때는 막대·숫자 대신 안내만
  function classView(r) {
    const low = !!r.low || r.xp == null, p = low ? 0 : Math.min(100, Math.round((r.xp / Math.max(1, r.goal)) * 100)), done = !low && r.xp >= r.goal, T = totals(), u = unit();
    const cmp = !low && r.prev && r.prev.per != null && r.prev.per >= 1 ? (() => { const d = r.per - r.prev.per; return `지난 ${u}(${num(r.prev.per)})보다 한 사람 평균이 ${d >= 0 ? `<b class="up">${num(Math.abs(d))} 늘었어요</b>` : `<b class="down">${num(Math.abs(d))} 줄었어요</b>`}.`; })() : "";
    // 지난 기간보다 늘어난 경험치(서버가 준 prev.xp 와 견줌). 늘었을 때만 크게 보여 줘요(이번 기간이 아직 짧아 모자란 때는 말하지 않아요). 한쪽이 가려졌으면(null) 안 보여요
    const gain = !low && r.prev && r.prev.xp != null && r.xp > r.prev.xp ? r.xp - r.prev.xp : 0, gl = r.period.back ? `그 앞 ${u}` : `지난${u === "달" ? "달" : "주"}`;
    const found = [["시도", r.found.korea.g, T.korea.g], ["시군구", r.found.korea.u, T.korea.u], ["대륙", r.found.world.g, T.world.g], ["나라", r.found.world.u, T.world.u]];
    return `<section class="bd-goal${done ? " done" : ""}">
        <p class="eyebrow">${esc(r.cls.label)}${r.cls.school ? " · " + esc(r.cls.school.name) : ""}</p>
        <h3>${r.period.back ? `지난 ${u}` : `이번 ${u}`} 우리 반 목표</h3>
        ${gain ? `<p class="bd-delta">${icon("trend-up")}<strong>+${num(gain)}</strong><span>${gl}보다 경험치가 늘었어요</span></p>` : ""}
        ${low ? `<p class="bd-goal-s bd-low">${icon("users-three")}<span><b>3명부터 함께하면 우리 반 점수가 보여요</b> <span class="bd-now">(지금 ${r.joined}명)</span></span></p>
        <p class="hint">한두 명의 점수가 드러나지 않게 가려 두었어요. 목표는 ${num(r.goal)} 경험치예요.</p>`
        : `<p class="bd-goal-n"><strong>${num(r.xp)}</strong><span>/ ${num(r.goal)} 경험치</span></p>
        <div class="bd-goalbar" role="progressbar" aria-label="우리 반 목표" aria-valuemin="0" aria-valuemax="${r.goal}" aria-valuenow="${Math.min(r.xp, r.goal)}"><i style="width:${p}%"></i></div>
        <p class="bd-goal-s">${done ? `${icon("seal-check")}목표를 이뤘어요! 모두 함께 해냈어요.` : r.period.back ? `목표까지 ${num(r.goal - r.xp)} 모자랐어요.` : `목표까지 ${num(r.goal - r.xp)} 남았어요. 한 판씩 보태 봐요.`}</p>`}
        ${r.mine ? `<p class="bd-mine">${icon("handshake")}내가 보탠 경험치 <b>${num(r.mine.xp)}</b></p>` : ""}
      </section>
      <div class="bd-stats">
        <div><small>함께한 친구</small><strong>${r.joined}<span> / ${r.cls.size}명</span></strong></div>
        <div><small>한 사람 평균</small><strong>${num(r.per)}</strong></div>
        <div><small>한 번에 맞힌 비율</small><strong>${pct(r.acc)}</strong></div>
        <div><small>목표 연속 달성</small><strong>${r.streak}<span>${u}</span></strong></div>
      </div>
      ${cmp ? `<p class="bd-cmp">${cmp}</p>` : ""}
      <section class="bd-found"><h4>${icon("map-trifold")}우리 반이 함께 찾은 곳</h4>
        <ul>${found.map(([t, v, n]) => `<li><span>${t}</span><span class="bd-fbar"><i style="width:${n ? Math.min(100, Math.round((v / n) * 100)) : v ? 100 : 0}%"></i></span><b>${v}${n ? ` <small>/ ${n}</small>` : ""}</b></li>`).join("")}</ul>
        <p class="hint">반 친구 가운데 한 사람이라도 맞힌 곳을 모두 모은 거예요.</p></section>
      ${r.cls.board ? "" : `<p class="bd-off">${icon("info")}우리 반은 학급·학교 순위에 넣지 않기로 했어요(선생님이 정해요).</p>`}`;
  }
  const chips = (list, cur) => `<div class="bd-metric" role="group" aria-label="무엇으로 견줄까요">${list.map((m) => `<button class="chip" data-m="${m}" aria-pressed="${cur === m}">${METRICS[m][0]}</button>`).join("")}</div>`;
  // 순위 줄: 처음에는 우리(me)와 바로 위·아래 한 줄씩만(맨 위면 우리와 아래, 맨 아래면 위와 우리). 우리 줄이 없으면(손님 등) 위에서 세 줄. '모두 보기'로 펴요
  function windowOf(rows) {
    if (S.full || rows.length <= 3) return rows;
    const i = rows.findIndex((x) => x.me);
    return i < 0 ? rows.slice(0, 3) : rows.slice(Math.max(0, i - 1), Math.min(rows.length, i + 2));
  }
  function listHtml(rows, metric, nameOf, subOf) {
    const shown = windowOf(rows), more = rows.length - shown.length;
    return rowsHtml(shown, metric, nameOf, subOf, rows) + (more > 0 || (S.full && rows.length > 3) ? `<button class="ghost bd-all" id="bdAll" type="button" aria-expanded="${S.full}">${S.full ? "접기" : `모두 보기 (${rows.length}곳 가운데 ${shown.length}곳을 보고 있어요)`}</button>` : "");
  }
  function rowsHtml(rows, metric, nameOf, subOf, all = rows) {
    const key = metric === "xp" ? "per" : metric, max = Math.max(1, ...all.map((r) => (metric === "xp" ? r.per : 0)));
    const w = (r) => (r[key] == null ? 0 : metric === "xp" ? (r.per / max) * 100 : metric === "grow" ? 0 : r[key] * 100);
    return `<ol class="bd-rows">${rows.map((r) => `<li class="bd-row${r.me ? " me" : ""}${r.rank == null ? " out" : ""}">${rankBox(r)}
      <div class="bd-name"><b>${esc(nameOf(r))}${demoTag(r)}${r.me ? ' <span class="bd-me-tag">우리</span>' : ""}</b><small>${subOf(r)}</small>${metric === "grow" ? "" : `<span class="bd-bar" aria-hidden="true"><i style="width:${Math.max(0, Math.min(100, w(r)))}%"></i></span>`}</div>
      <span class="bd-val">${METRICS[metric][1](r)}</span>${move(r)}</li>`).join("")}</ol>`;
  }
  // 우리 학교: 학급 순위
  function schoolView(r, metric) {
    if (r.off) return `<div class="bd-empty">${icon("info")}<p><b>우리 반은 순위표에 넣지 않기로 했어요.</b><br>‘우리 반’에서 함께 모은 경험치를 볼 수 있어요.</p></div>`;
    if (!r.school) return `<div class="bd-empty">${icon("buildings")}<p><b>학급에 학교가 정해져 있지 않아요.</b><br>선생님이 학급에 학교를 정하면 학교 안 학급 순위를 볼 수 있어요.</p></div>`;
    const sub = (x) => (x.low && x.per == null ? `${x.size}명 가운데 ${x.joined}명 · 3명부터 함께하면 점수가 보여요` : x.low ? `${x.size}명 가운데 ${x.joined}명 · 3명부터 함께하면 순위에 들어요` : x[metric === "xp" ? "per" : metric] == null ? `${x.size}명 가운데 ${x.joined}명 · ${metric === "acc" ? "문제를 100개 이상 풀면 나와요" : "앞 기간 기록이 모자라요"}` : `${x.size}명 가운데 ${x.joined}명 함께했어요`);
    return `<p class="bd-sub">${icon("buildings")}${esc(r.school.name)} · 학급 ${r.rows.length}개</p>${chips(["xp", "join", "acc", "grow"], metric)}${listHtml(r.rows, metric, (x) => x.label, sub)}${r.rows.length === 1 ? `<p class="hint">이 학교에서 순위표에 나오는 학급이 지금은 우리 반 하나예요. 다른 반도 함께하면 순위가 생겨요.</p>` : ""}`;
  }
  // 학교 순위
  function schoolsView(r, metric) {
    const reg = (x) => window.SCHOOL.region(x), sub = (x) => [reg(x), `학급 ${x.classes}개`, `${x.joined}명 함께`].filter(Boolean).join(" · ");
    if (r.scope === "sido" && r.sido) S.sido = r.sido; // '우리 시도'를 볼 수 있는 사람(학교가 목록에 있는 학급)에게만 고르는 단추를 보임
    const scope = S.sido ? `<div class="seg seg2 bd-scope" role="group" aria-label="어디까지 볼까요"><button class="chip" data-s="sido" aria-pressed="${r.scope === "sido"}">우리 시도(${esc(window.SCHOOL.short(S.sido))})</button><button class="chip" data-s="all" aria-pressed="${r.scope === "all"}">전국</button></div>` : "";
    const mineOut = r.mine && !r.rows.some((x) => x.me);
    return `${scope}${chips(["xp", "join", "grow"], metric)}
      ${r.rows.length ? listHtml(r.rows, metric, (x) => x.name, sub) : `<div class="bd-empty">${icon("trophy")}<p><b>아직 순위에 든 학교가 없어요.</b><br>3명 이상 함께한 학급의 사람 수를 더해 한 학교에서 5명부터 순위에 나와요.</p></div>`}
      ${mineOut ? `<p class="bd-sub">${icon("buildings")}우리 학교</p>${rowsHtml([r.mine], metric, (x) => x.name, (x) => (x.rank == null ? `아직 순위 밖이에요 · 3명 이상 함께한 학급의 사람 수를 더해 5명부터 들어요${x.joined ? ` · 지금 ${x.joined}명` : ""}` : sub(x)))}` : ""}
      ${r.total > r.rows.length ? `<p class="hint">순위에 든 학교 ${r.total}곳 가운데 위에서 ${r.rows.length}곳을 보여 줘요.</p>` : r.total ? `<p class="hint">순위에 든 학교는 ${r.total}곳이에요.</p>` : ""}`;
  }

  // 열기. o = { code, label }: 선생님이 자기 학급의 순위표를 볼 때
  function open(o) {
    o = o || {};
    S.code = o.code || null; S.label = o.label || ""; S.back = 0; S.scope = "sido"; S.sido = "";
    S.full = false;
    S.view = S.code || ACCOUNT.me ? "class" : "schools"; // 열면 우리 반 목표가 맨 먼저(손님은 학교 순위만 볼 수 있어요)
    const box = $("#boardBox");
    paint();
    if (!box.open) box.showModal();
    $("#boardBody").scrollTop = 0;
  }
  // 다른 탭에서 로그인이 바뀌면(js/account.js 의 follow) 열려 있는 순위표를 바뀐 세션으로 다시 열어요(선생님이 자기 학급을 보는 중이면 그대로)
  ACCOUNT.on((a, why) => { if (why === "tab" && $("#boardBox").open && !S.code) open(); });
  window.BOARD = { open, paint };
})();
