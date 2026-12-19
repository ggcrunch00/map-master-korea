#!/bin/bash
# 진짜 Supabase 에 처음 이었을 때, 터미널에서 할 수 있는 점검을 한 번에 돌려요(server/LIVE_CHECK.md 의 ③·④·⑪나, DEPLOY.md 7번의 가·나).
#   쓰기:  MMK_SUPABASE_URL="https://<프로젝트>.supabase.co" MMK_SUPABASE_KEY="sb_publishable_…" server/live_check.sh
#          올린 화면 주소까지 볼 때는 MMK_SITE="https://<올린 주소>" 를 더해요.
#   필요한 것: bash, curl. 넣는 값은 공개돼도 되는 두 가지(주소·Publishable key)뿐이에요.
#   관리 키(sb_secret_…·service_role)·데이터베이스 비밀번호는 넣지 않아요. 넣으면 멈춰요.
#   하는 일: 없는 학급(ZZZZZZ)으로 틀린 로그인을 여섯 번 보내요. 표나 기록은 읽지 못하고(읽히면 '안 됨'), 지우는 것도 없어요.
#            mmk.rate·mmk.login_fail 에 시험 줄이 몇 개 생기지만 치우기(mmk.cleanup)가 저절로 지워요.
#   끝남 코드: '안 됨'이 하나라도 있으면 1.
URL="${MMK_SUPABASE_URL%/}"; KEY="$MMK_SUPABASE_KEY"; SITE="${MMK_SITE%/}"
[ -n "$URL" ] && [ -n "$KEY" ] || { sed -n '2,5p' "$0" | sed 's/^# \{0,1\}//'; exit 2; }
case "$URL" in https://*|http://127.0.0.1:*|http://localhost:*) ;; *) echo "주소는 https:// 로 시작해야 해요: $URL"; exit 2;; esac

