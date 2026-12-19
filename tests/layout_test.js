// 화면 배치 점검(12-19, 디자인 제안 1·2·3·4·5·13): 세로 태블릿 배치, 전자칠판 자동 1.3배, 결과의 다시 하기 보임, 사진 놀이의 큰 사진,
// 누름 영역 44px, 알림 자리·연속 띠·못 불러왔을 때 다시 시도·움직임 줄이기·판 아래 그림자
// 사용: (저장소 폴더에서) python3 -m http.server 8140 을 켠 뒤 MMK_PORT=포트 node tests/layout_test.js   (실패가 있으면 exit 1)
const { chromium } = require("playwright");
const PORT = process.env.MMK_PORT || 8140, U = `http://localhost:${PORT}/index.html`;
(async () => {
  const errs = []; let checks = 0;
  const must = (c, m) => { checks++; if (!c) errs.push("✗ " + m); return c; };
  const b = await chromium.launch();
  const open = async (vw, vh, o = {}) => {
    const ctx = await b.newContext({ viewport: { width: vw, height: vh }, reducedMotion: o.reduce ? "reduce" : "no-preference" });
    const p = await ctx.newPage(); await require("./_page")(p);
    p.on("pageerror", (e) => errs.push(`쪽 오류(${vw}×${vh}): ${e.message}`));
    p.on("console", (m) => m.type() === "error" && !o.allowErr && errs.push(`console(${vw}×${vh}): ${m.text()}`));
    p.on("dialog", (d) => d.accept());
    if (o.zoom) await p.addInitScript((z) => { try { localStorage.setItem("mmk.zoom", String(z)); } catch {} }, o.zoom);
    await p.goto(U); await p.waitForTimeout(1300);
    return p;
  };
  const game = async (p, id) => { await p.evaluate((i) => { location.hash = i; }, id); await p.waitForTimeout(800); };
  const start = async (p) => { await p.click("#goBtn"); await p.waitForTimeout(800); };
  const rect = (p, sel) => p.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, r: r.right, b: r.bottom }; }, sel);
  const korea = (p) => p.evaluate(() => { const a = document.querySelector("#atlas-main").getBoundingClientRect(); const us = [...document.querySelectorAll("#map path.u")].map((e) => e.getBoundingClientRect()); return { w: a.width, h: a.height, x: a.x, y: a.y, r: a.right, b: a.bottom, small: us.filter((q) => q.width < 24 || q.height < 24).length, n: us.length }; });
  // 한 판을 끝낸 결과 화면(다시 볼 곳이 열 줄): 점수 기록을 만들어 바로 끝내요(저절로 넘어가는 시간을 기다리지 않게)
  const toResult = async (p) => { await p.evaluate(() => { for (let i = 0; i < Q.length; i++) log.push({ q: Q[i], tries: 3, ok: false }); finish(false); }); await p.waitForTimeout(900); };

  // ── 1) 세로 태블릿: 놀이 중에는 지도 위·판 아래, 설정은 컴퓨터 배치 그대로 ──
  {
    const p = await open(820, 1180);
    await game(p, "find");
    let pr = await rect(p, "#panel"), mp = await rect(p, "#map");
    must(pr.x < mp.x && mp.w < 500, `820×1180 설정 화면은 컴퓨터 배치 그대로(판 왼쪽·지도 오른쪽) → 판 x ${pr.x}, 지도 x ${mp.x} 폭 ${mp.w}`);
    await start(p);
    pr = await rect(p, "#panel"); mp = await rect(p, "#map");
    must(mp.y < pr.y && mp.w >= 819 && pr.w >= 819, `820×1180 문제 화면: 지도가 위, 판이 아래(폭 가득) → 지도 y ${mp.y} 폭 ${mp.w}, 판 y ${pr.y} 폭 ${pr.w}`);
    const k = await korea(p);
    must(k.w >= 600 && k.h >= 560, `820×1180 문제 화면에서 우리나라가 크게(≥600×560) → ${k.w | 0}×${k.h | 0}`);
    must(k.small <= 150, `24px 보다 작은 시군구(가로·세로 어느 쪽이든)가 150곳 이하(예전 192곳) → ${k.small}/${k.n}`);
    must(k.x >= mp.x - 2 && k.r <= mp.x + mp.w + 2, "우리나라가 지도 칸 안에 들어옴");
    // 지도 누름: 첫 문제의 정답 자리를 직접 눌러 한 번에 맞힘
    const hit = await p.evaluate(() => { const q = cur(); const c = q.groups[0][0]; const u = unitBy[c]; const pt = landAt(u); const r = new DOMPoint(pt.x, pt.y).matrixTransform(svg.getScreenCTM()); return { x: r.x, y: r.y }; });
    await p.mouse.click(hit.x, hit.y); await p.waitForTimeout(500);
    must(await p.evaluate(() => log.length === 1 && log[0].ok && log[0].tries === 0), "세로 태블릿 배치에서 지도를 눌러 한 번에 맞힘(누름 좌표가 어긋나지 않음)");
    // 확대·끌기
    const vb0 = await p.evaluate(() => svg.getAttribute("viewBox"));
    await p.click("#zIn"); await p.waitForTimeout(200);
    const vb1 = await p.evaluate(() => svg.getAttribute("viewBox"));
    must(vb1 !== vb0 && +vb1.split(" ")[2] < +vb0.split(" ")[2], "확대 단추가 지도를 키움");
    await p.mouse.move(400, 300); await p.mouse.down(); await p.mouse.move(300, 250, { steps: 5 }); await p.mouse.up(); await p.waitForTimeout(150);
    must((await p.evaluate(() => svg.getAttribute("viewBox"))) !== vb1, "지도를 끌면 보이는 자리가 옮겨짐");
    await p.click("#zFit"); await p.waitForTimeout(200);
    // 화면을 눕히면(1180×820) 컴퓨터 배치로, 다시 세우면 세로 배치로 돌아오고 지도가 칸에 다시 맞춰짐
    await p.setViewportSize({ width: 1180, height: 820 }); await p.waitForTimeout(500);
    pr = await rect(p, "#panel"); mp = await rect(p, "#map");
    must(pr.x < mp.x && mp.w > 700, `눕히면 컴퓨터 배치(판 왼쪽) → 판 x ${pr.x}, 지도 x ${mp.x} 폭 ${mp.w}`);
    let k2 = await korea(p); must(k2.x >= mp.x - 2 && k2.r <= mp.x + mp.w + 2 && k2.b <= mp.h + 2, `눕힌 뒤 우리나라가 지도 칸 안에 다시 맞춰짐 → ${k2.w | 0}×${k2.h | 0}`);
    await p.setViewportSize({ width: 820, height: 1180 }); await p.waitForTimeout(500);
    pr = await rect(p, "#panel"); mp = await rect(p, "#map");
    must(mp.y < pr.y, "다시 세우면 세로 배치");
    k2 = await korea(p); must(k2.w >= 560 && k2.x >= -2 && k2.r <= 822, `다시 세운 뒤 우리나라 크기 ${k2.w | 0}×${k2.h | 0}`);
    // 결과 화면도 같은 배치
    await toResult(p);
    pr = await rect(p, "#panel"); mp = await rect(p, "#map");
    must(mp.y < pr.y && pr.w >= 819, "결과 화면도 지도 위·판 아래");
    const kr = await korea(p); must(kr.w >= 560, `결과 화면에서 우리나라 ≥560px → ${kr.w | 0}`);
    await p.close();
    // 경계: 폭 761~1100 이고 세로로 긴 화면만
    for (const [vw, vh, want] of [[761, 1100, true], [768, 1024, true], [1100, 1400, true], [1101, 1400, false], [1000, 700, false]]) {
      const q = await open(vw, vh); await game(q, "find"); await start(q);
      const a = await rect(q, "#panel"), m = await rect(q, "#map");
      must((a.y > m.y + 100) === want, `${vw}×${vh} 문제 화면의 배치: ${want ? "세로(지도 위)" : "컴퓨터(판 왼쪽)"} → 판 y ${a.y | 0}, 지도 y ${m.y | 0}`);
      await q.close();
    }
  }

  // ── 2) 전자칠판 자동 1.3배 ──
  {
    const zoomOf = (p) => p.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--ui-zoom").trim());
    const sizes = [[1920, 1080, "1.3"], [1600, 900, "1.3"], [1599, 900, "1"], [1600, 899, "1"], [1280, 800, "1"]];
    for (const [vw, vh, want] of sizes) { const p = await open(vw, vh); must((await zoomOf(p)) === want, `${vw}×${vh} 처음 열면 글자 배율 ${want} → ${await zoomOf(p)}`); await p.close(); }
    const p = await open(1920, 1080);
    await game(p, "find");
    const w13 = (await rect(p, "#panel")).w, k13 = await korea(p);
    must(w13 >= 455 && w13 <= 485, `1920×1080 자동 1.3배에서 설정 판 폭이 약 468px(화면의 24% 안팎) → ${w13 | 0}`);
    await p.click("#viewBtn");
    must(await p.isVisible("#zoomAutoNote") && /저절로/.test(await p.textContent("#zoomAutoNote")), "「가」 창에 '저절로 크게 했어요' 안내가 보임");
    must((await p.getAttribute('#sizeOpts [data-z="auto"]', "aria-checked")) === "true" && !(await p.$eval('#sizeOpts [data-z="auto"]', (e) => e.hidden)), "「저절로(큰 화면)」가 골라진 것으로 보임");
    await p.click('#sizeOpts [data-z="1"]'); await p.waitForTimeout(300);
    must((await zoomOf(p)) === "1" && !(await p.isVisible("#zoomAutoNote")), "「보통」을 누르면 1배로 되돌아가고 안내는 사라짐");
    const w1 = (await rect(p, "#panel")).w, k1 = await korea(p);
    must(w1 < w13 - 80, `보통이면 판이 다시 좁아짐 ${w1 | 0} < ${w13 | 0}`);
    must(Math.abs(k13.h - k1.h) < 40, `지도 크기는 그대로(우리나라 높이 ${k13.h | 0} / ${k1.h | 0})`);
    await p.reload(); await p.waitForTimeout(1200);
    must((await zoomOf(p)) === "1", "고른 값(보통)이 다시 열어도 남음 — 저절로 1.3배가 되지 않음");
    await p.click("#viewBtn"); await p.click('#sizeOpts [data-z="1.12"]'); await p.reload(); await p.waitForTimeout(1200);
    must((await zoomOf(p)) === "1.12", "조금 크게(1.12)를 고르면 큰 화면에서도 그 값을 따름");
    await p.click("#viewBtn"); await p.click('#sizeOpts [data-z="auto"]'); await p.waitForTimeout(300);
    must((await zoomOf(p)) === "1.3" && (await p.evaluate(() => localStorage.getItem("mmk.zoom"))) === null, "「저절로」를 누르면 고른 값을 지우고 다시 1.3배");
    await p.setViewportSize({ width: 1280, height: 800 }); await p.waitForTimeout(400);
    must((await zoomOf(p)) === "1", "창을 줄여 큰 화면을 벗어나면 저절로 1배");
    // 작은 화면에는 「저절로」 단추가 안 보임
    await p.click("#viewBtn"); must(await p.$eval('#sizeOpts [data-z="auto"]', (e) => e.hidden), "큰 화면이 아니면 「저절로」 단추는 숨김");
    // 첫 화면에서 보이는 놀이 타일 수(받아들이는 손해를 숫자로)
    const tiles = async (pp) => pp.evaluate(() => [...document.querySelectorAll("#groups .gtile")].filter((e) => { const r = e.getBoundingClientRect(); return r.top < innerHeight && r.bottom > 0; }).length);
    const pa = await open(1920, 1080), pb = await open(1920, 1080, { zoom: 1 });
    console.log(`  (참고) 1920×1080 첫 화면에서 처음부터 보이는 놀이 타일: 저절로 1.3배 ${await tiles(pa)}개 / 보통 ${await tiles(pb)}개`);
    await pa.close(); await pb.close(); await p.close();
  }

  // ── 3) 결과 화면의 「다시 하기」가 늘 판 아래에 붙어 보임(다시 볼 곳이 열 줄이어도) ──
  for (const [vw, vh] of [[390, 844], [820, 1180], [1280, 800], [1920, 1080]]) for (const z of [1, 1.4]) {
    const p = await open(vw, vh, { zoom: z }); await game(p, "find"); await start(p); await toResult(p);
    const o = await p.evaluate(() => {
      const R = (s) => { const r = document.querySelector(s).getBoundingClientRect(); return { t: r.top, b: r.bottom, l: r.left, r: r.right }; };
      const pn = R("#panel"), a = R("#againBtn"), w = R("#retryWrongBtn"), h = R("#homeBtn");
      return { pn, a, w, h, vh: innerHeight, vw: innerWidth, go: [...document.querySelectorAll("#result .go")].filter((e) => e.offsetParent).length, rows: document.querySelectorAll("#review button").length };
    });
    const inside = (x) => x.t >= o.pn.t - 1 && x.b <= o.pn.b + 1 && x.t >= 0 && x.b <= o.vh && x.l >= 0 && x.r <= o.vw;
    must(o.rows >= 10, `${vw}×${vh} 배율 ${z}: 다시 볼 곳이 ${o.rows}줄`);
    must(inside(o.a) && inside(o.w) && inside(o.h), `${vw}×${vh} 배율 ${z}: 다시 하기·틀린 곳만·게임 목록이 처음부터 화면 안(판 안)에 보임 → 다시 하기 ${o.a.t | 0}~${o.a.b | 0} (화면 ${o.vh}, 판 아래 ${o.pn.b | 0})`);
    must(o.go === 1, `${vw}×${vh} 배율 ${z}: 주홍 큰 단추는 「다시 하기」 하나 → ${o.go}`);
    await p.close();
  }

  // ── 4) 사진 놀이: 휴대폰·세로 태블릿에서 사진을 판 폭 가득 3:2 로, 지도는 접음. 크게 보기는 화면에 맞춤 ──
  for (const [vw, vh, wantW] of [[390, 844, 300], [820, 1180, 600]]) {
    const p = await open(vw, vh); await game(p, "photo"); await start(p); await p.waitForTimeout(700);
    const o = await p.evaluate(() => { const i = document.querySelector("#pPhotoImg").getBoundingClientRect(); const pn = document.querySelector("#panel").getBoundingClientRect(); const mp = document.querySelector("#map").getBoundingClientRect(); const s = document.querySelector("#skipBtn").getBoundingClientRect(); const a = document.querySelector("#pPhotoCap a"); const ar = a.getBoundingClientRect(); return { iw: i.width, ih: i.height, big: document.querySelector("#app").classList.contains("photo-big"), pt: pn.top, mh: mp.height, sb: s.bottom, vh: innerHeight, ah: ar.height, cap: document.querySelector("#pPhotoCap").textContent.length, creditVisible: ar.width > 0 }; });
    must(o.big && o.iw >= wantW && Math.abs(o.iw / o.ih - 1.5) < 0.06 && o.iw <= 641, `${vw}×${vh} 사진이 3:2 로 크게(폭 ${wantW}~640px) → ${o.iw | 0}×${o.ih | 0}`);
    must(o.mh < o.vh * 0.4, `${vw}×${vh} 문제를 푸는 동안 지도는 접힘(지도 칸 높이 ${o.mh | 0})`);
    must(o.sb <= o.vh && o.creditVisible && o.ah >= 43 && o.cap > 5, `${vw}×${vh} 모르겠어요·그만하기와 사진 출처 글이 화면 안에 보이고 출처 누름 높이 ≥44 → 단추 아래 ${o.sb | 0}/${o.vh}, 출처 ${o.ah | 0}px`);
    await p.click("#pPhotoBtn"); await p.waitForTimeout(400);
    const lb = await p.evaluate(() => { const i = document.querySelector("#photoBoxImg").getBoundingClientRect(); return { w: i.width, h: i.height, l: i.left, r: i.right, t: i.top, b: i.bottom, nat: document.querySelector("#photoBoxImg").naturalWidth, vw: innerWidth, vh: innerHeight }; });
    must(lb.l >= 0 && lb.r <= lb.vw && lb.t >= 0 && lb.b <= lb.vh && lb.w <= lb.nat + 1, `${vw}×${vh} 크게 보기가 화면 안에 들어가고 원본 폭(${lb.nat}px)보다 크게 늘이지 않음 → ${lb.w | 0}×${lb.h | 0}`);
    await p.keyboard.press("Escape"); await p.waitForTimeout(300);
    await p.click("#ansOpts .opt >> nth=0"); await p.waitForTimeout(800);
    const af = await p.evaluate(() => ({ big: document.querySelector("#app").classList.contains("photo-big"), mh: document.querySelector("#map").getBoundingClientRect().height, here: document.querySelectorAll("#map .u.here").length }));
    must(!af.big && af.mh > o.mh + 100 && af.here > 0, `${vw}×${vh} 답하면 지도를 다시 펴서 그 자리를 보여 줌(지도 칸 ${o.mh | 0} → ${af.mh | 0}px)`);
    await p.close();
  }
  { // 시대 고르기도 같은 배치, 컴퓨터 화면은 그대로
    const p = await open(390, 844); await game(p, "photo"); await p.click("#photoSeg [data-v=era]"); await start(p); await p.waitForTimeout(600);
    must(await p.evaluate(() => document.querySelector("#app").classList.contains("photo-big") && document.querySelector("#skipBtn").getBoundingClientRect().bottom <= innerHeight), "시대 고르기도 사진이 크게, 단추가 화면 안");
    await p.close();
    const q = await open(1280, 800); await game(q, "photo"); await start(q); await q.waitForTimeout(500);
    must((await rect(q, "#panel")).x < 100 && (await rect(q, "#map")).w > 800, "컴퓨터 화면은 판 왼쪽·지도 오른쪽 그대로");
    await q.close();
    const f = await open(390, 844); await game(f, "find"); await start(f);
    must(await f.evaluate(() => !document.querySelector("#app").classList.contains("photo-big")), "지도로 답하는 놀이(이름 찾기)에는 지도를 접지 않음");
    await f.close();
  }

  // ── 5) 누름 영역 44px(휴대폰 390×844): 가·소리·제보, 판 손잡이, 글자 크기 고르기, 켬/끔 스위치, 순위표 칩, 사진 출처, 명단 단추 ──
  {
    const HIT = `(sel, root) => { const out = []; for (const e of (root ? document.querySelector(root) : document).querySelectorAll(sel)) {
      if (!e.offsetParent && getComputedStyle(e).position !== "fixed") continue; e.scrollIntoView({ block: "center" });
      const r = e.getBoundingClientRect(), px = r.left + r.width / 2, py = r.top + r.height / 2, hits = (x, y) => { const t = document.elementFromPoint(x, y); return !!t && (t === e || e.contains(t)); };
      if (!hits(px, py)) { out.push([0, 0, e.id || e.className]); continue; }
      let x1 = px, x2 = px, y1 = py, y2 = py; for (let x = px; x > px - 60 && hits(x, py); x--) x1 = x; for (let x = px; x < px + 60 && hits(x, py); x++) x2 = x; for (let y = py; y > py - 60 && hits(px, y); y--) y1 = y; for (let y = py; y < py + 60 && hits(px, y); y++) y2 = y;
      out.push([Math.round(x2 - x1 + 1), Math.round(y2 - y1 + 1), e.id || e.className]); } return out; }`;
    const hit = (p, sel, root) => p.evaluate(`(${HIT})(${JSON.stringify(sel)}, ${JSON.stringify(root || null)})`);
    const need = (arr, what) => must(arr.length > 0 && arr.every(([w, h]) => w >= 43.5 && h >= 43.5), `${what} 누름 영역 ≥44px → ${JSON.stringify(arr)}`);
    const p = await open(390, 844);
    need(await hit(p, "#viewBtn, #soundBtn, .board-btn, .me-btn, .tip-more, .credits summary", null), "첫 화면 단추");
    await p.click("#viewBtn"); await p.waitForTimeout(150); need(await hit(p, ".radio:not([hidden])", "#viewPop"), "글자 크기·화면 고르기");
    await p.keyboard.press("Escape"); await p.click("#soundBtn"); await p.waitForTimeout(150); need(await hit(p, ".radio, .switch", "#soundPop"), "소리 창의 켬/끔·크기 고르기"); await p.keyboard.press("Escape");
    await p.click("#boardBtn"); await p.waitForTimeout(800); need(await hit(p, "button, summary", "#boardBox"), "순위표의 단추·칩"); await p.keyboard.press("Escape"); await p.waitForTimeout(300);
    await game(p, "find"); await start(p);
    need(await hit(p, "#viewBtn, #soundBtn, #reportBtn, #sheetHandle, #skipBtn, #quitBtn"), "문제 화면 단추(판 손잡이 포함)");
    // 오른쪽 위 세 단추의 넓힌 자리가 서로 겹치지 않음(이웃 단추 한가운데를 눌러도 그 단추)
    const ov = await p.evaluate(() => ["#reportBtn", "#viewBtn", "#soundBtn"].map((s) => { const r = document.querySelector(s).getBoundingClientRect(); const t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return t && t.closest(s) ? 1 : 0; }));
    must(ov.every((x) => x === 1), `오른쪽 위 단추 셋은 서로의 자리를 가로채지 않음 → ${ov}`);
    await p.close();
    const q = await open(390, 844); await game(q, "photo"); await start(q); await q.waitForTimeout(500);
    need(await hit(q, "#pPhotoCap a"), "사진 출처 링크"); await q.close();
    const t = await open(390, 844); await t.evaluate(() => ME.openLogin("teacher")); await t.waitForTimeout(500);
    await t.click('#schMount [data-act="none"]'); await t.fill("#cGrade", "5"); await t.fill("#cName", "5"); await t.fill("#cSize", "6"); await t.click("#clsForm .go"); await t.waitForTimeout(900);
    await t.click('.cls [data-act="roster"]'); await t.waitForTimeout(700);
    need(await hit(t, ".roster .link-btn, .roster .del-btn, #rBulk, #rAddOpen", "#acctBox"), "학생 목록의 새 비밀번호·삭제·고치기 단추"); await t.close();
  }

  // ── 13) 자잘한 손질 ──
  {
    // ① 알림은 휴대폰에서 오른쪽 위 「가」·소리 단추 줄 밑에, 숨어 있을 때는 화면 밖에
    const p = await open(390, 844);
    await p.evaluate(() => { const t = document.createElement("div"); t.id = "achToast"; t.className = "ach-toast"; t.innerHTML = "<span class='ach-ic t1'></span><span><small>도전과제 · 경험치 +30</small><b>첫걸음</b></span>"; document.body.appendChild(t); });
    const hid = await rect(p, "#achToast"); must(hid.b < 0, `숨어 있는 알림은 화면 위쪽 밖(아래 ${hid.b | 0}px)`);
    await p.evaluate(() => document.querySelector("#achToast").classList.add("show")); await p.waitForTimeout(600);
    const tr = await rect(p, "#achToast"), ur = await p.evaluate(() => [...document.querySelectorAll("#util .icon-btn")].filter((e) => e.offsetParent).map((e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, r: r.right, b: r.bottom }; }));
    must(ur.length >= 2 && ur.every((u) => tr.y >= u.b - 1 || tr.r <= u.x || tr.x >= u.r), `알림이 오른쪽 위 단추와 겹치지 않음 → 알림 ${tr.y | 0}~${tr.b | 0}, 단추 아래 ${Math.max(...ur.map((u) => u.b)) | 0}`);
    await p.close();
    // ② 3번 연속 띠가 떠도 판·지도 크기가 안 변함
    const s = await open(390, 844); await game(s, "find"); await start(s);
    const before = { pn: await rect(s, "#panel"), mp: await rect(s, "#map"), vb: await s.evaluate(() => svg.getAttribute("viewBox")) };
    await s.evaluate(() => { for (let i = 0; i < 3; i++) log.push({ q: Q[i], tries: 0, ok: true }); paintPips(); }); await s.waitForTimeout(500);
    const sk = await rect(s, "#streak");
    const after = { pn: await rect(s, "#panel"), mp: await rect(s, "#map"), vb: await s.evaluate(() => svg.getAttribute("viewBox")) };
    must(!(await s.$eval("#streak", (e) => e.hidden)) && sk.w > 50, "연속 띠가 보임");
    must(before.pn.h === after.pn.h && before.mp.h === after.mp.h && before.vb === after.vb, `연속 띠가 떠도 판 높이(${before.pn.h | 0}→${after.pn.h | 0})와 지도 보기 범위가 안 변함`);
    const ub = await rect(s, "#viewBtn"); must(sk.r < ub.x, "연속 띠가 오른쪽 위 단추와 겹치지 않음(왼쪽 위)");
    await s.close();
    // ③ 지도를 못 불러오면 「다시 시도」: 누르면 다시 불러오고 하던 일을 이어 감
    const r = await open(390, 844, { allowErr: true }); let fail = true;
    await r.route("**/data/world.js", (rt) => (fail ? rt.abort() : rt.continue()));
    await game(r, "find"); await r.click('#atlasSeg [data-a="world"]'); await r.waitForTimeout(800);
    must(await r.isVisible("#loadRetry") && /다시 시도/.test(await r.textContent("#loadingMsg")), "지도를 못 불러오면 「다시 시도」 단추와 안내가 보임");
    fail = false; await r.click("#loadRetry"); await r.waitForTimeout(1500);
    must(!(await r.isVisible("#loadRetry")) && (await r.evaluate(() => svg.getAttribute("class"))).includes("atlas-world"), "「다시 시도」를 누르면 세계 지도를 불러와 이어 감");
    fail = true; await r.evaluate(() => { delete window.ATLAS.world; M = ATLAS.korea; }); await r.click('#atlasSeg [data-a="korea"]').catch(() => {}); await r.click('#atlasSeg [data-a="world"]'); await r.waitForTimeout(700);
    await r.click("#backBtn"); await r.waitForTimeout(500);
    must(!(await r.isVisible("#loadRetry")) && !(await r.isVisible("#loading")), "못 불러온 채 뒤로 가면 「다시 시도」가 남지 않음");
    await r.close();
    // ④ 움직임 줄이기: 「+100」이 안 뜸(켜 두지 않았을 때는 뜸)
    for (const reduce of [false, true]) {
      const m = await open(390, 844, { reduce }); await game(m, "find"); await start(m);
      await m.evaluate(() => addScore(100)); await m.waitForTimeout(150);
      const n = await m.evaluate(() => document.querySelectorAll(".pop").length);
      must(n === (reduce ? 0 : 1), `움직임 줄이기 ${reduce ? "켬" : "끔"}: 「+100」 ${n}개`);
      await m.close();
    }
    // ⑤ 판이 길면 아래에 옅은 그림자, 끝까지 내리면 사라짐
    const l = await open(1366, 768); await game(l, "find");
    const sh = () => l.evaluate(() => ({ more: document.querySelector("#panel").dataset.more || "", s: getComputedStyle(document.querySelector(".start-bar")).boxShadow }));
    let a = await sh(); must(a.more === "bar" && a.s !== "none", `1366×768 설정 화면: 아래에 더 있으면 시작 줄 위에 그림자 → ${a.more} ${a.s}`);
    await l.evaluate(() => { const e = document.querySelector("#panel"); e.scrollTop = e.scrollHeight; }); await l.waitForTimeout(200);
    a = await sh(); must(a.more === "" && a.s === "none", `끝까지 내리면 그림자가 사라짐 → ${a.more} ${a.s}`);
    await l.close();
    const w = await open(1920, 1080, { zoom: 1 }); await game(w, "find"); await w.waitForTimeout(200);
    must(((await w.evaluate(() => document.querySelector("#panel").dataset.more)) || "") === "", "판이 다 보이는 큰 화면에서는 그림자 없음"); await w.close();
  }

  await b.close();
  console.log(`검사 ${checks}개`);
  errs.forEach((e) => console.log(e));
  console.log(errs.length ? `실패 ${errs.length}개` : "모두 통과");
  process.exit(errs.length ? 1 : 0);
})();
