// ───────── 설정 ─────────
// 배포할 때 바꾸는 값은 여기 한 곳에만 있어요. tools/make_deploy.py 가 배포본을 만들 때 이 파일을 다시 써 줘요.
// 비밀 값(서버 관리 키 등)은 절대 여기에 넣지 않아요. supabase.anonKey 는 공개해도 되는 '공개용 키'만.
window.MMK_CONFIG = {
  // 서버: "mock" = 이 브라우저 안에서 서버 흉내(시험용), "supabase" = 실제 서버(js/backend-supabase.js)
  backend: "mock",
  supabase: { url: "", anonKey: "" },
  // 시험 운영 기간: 이 날까지는 레벨·경험치 기준이 '시험 운영'이라고 알려요. 지나면 안내가 사라져요.
  testUntil: "2027-02-28",
  // 배경음: 처음 켜져 있을지, 처음 크기(0~1). 교실에서 한꺼번에 울리는 것이 걱정되면 on 을 false 로
  bgm: { on: true, vol: 0.35 },
  // 함께 쓰는 기기: 이 시간(분) 동안 아무것도 안 하면 저절로 나가요(0 이면 안 함)
  idleLogoutMin: 20,
};
