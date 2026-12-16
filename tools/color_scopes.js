#!/usr/bin/env node
// 이웃은 다른 색(js/color.js)의 범위 표 만들기와 이웃 자료 검사
//
//   node tools/color_scopes.js          범위마다 [칠할 곳 수, 필요한 최소 색 수]를 정확한 탐색으로 계산해 표(NEED)를 찍고,
//                                       이웃 자료(지도집 units[].nb)를 지도 모양과 맞춰 봐요
//   node tools/color_scopes.js --check  js/color.js 안의 표가 지금 지도 자료로 계산한 값과 같은지 검사(다르면 실패로 끝남)
//
// 범위: 우리나라는 전국 시도(kr) + 시도 하나 안의 시군구, 세계는 대륙 하나 안의 나라(문제로 내는 나라만)
// 지도 자료(data/korea.js·data/world.js)를 다시 만들면 이 도구를 돌려 js/color.js 의 표를 바꿔 넣으세요.
const fs = require("fs"), path = require("path"), vm = require("vm");
const ROOT = path.join(__dirname, "..");
const win = {}; win.window = win;
const ctx = vm.createContext({ window: win });
for (const f of ["data/korea.js", "data/world.js"]) vm.runInContext(fs.readFileSync(path.join(ROOT, f), "utf8"), ctx, { filename: f });
const isQuiz = (x) => x.quiz !== false;

// ── 범위(엔진 js/color.js 의 scopes()와 같은 규칙) ──
function scopesOf(A, cut) { // cut: 이웃에서 뺄 쌍("코드 코드", 작은 쪽 먼저)
  const by = Object.fromEntries(A.units.map((u) => [u.c, u])), out = [], nbOf = (u) => u.nb.filter((c) => !cut.has(u.c < c ? u.c + " " + c : c + " " + u.c));
  const add = (key, name, nodes, adj) => out.push({ key, name, nodes, adj });
  if (A.id === "korea") { // 전국 시도: 시도끼리의 이웃 = 서로 다른 시도에 속한 시군구가 맞닿음
    const gs = A.groups.filter(isQuiz), adj = new Map(gs.map((g) => [g.c, new Set()]));
    A.units.forEach((u) => nbOf(u).forEach((c) => { const v = by[c]; if (v && v.g !== u.g && adj.has(u.g) && adj.has(v.g)) { adj.get(u.g).add(v.g); adj.get(v.g).add(u.g); } }));
    add("kr", "전국 시도", gs.map((g) => g.c), adj);
  }
  A.groups.filter(isQuiz).forEach((g) => {
    const us = A.units.filter((u) => u.g === g.c && isQuiz(u)), set = new Set(us.map((u) => u.c));
    add(g.c, g.n, us.map((u) => u.c), new Map(us.map((u) => [u.c, new Set(nbOf(u).filter((c) => set.has(c)))])));
  });
  return out;
}

// ── 필요한 최소 색 수(채색수): k = 1, 2, 3 … 차례로 'k색으로 칠할 수 있나'를 되짚기(백트래킹)로 끝까지 따져 봄 ──
// 고르는 차례는 DSATUR(이웃이 이미 쓴 색 가짓수가 많은 곳 먼저), 색 이름만 바꾼 같은 칠은 건너뜀(used + 1)
function colorable(nodes, adj, k) {
  const n = nodes.length, idx = new Map(nodes.map((c, i) => [c, i])), A = nodes.map((c) => [...adj.get(c)].map((x) => idx.get(x)));
  const col = new Array(n).fill(-1); let steps = 0;
  const pick = () => { let b = -1, bs = -1, bd = -1; for (let i = 0; i < n; i++) { if (col[i] >= 0) continue; const s = new Set(A[i].map((j) => col[j]).filter((c) => c >= 0)).size; if (s > bs || (s === bs && A[i].length > bd)) { b = i; bs = s; bd = A[i].length; } } return b; };
  const go = (done, used) => {
    if (done === n) return true; if (++steps > 2e7) throw new Error("탐색이 너무 길어요");
    const i = pick(), bad = new Set(A[i].map((j) => col[j]));
    for (let c = 0; c < Math.min(k, used + 1); c++) { if (bad.has(c)) continue; col[i] = c; if (go(done + 1, Math.max(used, c + 1))) return true; col[i] = -1; }
    return false;
  };
  return { ok: go(0, 0), steps };
}
function chromatic(nodes, adj) { let steps = 0; for (let k = 1; k <= nodes.length; k++) { const r = colorable(nodes, adj, k); steps += r.steps; if (r.ok) return { chi: k, steps }; } return { chi: nodes.length, steps }; }

