#!/usr/bin/env node
// 서버의 학교 표에 넣을 CSV 만들기: data/schools.js(앱이 쓰는 학교 목록)를 풀어 한 줄에 한 학교씩 적어요.
// 쓰기: node tools/schools/seed.js > schools.csv      (머리줄: id,name,sido,sgg,lv  · lv 는 e 초 / m 중 / h 고)
//       node tools/schools/seed.js --sql 표이름 > schools_seed.sql   (INSERT 문. 표이름 예: mmk.schools)
// 서버는 학급을 만들 때 화면이 보낸 학교 이름을 믿지 않고 이 표에서 id 로 찾아 써요(server/CONTRACT.md).
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm");
const box = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../../data/schools.js"), "utf8"), box);
const S = box.window.SCHOOLS, SUF = { e: "초등학교", m: "중학교", h: "고등학교" };
const sgg = S.sgg.map((x) => { const i = x.indexOf("|"); return [S.sido[+x.slice(0, i)][0], x.slice(i + 1)]; });
const rows = S.rows.split("\n").map((ln) => {
  const [id, nm, t] = ln.split("\t"), c = t.slice(-1), lv = c.toLowerCase(), [sido, gg] = sgg[parseInt(t.slice(0, -1), 36)];
  return ["B0000" + String(parseInt(id, 36)).padStart(5, "0"), c === lv ? nm + SUF[lv] : nm, sido, gg, lv];
});
const sqlAt = process.argv.indexOf("--sql");
if (sqlAt > 0) {
  const tbl = process.argv[sqlAt + 1];
  if (!/^[a-z_][a-z0-9_]*(\.[a-z_][a-z0-9_]*)?$/.test(tbl || "")) { console.error("표 이름을 적어 주세요. 예: --sql mmk.schools"); process.exit(1); }
  const q = (s) => "'" + s.replace(/'/g, "''") + "'";
  console.log(`-- 자동으로 만든 파일(tools/schools/seed.js). 자료 기준일 ${S.asof}, ${rows.length}곳`);
  for (let i = 0; i < rows.length; i += 500)
    console.log(`insert into ${tbl} (id, name, sido, sgg, lv) values\n` + rows.slice(i, i + 500).map((r) => "(" + r.map(q).join(",") + ")").join(",\n") +
      "\non conflict (id) do update set name = excluded.name, sido = excluded.sido, sgg = excluded.sgg, lv = excluded.lv;");
} else {
  const c = (s) => (/[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s);
  console.log("id,name,sido,sgg,lv");
  rows.forEach((r) => console.log(r.map(c).join(",")));
}
