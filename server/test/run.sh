#!/bin/bash
# 서버 시험 한 번에(로컬): DB 만들기 → 흉내 서버 켜기 → 서버 규칙 시험 → 같은 순위표 시험을 서버 쪽으로 → 진짜 화면으로 끝에서 끝까지
#   쓰기: (저장소 폴더에서 python3 -m http.server 8140 을 켜 둔 뒤) server/test/run.sh
#   필요한 것: 로컬 PostgreSQL(psql), Node, Playwright(tests/ 와 같음). 인터넷은 쓰지 않아요.
R="$(cd "$(dirname "$0")/../.." && pwd)"; DB=${MMK_DB:-mmk_e2e}; PORT=${MMK_SHIM_PORT:-8150}
cd "$R" || exit 1
stop() { [ -n "$SHIM" ] && kill "$SHIM" 2>/dev/null; }
trap stop EXIT
start() { stop; server/test/setup.sh "$DB" >/dev/null || exit 1; node server/test/shim.js --db "$DB" --port "$PORT" >/dev/null & SHIM=$!; for i in 1 2 3 4 5 6 7 8 9 10; do sleep 0.5; curl -s -o /dev/null "http://127.0.0.1:$PORT/_test/ping" && break; done; }
fail=0
echo "== 1. 서버 규칙(권한·잠금·세션·판·치우기)"
start; MMK_SERVER="http://127.0.0.1:$PORT" MMK_DB="$DB" node server/test/server_test.js || fail=1
echo "== 2. 순위표·경험치 숫자가 시험용 서버 흉내와 같은지(tests/board_test.js 를 서버 쪽으로)"
start; MMK_SERVER="http://127.0.0.1:$PORT" node tests/board_test.js || fail=1
echo "== 3. 진짜 화면에서 서버까지(선생님 로그인 → 학급 → 학생 로그인 → 한 판 → 순위표 → 세션 끝남 → 탈퇴)"
start; MMK_SERVER="http://127.0.0.1:$PORT" node server/test/ui_test.js "${MMK_SHOTS:-}" || fail=1
[ $fail = 0 ] && echo "모두 통과" || echo "!! 어긋난 것이 있어요"
exit $fail
