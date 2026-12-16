#!/usr/bin/env node
// 배포본을 내 컴퓨터에서 '올린 것처럼' 열어 보기: tools/make_deploy.py 가 만든 폴더를 _headers 의 응답 머리말까지 붙여 내보내요.
//   (python3 -m http.server 는 머리말을 붙이지 않아서, 보안 머리말에 걸리는 것이 있는지 볼 수 없어요)
// 쓰기: node tests/serve_dist.js <배포본 폴더> [포트=8145] [--no-headers]
//   --no-headers : _headers 를 읽지 않음 = GitHub Pages 처럼 머리말을 못 정하는 곳 흉내(<meta> 만 들음)
// 다른 시험에서: const serve = require("./serve_dist"); const s = await serve(dir, port, { headers: true }); … s.close();
const http = require("http"), fs = require("fs"), path = require("path");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml", ".webp": "image/webp",
  ".png": "image/png", ".jpg": "image/jpeg", ".mp3": "audio/mpeg", ".txt": "text/plain; charset=utf-8", ".md": "text/markdown; charset=utf-8", ".json": "application/json" };

// Cloudflare Pages·Netlify 의 _headers 읽기: 들여 쓰지 않은 줄 = 경로(끝의 * 는 '그 뒤 무엇이든'), 들여 쓴 줄 = 머리말. 맞는 규칙을 모두 붙임
function parse(text) {
  const rules = []; let cur = null;
  for (const line of text.split("\n")) {
    if (!line.trim() || line.trim().startsWith("#")) continue;
    if (/^\s/.test(line)) { const i = line.indexOf(":"); if (cur && i > 0) cur.h.push([line.slice(0, i).trim(), line.slice(i + 1).trim()]); }
    else rules.push((cur = { pat: line.trim(), h: [] }));
  }
  return rules;
}
const hit = (pat, url) => (pat.endsWith("*") ? url.startsWith(pat.slice(0, -1)) : url === pat);

function serve(dir, port, opt = {}) {
  dir = path.resolve(dir);
  const hf = path.join(dir, "_headers"), rules = opt.headers !== false && fs.existsSync(hf) ? parse(fs.readFileSync(hf, "utf8")) : [];
  const srv = http.createServer((req, res) => {
    let url; try { url = decodeURIComponent(new URL(req.url, "http://x").pathname); } catch { res.writeHead(400); return res.end(); }
    let file = path.join(dir, url.endsWith("/") ? url + "index.html" : url);
    if (!file.startsWith(dir + path.sep) || path.basename(file).startsWith(".") || path.basename(file) === "_headers" || !fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404, { "content-type": "text/plain; charset=utf-8" }); return res.end("없는 주소"); }
    const h = { "content-type": TYPES[path.extname(file).toLowerCase()] || "application/octet-stream" };
    for (const r of rules) if (hit(r.pat, url)) for (const [k, v] of r.h) { const key = k.toLowerCase(); h[key] = h[key] && key !== "content-type" ? h[key] + ", " + v : v; }
    res.writeHead(200, h); fs.createReadStream(file).pipe(res);
  });
  return new Promise((ok, no) => { srv.once("error", no); srv.listen(port, "127.0.0.1", () => ok({ port, rules, close: () => new Promise((r) => srv.close(r)) })); });
}
module.exports = serve;

if (require.main === module) {
  const a = process.argv.slice(2), dir = a.find((x) => !x.startsWith("--") && !/^\d+$/.test(x)), port = +(a.find((x) => /^\d+$/.test(x)) || 8145);
  if (!dir) { console.log("쓰기: node tests/serve_dist.js <배포본 폴더> [포트=8145] [--no-headers]"); process.exit(1); }
  serve(dir, port, { headers: !a.includes("--no-headers") }).then((s) => console.log(`http://localhost:${port}/ 에서 열어요 (머리말 규칙 ${s.rules.length}개${a.includes("--no-headers") ? ", 머리말 없이" : ""}). 끄려면 Ctrl+C`));
}
