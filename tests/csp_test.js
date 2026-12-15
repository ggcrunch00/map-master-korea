// 배포 보안 머리말(CSP)과 어긋나는 코드가 들어왔는지 보는 정적 점검(브라우저 없이 돎).
// 사용: node tests/csp_test.js
// 보는 것: ① index.html 에 직접 적힌 스크립트 ② on…="" 인라인 처리기 ③ eval·new Function·문자열 setTimeout
//          ④ javascript: 주소 ⑤ 우리 서버·글꼴 말고 다른 곳에서 불러오는 스크립트·스타일·그림
const fs = require("fs");
const path = require("path");
const root = path.join(__dirname, "..");
const bad = [];
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");

for (const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)) {
  if (!/\bsrc=/.test(m[1])) bad.push("index.html 에 직접 적힌 스크립트: " + m[2].trim().slice(0, 60));
  else if (m[2].trim()) bad.push("src 가 있는 script 안에 코드: " + m[2].trim().slice(0, 60));
}
for (const m of html.matchAll(/<[a-z][^>]*\son[a-z]+\s*=\s*["'][^>]*>/gi)) bad.push("index.html 인라인 처리기: " + m[0].slice(0, 80));
for (const m of html.matchAll(/\b(?:src|href)=["'](https?:)?\/\/([^"'\/]+)/g))
  if (!/^(fonts\.googleapis\.com|fonts\.gstatic\.com)$/.test(m[2])) bad.push("index.html 이 바깥에서 불러옴: " + m[2]);

const files = [];
for (const d of ["js", "data", "data/dong"]) {
  const dir = path.join(root, d);
  if (fs.existsSync(dir)) for (const f of fs.readdirSync(dir)) if (f.endsWith(".js")) files.push(path.join(d, f));
}
for (const f of files) {
  const s = fs.readFileSync(path.join(root, f), "utf8");
  if (/\beval\s*\(|new\s+Function\s*\(/.test(s)) bad.push(f + ": eval/new Function");
  if (/set(?:Timeout|Interval)\s*\(\s*["'`]/.test(s)) bad.push(f + ": 문자열로 넘긴 setTimeout/setInterval");
  if (/document\.write\s*\(/.test(s)) bad.push(f + ": document.write");
  if (/["'`]\s*javascript:/i.test(s)) bad.push(f + ": javascript: 주소");
  // innerHTML 로 넣는 글에 처리기를 적으면 CSP 가 막아요(누름은 .onclick = … 으로 거세요)
  const m = s.match(/<[a-z][^<>`"']*\son(?:click|load|error|input|change|submit|keydown|keyup|pointerdown|mouseover|focus|blur)\s*=\s*\\?["']/i);
  if (m) bad.push(f + ": 글 안의 인라인 처리기 " + m[0].slice(0, 60));
}
console.log("본 파일: index.html + 스크립트 " + files.length + "개");
console.log(bad.length ? "오류:\n- " + bad.join("\n- ") : "오류: 없음");
process.exit(bad.length ? 1 : 0);
