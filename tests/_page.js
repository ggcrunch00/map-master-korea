// 시험들이 함께 쓰는 손질: 쪽(page)을 연 뒤 한 번 불러요 → require("./_page")(p)
// 레벨이 올라 새 단계에 닿으면 축하 창(#tierBox)이 화면을 덮어 다음 누름을 가려요. 시험은 그 창을 보는 즉시 닫고 이어 가요.
//   (창 자체가 잘 뜨는지는 tests/account_test.js 와 사진으로 따로 봐요)
module.exports = async function watch(p) {
  await p.addLocatorHandler(p.locator("#tierBox[open]"), async () => {
    await p.evaluate(() => { const d = document.querySelector("#tierBox"); if (d && d.open) d.close(); });
  });
  return p;
};
