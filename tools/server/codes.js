#!/usr/bin/env node
// 서버의 지도 코드 표(mmk.codes)에 넣을 SQL 만들기: data/korea.js·data/world.js 의 시도·시군구·대륙·나라 코드.
// 서버는 '함께 찾은 곳'에 이 표에 있는 코드만 모아요(없는 코드를 지어 보내도 세지 않게).
// 쓰기: node tools/server/codes.js > server/sql/05_codes.sql     (지도 자료를 바꾸면 다시 만들어 서버에도 돌려요)
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm");
const box = { window: {} };
for (const f of ["korea", "world"]) vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../../data", f + ".js"), "utf8"), box);
const q = (s) => "'" + String(s).replace(/'/g, "''") + "'", rows = [];
for (const atlas of ["korea", "world"]) {
  const A = box.window.ATLAS[atlas];
  A.groups.forEach((g) => rows.push([atlas, "g", g.c]));
  A.units.forEach((u) => rows.push([atlas, "u", u.c]));
}
const bad = rows.filter((r) => !/^[A-Za-z0-9_-]{1,12}$/.test(r[2]));
if (bad.length) { console.error("계약서의 코드 꼴([A-Za-z0-9_-]{1,12})에 맞지 않는 코드:", bad.slice(0, 5)); process.exit(1); }
const A = box.window.ATLAS;
console.log(`-- 자동으로 만든 파일(tools/server/codes.js). 직접 고치지 마세요.
-- 우리나라 ${A.korea.ver}: 시도 ${A.korea.groups.length} · 시군구 ${A.korea.units.length} / 세계 ${A.world.ver}: 대륙 ${A.world.groups.length} · 나라 ${A.world.units.length}
-- 한 거래로 묶어요(중간에 실패하면 코드표가 빈 채로 남지 않게)
begin;
delete from mmk.codes;
insert into mmk.codes (atlas, t, c) values`);
console.log(rows.map((r) => "(" + r.map(q).join(",") + ")").join(",\n") + ";");
console.log("commit;");
