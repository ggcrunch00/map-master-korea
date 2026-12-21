# 진짜 Supabase 에서 처음 확인하는 차례

[DEPLOY.md 9절](DEPLOY.md#9-실제-서버에서-아직-확인하지-못한-것)의 "아직 확인하지 못한 것" 12가지를 **어떤 차례로, 무엇을 넣고, 무엇이 나오면 되는지** 적은 글이에요.
DEPLOY.md 의 2~7번을 하면서 이 글을 옆에 펴 두고, 해당 자리에서 확인해요. 결과는 맨 아래 「결과 적는 표」에 적어요.

> - 12-18 에 정리했어요. Supabase 문서는 같은 날 다시 읽었어요(아래 「참고」). 메뉴 이름이 다르면 비슷한 이름을 찾아 주세요.
> - **학생에게 열기 전, 시험용 프로젝트에서** 해요. 진짜 학생 이름·번호는 넣지 않아요(시험 학급은 1~60번 번호만).
> - 표시: **🔑 직접** = 대시보드 로그인·데이터베이스 비밀번호·메일함이 있어야 해서 선생님만 할 수 있어요.
>   **🤝 함께** = 프로젝트 주소와 Publishable key(공개돼도 되는 값)만 있으면 돼요. 작업 세션에 이 두 값만 주면 대신 돌려 볼 수 있어요(작업 컴퓨터의 네트워크가 막혀 있으면 못 할 수 있어요).
> - **관리 키(secret·service_role), 데이터베이스 비밀번호, 이음 문자열, 구글 계정 비밀번호·OAuth Client Secret 은 누구에게도(작업 세션 포함) 주지 않아요.**

## 준비된 도구 두 가지 (12-19 에 만듦)

손으로 한 줄씩 치지 않아도 되게 묶어 뒀어요. 아래 ①~⑫의 명령은 이 둘이 무엇을 하는지 풀어 쓴 것이에요.

| 도구 | 어디서 | 무엇을 봐 주나 |
|---|---|---|
| `server/live_check.sh` | 터미널(🤝) | ③ 두 가지 꼴, DEPLOY 7번 '나'(문이 잠겼는지), ④의 보내기 세 번, `MMK_SITE` 를 주면 보안 머리말 여섯 가지와 ⑪의 캐시 머리말. 줄마다 ✓ 됨 / ✗ 안 됨 / ? 봐 주세요 |
| `server/sql/91_live_check.sql` | SQL Editor(🔑) | A = ①②(SQL 올리기 전), B = 올린 뒤 숫자·권한, C = ④의 조회, D = ⑧, E = ⑦, F = ⑥⑨⑩, G = 치우기 예약. 한 덩어리씩 붙여 넣으면 '판정' 칸이 나와요 |

```bash
MMK_SUPABASE_URL="https://<프로젝트>.supabase.co" MMK_SUPABASE_KEY="sb_publishable_…" server/live_check.sh
# 화면을 올린 뒤에는 MMK_SITE="https://<올린 주소>" 를 앞에 더해 한 번 더
```

- 스크립트는 관리 키를 넣으면 멈춰요. 출력에 키·비밀번호는 실리지 않으니 그대로 복사해 작업 세션에 줘도 돼요.
- 윈도우에서는 Git Bash(Git for Windows 에 들어 있음)나 WSL 에서 돌려요. 명령 프롬프트·PowerShell 에서는 안 돌아요.
- 로컬 흉내 서버(`server/test/shim.js`)로는 돌려 봤어요(모두 ✓). **진짜 Supabase 의 응답 꼴은 다를 수 있으니**, 처음 돌릴 때 ✗ 가 나오면 그 줄의 번호와 본문을 그대로 알려 주세요. 스크립트가 틀렸을 수도 있어요.
- 작업 세션이 🤝 단계를 돌리려면 시험 프로젝트 주소 하나만 열어 둔 개인 클라우드 환경 「map-master-korea (Supabase 시험)」(12-19 만듦)을 프로젝트 설정의 Cloud environment 에서 고른 뒤 새 대화에서 해요. 기본 환경에서는 `supabase.co` 에 닿지 못해요.
- ④ 방문자 주소 시험은 선생님 컴퓨터에서 돌려요. 작업 세션의 요청은 중간 서버를 거쳐 나가서 "진짜 주소"를 가리기 어려워요.

## 한눈에 보기

| 차례 | 언제 | 확인할 것(9절의 몇 번째 줄) | 누가 |
|---|---|---|---|
| ① | SQL 올리기 **전** | `ko-x-icu` 정렬 규칙(4) | 🔑 |
| ② | SQL 올리기 **전** | 서버 기록 설정·시간 제한 기본값(7, 6의 앞부분) | 🔑 |
| ③ | SQL·학교 목록 올린 뒤 | 공개용 키를 `Authorization: Bearer` 에 실어도 받는지(2) | 🤝 |
| ④ | ③ 바로 뒤 | 방문자 주소 머리말이 오는지·속일 수 있는지(1) | 🤝 보내기 + 🔑 조회 |
| ⑤ | ④ 뒤 | Security Advisor 가 알리는 것(9) | 🔑 |
| ⑥ | Auth 설정 뒤 | 구글 로그인(8) | 🔑 |
| ⑦ | ⑥ 로그인한 채로 | 60명 학급 비밀번호 만들기가 시간 안에 끝나는지(6) | 🔑 |
| ⑧ | ⑦ 뒤 | 접속기록의 주소가 진짜 방문자 주소인지(11) | 🔑 |
| ⑨ | ⑧ 뒤 | 저절로 나가기 때 서버 쪽 로그아웃이 듣는지(10) | 🔑 |
| ⑩ | 맨 끝(계정을 버려도 될 때) | 함수가 `auth.users` 에서 사용자를 지울 수 있는지(3) | 🔑 |
| ⑪ | 화면 올린 뒤 | SQL 을 다시 돌린 뒤 함수 목록을 저절로 다시 읽는지·기기가 새 화면 파일을 받는지(5) | 🔑 SQL + 🤝 머리말 |
| ⑫ | 화면 올린 뒤 | Table Editor 에서 `mmk.reports`(제보)가 보이는지(12) | 🔑 |

차례를 이렇게 둔 까닭: ①②는 어긋나면 SQL 파일을 고쳐야 하거나 비밀번호가 기록에 남을 수 있어서 맨 앞이에요. ③④는 학생 로그인의 바탕이라 Auth 보다 먼저 봐요. ⑩은 시험 계정을 지워 버리니 맨 끝이에요.

공통으로 쓰는 값(터미널):

```bash
URL="https://<프로젝트>.supabase.co"; KEY="sb_publishable_…"; SITE="https://<올린 주소>"
```

---

## ① `ko-x-icu` 정렬 규칙 — 🔑 직접 · SQL Editor

`01_schema.sql` 을 돌리기 **전에** 한 줄:

```sql
select collname, collprovider from pg_collation where collname like 'ko%' order by 1;
```

- **됨**: `ko-x-icu` 가 있음(`collprovider` 가 `i`). 그대로 3번 SQL 올리기로 가요.
- **안 됨**: `ko-KR-x-icu` 만 있거나 아무것도 없음 → [DEPLOY.md 「정렬 규칙」](DEPLOY.md#정렬-규칙ko-x-icu)의 1~3 대로 바꿔요. 바꿨다면 저장소에서도 같이 고치고 `server/test/run.sh` 를 다시 돌려야 하니, 작업 세션에 알려 주세요.

## ② 서버 기록 설정·시간 제한 — 🔑 직접 · SQL Editor

학생 비밀번호(4자리)가 서버 기록에 남지 않는지, 시간 제한이 문서와 같은지 봐요. 학생 로그인을 한 번도 하기 **전에** 해요.

```sql
show log_statement;               -- none 또는 ddl 이면 됨
show log_min_duration_statement;  -- -1 이면 됨
select rolname, rolconfig from pg_roles
 where rolname in ('anon','authenticated','authenticator','postgres') order by 1;
```

- 셋째 조회에서 `anon` 에 `statement_timeout=3s`, `authenticated` 에 `statement_timeout=8s` 가 보이면 문서(DEPLOY.md·SECURITY.md)와 같아요. Supabase 문서(12-18 읽음)도 기본값을 anon 3초·authenticated 8초로 적고 있어요. 역할별 값은 `show statement_timeout` 으로는 안 보이고 이 조회로만 보여요.
- `log_statement` 가 `all`·`mod` 이거나 `log_min_duration_statement` 가 0 이상이면: [DEPLOY.md 7번 '마'](DEPLOY.md#7-올린-뒤-점검표)의 `log_parameter_max_length = 0` 을 돌리고, ④에서 틀린 로그인을 보낸 뒤 **Logs > Postgres** 에서 `0000`(보낸 비밀번호)을 찾아 안 나오는지 봐요.

## ③ 공개용 키를 `Authorization: Bearer` 에도 싣는 꼴 — 🤝 함께 · 터미널

**걱정되는 점이 하나 있어요.** 화면(`js/backend-supabase.js`)은 로그인 전 요청에 `apikey` 와 함께 `Authorization: Bearer <공개용 키>` 를 붙여요.
그런데 12-18 에 읽은 Supabase 「API keys」 문서는 **새 키(`sb_publishable_…`)는 JWT 가 아니니 `apikey` 머리말에만 넣으라**고 해요. Data API 가 Bearer 쪽의 공개용 키를 어떻게 다루는지는 문서에 없어서, 이 시험으로 갈라요.

```bash
# 가) 화면과 같은 꼴(apikey + Bearer)
curl -s -w '\n%{http_code}\n' -X POST "$URL/rest/v1/rpc/mmk_login" \
  -H "apikey: $KEY" -H "Authorization: Bearer $KEY" -H "Content-Type: application/json" \
  -d '{"code":"ZZZZZZ","num":1,"pin":"0000"}'
# 나) apikey 만
curl -s -w '\n%{http_code}\n' -X POST "$URL/rest/v1/rpc/mmk_login" \
  -H "apikey: $KEY" -H "Content-Type: application/json" \
  -d '{"code":"ZZZZZZ","num":1,"pin":"0000"}'
```

- **됨**: 가)가 `{"err":{"code":"bad","left":4}}` 와 `200`. 나)도 같은 꼴이면 둘 다 받는 거예요(나)의 `left` 는 하나 줄어 3).
- **가)만 401 이고 나)는 됨**: 화면이 로그인 전 요청에 Bearer 를 붙이지 않게 고쳐야 해요(선생님 로그인 뒤의 Bearer 는 진짜 JWT 라 그대로). **학생에게 열지 말고** 작업 세션에 알려 주세요.
- 둘 다 401·404: 키·주소를 잘못 넣었거나 3번 SQL 의 `03_api.sql` 이 덜 돌았어요. `select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname like 'mmk\_%';` 가 20 인지 봐요(`server/sql/91_live_check.sql` 의 B 가 함께 봐 줘요).
- 같은 자리에서 [DEPLOY.md 7번 '나'](DEPLOY.md#7-올린-뒤-점검표)의 나머지(표를 직접 못 읽음·선생님 함수는 401/403)도 함께 해요.

※ 2026-10-30 부터 Supabase 는 새로 만든 `public` 표를 Data API 에 저절로 열지 않아요(변경 공지 #45329). 이 앱은 표를 `mmk` 에 두고 함수마다 `grant execute` 를 직접 주니(03_api.sql) 영향이 없을 거예요. 그래도 위 가)·나)가 `permission denied`(42501)를 내면 이 변경 때문이니 알려 주세요.

## ④ 방문자 주소 머리말 — 🤝 보내기 + 🔑 조회

`mmk.ip()`(02_functions.sql)는 `cf-connecting-ip` 를 먼저, 없으면 `x-forwarded-for` 의 **첫 칸**을 읽어요.
**걱정되는 점:** Supabase 게시판의 한 글(#34647, 12-18 읽음. 공식 답은 없음)은 `x-forwarded-for` 첫 칸이 보내는 사람이 넣은 값 그대로 오고, 진짜 주소는 **맨 끝 칸**과 `cf-connecting-ip` 에 있다고 해요. 그래서 `cf-connecting-ip` 가 늘 오는지가 핵심이에요.

1. **🤝 세 번 보내기**(번호를 바꿔 따로 세지게):

```bash
H=(-H "apikey: $KEY" -H "Authorization: Bearer $KEY" -H "Content-Type: application/json")   # ③에서 가)가 안 되면 Bearer 줄을 빼요
curl -s -X POST "$URL/rest/v1/rpc/mmk_login" "${H[@]}" -d '{"code":"ZZZZZZ","num":2,"pin":"0000"}'
curl -s -X POST "$URL/rest/v1/rpc/mmk_login" "${H[@]}" -H "X-Forwarded-For: 203.0.113.9" -d '{"code":"ZZZZZZ","num":3,"pin":"0000"}'
curl -s -X POST "$URL/rest/v1/rpc/mmk_login" "${H[@]}" -H "CF-Connecting-IP: 198.51.100.7" -d '{"code":"ZZZZZZ","num":4,"pin":"0000"}'
curl -s https://api.ipify.org; echo   # 내 진짜 주소(비교용)
```

2. **🔑 조회**(SQL Editor):

```sql
select k, win, n from mmk.rate where k like 'lf:ip:%' order by win desc limit 5;
```

- **됨**: 적힌 주소가 **내 진짜 주소 하나뿐**(세 번이 한 줄에 모여 `n` 이 늘어남). `203.0.113.9`·`198.51.100.7` 이 없음.
- `lf:ip:?` 만 있음: 머리말이 함수까지 안 와요 → 주소별 한도가 모두 한 칸에 모여 교실 전체가 함께 막힐 수 있어요. 열지 말고 알려 주세요.
- `203.0.113.9` 가 있음: `cf-connecting-ip` 가 안 오고 `x-forwarded-for` 첫 칸을 속일 수 있다는 뜻 → `mmk.ip()` 를 맨 끝 칸을 읽게 고쳐야 해요. 열지 말고 알려 주세요.
- `198.51.100.7` 이 있음: `cf-connecting-ip` 마저 속일 수 있다는 뜻 → 위와 같이 알려 주세요.
- 진짜 주소 대신 Supabase·Cloudflare 쪽 주소가 보임: 머리말 차례가 생각과 달라요. 역시 알려 주세요.

학교 안에서 할 때는 학교 공유기 주소 하나로 보여요(학교 전체가 한 주소). 그것도 "진짜 주소"로 쳐요.

## ⑤ Security Advisor — 🔑 직접 · 대시보드

Advisors > Security Advisor 를 열어 나온 줄을 모두 적어요(이름·대상).
[DEPLOY.md 7번 '사'](DEPLOY.md#7-올린-뒤-점검표)의 "그냥 둬도 되는 것" 두 가지(`mmk` 표의 'RLS 켜짐·정책 없음', `mmk` 도우미 함수의 'search_path')와 다른 줄이 있으면 사진을 찍어 작업 세션에 보여 주세요. Performance Advisor 도 같이 한 번 봐요.

## ⑥ 구글 로그인 — 🔑 직접 · 올린 화면 + 대시보드

DEPLOY.md 4번의 구글·Supabase 설정(Google 켜기, Redirect URLs)을 마친 뒤에 해요.
**올린 주소를 새 탭으로 열어서** 해요. claude.ai 의 미리보기 창(iframe) 안에서는 구글이 로그인을 막아 시험할 수 없어요.

1. 올린 화면의 '선생님 · 학급 관리' > '구글로 로그인' → 구글 계정 고르기 → 화면으로 돌아와 학급 관리가 열려요. 주소창에 `code=` 가 남지 않아야 해요.
2. 구글 창에서 취소하고 돌아오면 "구글 로그인을 마치지 못했어요" 안내가 나오는지.
3. 다음 SQL 로 '선생님'으로 잡혔는지 봐요: `select t.verified, u.email_confirmed_at is not null as 확인 from mmk.teachers t join auth.users u on u.id = t.uid;`
4. (선택) 교육청·학교 도메인 구글 계정으로 들어가면 `verified` 가 참인지, 개인 계정이면 거짓인지.

- **안 됨 — 구글 로그인 뒤 학급 관리 대신 첫 화면(또는 Site URL 주소)으로 감**: Authentication > URL Configuration 의 Redirect URLs 에 올린 주소(주소+경로)가 빠졌어요.
- **안 됨 — 구글이 `redirect_uri_mismatch` 를 보임**: 구글 OAuth 클라이언트의 '승인된 리디렉션 URI' 가 `https://<프로젝트>.supabase.co/auth/v1/callback` 과 달라요.
- **안 됨 — 구글이 '앱이 확인되지 않음/접근 차단'을 보임**: 동의 화면이 '테스트' 상태(테스트 사용자만 가능)이거나, 학교 관리자가 외부 앱을 막았어요. 개인 계정으로 해 봐요.
- **안 됨 — "가입이 닫혔다"류의 오류**: 가입을 닫아 두면 처음 들어오는 사용자는 만들어지지 않아요. 가입을 잠깐 열고 다시 해 보고, 결과를 알려 주세요.

## ⑦ 60명 학급 비밀번호 — 🔑 직접 · 화면

⑥에서 로그인한 채로:

1. 학급 만들기(인원 60) → 비밀번호 카드가 뜰 때까지 초를 재요.
2. '비밀번호 새로'(학급 전체)도 한 번 재요.
3. 끝나면 SQL Editor 에서 학급마다 학생 줄 수를 봐요.

```sql
select c.code, c.size, count(s.num) from mmk.classes c left join mmk.students s on s.code = c.code group by 1 order by 1;
```

- **됨**: 둘 다 8초 안(넉넉히 5초 안이면 좋아요), 60줄.
- **안 됨**: "시간이 지났어요"·`57014`(canceling statement due to statement timeout) → `bcrypt_cost` 를 한 단계 낮추거나 나눠 만들게 고쳐야 해요. 걸린 초와 함께 알려 주세요.

## ⑧ 접속기록의 주소 — 🔑 직접 · SQL Editor

⑦까지 한 뒤:

```sql
select at at time zone 'Asia/Seoul' as 때, left(email, 2) as 누구, ip, act from mmk.tlog order by at desc limit 10;
```

- **됨**: `open`·`class_create`·`pin_reset` 이 보이고 `ip` 가 ④에서 본 **내 진짜 주소**.
- `?` 나 다른 주소: ④와 같은 문제예요(같은 `mmk.ip()` 를 써요).

## ⑨ 저절로 나가기 때 서버 쪽 로그아웃 — 🔑 직접 · 화면 + SQL Editor

1. SQL Editor: `select count(*) from auth.sessions s join auth.users u on u.id = s.user_id where u.email = '<시험 주소>';` → 1 이상(지금 로그인 중).
2. 선생님 화면을 켜 둔 채 30분 넘게 손대지 않아요(시험을 빨리 하려면 배포본을 `--teacher-idle-min 2` 로 따로 만들어 올려도 돼요).
3. "로그인이 저절로 풀렸어요"가 뜬 뒤 1번 조회를 다시 → **0 이면 됨**(이 기기의 세션이 서버에서도 끝남).

- 줄지 않음: 서버 쪽 로그아웃이 안 들은 거예요. 이 기기의 로그인 정보는 지워졌고 서버의 접속 토큰은 길어도 1시간 뒤 끝나니 급하지는 않지만, 알려 주세요. 브라우저 개발자 도구 Network 탭에서 `logout?scope=local` 요청의 응답 번호(204 가 정상)를 같이 봐 주면 좋아요.

## ⑩ 계정 지우기(`auth.users`) — 🔑 직접 · 화면 + 대시보드 · **맨 끝에**

시험 계정을 버려도 될 때 해요.

1. 선생님 화면의 '계정 지우기'.
2. Authentication > Users 에서 그 주소가 사라졌는지.
3. SQL Editor: `select act, at from mmk.tlog where act = 'teacher_delete' order by at desc limit 1;` → 한 줄.

- **됨**: 2·3 모두.
- Users 에 남음: 함수 주인(`postgres`)에게 `auth.users` 를 지울 권한이 없는 거예요. 학급·기록은 지워졌으니 그 사용자를 손으로 지우면 돼요. 운영할 때도 계정 지우기 요청이 오면 손으로 지워야 하니, [PRIVACY.md](PRIVACY.md)의 지우기 차례에 적어야 해요. 알려 주세요.
- 참고: Supabase 가 2025-04-21 부터 `auth` 스키마를 막은 범위(공지 #34270)에는 `auth.users` 의 줄 지우기가 들어 있지 않아요. 그래서 될 것으로 보지만, 문서에 "된다"고 적힌 곳은 찾지 못했어요.

## ⑪ SQL 을 다시 올린 뒤의 함수 목록·화면 파일 캐시 — 🔑 SQL + 🤝 머리말

**가. 함수 목록(PostgREST schema cache)** — 화면을 올린 뒤, 학생 시험 기기 하나를 로그인해 둔 채로:

1. SQL Editor 에서 `02_functions.sql` → `03_api.sql` 을 이어서 다시 돌려요(다시 돌려도 되게 썼어요).
2. **바로** 그 기기에서 한 판 끝내기(기록 올리기).
3. 되면 저절로 다시 읽는 거예요. "함수를 찾을 수 없음"(`PGRST202`)이 나면 SQL Editor 에서 `notify pgrst, 'reload schema';` 를 돌리고 다시 해 봐요. 그때는 DEPLOY.md 8번의 올리는 차례에 "SQL 뒤에 꼭 이 줄"이라고 고쳐야 하니 알려 주세요.

**나. 화면 파일 캐시** — 🤝 터미널:

```bash
curl -sI "$SITE/js/account.js" | grep -i -E "^(cache-control|etag|age|cf-cache-status)"
curl -sI "$SITE/index.html"    | grep -i -E "^(cache-control|etag|age|cf-cache-status)"
```

- 나온 줄을 적어요. `cache-control` 에 `max-age=0`·`must-revalidate`·`no-cache` 가 있으면 기기가 새로 고칠 때마다 새 파일을 확인해요.
- `max-age` 가 크면(예: 몇 시간 이상) 고친 화면이 늦게 퍼질 수 있어요. 그때는 `_headers` 에 `js/*` 의 캐시 줄을 더하는 것을 작업 세션과 정해요.
- 실제로도 한 번: 아무 글 하나를 바꾼 배포본을 올리고, 시험 기기에서 **새로 고치기만** 해서 바뀐 글이 보이는지.

## ⑫ 제보를 읽는 길 — 🔑 직접 · 화면 + 대시보드

1. 올린 화면에서 손님으로 게임 하나를 열고 오른쪽 위 확성기(제보하기) → 하나 골라 보내기 → "고마워요".
2. 대시보드 Table Editor 에서 스키마를 `mmk` 로 바꿔 `reports` 표가 보이는지, 방금 보낸 줄이 있는지.

- **됨**: 보임. 제보는 여기서 읽고 `done` 을 체크해요.
- 안 보임: SQL Editor 에서 `server/sql/90_analysis.sql` 의 R1 로 읽어요(이 길은 늘 돼요). DEPLOY.md 에 "Table Editor 로는 안 보임"이라고 적어야 하니 알려 주세요.

---

## 결과 적는 표

12-19 에 시험 프로젝트(Seoul, Free)에서 ①~④ 와 DEPLOY 7번 '나'를 했어요. SQL 01~05·학교 목록 올림 뒤 B 도 모두 됨(학교 12004·코드 495·바깥 문 20·mmk 표 바깥 권한 0·RLS 꺼진 표 0·public 의 다른 것 0, 문 주인 postgres). `live_check.sh` 안 됨 0개(표 직접 읽기 404/406, 선생님 함수 401).

| 차례 | 한 날 | 결과(됨/안 됨) | 본 값·메모 |
|---|---|---|---|
| ① 정렬 규칙 | 12-19 | 됨 | `ko-x-icu` 있음(ko-KR-x-icu 등도). PostgreSQL 17.12, pgcrypto 1.3(extensions) |
| ② 기록 설정·시간 제한 | 12-19 | 됨 | log_statement=ddl, log_min_duration_statement=-1, anon 3s, authenticated 8s |
| ③ Bearer 공개용 키 | 12-19 | 됨 | 가) 200 `bad, left 4` / 나) 200 `bad, left 4`(번호가 달라 따로 셈). 화면 고칠 것 없음 |
| ④ 방문자 주소 | 12-19 | 됨(작업 세션에서) | 보낸 4번이 모두 보낸 쪽 진짜 주소로 적힘(작업 세션은 나가는 주소가 여러 개라 4줄). `203.0.113.9` 없음 → X-Forwarded-For 첫 칸은 못 속임. 가짜 `CF-Connecting-IP` 는 앞단이 403 으로 막음. 선생님 컴퓨터에서 한 번 더 하면 좋음(주소 한 줄로 모이는지) |
| ⑤ Security Advisor | 12-21 | 됨 | 오류 0. 경고 42 = search_path 13(mmk 도우미) + 0028 학생 문 8 + 0029 바깥 문 20 + 비밀번호 유출 검사 1. 알림 16 = mmk 표 RLS 정책 없음. 모두 뜻한 것(DEPLOY 7번 '사'). Health Advisor 오류 0 |
| ⑥ 구글 로그인 | 12-19 | 됨 | 시험 화면(https://ggcrunch00.github.io/map-master-korea/, test-site 가지)에서 구글 로그인 → 학급 관리 화면, gmail 계정은 '확인 전'으로 잡힘. 학급 만들기(25명)도 됨 |
| ⑦ 60명 학급 | 12-19 | 됨(만들기) | 만들기 약 2초(선생님이 잼). '비밀번호 새로'는 아직 안 잼 |
| ⑧ 접속기록 주소 | 12-19 | 됨 | open·class_create·class_delete 가 선생님 집 인터넷 주소(국내 가정용 주소 하나)로 적힘. Supabase·Cloudflare 주소나 `?` 아님 → ④도 선생님 컴퓨터에서 맞음 |
| ⑨ 서버 쪽 로그아웃 | 12-21 | 됨 | 시험 화면을 선생님 2분(`--teacher-idle-min 2`)으로 올려 확인. "로그인이 저절로 풀렸어요" 뜬 뒤 auth.sessions 4→3 |
| ⑩ 계정 지우기 | | | |
| ⑪ 함수 목록·캐시 | | | 머리말 |
| ⑫ 제보 읽는 길 | 12-21 | 됨 | 시험 화면 확성기 → "고마워요" → Table Editor 의 schema `mmk` > `reports` 에 줄이 보임(kind·msg·ctx). 그 화면의 'Add RLS policy' 는 누르지 않아요(표가 바깥에 열려요) |

"안 됨"이 하나라도 있으면 학생에게 열기 전에 고쳐요. 결과를 작업 세션에 주면 이 표와 DEPLOY.md 9절을 함께 고쳐요.

## 참고(2026-12-18 에 읽음)

- Supabase 「Timeouts」(역할별 기본 시간 제한과 확인 조회) — https://supabase.com/docs/guides/database/postgres/timeouts
- Supabase 「API keys」(새 키는 `apikey` 머리말에만) — https://supabase.com/docs/guides/api/api-keys
- Supabase 「Migrating to publishable and secret API keys」 — https://supabase.com/docs/guides/getting-started/migrating-to-new-api-keys
- Supabase 게시판 #34647 「Is x-forwarded-for safe?」(공식 답 없음) — https://github.com/orgs/supabase/discussions/34647
- Supabase 공지 #34270(2025-04-21 `auth` 스키마 제한) — https://supabase.com/changelog/34270-restricting-access-on-auth-storage-and-realtime-schemas-on-april-21-2025
- Supabase 공지 #45329(새 `public` 표를 Data API 에 저절로 열지 않음) — https://supabase.com/changelog/45329-breaking-change-tables-not-exposed-to-data-and-graphql-api-automatically
- Supabase 「User Management」(사용자 지우기) — https://supabase.com/docs/guides/auth/managing-user-data
- Supabase 「PostgREST not recognizing new columns or functions」 — https://supabase.com/docs/guides/troubleshooting/postgrest-not-recognizing-new-columns-or-functions-bd75f5
- PostgREST 「Schema Cache」 — https://docs.postgrest.org/en/v12/references/schema_cache.html
