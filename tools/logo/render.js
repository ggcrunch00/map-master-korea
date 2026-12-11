// 사용: node tools/logo/render.js (globe.html과 같은 폴더에 PNG 저장)
const { chromium } = require('playwright');
(async () => { const b = await chromium.launch(); const p = await b.newPage();
  await p.goto('file://' + __dirname + '/globe.html'); await p.waitForTimeout(500);
  for (const id of ['g1', 'g2']) await p.locator('#' + id).screenshot({ path: `${__dirname}/${id}.png`, omitBackground: true });
  await b.close(); })();
