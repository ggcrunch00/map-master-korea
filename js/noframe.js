// ───────── 틀(iframe) 안에서 열리지 않게 ─────────
// 남의 페이지가 이 앱을 틀 안에 넣고 그 위에 다른 그림을 덮어 누름을 가로채는 것(클릭재킹)을 막아요.
// 배포본에만 들어가요: tools/make_deploy.py 가 index.html 맨 앞에 이 파일을 넣어요(--allow-frame 을 주면 안 넣음).
// 응답 머리말(frame-ancestors)을 정할 수 있는 곳에서는 브라우저가 먼저 막고, 이 파일은 머리말을 못 정하는 곳(GitHub Pages)을 위한 것이에요.
if (window.top !== window.self) {
  const root = document.documentElement;
  const show = () => { // 앱 내용을 모두 치우고 안내 한 줄만 남김
    [...root.children].forEach((c) => { if (c.tagName !== "HEAD") c.remove(); });
    const a = document.createElement("a");
    a.href = location.href; a.target = "_blank"; a.rel = "noopener";
    a.textContent = "지도 마스터 코리아는 새 창에서 열어요. 여기를 눌러요.";
    a.style.cssText = "display:block;margin:40px 20px;font:700 18px/1.5 sans-serif;color:#1d2a33;text-align:center";
    root.appendChild(document.createElement("body")).appendChild(a);
    root.style.display = "";
  };
  root.style.display = "none";
  try { window.stop(); } catch {} // 나머지 파일을 더 읽지 않게
  show();
  addEventListener("DOMContentLoaded", show); // 멈추지 못한 브라우저에서는 다 읽은 뒤 한 번 더 치움
  throw new Error("틀 안에서는 열지 않아요");
}
