// 땅따먹기 대결 — 두 팀이 한 화면에서 번갈아 땅을 골라 이름을 맞히고 차지하는 놀이(전자칠판 수업용)
// 차례: ① 차지할 땅을 지도에서 고름 → ② 그 땅의 이름을 보기 4개에서 고름 → 맞히면 그 팀 땅, 틀리면 이름을 잠깐 알려 주고 빈 땅으로 남음(상대가 노릴 수 있음)
// 고를 수 있는 땅: 첫 땅은 아무 데나. 그 뒤로는 우리 팀 땅과 맞닿은 빈 땅만. 맞닿은 빈 땅이 없으면 아무 빈 땅이나. 이웃이 없는 섬(제주 등)은 언제나 고를 수 있음
// 끝: 빈 땅이 없어지거나, 정해 둔 차례 수(땅 수의 두 배, 많아도 40번)를 다 씀. 땅을 더 많이 차지한 팀이 이김
// 범위: 우리나라 1단계 전국 시도·2단계 시도 하나 안, 세계는 대륙 하나 안
// 본체의 두 팀 대결(G.team·TEAM)을 그대로 씀: 점수 칸 '1팀 : 2팀', 결과의 이긴 팀, 기록·경험치·별에는 넣지 않음. 한 판이 문제 하나(rounds 1)
// 팀 색(1팀 파랑·2팀 노랑)은 색만으로 가르지 않게 지도 이름표에 ①·②를 함께 적음
(window.ENGINES = window.ENGINES || {}).land = (() => {
  const MAX_TURNS = 40, SHOW_MS = 2600, OK_MS = 900;
  const MARK = ["①", "②"];
  const lvNow = () => (M && M.id === "world" ? 2 : G.lv === 2 ? 2 : 1);

  function range() {
    if (!M) return null;
    const lv = lvNow();
    let nodes;
    if (lv === 1) nodes = M.groups.filter(isQuiz).map((g) => ({ key: g.c, name: g.n, codes: unitsOf(g.c).map((u) => u.c), x: g.x, y: g.y, nb: groupNb(g.c) }));
    else nodes = unitsOf(curGrp()).filter(isQuiz).map((u) => ({ key: u.c, name: u.n, codes: [u.c], x: u.x, y: u.y, nb: u.nb }));
    const keys = new Set(nodes.map((n) => n.key)); nodes.forEach((n) => (n.nb = n.nb.filter((k) => keys.has(k)))); // 범위 안의 이웃만
    return { key: lv === 1 ? "all" : curGrp(), lv, groupLv: lv === 1, name: lv === 1 ? `${M.allName || "전국"} ${M.groupName}` : `${groupBy[curGrp()].n} ${M.unitName}`, nodes, by: Object.fromEntries(nodes.map((n) => [n.key, n])) };
  }
  function pool() {
    const s = range(); if (!s || s.nodes.length < 6) return [];
    G.team = true; // 본체의 두 팀 대결 표시(점수 칸·결과·기록 안 함). 다른 게임을 열면 본체가 되돌림
    return [{ title: s.name, sub: "", groupLv: s.groupLv, groups: [[]], label: s.name, key: "land" + s.key, askText: "차지할 땅을 지도에서 눌러요.", land: { s } }];
  }

  let st = null, lastMap = null;
  const fb = (t, k) => { $("#feedback").textContent = t; $("#feedback").className = "feedback" + (k ? " " + k : ""); };
  const nodeOf = (u) => st.s.by[st.s.groupLv ? u.g : u.c];
  const free = () => st.s.nodes.filter((n) => st.own[n.key] == null);
  // 이번 차례의 팀(t)이 고를 수 있는 땅
  function canPick(t) {
    const F = free(), mine = st.s.nodes.filter((n) => st.own[n.key] === t);
    if (!mine.length) return F;
    const adj = F.filter((n) => n.nb.some((k) => st.own[k] === t));
    return adj.length ? F.filter((n) => adj.includes(n) || !n.nb.length) : F;
  }
  const count = (t) => st.s.nodes.filter((n) => st.own[n.key] === t).length;
  function paintScore() {
    TEAM[0] = count(0); TEAM[1] = count(1); $("#score").textContent = `${TEAM[0]} : ${TEAM[1]}`;
    $("#triesT").textContent = `빈 땅 ${free().length}곳 · 남은 차례 ${st.max - st.turn}번`;
  }
  function paintMap() {
    const can = st.pick ? [] : canPick(st.t);
    st.s.nodes.forEach((n) => n.codes.forEach((c) => {
      const e = unitBy[c].el, o = st.own[n.key];
      e.classList.toggle("land-t1", o === 0); e.classList.toggle("land-t2", o === 1);
      e.classList.toggle("land-can", o == null && can.includes(n)); e.classList.toggle("here", st.pick === n);
    }));
  }
  function turnText() {
    const sub = $("#pSub"); sub.innerHTML = `<span class="land-turn t${st.t + 1}">${MARK[st.t]} ${st.t + 1}팀 차례</span>`;
    $("#pAsk").textContent = st.pick ? "주황으로 칠한 땅의 이름을 골라요." : count(st.t) && canPick(st.t).some((n) => n.nb.some((k) => st.own[k] === st.t)) ? "우리 팀 땅과 맞닿은 빈 땅(옅은 초록)을 지도에서 눌러요." : "차지할 빈 땅을 지도에서 눌러요.";
  }
  function begin() {
    st.pick = null; st.lock = false;
    if (!free().length || st.turn >= st.max) return end();
    $("#ansBox").hidden = true; $("#ansOpts").innerHTML = ""; $("#app").classList.remove("has-opts");
    $("#skipBtn").disabled = false;
    paintMap(); paintScore(); turnText(); refit();
  }
  function click(u, p) {
    if (!st || !G.on || busy || st.lock) return;
    const n = nodeOf(u); if (!n) return;
    if (st.pick) return fb("먼저 주황으로 칠한 땅의 이름을 골라요.");
    if (st.own[n.key] != null) return fb(st.own[n.key] === st.t ? "여기는 이미 우리 팀 땅이에요." : "여기는 상대 팀 땅이에요. 빈 땅을 골라요.", "no");
    if (!canPick(st.t).includes(n)) return fb("우리 팀 땅과 맞닿은 빈 땅(옅은 초록)만 고를 수 있어요.", "no");
    st.pick = n; sfx.tap();
    // 보기 4개: 정답 + 맞닿은 이웃 하나(헷갈리게) + 나머지는 무작위
    const rest = st.s.nodes.filter((x) => x !== n && x.name !== n.name), near = shuffle(rest.filter((x) => n.nb.includes(x.key))).slice(0, 1);
    const opts = shuffle([n, ...near, ...shuffle(rest.filter((x) => !near.includes(x))).slice(0, 3 - near.length)]);
    const ao = $("#ansOpts"); $("#ansBox").hidden = false; $("#ansType").hidden = true; ao.hidden = false;
    ao.innerHTML = opts.map((x) => `<button class="opt" data-k="${x.key}">${esc(x.name)}</button>`).join("");
    $("#app").classList.add("has-opts");
    paintMap(); turnText(); fb(""); refit();
  }
  function choose(key) {
    if (!st || !G.on || busy || st.lock || !st.pick) return;
    const n = st.pick, ok = key === n.key, t = st.t;
    st.lock = true; st.turn++; st.log.push({ t, key: n.key, ok });
    $("#ansOpts").querySelectorAll(".opt").forEach((b) => { b.disabled = true; if (b.dataset.k === n.key) b.classList.add("right"); else if (b.dataset.k === key) b.classList.add("wrong"); });
    $("#skipBtn").disabled = true;
    if (ok) { st.own[n.key] = t; sfx.ok(); st.tags[n.key] = tag(`${MARK[t]} ${n.name}`, n.x, n.y, "land" + (t + 1)); fb(`맞아요! ${n.name}${josa(n.name, "은", "는").slice(n.name.length)} ${t + 1}팀 땅이 됐어요.`, "ok"); }
    else { sfx.no(); tag(n.name, n.x, n.y, "", SHOW_MS); fb(`아쉬워요. 여기는 ${josa(n.name, "이에요", "예요")}. 빈 땅으로 남아요.`, "no"); }
    st.pick = null; st.t = 1 - t; paintMap(); paintScore();
    st.timer = later(begin, ok ? OK_MS : SHOW_MS);
  }
  // 차례 넘기기(모르겠어요 자리): 고르던 땅을 내려놓고 상대에게
  function skip() {
    if (!st || st.lock) return;
    st.turn++; st.log.push({ t: st.t, key: st.pick ? st.pick.key : null, ok: false, pass: true });
    st.t = 1 - st.t; sfx.tap(); fb("차례를 넘겼어요."); begin();
  }
  function end() {
    clearTimeout(st.timer); st.lock = true; st.pick = null; paintMap(); paintScore();
    $("#ansBox").hidden = true; $("#ansOpts").innerHTML = ""; $("#pSub").textContent = "대결이 끝났어요";
    const a = TEAM[0], b = TEAM[1], okN = st.log.filter((l) => l.ok).length;
    lastMap = { s: st.s, own: { ...st.own } };
    endRound({ pts: 0, ok: true, tries: 0, msg: a === b ? `비겼어요! 두 팀 모두 ${a}곳을 차지했어요.` : `${a > b ? 1 : 2}팀이 이겼어요! 1팀 ${a}곳, 2팀 ${b}곳을 차지했어요.`, kind: "ok",
      sub: { n: st.log.length, ok: okN, first: okN, g: [], u: [] } });
  }
  // 결과 화면: 본체가 지도를 비운 뒤, 마지막 땅 모습을 다시 그림
  function result() {
    if (!lastMap || !M) return;
    const { s, own } = lastMap;
    svg.classList.toggle("lv1", !!s.groupLv);
    if (!s.groupLv) { const inS = new Set(s.nodes.flatMap((n) => n.codes)); M.units.forEach((u) => u.el.classList.toggle("off", !inS.has(u.c))); }
    s.nodes.forEach((n) => { const o = own[n.key]; if (o == null) return; n.codes.forEach((c) => unitBy[c].el.classList.add(o ? "land-t2" : "land-t1")); tag(`${MARK[o]} ${n.name}`, n.x, n.y, "land" + (o + 1)); });
    view(s);
  }
  function view(s) {
    if (s.groupLv) home = { x: 0, y: 0, width: M.w, height: M.h };
    else { const f = { nodes: s.nodes }; window.ENGINES.color.frame(f); home = { ...f.box }; }
    fitHome();
  }
  function ask(q) {
    const s = q.land.s;
    st = { q, s, own: {}, t: 0, turn: 0, max: Math.min(MAX_TURNS, s.nodes.length * 2), pick: null, lock: false, log: [], tags: {}, timer: 0 };
    lastMap = null;
    if (!s.groupLv) { const inS = new Set(s.nodes.flatMap((n) => n.codes)); M.units.forEach((u) => u.el.classList.toggle("off", !inS.has(u.c))); }
    $("#ansOpts").onclick = (e) => { const b = e.target.closest(".opt"); if (b && !b.disabled) choose(b.dataset.k); }; // 보기 칸은 여러 게임이 같이 쓰니 문제마다 다시 검
    $("#scoreL").textContent = "1팀 : 2팀 (땅)";
    view(s); begin();
  }
  return {
    rounds: 1, free: true, fresh: true, wait: true, unitWord: "판", skipText: "차례 넘기기", teamUnit: "곳",
    pool, ask, click, skip, result,
    lvs: () => (M && M.id === "world" ? [2] : [1, 2]),
    groupOk: (g) => unitsOf(g.c).filter(isQuiz).length >= 6,
    cleanup() {
      if (st) clearTimeout(st.timer);
      const ao = $("#ansOpts"); ao.onclick = null; ao.innerHTML = "";
      if (st && !lastMap) { paintScore(); lastMap = { s: st.s, own: { ...st.own } }; } // 그만하기: 그때까지의 땅
      st = null; if (M) home = { x: 0, y: 0, width: M.w, height: M.h };
    },
    note: () => "땅을 더 많이 차지한 팀이 이겨요. 지도에서 두 팀의 땅을 견줘 봐요.",
    legend: '<span><i class="k-land1"></i>① 1팀 땅</span><span><i class="k-land2"></i>② 2팀 땅</span><span><i class="k-landcan"></i>고를 수 있는 땅</span>',
    how: "두 팀이 한 화면에서 번갈아 해요. 차례가 되면 빈 땅을 하나 고르고, 그 땅의 이름을 보기에서 골라요. 맞히면 우리 팀 땅이 되고, 틀리면 이름을 잠깐 알려 준 뒤 빈 땅으로 남아요. 첫 땅은 아무 데나 고르고, 그다음부터는 우리 팀 땅과 맞닿은 빈 땅만 고를 수 있어요(섬은 언제나 돼요). 빈 땅이 없어지면 끝나고, 땅을 더 많이 차지한 팀이 이겨요.",
    range, canPick, get st() { return st; }, // 시험용
  };
})();
