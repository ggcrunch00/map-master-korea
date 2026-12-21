// tools/make_deploy.py 가 만든 배포 설정이에요. 고치려면 저장소의 js/config.js 나 도구의 옵션을 바꾸고 다시 만들어요.
// 여기 들어가는 키는 공개해도 되는 '공개용 키'뿐이에요. 관리 키(sb_secret_…·service_role)는 절대 넣지 않아요.
window.MMK_CONFIG = {
  "backend": "supabase",
  "supabase": {
    "url": "https://iupmuqjofcgygttogene.supabase.co",
    "anonKey": "sb_publishable_Ka5NUFvCuAjx_eqwzeK-1g_pVthhLzi"
  },
  "testUntil": "2027-02-28",
  "bgm": {
    "on": true,
    "vol": 0.35
  },
  "idleLogoutMin": 20,
  "teacherIdleMin": 30,
  "privacyUrl": ""
};