# 관리 키 막기: 새 꼴(sb_secret_)과 옛 꼴(JWT 안의 role 이 service_role)
case "$KEY" in sb_secret_*) echo "!! 관리 키(sb_secret_…)예요. 넣지 마세요. Publishable key(sb_publishable_…)만 써요."; exit 2;; esac
if [ "${KEY#eyJ}" != "$KEY" ]; then
  mid=$(printf '%s' "$KEY" | cut -d. -f2 | tr '_-' '/+'); while [ $(( ${#mid} % 4 )) != 0 ]; do mid="$mid="; done
  if printf '%s' "$mid" | base64 -d 2>/dev/null | grep -q 'service_role'; then echo "!! 관리 키(service_role)예요. 넣지 마세요."; exit 2; fi
  echo "※ 옛 꼴(anon JWT) 키예요. 없어질 예정이니 Publishable key 를 권해요."
fi

bad=0; ask=0
ok()   { echo "  ✓ 됨      $*"; }
no()   { echo "  ✗ 안 됨   $*"; bad=$((bad + 1)); }
look() { echo "  ? 봐 주세요 $*"; ask=$((ask + 1)); }
T=$(mktemp); trap 'rm -f "$T"' EXIT
# call <나머지 curl 인자…> → CODE(응답 번호)·BODY(본문 앞 300자, 한 줄로)
call() { CODE=$(curl -s -m 20 -o "$T" -w '%{http_code}' "$@"); BODY=$(head -c 300 "$T" | tr '\n' ' '); }
J=(-H "Content-Type: application/json")
A=(-H "apikey: $KEY")
B=(-H "apikey: $KEY" -H "Authorization: Bearer $KEY")
login() { local n=$1; shift; call -X POST "$URL/rest/v1/rpc/mmk_login" "${J[@]}" "$@" -d "{\"code\":\"ZZZZZZ\",\"num\":$n,\"pin\":\"0000\"}"; }
isbad() { [ "$CODE" = 200 ] && printf '%s' "$BODY" | grep -q '"code" *: *"bad"'; }

echo "== ③ 공개용 키를 싣는 두 가지 꼴 (LIVE_CHECK ③)"
login 1 "${B[@]}"; R_B="$CODE"
if isbad; then ok "apikey + Bearer(화면과 같은 꼴): $CODE $BODY"; else no "apikey + Bearer(화면과 같은 꼴): $CODE $BODY"; fi
login 5 "${A[@]}"; R_A="$CODE"
if isbad; then ok "apikey 만: $CODE $BODY"; else look "apikey 만: $CODE $BODY"; fi
if [ "$R_B" != 200 ] && [ "$R_A" = 200 ]; then echo "    → 화면이 로그인 전 요청에 Bearer 를 붙이지 않게 고쳐야 해요. 학생에게 열지 말고 알려 주세요."; H=("${A[@]}")
elif [ "$R_B" != 200 ] && [ "$R_A" != 200 ]; then echo "    → 둘 다 안 돼요. 주소·키가 맞는지, 03_api.sql 까지 돌렸는지 봐 주세요(문 18개)."; H=("${B[@]}")
else H=("${B[@]}"); fi

echo "== 서버의 문이 잠겨 있는지 (DEPLOY 7번 '나')"
rows() { [ "$CODE" = 200 ] && printf '%s' "$BODY" | grep -q '^ *\['; }
call "$URL/rest/v1/students?select=*" "${H[@]}"
if rows; then no "표 students 가 읽혀요: $CODE $BODY"; else ok "표를 직접 못 읽음(public): $CODE"; fi
call "$URL/rest/v1/students?select=*" "${H[@]}" -H "Accept-Profile: mmk"
if rows; then no "mmk.students 가 읽혀요: $CODE $BODY"; else ok "표를 직접 못 읽음(mmk): $CODE"; fi
call -X POST "$URL/rest/v1/rpc/mmk_classes" "${H[@]}" "${J[@]}" -d '{}'
case "$CODE" in 401|403) ok "선생님 함수는 로그인 없이 못 부름: $CODE";; 404) look "mmk_classes 가 404 예요(함수 목록을 아직 못 읽었을 수 있음): $BODY";; *) no "선생님 함수가 로그인 없이 대답해요: $CODE $BODY";; esac

echo "== ④ 방문자 주소 머리말 (LIVE_CHECK ④) — 틀린 로그인 세 번을 보내요"
login 2 "${H[@]}";                                       echo "  보냄 1/3 그대로:                         $CODE"
login 3 "${H[@]}" -H "X-Forwarded-For: 203.0.113.9";     echo "  보냄 2/3 X-Forwarded-For: 203.0.113.9:   $CODE"
login 4 "${H[@]}" -H "CF-Connecting-IP: 198.51.100.7";   echo "  보냄 3/3 CF-Connecting-IP: 198.51.100.7: $CODE"
case "$CODE" in 200) ;; *) echo "    (셋째가 $CODE 면 앞단이 가짜 CF-Connecting-IP 를 스스로 거절한 거예요. 그것도 좋은 일이에요.)";; esac
MYIP=$(curl -s -m 10 https://www.cloudflare.com/cdn-cgi/trace 2>/dev/null | sed -n 's/^ip=//p')
echo "  내 진짜 주소(비교용): ${MYIP:-알 수 없음 — 검색창에 '내 IP' 로 찾아 주세요}"
look "SQL Editor 에서 server/sql/91_live_check.sql 의 'C' 를 돌려, 적힌 주소가 위의 내 진짜 주소 하나뿐인지 봐 주세요."
echo "    203.0.113.9 나 198.51.100.7 이 보이면 주소를 속일 수 있다는 뜻이에요(학생에게 열지 말고 알려 주세요). 'lf:ip:?' 도 안 돼요."

if [ -n "$SITE" ]; then
  echo "== 화면의 보안 머리말 (DEPLOY 7번 '가')"
  HD=$(curl -sI -m 20 "$SITE/" | tr -d '\r')
  for h in content-security-policy strict-transport-security x-frame-options x-content-type-options referrer-policy permissions-policy; do
    if printf '%s\n' "$HD" | grep -qi "^$h:"; then ok "$h"; else no "$h 머리말이 없어요(GitHub Pages 면 없는 것이 정상)"; fi
  done
  if printf '%s\n' "$HD" | grep -i '^content-security-policy:' | grep -qF "${URL#*://}"; then ok "CSP 의 connect-src 에 이 서버 주소가 들어 있음"; else look "CSP 에 이 서버 주소(${URL#*://})가 안 보여요. 다른 프로젝트 주소로 만든 배포본일 수 있어요."; fi
  echo "== ⑪ 화면 파일 캐시 (LIVE_CHECK ⑪ 나) — 아래 줄을 결과 표에 적어 주세요"
  for f in js/account.js index.html; do
    echo "  $f:"; curl -sI -m 20 "$SITE/$f" | tr -d '\r' | grep -i -E '^(HTTP/|cache-control|etag|age|cf-cache-status):?' | sed 's/^/    /'
  done
  CFG=$(curl -s -m 20 "$SITE/js/config.js")
  if printf '%s' "$CFG" | grep -qF "$URL"; then ok "올린 화면이 이 서버 주소를 쓰고 있음(js/config.js)"; else look "올린 화면의 js/config.js 에 이 서버 주소가 없어요(서버 없이 만든 배포본이거나 다른 주소)."; fi
  if printf '%s' "$CFG" | grep -q -E 'sb_secret_|service_role'; then no "올린 화면에 관리 키처럼 보이는 글자가 있어요! 바로 내리고 키를 바꿔요."; fi
else
  echo "== 화면 점검은 건너뜀(MMK_SITE 를 주면 보안 머리말·캐시도 봐요)"
fi

echo
echo "끝: 안 됨 $bad 개, 직접 봐야 할 것 $ask 개. 이 출력에는 키·비밀번호가 없어요. 그대로 복사해 작업 세션에 줘도 돼요(내 인터넷 주소 한 줄은 지워도 돼요)."
[ "$bad" = 0 ]
