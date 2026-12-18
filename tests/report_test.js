// 제보하기(js/report.js) 자동 점검
//   1) 단추가 다른 단추를 가리지 않는지: 첫 화면·설정·문제·결과 × 여러 화면 크기(휴대폰 첫 화면은 단추를 숨김)
//   2) 문제 푸는 중: 창에 '함께 보내는 것'이 보이고 정답(q.label)은 보이지 않는지, 고르지 않고 보내면 알려 주는지, 보내면 mock.reports 에 상황과 함께 쌓이는지
//   3) 결과 화면: 이번 판 문제를 골라 보내면 그 문제의 key·정답이 실리는지
//   4) 다듬기: 전화번호·전자우편은 (가림), 꼴이 틀린 상황 값은 버림, 틀린 kind 는 invalid
// 사용: (저장소 폴더에서) 서버를 켠 뒤 MMK_PORT=포트 node tests/report_test.js   (실패가 있으면 exit 1)
const { chromium } = require("playwright");
const PORT = process.env.MMK_PORT || 8140;
const U = `http://localhost:${PORT}/index.html`;
(async () => {
  const errs = []; let checks = 0;
  const must = (c, m) => { checks++; if (!c) errs.push("✗ " + m); return c; };
  const b = await chromium.launch();
  const mk = async (vw, vh) => {
    const ctx = await b.newContext({ viewport: { width: vw, height: vh } });
    const p = await ctx.newPage(); await require("./_page")(p);
    p.on("pageerror", (e) => errs.push(`${vw}×${vh} 쪽 오류: ${e.message}`)); p.on("console", (m) => m.type() === "error" && errs.push(`${vw}×${vh} console: ${m.text()}`));
    return { p, ctx };
  };
  const open = async (p, h, sel) => { await p.goto("about:blank"); await p.goto(U + h); await p.waitForSelector(sel, { state: "visible" }); await p.waitForTimeout(600); };
  // 단추 둘이 겹치는지(보이는 것끼리만)
  const overlaps = (p) => p.evaluate(() => {
    const vis = (e) => { if (!e) return null; const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width && r.height && s.display !== "none" && s.visibility !== "hidden" ? r : null; };
    const R = vis(document.querySelector("#reportBtn")); if (!R) return { hidden: true, hits: [] };
    const hits = [...document.querySelectorAll("button, a, input, select")].filter((e) => !e.closest("#util") && !e.closest("dialog") && !e.closest("[hidden]")).filter((e) => {
      const r = vis(e); return r && r.left < R.right - 1 && r.right > R.left + 1 && r.top < R.bottom - 1 && r.bottom > R.top + 1;
    }).map((e) => e.id || e.className || e.tagName);
    return { hidden: false, hits };
  });
  // 1) 겹침
  for (const [w, h] of [[360, 640], [390, 844], [768, 1024], [820, 1180], [1024, 768], [1280, 800], [1920, 1080]]) {
    const { p, ctx } = await mk(w, h);
    await open(p, "", "#home"); let o = await overlaps(p);
    if (w <= 860) must(o.hidden, `${w}×${h} 휴대폰·세운 태블릿 첫 화면에서는 제보 단추를 숨겨야 함`); else must(!o.hidden && !o.hits.length, `${w}×${h} 첫 화면: 제보 단추가 보이고 다른 것을 가리지 않아야 함 → ${JSON.stringify(o)}`);
    await open(p, "#quiz", "#goBtn"); o = await overlaps(p); must(!o.hidden && !o.hits.length, `${w}×${h} 설정 화면: 겹침 없어야 함 → ${JSON.stringify(o)}`);
    await p.click("#goBtn"); await p.waitForTimeout(700); o = await overlaps(p); must(!o.hidden && !o.hits.length, `${w}×${h} 문제 화면: 겹침 없어야 함 → ${JSON.stringify(o)}`);
    await ctx.close();
  }
  // 2) 문제 푸는 중 보내기
  {
    const { p, ctx } = await mk(390, 844);
    await open(p, "#quiz", "#goBtn"); await p.evaluate(() => localStorage.removeItem("mmk.mock.reports"));
    await p.click("#goBtn"); await p.waitForTimeout(700);
    const q = await p.evaluate(() => ({ key: Q[qi].key, title: Q[qi].title, label: Q[qi].label }));
    await p.click("#reportBtn"); await p.waitForSelector("#reportBox[open]");
    const box = await p.textContent("#reportBody");
    must(box.includes(q.title.slice(0, 12)), "창에 지금 문제 글이 보여야 함");
    must(!box.includes(q.label), `창에 정답(${q.label})이 보이면 안 됨`);
    await p.click("#reportSend"); must((await p.textContent("#reportMsg")).includes("골라"), "고르지 않고 보내면 고르라고 알려야 함");
    await p.click("#reportBox [data-k=fact]"); await p.fill("#reportText", "제 번호는 010-1234-5678 이에요");
    await p.click("#reportSend"); await p.waitForSelector("#reportBody .rp-done");
    const L = await p.evaluate(() => JSON.parse(localStorage.getItem("mmk.mock.reports") || "[]"));
    const r = L[L.length - 1] || {};
    must(L.length === 1 && r.kind === "fact" && r.ctx.key === q.key && r.ctx.label === q.label && r.ctx.scr === "play" && r.ctx.game === "quiz" && r.ctx.qn === "1/10", `쌓인 제보에 상황이 실려야 함 → ${JSON.stringify(r)}`);
    must(r.msg === "제 번호는 (가림) 이에요", `전화번호는 가려야 함 → ${r.msg}`);
    must(!JSON.stringify(r).match(/uid|token|"num"/), "누가 보냈는지(계정)는 싣지 않아야 함");
    await p.click("#reportBody [data-close]"); must(!(await p.evaluate(() => document.querySelector("#reportBox").open)), "닫기 단추로 닫혀야 함");
    must(await p.evaluate(() => G.on && document.body.dataset.screen === "play"), "창을 닫으면 하던 문제가 그대로여야 함");
    // 3) 결과 화면에서 문제 골라 보내기
    for (let i = 0; i < 10 && !(await p.isVisible("#result")); i++) { await p.click("#skipBtn"); await p.waitForTimeout(300); if (await p.isVisible("#nextBtn")) await p.click("#nextBtn"); await p.waitForTimeout(200); }
    must(await p.isVisible("#result"), "모르겠어요로 판을 끝내 결과 화면에 와야 함");
    const k3 = await p.evaluate(() => ({ key: log[2].q.key, label: log[2].q.label }));
    await p.click("#reportBtn"); await p.waitForSelector("#reportPick");
    await p.selectOption("#reportPick", "2"); await p.click("#reportBox [data-k=answer]"); await p.click("#reportSend"); await p.waitForSelector("#reportBody .rp-done");
    const r2 = await p.evaluate(() => JSON.parse(localStorage.getItem("mmk.mock.reports")).pop());
    must(r2.kind === "answer" && r2.ctx.scr === "result" && r2.ctx.key === k3.key && r2.ctx.label === k3.label && r2.ctx.qn === "3/10", `결과 화면에서 고른 문제가 실려야 함 → ${JSON.stringify(r2)}`);
    // 4) 다듬기 규칙(서버 mmk.report 와 같게)
    const t = await p.evaluate(async () => {
      const B = ACCOUNT.backend, out = {};
      await B.report({ kind: "etc", msg: "메일 kid@example.com\n<b>", ctx: { "Bad-Key": 1, ok: "x".repeat(400), obj: { a: 1 }, n: NaN } });
      out.last = JSON.parse(localStorage.getItem("mmk.mock.reports")).pop();
      try { await B.report({ kind: "zzz" }); out.bad = "ok"; } catch (e) { out.bad = e.code; }
      try { await B.report({ kind: "bug", msg: "가".repeat(2001) }); out.long = "ok"; } catch (e) { out.long = e.code; }
      return out;
    });
    must(t.last.msg === "메일 (가림) b" && JSON.stringify(t.last.ctx) === JSON.stringify({ ok: "x".repeat(300) }), `다듬기가 서버와 같아야 함 → ${JSON.stringify(t.last)}`);
    must(t.bad === "invalid" && t.long === "invalid", `꼴이 틀리면 invalid → ${t.bad}, ${t.long}`);
    await ctx.close();
  }
  await b.close();
  console.log(`살핀 것 ${checks}가지`);
  if (errs.length) { console.log(`어긋남 ${errs.length}건:\n` + errs.join("\n")); process.exit(1); } else console.log("어긋남: 없음");
})().catch((e) => { console.error("오류:", e); process.exit(1); });