// ── 이웃 자료 검사: 이웃(nb)이면 지도 모양에서도 경계 '선'을 나눠 가져야 함(꼭짓점 한 점만 닿은 것은 이웃이 아님) ──
function ringsOf(d) { return d.split("M").slice(1).map((s) => { const a = s.match(/-?\d*\.?\d+(?:e-?\d+)?/g).map(Number), r = []; for (let i = 0; i + 1 < a.length; i += 2) r.push(a[i] + "," + a[i + 1]); return r; }); }
function checkNb(A) {
  const edges = new Map(), verts = new Map(); // 선분·꼭짓점 → 그것을 가진 단위들
  const put = (m, k, c) => { let s = m.get(k); if (!s) m.set(k, (s = new Set())); s.add(c); };
  A.units.forEach((u) => ringsOf(u.d).forEach((r) => r.forEach((p, i) => { const q = r[(i + 1) % r.length]; put(verts, p, u.c); if (p !== q) put(edges, p < q ? p + "|" + q : q + "|" + p, u.c); })));
  const pairs = (m) => { const P = new Set(); m.forEach((s) => { if (s.size < 2) return; const a = [...s].sort(); for (let i = 0; i < a.length; i++) for (let j = i + 1; j < a.length; j++) P.add(a[i] + " " + a[j]); }); return P; };
  const E = pairs(edges), V = pairs(verts), by = Object.fromEntries(A.units.map((u) => [u.c, u])), nm = (k) => k.split(" ").map((c) => by[c].n).join("-");
  const nbPairs = new Set(), unknown = [], oneWay = [];
  A.units.forEach((u) => u.nb.forEach((c) => {
    if (!by[c]) return unknown.push(`${u.n}→${c}`);
    nbPairs.add(u.c < c ? u.c + " " + c : c + " " + u.c); if (!by[c].nb.includes(u.c)) oneWay.push(`${u.n}→${by[c].n}`);
  }));
  const noEdge = [...nbPairs].filter((k) => !E.has(k)).sort();
  return {
    pairs: nbPairs.size, nm, unknown, oneWay,
    noEdge,                                                          // 이웃이라는데 나눠 가진 경계선이 없음 = 꼭짓점만 닿음 → 색칠에서는 이웃으로 치지 않음
    missing: [...E].filter((k) => !nbPairs.has(k)).map(nm),          // 경계선을 나눠 갖는데 이웃 자료에 없음
    pointOnly: [...V].filter((k) => !E.has(k) && !nbPairs.has(k)).map(nm), // 꼭짓점 하나만 닿고 이웃 자료에도 없음(이웃 아님, 그대로 둠)
  };
}

// ── 계산 ──
const NEED = {}, CUT = {}, lines = []; let bad = 0;
for (const id of ["korea", "world"]) {
  const A = win.ATLAS[id]; NEED[id] = {};
  const ck = checkNb(A); CUT[id] = ck.noEdge.map((k) => k.split(" "));
  lines.push(`[${id}] 이웃 쌍 ${ck.pairs}개 · 꼭짓점만 닿은 이웃(색칠에서 뺌) ${ck.noEdge.length} · 자료에 빠진 이웃 ${ck.missing.length} · 한쪽만 적힌 이웃 ${ck.oneWay.length}`);
  if (ck.noEdge.length) lines.push("  꼭짓점만 닿은 이웃(경계선을 나눠 갖지 않음 → 뺌): " + ck.noEdge.map(ck.nm).join(", "));
  if (ck.pointOnly.length) lines.push("  한 점에서만 만나는 쌍(이웃 자료에도 없음): " + ck.pointOnly.join(", "));
  if (ck.unknown.length) lines.push("  지도에 없는 곳을 가리키는 이웃(쓰지 않음): " + ck.unknown.join(", "));
  if (ck.missing.length) { bad++; lines.push("  ! 경계선을 나눠 갖는데 이웃 자료에 없음: " + ck.missing.join(", ")); }
  if (ck.oneWay.length) { bad++; lines.push("  ! 한쪽만 적힌 이웃: " + ck.oneWay.join(", ")); }
  scopesOf(A, new Set(ck.noEdge)).forEach((s) => {
    const e = s.nodes.reduce((a, c) => a + s.adj.get(c).size, 0) / 2, iso = s.nodes.filter((c) => !s.adj.get(c).size).length;
    const { chi, steps } = chromatic(s.nodes, s.adj);
    NEED[id][s.key] = [s.nodes.length, chi];
    lines.push(`  ${s.key.padEnd(3)} ${s.name}: ${s.nodes.length}곳, 맞닿은 쌍 ${e}, 이웃 없는 곳 ${iso}, 최소 색 ${chi}${chi > 4 ? "  ! 4색으로 안 됨" : ""} (탐색 ${steps}걸음)`);
    if (chi > 4) bad++;
  });
}
const key = (k) => (/^\d/.test(k) ? `"${k}"` : k);
const table = "  const NEED = {\n" + Object.entries(NEED).map(([id, t]) => `    ${id}: { ${Object.entries(t).sort(([a], [b]) => (a === "kr" ? -1 : b === "kr" ? 1 : 0)).map(([k, v]) => `${key(k)}: [${v.join(", ")}]`).join(", ")} },`).join("\n") + "\n  };\n"
  + "  const CUT = { " + Object.entries(CUT).map(([id, ps]) => `${id}: [${ps.map((p) => `["${p[0]}", "${p[1]}"]`).join(", ")}]`).join(", ") + " };";

if (process.argv.includes("--check")) {
  const src = fs.readFileSync(path.join(ROOT, "js/color.js"), "utf8"), m = src.match(/const NEED = (\{[\s\S]*?\n {2}\});\s*const CUT = (\{.*\});/);
  if (!m) { console.error("오류: js/color.js 에서 표(NEED·CUT)를 찾지 못했어요"); process.exit(1); }
  const same = JSON.stringify(vm.runInNewContext("(" + m[1] + ")")) === JSON.stringify(NEED) && JSON.stringify(vm.runInNewContext("(" + m[2] + ")")) === JSON.stringify(CUT);
  if (bad || !same) console.log(lines.join("\n"));
  console.log(same && !bad ? "색칠 범위 표: 지도 자료와 같아요 · 오류: 없음" : "오류: " + (same ? "이웃 자료 검사에서 걸린 것이 있어요" : "js/color.js 의 표가 지도 자료와 달라요. node tools/color_scopes.js 로 다시 만드세요"));
  process.exit(same && !bad ? 0 : 1);
}
console.log(lines.join("\n"));
console.log("\n// js/color.js 에 넣을 표 ── NEED 범위: [칠할 곳 수, 필요한 최소 색 수] · CUT 꼭짓점만 닿아 이웃에서 뺀 쌍\n" + table);
if (bad) { console.log("\n! 위에 '!'로 표시한 것을 먼저 살펴보세요"); process.exit(1); }
