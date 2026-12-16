// 「이웃은 다른 색」(js/color.js) 자동 점검
//   1) 표: tools/color_scopes.js --check (엔진의 범위 표가 지도 자료와 같은지), 범위마다 엔진 풀이기의 칠이 맞는지(이웃끼리 다른 색, 색 수 안)
//   2) 지도(우리나라·세계) × 단계(1·2·3)마다 열어 풀이기의 답대로 끝까지 칠해 결과가 나오는지, 최고 기록·흔적
//   3) 일부러 겹치게 칠했을 때 안내·굵은 테두리, 키보드(숫자 키·Enter), 같은 색으로 지우기, 확대했을 때 기호 크기
//   4) 모르겠어요(풀이 보기), 겹침을 고쳐 완성, 그만하기, 결과에서 다시 보기, 틀린 곳만, 다시 하기
//   5) 다른 게임으로 넘어갔을 때 칠·기호·팔레트·키 처리가 남지 않는지
//   6) 밝은·어두운·선명한 화면에서 네 색이 서로 다르고 기호와 명도 대비 3:1 이상인지(시스템 설정과 앱의 화면 모드 설정 둘 다)
//   7) 작은 곳만 남았을 때 이름표·안내(아프리카의 섬나라 넷), 이름표가 지도 칸 밖으로 잘리지 않는지
//   8) 기호가 모든 곳에 보이고 제 땅 안에 놓이는지(같은 땅이 두 번 겹쳐 그려진 사천시), 키보드 화살표가 제 땅 안의 자리로 건너뛰는지(베트남)
//   9) 연타: 같은 곳 여러 번, '다음 문제' 두 번(새 장의 모르겠어요·그만하기에 떨어지지 않게), 마지막 곳을 Enter로 끝낸 뒤 바로 그만하기
//   10) 첫 화면 카드 → 설정 화면의 지도·단계 단추로 시작, 바로 그만두면 경험치 칸이 안 나옴
//   11) 휴대폰(360×640·390×844): 모든 범위에서 기호 자리(칠하려고 누를 자리)가 지도 위 단추·진행판에 가려지지 않는지(지도를 밀지 않고 다 칠할 수 있게),
//       지도를 밀어 둔 동안에는 보기가 제자리로 튀지 않고 「전체 보기」로 돌아오는지, 단추 밑에 깔리는 이름표(울릉군)는 점 아래에 붙는지
// 사용: (저장소 폴더에서) python3 -m http.server 8140 을 켠 뒤 node tests/color_test.js <사진 저장 폴더>
const { chromium } = require("playwright");
const { execFileSync } = require("child_process");
const path = require("path");
const PORT = process.env.MMK_PORT || 8140; // 다른 포트에서 돌릴 때: MMK_PORT=8141 node tests/…
const OUT = process.argv[2] || require('fs').mkdtempSync(require('path').join(require('os').tmpdir(), 'mmk-shots-')); // 사진 폴더를 안 주면 임시 폴더에
const U = `http://localhost:${PORT}/index.html`;
(async () => {
  const errs = []; const say = (...a) => console.log(...a);
  // 1) 표가 지도 자료와 같은지(다르면 도구가 0이 아닌 값으로 끝남)
  try { say(execFileSync("node", [path.join(__dirname, "..", "tools", "color_scopes.js"), "--check"], { encoding: "utf8" }).trim().split("\n").pop()); }
  catch (e) { errs.push("범위 표가 지도 자료와 달라요(node tools/color_scopes.js 로 다시 뽑아요): " + String(e.stdout || e.message).trim().split("\n").pop()); }
  const b = await chromium.launch();
  for (const [vw, vh] of [[1280, 800], [390, 844]]) {
    const p = await b.newPage({ viewport: { width: vw, height: vh }, hasTouch: vw < 500 }); await require("./_page")(p);
    p.on("pageerror", (e) => errs.push(`${vw} ${e.message}`)); p.on("console", (m) => m.type() === "error" && errs.push("console " + m.text()));
    const must = (c, m) => { if (!c) errs.push(`${vw} ${m}`); return c; };
    const shot = async (name) => { if (OUT) await p.screenshot({ path: `${OUT}/color_${name}_${vw}.png` }); };
    const open = async (h) => { await p.goto("about:blank"); await p.goto(U + h); await p.waitForSelector("#goBtn", { state: "visible" }); await p.waitForTimeout(700); };
    const go = async (h) => { await open(h); await p.click("#goBtn"); await p.waitForTimeout(450); };
    const txt = (sel) => p.textContent(sel);
    // 곳(시도·시군구·나라) 하나를 누를 화면 자리: 그 곳이 맨 위에 보이는 점. 안 보이면 그 곳으로 확대해서 다시 찾음
    const pointOf = async (key) => {
      for (let k = 0; k < 4; k++) {
        const pt = await p.evaluate(([key, k]) => {
          const n = cur().colr.s.by[key], els = n.codes.map((c) => unitBy[c].el);
          if (k) fitBox(boxOf(els), [0, 2, 0.8, 0.2][k]);
          for (const e of els) { const r = e.getBoundingClientRect(); for (let j = 0; j < 400; j++) { const x = r.left + Math.random() * r.width, y = r.top + Math.random() * r.height; if (x < 2 || y < 2 || x > innerWidth - 2 || y > innerHeight - 2) continue; if (document.elementFromPoint(x, y) === e) return [x, y]; } }
          return null;
        }, [key, k]);
        if (pt) return pt;
        await p.waitForTimeout(60);
      }
      errs.push(`${vw} 누를 자리를 못 찾음 ${key}`); return null;
    };
    const tap = async (key) => { const pt = await pointOf(key); if (pt) await p.mouse.click(pt[0], pt[1]); };
    const pickCol = (i) => p.click(`#ansOpts .colr-btn[data-i="${i}"]`);
    const paint = async (key, i) => { await pickCol(i); await tap(key); };
    // 지금 장의 상태: 칠한 곳(지도 요소의 style에서 읽음)·기호·테두리 수, 그리고 칠이 맞는지(이웃끼리 다른 색, 색 번호가 팔레트 안)
    const state = () => p.evaluate(() => {
      const { s, k } = cur().colr, col = {};
      s.nodes.forEach((n) => { const v = n.codes.map((c) => (unitBy[c].el.style.fill.match(/--colr-(\d)/) || [])[1]); if (v.every((x) => x != null && x === v[0])) col[n.key] = +v[0]; });
      let clash = 0, over = 0; s.nodes.forEach((n) => { if (col[n.key] >= k) over++; s.adj.get(n.key).forEach((x) => { if (col[n.key] != null && col[x] === col[n.key]) clash++; }); });
      return { n: s.n, k, painted: Object.keys(col).length, clash: clash / 2, over, syms: document.querySelectorAll("#map .colr-sym").length, hi: document.querySelectorAll("#map .colr-hi-line").length, hiCase: document.querySelectorAll("#map .colr-hi-case").length,
        btns: document.querySelectorAll("#ansOpts .colr-btn").length, pressed: [...document.querySelectorAll('#ansOpts .colr-btn[aria-pressed="true"]')].map((b) => +b.dataset.i), tags: [...document.querySelectorAll("#map .tag text")].map((t) => t.textContent) };
    });
    // 풀이기의 답대로 지금 장을 끝까지 칠함. 이미 그 색으로 칠한 곳은 건너뜀(같은 색으로 다시 누르면 지워지므로)
    const solveSheet = async (half) => {
      const plan = await p.evaluate(() => { const { s, k } = cur().colr, sol = window.ENGINES.color.solve(s, k); return s.nodes.filter((n) => !n.codes.every((c) => unitBy[c].el.style.fill.includes("--colr-" + sol.get(n.key)))).map((n) => [n.key, sol.get(n.key)]); });
      let i = 0; for (const [key, c] of plan) { await paint(key, c); if (half && ++i === Math.ceil(plan.length / 2)) { await p.waitForTimeout(250); await half(); } }
      await p.waitForTimeout(200); return plan.length;
    };
    // 범위 하나만 한 장으로 시작: 엔진의 문제 목록에서 골라 본체의 start에 넘김('틀린 곳만'과 같은 길이라 기록에는 안 들어감)
    const one = async (a, lv, label) => { await open(`#color?atlas=${a}&lv=${lv}`); await p.evaluate((label) => start(window.ENGINES.color.pool().filter((q) => q.label === label)), label); await p.waitForTimeout(400); };
    // 지금 장의 풀이를 넓은 곳부터 늘어놓음: [곳, 색, 넓이, 이름]
    const bySize = () => p.evaluate(() => { const { s, k } = cur().colr, sol = window.ENGINES.color.solve(s, k); return s.nodes.map((n) => [n.key, sol.get(n.key), n.codes.reduce((t, c) => t + s.rep[c].ar, 0), n.name]).sort((x, y) => y[2] - x[2]); });
    // 색칠의 흔적: 기호·테두리 층, 칠(style), 팔레트, 키 처리
    const traces = () => p.evaluate(() => ({ sym: document.querySelectorAll(".colr-sym, .colr-syms, .colr-hi, .colr-hi-line, .colr-hi-case").length, style: M.units.filter((u) => u.el.hasAttribute("style")).length, off: M.units.filter((u) => u.el.classList.contains("off")).length,
      pal: document.querySelectorAll(".colr-pal, .colr-btn").length, key: svg.onkeydown === null, optsClick: document.querySelector("#ansOpts").onclick === null }));

    // ── 1) 범위마다: 단계 규칙, 이웃이 서로 짝이 맞는지, 풀이기의 칠이 맞는지 ──
    if (vw > 500) for (const a of ["korea", "world"]) {
      await open(`#color?atlas=${a}`);
      const R = await p.evaluate(() => {
        const E = window.ENGINES.color, out = { all: E.scopes().length, lv: {}, bad: [] };
        E.scopes().forEach((s) => s.nodes.forEach((n) => s.adj.get(n.key).forEach((x) => { if (!s.by[x] || !s.adj.get(x).has(n.key) || x === n.key) out.bad.push(`${s.name} 이웃 짝 ${n.name}`); })));
        for (const lv of [1, 2, 3]) {
          const k = lv === 3 ? 3 : 4; out.lv[lv] = E.mine(lv).map((s) => `${s.name}(${s.n})`);
          E.mine(lv).forEach((s) => {
            if (s.n < 5 || (lv === 1 && (s.n < 8 || s.n > 17)) || (lv === 2 && s.n < 18)) out.bad.push(`${lv}단계에 ${s.name} ${s.n}곳`);
            if (![...s.adj.values()].some((v) => v.size)) out.bad.push(`${s.name}: 맞닿은 곳이 없음`);
            const sol = E.solve(s, k); if (!sol) return out.bad.push(`${lv}단계 ${s.name}: 색 ${k}개로 못 칠함`);
            s.nodes.forEach((n) => { const c = sol.get(n.key); if (!(c >= 0 && c < k)) out.bad.push(`${s.name} ${n.name} 색 없음`); s.adj.get(n.key).forEach((x) => { if (sol.get(x) === c) out.bad.push(`${s.name} ${n.name}–${s.by[x].name} 같은 색`); }); });
            if (lv === 3 && E.solve(s, 2) && s.n > 2 && [...s.adj.values()].some((v) => v.size > 1)) { /* 색 2개로도 되는 범위는 있어도 됨 */ }
          });
        }
        return out;
      });
      say(a, "범위", R.all, "· 1단계", R.lv[1].join(" "), "· 2단계", R.lv[2].join(" "), "· 3단계", R.lv[3].join(" "));
      must(!R.bad.length, `${a} 범위 검사: ${R.bad.slice(0, 5).join(" / ")}`);
      must(R.lv[1].length && R.lv[2].length && R.lv[3].length, `${a} 단계마다 범위가 하나는 있어야 함`);
    }

    // ── 2) 지도 × 단계: 풀이기의 답대로 끝까지 ──
    for (const a of ["korea", "world"]) for (const lv of [1, 2, 3]) {
      await open(`#color?atlas=${a}&lv=${lv}`);
      must((await p.$$eval("#colrStages .stage", (x) => x.map((e) => e.getAttribute("aria-pressed")).join())) === [1, 2, 3].map((l) => String(l === lv)).join(), `${a} ${lv}단계 단추`);
      must((await txt("#howTo")).includes("다른 색"), `${a} 놀이 방법 안내`);
      must((await txt("#setTitle")) === "이웃은 다른 색" && (await p.evaluate(() => G.lv)) === 1 && (await p.evaluate(() => bestKey())) === `color.${a}.${lv}`, `${a} ${lv} 제목·단계 키`);
      await p.evaluate(() => store.set(bestKey(), null));
      await p.click("#goBtn"); await p.waitForTimeout(450);
      const N = await p.evaluate(() => Q.length), want = await p.evaluate(() => Math.min(3, window.ENGINES.color.mine().length));
      must(N === want && N >= 1, `${a} ${lv} 장 수 ${N}`);
      const names = [];
      for (let i = 0; i < N; i++) {
        const s0 = await state(); names.push(await txt("#pName"));
        must(s0.btns === (lv === 3 ? 3 : 4) && s0.k === s0.btns && s0.pressed.join() === "0" && s0.painted === 0 && s0.syms === 0, `${a} ${lv} 시작 상태 ${JSON.stringify(s0)}`);
        must((await txt("#pSub")).includes(`${s0.n}곳 · 색 ${s0.k}개`) && (await txt("#triesT")) === `${s0.n}곳 중 0곳 칠함` && !(await p.isHidden("#ansBox")), `${a} ${lv} 문제 카드`);
        must(await p.evaluate(() => { const r = document.querySelector("#ansOpts .colr-pal").getBoundingClientRect(), bs = [...document.querySelectorAll("#ansOpts .colr-btn")].map((x) => x.getBoundingClientRect()); return bs.every((x) => Math.abs(x.top - bs[0].top) < 6 && x.width >= 44 && x.height >= 44 && x.left >= 0 && x.right <= innerWidth) && r.bottom <= innerHeight; }), `${a} ${lv} 팔레트가 한 줄로 화면 안에`);
        await solveSheet(i === 0 ? () => shot(`${a}${lv}`) : null);
        const s1 = await state();
        must(s1.painted === s1.n && s1.clash === 0 && s1.over === 0 && s1.syms === s1.n && s1.hi === 0, `${a} ${lv} ${names[i]} 다 칠한 뒤 ${JSON.stringify(s1)}`);
        must((await txt("#feedback")).startsWith("한 번에 완성했어요") && !(await p.isHidden("#nextBtn")) && (await txt("#score")) === String(100 * (i + 1)), `${a} ${lv} ${names[i]} 완성 안내·점수: ${await txt("#feedback")}`);
        await p.click("#nextBtn"); await p.waitForTimeout(350);
      }
      await p.waitForTimeout(300);
      must(!(await p.isHidden("#result")) && (await txt("#rScore")) === String(100 * N) && (await txt("#rMax")) === String(100 * N) && (await txt("#rFirst")) === `${N} / ${N}` && (await txt("#rOk")) === `${N} / ${N}`, `${a} ${lv} 결과`);
      must((await txt("#rNote")) === names.map((n) => `${n} 겹침 0번`).join(" · ") && (await txt("#review")).includes("모두 한 번에"), `${a} ${lv} 결과 글: ${await txt("#rNote")}`);
      must((await p.evaluate(() => { const v = store.get(bestKey(), null); return v ? v.score + "/" + v.of : ""; })) === `${100 * N}/${N}`, `${a} ${lv} 최고 기록`);
      const t = await traces(); must(t.sym === 0 && t.style === 0 && t.off === 0 && t.pal === 0 && t.key && t.optsClick, `${a} ${lv} 끝난 뒤 흔적 ${JSON.stringify(t)}`);
      if (a === "korea" && lv === 1) must(!(await p.isHidden("#rXp")) && (await txt("#rXp")).includes("경험치"), `끝까지 하면 결과에 경험치: ${await txt("#rXp")}`);
      say(vw, a, lv + "단계", names.join("·"), await txt("#rScore") + "점");
      if (lv === 1) await shot(`${a}_result`);
    }

    // ── 7) 작은 곳만 남았을 때: 남은 곳마다 이름표 + 크게 보라는 안내. 아프리카는 눈에 안 띄는 섬나라가 넷이라 '3곳 이하' 규칙만으로는 어디가 남았는지 알 길이 없었음 ──
    await one("world", 2, "아프리카");
    {
      const ord = await bySize(), big = ord[0], isl = ord.slice(-4);
      for (const [key, c] of ord.slice(1, -4)) await paint(key, c);
      await p.evaluate(() => fitHome()); await p.waitForTimeout(200);
      let s = await state(); must(s.painted === s.n - 5 && s.tags.length === 0 && (await txt("#feedback")) === "", `작은 섬 넷과 큰 나라 하나가 남음: 이름표 없음 ${JSON.stringify(s.tags)} ${await txt("#feedback")}`);
      await paint(big[0], big[1]); await p.evaluate(() => fitHome()); await p.waitForTimeout(250); s = await state();
      must(s.tags.length === 4 && isl.every((x) => s.tags.includes(x[3])), `작은 곳만 남으면 남은 곳마다 이름표: ${JSON.stringify(s.tags)} ≠ ${isl.map((x) => x[3])}`);
      must((await txt("#feedback")) === "4곳 남았어요. 이름표가 붙은 곳을 칠해요. 작은 곳은 지도를 크게 보고 눌러요.", `작은 곳 안내: ${await txt("#feedback")}`);
      must(await p.evaluate(() => { const m = svg.getBoundingClientRect(); return [...document.querySelectorAll("#map .tag text")].every((t) => { const r = t.getBoundingClientRect(); return r.left >= m.left - 1 && r.right <= m.right + 1; }); }), "끝에 놓인 곳의 이름표가 지도 칸 밖으로 잘림");
      await shot("world_rest");
      for (const [key, c] of isl) await paint(key, c);
      await p.waitForTimeout(250); s = await state();
      must(s.painted === s.n && s.clash === 0 && s.tags.length === 0 && !(await p.isHidden("#nextBtn")), `작은 섬까지 칠해 완성 ${JSON.stringify(s)}`);
      await p.click("#quitBtn"); await p.waitForTimeout(350);
    }

    // ── 8) 기호: 우리나라 범위는 컴퓨터 화면에서 모든 곳에 기호가 보이고(색만으로 가리지 않게), 어느 범위든 기호는 제 땅 안. 같은 땅이 두 번 겹쳐 그려진 사천시는 안쪽을 못 찾아 기호가 안 보였음 ──
    if (vw > 500) for (const a of ["korea", "world"]) {
      const seen = new Set();
      for (const lv of [1, 2, 3]) {
        await open(`#color?atlas=${a}&lv=${lv}`);
        for (const label of await p.evaluate(() => window.ENGINES.color.pool().map((q) => q.label))) {
          if (seen.has(label)) continue; seen.add(label);
          await p.evaluate((label) => start(window.ENGINES.color.pool().filter((q) => q.label === label)), label); await p.waitForTimeout(250);
          await p.click("#skipBtn"); await p.waitForTimeout(200);
          const r = await p.evaluate(() => {
            const { s } = cur().colr, inS = new Set(s.nodes.flatMap((n) => n.codes)), syms = [...document.querySelectorAll("#map .colr-sym")];
            return { n: s.n, vis: syms.filter((m) => m.getAttribute("visibility") !== "hidden").length, out: syms.filter((m) => { const t = m.transform.baseVal[0].matrix, pt = new DOMPoint(t.e, t.f); return !M.units.some((u) => inS.has(u.c) && u.el.isPointInFill(pt)); }).length };
          });
          must(r.out === 0 && (a !== "korea" || r.vis === r.n), `${label} 기호: ${r.n}곳 중 ${r.vis}개 보임, 제 땅 밖 ${r.out}개`);
          await p.click("#quitBtn"); await p.waitForTimeout(150);
        }
      }
      say(vw, a, "범위", seen.size, "개: 기호가 제 땅 안" + (a === "korea" ? ", 모두 보임" : ""));
    }

    // ── 8) 키보드: 화살표는 그 곳의 기호 자리(제 땅 안, 처음 화면 안)로 건너뜀. 이름표 자리가 이웃 나라(라오스)에 떨어지는 베트남도 Enter로 칠해짐 ──
    await one("world", 2, "아시아");
    {
      const r = await p.evaluate(() => {
        const E = window.ENGINES.color, s = cur().colr.s, at = (u) => (E.kbAt ? E.kbAt(u) : null);
        const bad = s.nodes.filter((n) => { const a = at(unitBy[n.codes[0]]); return !a || !n.codes.some((c) => unitBy[c].el.isPointInFill(new DOMPoint(a.x, a.y))) || a.x < vb.x || a.x > vb.x + vb.w || a.y < vb.y || a.y > vb.y + vb.h; }).map((n) => n.name);
        const a = at(unitBy.VNM) || unitBy.VNM, u = vb.w / svg.clientWidth; kb = { x: a.x - 4 * u, y: a.y }; svg.focus();
        return { bad, x: a.x, y: a.y, label: unitBy.VNM.el.isPointInFill(new DOMPoint(unitBy.VNM.x, unitBy.VNM.y)) };
      });
      must(!r.bad.length, `건너뛸 자리가 제 땅 안·처음 화면 안이어야 함: ${r.bad.slice(0, 6).join(" ")}${r.bad.length > 6 ? " …" : ""}`);
      await p.keyboard.press("ArrowRight");
      must(await p.evaluate((r) => Math.abs(kb.x - r.x) < 1e-6 && Math.abs(kb.y - r.y) < 1e-6, r), "화살표가 베트남의 기호 자리로 건너뛰어야 함");
      await p.keyboard.press("2"); await p.keyboard.press("Enter"); await p.waitForTimeout(150);
      must(await p.evaluate(() => unitBy.VNM.el.style.fill.includes("--colr-1") && document.querySelectorAll("#map .colr-sym").length === 1), "베트남을 키보드로 칠하기(이름표 자리는 제 땅 " + (r.label ? "안" : "밖") + ")");
      await p.click("#quitBtn"); await p.waitForTimeout(350);
    }

    // ── 9) 연타 ──
    await go("#color?atlas=korea&lv=3");
    {
      // 같은 곳을 빠르게 다섯 번: 칠함·지움이 번갈아 → 칠해진 채로 끝나고 기호도 하나
      const k0 = await p.evaluate(() => cur().colr.s.nodes[0].key), pt = await pointOf(k0);
      for (let i = 0; i < 5; i++) await p.mouse.click(pt[0], pt[1]);
      let s = await state(); must(s.painted === 1 && s.syms === 1 && s.clash === 0, `같은 곳 다섯 번 ${JSON.stringify(s)}`);
      await p.mouse.click(pt[0], pt[1]); s = await state(); must(s.painted === 0 && s.syms === 0, `한 번 더 누르면 지워짐 ${JSON.stringify(s)}`);
      // '다음 문제'를 같은 자리에서 두 번: 한 장만 넘어가고, 둘째 누름이 그 자리로 올라온 '모르겠어요'(왼쪽)·'그만하기'(오른쪽)를 누르지 않음
      let dbl = true;
      for (const [i, f] of [[0, 0.25], [1, 0.75]]) {
        if (!dbl) break;
        await solveSheet(); await p.waitForTimeout(150);
        const nb = await p.evaluate(() => { const r = document.querySelector("#nextBtn").getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; });
        await p.mouse.click(nb[0] + nb[2] * f, nb[1] + nb[3] / 2); await p.waitForTimeout(90); await p.mouse.click(nb[0] + nb[2] * f, nb[1] + nb[3] / 2); await p.waitForTimeout(400);
        s = await state();
        dbl = must((await p.evaluate(() => [qi, G.on, busy, document.querySelector("#result").hidden].join())) === `${i + 1},true,false,true` && s.painted === 0 && s.syms === 0, `다음 문제 두 번(${f < 0.5 ? "왼쪽" : "오른쪽"}): ${await p.evaluate(() => [qi, G.on, busy, document.querySelector("#result").hidden].join())} ${JSON.stringify(s)}`);
      }
      // 조금 뒤에 누른 '모르겠어요'·'그만하기'는 그대로 들음
      if (dbl) {
        await p.waitForTimeout(400); await p.click("#skipBtn"); await p.waitForTimeout(250);
        must((await txt("#feedback")).startsWith("칠하는 방법 한 가지"), "연타 막기 뒤에도 모르겠어요가 들어야 함");
        await p.click("#quitBtn"); await p.waitForTimeout(350);
        must(!(await p.isHidden("#result")) && (await txt("#rTitle")) === "그만한 곳까지 결과", "연타 막기 뒤에도 그만하기가 들어야 함");
      } else if (await p.evaluate(() => G.on)) { await p.click("#quitBtn"); await p.waitForTimeout(350); }
    }
    // 마지막 곳을 키보드 Enter로 칠해 끝냄: 같은 Enter가 '결과 보기'까지 누르지 않음 → 끝내자마자 그만하기: 그만한 판(최고 기록·별 없음), 흔적 없음
    await open("#color?atlas=world&lv=3"); await p.evaluate(() => store.set(bestKey(), null)); await p.click("#goBtn"); await p.waitForTimeout(450);
    {
      const ord = await bySize(), last = ord.shift(); // 가장 넓은 곳을 마지막에(자리가 화면 단추에 가리지 않게)
      for (const [key, c] of ord) await paint(key, c);
      await p.evaluate(() => fitHome()); await p.waitForTimeout(150);
      await p.evaluate((key) => { const E = window.ENGINES.color, u = unitBy[cur().colr.s.by[key].codes[0]], a = (E.kbAt && E.kbAt(u)) || u; kb = { x: a.x, y: a.y }; svg.focus(); }, last[0]);
      await p.keyboard.press(String(last[1] + 1)); await p.keyboard.press("Enter"); await p.waitForTimeout(200);
      const z = await p.evaluate(() => [qi, G.on, busy, !document.querySelector("#nextBtn").hidden, document.querySelector("#result").hidden, document.activeElement.id].join());
      must(z === "0,true,true,true,true,nextBtn" && (await txt("#feedback")).startsWith("한 번에 완성했어요"), `Enter로 끝낸 뒤: ${z} ${await txt("#feedback")}`);
      await p.click("#quitBtn"); await p.waitForTimeout(450);
      must(!(await p.isHidden("#result")) && (await txt("#rTitle")) === "그만한 곳까지 결과" && (await txt("#rScore")) === "100" && (await txt("#rOk")) === "1 / 1" && (await txt("#rBest")) === "-" && (await p.isHidden("#rStars")) && (await p.evaluate(() => store.get(bestKey(), null))) === null,
        `끝내자마자 그만하기: ${await txt("#rTitle")} ${await txt("#rScore")} ${await txt("#rBest")}`);
      const t = await traces(); must(t.sym === 0 && t.style === 0 && t.off === 0 && t.pal === 0 && t.key && t.optsClick, `끝내자마자 그만한 뒤 흔적 ${JSON.stringify(t)}`);
    }

    // ── 10) 첫 화면 카드 → 설정 화면의 지도·단계 단추 → 시작 → 바로 그만하기(끝낸 장이 없으면 경험치 칸이 안 나옴) ──
    await p.evaluate(() => goHome("play")); await p.waitForSelector("#home", { state: "visible" }); await p.waitForTimeout(700);
    await p.click('#home .gtile.card[data-g="color"]'); await p.waitForSelector("#goBtn", { state: "visible" }); await p.waitForTimeout(500);
    must((await txt("#setTitle")) === "이웃은 다른 색" && (await p.evaluate(() => location.hash)) === "#color", `첫 화면 카드로 열기: ${await txt("#setTitle")} ${await p.evaluate(() => location.hash)}`);
    await p.click('#atlasSeg button[data-a="world"]'); await p.waitForFunction(() => M && M.id === "world"); await p.waitForTimeout(300);
    await p.click('#colrStages .stage[data-lv="3"]'); await p.waitForTimeout(150);
    await p.click("#goBtn"); await p.waitForTimeout(450);
    {
      const s = await state(); must(s.btns === 3 && (await p.evaluate(() => [Q.length, M.id, bestKey()].join())) === "1,world,color.world.3", `설정 단추로 시작: ${JSON.stringify(s.btns)} ${await p.evaluate(() => [Q.length, M.id, bestKey()].join())}`);
      await p.click("#quitBtn"); await p.waitForTimeout(400);
      must((await txt("#rTitle")) === "그만한 곳까지 결과" && (await txt("#rScore")) === "0" && (await txt("#rMax")) === "0" && (await p.isHidden("#rXp")), `바로 그만하기: ${await txt("#rTitle")} ${await txt("#rScore")}/${await txt("#rMax")} 경험치 칸 ${await p.isHidden("#rXp") ? "숨김" : "보임"}`);
    }

    // ── 3)~5) 겹침·키보드·건너뛰기·그만하기·복습·다시 하기·다른 게임 ──
    for (const [a, lv] of [["korea", 1], ["world", 2]]) {
      await go(`#color?atlas=${a}&lv=${lv}`);
      const P = await p.evaluate(() => { const s = cur().colr.s, k = [...s.adj.keys()].sort((x, y) => s.adj.get(y).size - s.adj.get(x).size)[0], nb = [...s.adj.get(k)]; return { a: k, b: nb[0], c: nb[1], an: s.by[k].name, bn: s.by[nb[0]].name, n: s.n, title: s.name }; });
      await paint(P.a, 1); let s = await state();
      must(s.painted === 1 && s.syms === 1 && s.hi === 0 && s.pressed.join() === "1" && (await txt("#triesT")) === `${P.n}곳 중 1곳 칠함`, `${a} 첫 칠 ${JSON.stringify(s)}`);
      // 이웃을 같은 색으로: 안내(조사까지) + 두 곳에 굵은 테두리 + 이름표, 칠은 그대로
      await tap(P.b); await p.waitForTimeout(200); s = await state();
      const wantMsg = await p.evaluate(([x, y]) => `${josa(x, "과", "와")} ${josa(y, "이", "가")} 같은 색이에요. 이웃은 다른 색으로 칠해요.`, [P.bn, P.an]);
      must((await txt("#feedback")) === wantMsg && (await p.getAttribute("#feedback", "class")).includes("no"), `${a} 겹침 안내: ${await txt("#feedback")} ≠ ${wantMsg}`);
      must(s.painted === 2 && s.clash === 1 && s.hi === 2 && s.hiCase === 2 && s.syms === 2 && s.tags.includes("✕ " + P.an) && s.tags.includes("✕ " + P.bn), `${a} 겹침 표시 ${JSON.stringify(s)}`);
      must((await txt("#triesT")) === `${P.n}곳 중 2곳 칠함 · 겹침 1번` && (await p.isHidden("#nextBtn")), `${a} 겹침 수`);
      must(await p.evaluate(() => [...document.querySelectorAll("#map .colr-hi-line")].every((e) => { const c = getComputedStyle(e); return c.fill === "none" && parseFloat(c.strokeWidth) >= 3 && c.pointerEvents === "none"; })), `${a} 굵은 테두리 모양`);
      await shot(`${a}_clash`);
      // 키보드: 지도에 초점을 두고 숫자 키로 색을 고르고, 표시를 그 곳에 두고 Enter로 칠함 → 겹침이 풀림
      const pb = await pointOf(P.b);
      await p.evaluate(([x, y]) => { const q = toSvg(x, y); kb = { x: q.x, y: q.y }; svg.focus(); }, pb);
      await p.keyboard.press("3"); s = await state(); must(s.pressed.join() === "2", `${a} 숫자 키로 색 고르기 ${s.pressed}`);
      await p.keyboard.press("9"); await p.keyboard.press(lv === 3 ? "4" : "5"); s = await state(); must(s.pressed.join() === "2", `${a} 없는 번호 키는 그대로`);
      await p.keyboard.press("Enter"); await p.waitForTimeout(200); s = await state();
      must(s.clash === 0 && s.hi === 0 && s.painted === 2 && (await txt("#feedback")).startsWith("좋아요"), `${a} 키보드로 고쳐 칠하기 ${JSON.stringify(s)} ${await txt("#feedback")}`);
      // 같은 색으로 다시 누르면 지워짐
      await tap(P.b); s = await state(); must(s.painted === 1 && s.syms === 1 && (await txt("#triesT")) === `${P.n}곳 중 1곳 칠함 · 겹침 1번`, `${a} 같은 색으로 지우기 ${JSON.stringify(s)}`);
      // 확대해도 기호는 화면에서 비슷한 크기(16px쯤)
      const w0 = await p.evaluate(() => document.querySelector("#map .colr-sym").getBoundingClientRect().width);
      await p.evaluate(() => zoomCenter(0.5)); await p.waitForTimeout(200);
      const w1 = await p.evaluate(() => document.querySelector("#map .colr-sym").getBoundingClientRect().width);
      must(w0 > 0 && w0 <= 22 && w1 >= 3 && w1 <= 22, `${a} 기호 크기 ${w0.toFixed(1)} → ${w1.toFixed(1)}px`);
      await p.evaluate(() => fitHome());
      // 모르겠어요: 칠 한 가지를 보여 줌(틀린 것으로 셈)
      await p.click("#skipBtn"); await p.waitForTimeout(300); s = await state();
      must(s.painted === s.n && s.clash === 0 && s.over === 0 && s.syms === s.n && s.hi === 0 && (await txt("#feedback")).startsWith("칠하는 방법 한 가지") && (await txt("#score")) === "0" && !(await p.isHidden("#nextBtn")), `${a} 건너뛰기 ${JSON.stringify(s)}`);
      await tap(P.a); const s2 = await state(); must(s2.painted === s.n, `${a} 끝난 장은 더 칠해지지 않음`);
      await shot(`${a}_skip`);
      await p.click("#nextBtn"); await p.waitForTimeout(400);
      // 둘째 장: 한 번 겹치게 칠했다가 고쳐서 완성 → 90점, '한 번에'는 아님
      const E2 = await p.evaluate(() => { const { s, k } = cur().colr, sol = window.ENGINES.color.solve(s, k), x = s.nodes.find((n) => s.adj.get(n.key).size).key, y = [...s.adj.get(x)][0]; return { x, y, cx: sol.get(x), cy: sol.get(y), title: s.name }; });
      await paint(E2.x, E2.cx); await tap(E2.y); await p.waitForTimeout(150); s = await state(); must(s.clash === 1 && s.hi === 2, `${a} 둘째 장 겹침 ${JSON.stringify(s)}`);
      await paint(E2.y, E2.cy); await solveSheet(); s = await state();
      must(s.painted === s.n && s.clash === 0 && (await txt("#feedback")).startsWith("다 칠했어요! 겹친 곳을 고쳐서") && (await txt("#score")) === "90", `${a} 고쳐서 완성: ${await txt("#feedback")} ${await txt("#score")}`);
      const more = (await txt("#nextBtn")) === "다음 문제";
      await p.click("#nextBtn"); await p.waitForTimeout(400);
      if (more) { await paint(await p.evaluate(() => cur().colr.s.nodes[0].key), 0); await p.click("#quitBtn"); await p.waitForTimeout(500); } // 셋째 장은 하나 칠하다가 그만하기
      must(!(await p.isHidden("#result")) && (await txt("#rTitle")) === (more ? "그만한 곳까지 결과" : "결과") && (await txt("#rScore")) === "90" && (await txt("#rFirst")) === "0 / 2" && (await txt("#rOk")) === "1 / 2", `${a} 그만하기 결과 ${await txt("#rTitle")} ${await txt("#rScore")} ${await txt("#rFirst")} ${await txt("#rOk")}`);
      must((await txt("#rNote")) === `${P.title} 겹침 1번(풀이 봄) · ${E2.title} 겹침 1번`, `${a} 결과 글: ${await txt("#rNote")}`);
      const rows = await p.$$eval("#review button", (x) => x.map((e) => e.innerText.replace(/\s+/g, " ").trim()));
      must(rows.length === 2 && rows[0].startsWith(P.title) && rows[0].includes("풀이 봄 · 겹침 1번") && rows[1].startsWith(E2.title) && rows[1].includes("겹침 1번"), `${a} 복습 줄 ${rows.join(" | ")}`);
      let t = await traces(); must(t.sym === 0 && t.style === 0 && t.pal === 0 && t.key, `${a} 그만한 뒤 흔적 ${JSON.stringify(t)}`);
      // 복습 줄을 누르면 그 장의 칠을 다시 보여 줌
      for (const i of [0, 1]) {
        await p.click(`#review button[data-i="${i}"]`); await p.waitForTimeout(300);
        const r = await p.evaluate((i) => { const q = [...document.querySelectorAll("#review button")].map((b) => b.getAttribute("aria-current")); return { syms: document.querySelectorAll("#map .colr-sym").length, style: M.units.filter((u) => u.el.hasAttribute("style")).length, cur: q[i] }; }, i);
        must(r.syms >= 5 && r.style >= r.syms && r.cur === "true", `${a} 복습 ${i} ${JSON.stringify(r)}`);
        if (i === 0) await shot(`${a}_review`);
      }
      // 틀린 곳만 다시 하기: 그 두 장만, 팔레트가 다시 나옴. 기록에는 안 넣음
      await p.click("#retryWrongBtn"); await p.waitForTimeout(450); s = await state();
      must((await p.evaluate(() => Q.length + "," + G.retry)) === "2,true" && s.btns === 4 && s.painted === 0 && s.syms === 0, `${a} 틀린 곳만 ${JSON.stringify(s)}`);
      await p.click("#quitBtn"); await p.waitForTimeout(400);
      // 다시 하기: 새 판
      await p.click("#againBtn"); await p.waitForTimeout(450); s = await state();
      must((await p.evaluate(() => Q.length >= 1 && !G.retry && qi === 0)) && s.btns === 4 && s.painted === 0, `${a} 다시 하기 ${JSON.stringify(s)}`);
      await paint(await p.evaluate(() => cur().colr.s.nodes[0].key), 2);
      // 흐린 곳(범위 밖)을 누르면 칠해지지 않고 안내만(범위 밖이 화면에 보일 때)
      const offPt = await p.evaluate(() => { const m = svg.getScreenCTM(); for (const u of M.units) { if (!u.el.classList.contains("off") || !u.el.isPointInFill(new DOMPoint(u.x, u.y))) continue; const q = new DOMPoint(u.x, u.y).matrixTransform(m); if (q.x > 4 && q.y > 4 && q.x < innerWidth - 4 && q.y < innerHeight - 4 && document.elementFromPoint(q.x, q.y) === svg) return [q.x, q.y]; } return null; });
      if (offPt) { await p.mouse.click(offPt[0], offPt[1]); await p.waitForTimeout(120); s = await state(); must(s.painted === 1 && (await txt("#feedback")).startsWith("흐린 곳은"), `${a} 범위 밖 누름 ${JSON.stringify(s)} ${await txt("#feedback")}`); }
      // 칠하다가 그만하고 다른 게임으로: 칠·기호·팔레트·키 처리가 남지 않음
      await p.click("#quitBtn"); await p.waitForTimeout(400);
      await p.click("#homeBtn"); await p.waitForTimeout(500);
      t = await traces(); must(t.sym === 0 && t.style === 0 && t.off === 0 && t.pal === 0 && t.key, `${a} 게임 목록으로 간 뒤 흔적 ${JSON.stringify(t)}`);
      await p.evaluate((a) => openGame("find", { atlas: a, lv: 1 }), a); await p.waitForSelector("#goBtn", { state: "visible" }); await p.waitForTimeout(500);
      must((await p.evaluate(() => G.lv)) === 1 && (await p.$$eval("#colrStages", (x) => x.length)) === 0 && !(await p.isHidden("#lvOpts")), `${a} 다른 게임의 설정 화면`);
      await p.click("#goBtn"); await p.waitForTimeout(450);
      t = await traces(); must(t.sym === 0 && t.style === 0 && t.pal === 0 && t.key && t.optsClick && (await p.isHidden("#ansBox")) && (await p.evaluate(() => document.querySelector("#legend").textContent.includes("굵은 테두리"))) === false, `${a} 다른 게임 시작 뒤 흔적 ${JSON.stringify(t)}`);
      await p.keyboard.press("2"); // 색 고르는 숫자 키가 남아 있지 않음(오류 없이 아무 일도 없어야 함)
      await p.click("#quitBtn"); await p.waitForTimeout(300);
      say(vw, a, "겹침·키보드·건너뛰기·그만하기·복습·다시 하기·다른 게임: 봄");
    }

    // ── 단계 설정: 주소(글자)·코스(숫자) 둘 다, 모르는 값은 1단계, 다른 게임의 단계(G.lv)는 건드리지 않음 ──
    await open("#find?atlas=korea&lv=2");
    await p.evaluate(() => openGame("color", { atlas: "world", lv: 3 })); await p.waitForFunction(() => M && M.id === "world" && !document.querySelector("#setup").hidden); await p.waitForTimeout(300);
    must((await p.evaluate(() => [G.lv, window.ENGINES.color.lv(), M.id, bestKey()].join())) === "2,3,world,color.world.3", `코스 꼴(숫자) 단계: ${await p.evaluate(() => [G.lv, window.ENGINES.color.lv(), M.id, bestKey()].join())}`);
    await open("#color?atlas=korea&lv=9");
    must((await p.evaluate(() => window.ENGINES.color.lv())) === 1 && (await p.$$eval('#colrStages .stage[aria-pressed="true"]', (x) => x.map((e) => e.dataset.lv).join())) === "1", "모르는 단계 값은 1단계");
    // 설정 화면에서 단계·지도를 바꾸면 칠할 지도 목록이 바뀜
    await p.click('#colrStages .stage[data-lv="3"]'); await p.waitForTimeout(150);
    const h3 = await txt(".colr-hint"); must((await p.evaluate(() => window.ENGINES.color.lv())) === 3 && h3.startsWith("칠할 지도:"), `단계 고르기 ${h3}`);
    await p.click('#atlasSeg button[data-a="world"]'); await p.waitForFunction(() => M && M.id === "world"); await p.waitForTimeout(300);
    const hw = await txt(".colr-hint"); must((await p.evaluate(() => M.id)) === "world" && hw !== h3 && hw.startsWith("칠할 지도:"), `지도 바꾸기 ${hw}`);
    await shot("setup");

    // ── 6) 밝은·어두운·선명한 화면: 네 색이 서로 다르고, 기호(먹색)와 명도 대비 3:1 이상 ──
    await go("#color?atlas=korea&lv=1");
    await solveSheet(null);
    for (const [name, scheme, contrast] of [["light", "light", "normal"], ["dark", "dark", "normal"], ["high", "light", "high"], ["darkhigh", "dark", "high"]]) {
      await p.emulateMedia({ colorScheme: scheme }); await p.evaluate((c) => { document.documentElement.dataset.contrast = c; }, contrast); await p.waitForTimeout(250);
      const C = await p.evaluate(() => {
        const lum = (rgb) => { const v = rgb.match(/[\d.]+/g).slice(0, 3).map((x) => { x /= 255; return x <= 0.04045 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); }); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
        const cr = (x, y) => (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
        const btn = [...document.querySelectorAll("#ansOpts .colr-btn")].map((b) => getComputedStyle(b).backgroundColor);
        const ink = getComputedStyle(document.querySelector("#ansOpts .colr-btn path")).fill, sym = getComputedStyle(document.querySelector("#map .colr-sym")).fill;
        const land = getComputedStyle(document.documentElement).getPropertyValue("--land").trim();
        const fills = [...new Set(M.units.map((u) => getComputedStyle(u.el).fill))];
        return { btn, ink, sym, fills: fills.length, minInk: Math.min(...btn.map((c) => cr(lum(c), lum(ink)))), land };
      });
      must(new Set(C.btn).size === 4 && C.ink === C.sym && C.minInk >= 3 && C.fills >= 4, `${name} 화면 색 ${JSON.stringify(C)}`);
      await shot(`theme_${name}`);
      say(vw, name, "색", C.btn.join(" "), "기호 대비", C.minInk.toFixed(1));
    }
    // 앱의 화면 모드 설정(data-theme)이 시스템 설정보다 먼저: 시스템은 밝은데 앱을 어둡게, 시스템은 어두운데 앱을 밝게
    {
      const btns = () => p.evaluate(() => [...document.querySelectorAll("#ansOpts .colr-btn")].map((b) => getComputedStyle(b).backgroundColor).join(" "));
      await p.evaluate(() => { document.documentElement.dataset.contrast = "normal"; delete document.documentElement.dataset.theme; });
      await p.emulateMedia({ colorScheme: "light" }); await p.waitForTimeout(200); const L = await btns();
      await p.emulateMedia({ colorScheme: "dark" }); await p.waitForTimeout(200); const D = await btns();
      await p.evaluate(() => { document.documentElement.dataset.theme = "light"; }); await p.waitForTimeout(200); const L2 = await btns();
      await p.emulateMedia({ colorScheme: "light" }); await p.evaluate(() => { document.documentElement.dataset.theme = "dark"; }); await p.waitForTimeout(200); const D2 = await btns();
      must(L !== D && L2 === L && D2 === D, `앱의 화면 모드 설정대로 색이 바뀌어야 함: 밝게 ${L2 === L}, 어둡게 ${D2 === D}`);
      await shot("theme_app_dark");
      await p.evaluate(() => { delete document.documentElement.dataset.theme; });
    }
    await p.emulateMedia({ colorScheme: "light" });
    await p.close();
  }
  // 11) 휴대폰에서 누를 자리가 가려지지 않는지 ── 고치기 전에는 확대 단추·글자 단추 밑에 깔린 곳을 지도를 밀기 전에는 칠할 수 없었음
  //     (360×640: 여수시·광양시·울릉군·일본·러시아·모리셔스, 390×844: 삼척시·트리니다드 토바고·모리셔스. 본체의 clearFit이 범위를 옮기거나 조금 줄여 비켜 줌)
  for (const [vw, vh] of [[360, 640], [390, 844]]) {
    const p = await b.newPage({ viewport: { width: vw, height: vh }, hasTouch: true }); await require("./_page")(p);
    const W = `${vw}x${vh}`; p.on("pageerror", (e) => errs.push(`${W} ${e.message}`)); p.on("console", (m) => m.type() === "error" && errs.push(`${W} console ` + m.text()));
    const must = (c, m) => { if (!c) errs.push(`${W} ${m}`); return c; };
    // 기호 자리의 화면 점에서 맨 위에 있는 것이 그 곳의 땅이 아니면 가려진 것(기호·이름표·굵은 테두리는 누름을 가로막지 않음)
    const covered = () => p.evaluate(() => { const s = cur().colr.s, out = [];
      for (const nd of s.nodes) { const a = ENGINES.color.spot(s, nd), pt = new DOMPoint(a.x, a.y).matrixTransform(svg.getScreenCTM()), e = document.elementFromPoint(pt.x, pt.y); if (!e || !nd.codes.some((c) => unitBy[c].el === e)) out.push(nd.name); }
      return out; });
    const view = () => p.evaluate(() => ({ x: vb.x + vb.w / 2, y: vb.y + vb.h / 2, w: vb.w }));
    const same = (a, c) => Math.abs(a.x - c.x) < a.w * 0.002 && Math.abs(a.y - c.y) < a.w * 0.002 && Math.abs(a.w - c.w) < a.w * 0.002;
    const sheet = async (atlas, lv, name) => { // 그 단계의 범위를 차례로 모두(name을 주면 그 범위만) 내는 판. 기록에는 안 남음
      await p.goto("about:blank"); await p.goto(U + `#color?atlas=${atlas}&lv=${lv}`); await p.waitForSelector("#goBtn", { state: "visible" }); await p.waitForTimeout(600); await p.click("#goBtn"); await p.waitForTimeout(400);
      return p.evaluate((name) => { start(ENGINES.color.pool().filter((q) => !name || q.title === name)); return Q.length; }, name || "");
    };
    let sheets = 0;
    for (const atlas of ["korea", "world"]) for (const lv of [1, 2, 3]) {
      const n = await sheet(atlas, lv);
      for (let i = 0; i < n; i++) {
        await p.evaluate((i) => { qi = i; ask(); }, i); await p.waitForTimeout(200);
        const bad = await covered(); sheets++;
        if (bad.length) errs.push(`${W} ${atlas} ${lv}단계 ${await p.evaluate(() => cur().title)}: 처음 화면에서 단추에 가려진 곳 ${bad.join("·")}`);
      }
    }
    say(`${W} 휴대폰: 범위 ${sheets}장 모두 누를 자리가 가려지지 않음` + (errs.some((e) => e.startsWith(W)) ? " — 아님(아래 오류)" : ""));
    // 경상북도(울릉군이 오른쪽 위 글자·소리 단추 쪽에 놓임): 한 곳만 남기고 칠하면 남은 곳에 이름표가 붙는데, 그 이름표가 단추에 가려지지 않는지
    must((await sheet("korea", 2, "경상북도")) === 1, "경상북도 한 장만 내기"); await p.waitForTimeout(300);
    await p.evaluate(() => { const { s, k } = cur().colr, sol = ENGINES.color.solve(s, k); s.nodes.filter((n) => n.name !== "울릉군").forEach((n) => { document.querySelector(`#ansOpts .colr-btn[data-i="${sol.get(n.key)}"]`).click(); ENGINES.color.click(unitBy[n.codes[0]]); }); });
    await p.waitForTimeout(400);
    const tg = await p.evaluate(() => { const hit = (a, c) => a.left < c.right && a.right > c.left && a.top < c.bottom && a.bottom > c.top, cov = [...document.querySelectorAll(".zoom, #viewBtn, #soundBtn")].map((e) => e.getBoundingClientRect()), m = svg.getBoundingClientRect(), pt = document.querySelector("#panel").getBoundingClientRect().top;
      return [...document.querySelectorAll("#map .tag text")].map((t) => { const r = t.getBoundingClientRect(); return { t: t.textContent, hid: cov.some((c) => hit(r, c)), cut: r.left < m.left || r.right > m.right || r.top < m.top || r.bottom > Math.min(m.bottom, pt) }; }); });
    must(tg.length === 1 && tg[0].t === "울릉군" && !tg[0].hid && !tg[0].cut, "마지막 남은 울릉군의 이름표가 단추에 가려지거나 잘림: " + JSON.stringify(tg));
    if (OUT) await p.screenshot({ path: `${OUT}/color_phone_gb_${vw}.png` });
    // 지도를 확대해 둔 동안에는 진행판 높이가 바뀌어도(안내 글이 길어짐) 보기가 '전체 보기'로 튀지 않음. 「전체 보기」를 누르면 가려지지 않는 보기로 돌아오고, 그 뒤로는 판 높이가 바뀌어도 가려지지 않게 다시 맞춤
    const v0 = await view(); await p.click("#zIn"); await p.waitForTimeout(200); const v1 = await view();
    must(v1.w < v0.w * 0.8, "크게 보기 단추로 확대");
    await p.evaluate(() => { $("#feedback").textContent = "안내 글이 길어져 진행판이 높아지는 때를 흉내 내는 글이에요. ".repeat(4); }); await p.waitForTimeout(300); const v2 = await view();
    must(Math.abs(v2.x - v1.x) < v1.w * 0.01 && Math.abs(v2.y - v1.y) < v1.w * 0.01 && v2.w < v0.w * 0.9, `확대해 둔 보기가 판 높이가 바뀔 때 제자리로 튐: ${JSON.stringify([v1, v2])}`);
    await p.click("#zFit"); await p.waitForTimeout(300); const c1 = await covered();
    must(!c1.length, "「전체 보기」를 누른 뒤 가려진 곳: " + c1.join("·"));
    await p.evaluate(() => { $("#feedback").textContent = ""; }); await p.waitForTimeout(300); const c2 = await covered(), v3 = await view();
    must(!c2.length && same(v3, v0), `전체 보기로 보는 중에 판 높이가 바뀌면 다시 맞춰야 함: 가려진 곳 ${c2.join("·") || "없음"}, 처음 보기와 같음 ${same(v3, v0)}`);
    // 결과에서 다시 보기·다른 게임: 누를 자리가 딸린 범위가 남지 않음(다른 게임의 전체 보기는 지도 전체)
    await p.click("#quitBtn"); await p.waitForTimeout(500);
    must(await p.evaluate(() => !home.pts && home.width === M.w), "판이 끝난 뒤 전체 보기 범위가 지도 전체로 돌아와야 함");
    await p.close();
  }
  console.log(errs.length ? "오류:\n" + errs.join("\n") : "오류: 없음"); await b.close();
  if (errs.length) process.exitCode = 1;
})();
