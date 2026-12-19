// 시험들이 함께 쓰는 손질: 쪽(page)을 연 뒤, 주소를 열기 전에 한 번 불러요 → require("./_page")(p)
// 레벨이 올라 새 단계에 닿으면 축하 창(#tierBox)이 화면을 덮어 다음 누름을 가려요. 시험은 그 창이 열리는 즉시 닫고 이어 가요.
//   · 창 자체가 잘 뜨고 닫히는지는 tests/account_test.js 끝의 '단계 올림 창' 차례가 따로 봐요(그때는 { keepTier: true } 로 이 손질을 끔)
//   · 12-16 고침: 전에는 Playwright 의 '가리는 것 치우기'(addLocatorHandler)만 썼는데, 그것은 p.click 같은 locator 동작에서만 돌아요.
//     지도를 마우스 좌표로 직접 누르는 시험(switch_test 등)에서는 창이 그대로 남아 "누를 자리를 못 찾음"이 났어요. 그래서 쪽 안에서 바로 닫아요.
// 화면 안의 확인 창(js/ask.js 의 .ask-box)도 시험이 저절로 대답해요(12-19). 뜬 글은 window.__asked 에 쌓이고,
// window.__askAnswer 가 false 면 '취소', 아니면 '확인'. 적는 칸이 있으면 window.__askText(없으면 "지우기")를 적어요.
// 창을 직접 누르며 보는 시험은 { manualAsk: true } 로 이 손질을 꺼요(tests/nums_test.js).
const autoAsk = () => {
  if (window.__mmkAsk) return; window.__mmkAsk = true; window.__asked = [];
  const answer = (d) => {
    if (d.__done || !d.open) return; d.__done = true;
    window.__asked.push(d.textContent.replace(/\s+/g, " ").trim());
    const i = d.querySelector("#askIn"); if (i && !i.readOnly) i.value = window.__askText == null ? "지우기" : window.__askText;
    const no = d.querySelector("#askNo");
    if (window.__askAnswer === false && no) no.click(); else d.querySelector("#askYes").click();
  };
  new MutationObserver(() => document.querySelectorAll("dialog.ask-box[open]").forEach((d) => setTimeout(() => answer(d), 30)))
    .observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ["open"] });
};
module.exports = async function watch(p, opt = {}) {
  if (!opt.manualAsk) { await p.addInitScript(autoAsk); await p.evaluate(autoAsk).catch(() => {}); }
  if (opt.keepTier) return p;
  const install = () => {
    if (window.__mmkTierShut) return; window.__mmkTierShut = true;
    const shut = () => { const d = document.querySelector("#tierBox"); if (d && d.open) d.close(); };
    new MutationObserver(shut).observe(document, { subtree: true, attributes: true, attributeFilter: ["open"] });
    shut();
  };
  await p.addInitScript(install); // 앞으로 여는 모든 문서에
  await p.evaluate(install).catch(() => {}); // 이미 열려 있는 문서에도(주소를 연 뒤에 불렀을 때)
  await p.addLocatorHandler(p.locator("#tierBox[open]"), async () => { // 그래도 남아 있으면 누르기 직전에
    await p.evaluate(() => { const d = document.querySelector("#tierBox"); if (d && d.open) d.close(); });
  });
  return p;
};
