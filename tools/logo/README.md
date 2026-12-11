# 로고(지구본) 만들기
- globe.html: 지구본 로고 원본(SVG). 대륙은 Natural Earth 110m 땅(공공 저작물)을 정사 도법(경도 112°E, 위도 22°N 중심)으로 바꾼 것. 판화 느낌의 잉크 알갱이는 SVG 필터(feTurbulence).
- render.js: `node tools/logo/render.js` → g1.png(머리 로고), g2.png(작은 아이콘용, 경위선 뺌). 그 뒤 가운데 맞춰 잘라 assets/emblem*.webp, favicon.png, apple-touch-icon.png로 저장.
- 12-10 선생님이 후보(도장·지구본·핀) 중 ② 지구본으로 정함. 예전 나침반+한반도 로고는 북한 국기처럼 보여서 뺌.
