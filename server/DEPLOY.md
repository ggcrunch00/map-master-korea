# 배포 순서 (실제 서버와 함께 올리기)

「지도 마스터 코리아」를 학생 로그인·순위표까지 켜서 올리는 차례예요.
무엇을 왜 막는지는 [SECURITY.md](SECURITY.md), 개인정보·학교 절차는 [PRIVACY.md](PRIVACY.md)에 있어요.

> **먼저 알아 둘 것**
> - 이 차례는 **실제 Supabase 프로젝트에서 한 번도 해 보지 못했어요.** 서버 규칙은 로컬 PostgreSQL 16 과 Supabase 흉내 서버에서만 돌려 봤어요.
>   그래서 [7. 올린 뒤 점검표](#7-올린-뒤-점검표)가 이 문서에서 가장 중요해요. 학생에게 열기 전에 꼭 끝까지 해 주세요.
> - Supabase·Cloudflare 의 메뉴 이름과 한도는 **2026-12-15 에 읽은 공식 문서** 기준이에요. 자주 바뀌니, 다르면 비슷한 이름을 찾아 주세요.
> - 서버 없이 올릴 수도 있어요(로그인·순위표는 그 기기 안에서만 흉내). 그때는 [6. 화면 올리기](#6-화면-올리기)만 하면 돼요.
> - 학생 로그인을 켜기 전에 [PRIVACY.md](PRIVACY.md)의 학교 절차(동의·학교운영위원회 심의 등)를 먼저 확인해 주세요. 기술 준비보다 오래 걸릴 수 있어요.

## 1. 그림과 준비물

```
학생·선생님 브라우저
   │  ① 화면 파일(HTML·JS·지도)         ② 기록·로그인
   ▼                                     ▼
정적 호스팅(Cloudflare Pages 권장)      Supabase (서울 리전)
   dist/ 폴더를 올림                      ├─ Auth: 선생님 구글 로그인
                                          ├─ Data API: public.mmk_* 함수 20개
                                          └─ PostgreSQL: 비공개 스키마 mmk
                                                ▲
                                   ③ 선생님 로그인: 구글(OAuth 클라이언트)
```

| 준비물 | 왜 |
|---|---|
| Supabase 계정(2단계 인증 켜기) | 서버. 무료 요금제로 시작할 수 있어요(한계는 [8. 운영](#8-운영)) |
| 구글 계정(Google Cloud Console 에서 OAuth 클라이언트를 만들 수 있는) | 선생님 구글 로그인에 써요(4번) |
| Cloudflare 계정(또는 Netlify) | 화면 파일을 올리고 보안 머리말을 붙여요. GitHub Pages 는 머리말을 못 붙여요 |
| 이 저장소, Python 3, Node | 배포본 만들기·점검 |

이 앱은 **관리 키(secret·service_role)를 쓰지 않아요.** 어디에도 붙여 넣을 일이 없어요. 누가 달라고 하면 주지 마세요.

## 2. Supabase 프로젝트 만들기

1. 새 프로젝트를 만들어요. **리전은 Northeast Asia (Seoul)** 을 골라요(12-19 기준 기본값이 "Auto"라 "Need a specific region?" 을 눌러야 Seoul 이 보여요. 눌러도 Tokyo 가 잡힌 일이 있었으니 만들기 전에 다시 봐요)(만든 뒤에는 못 바꿔요. 자료가 국내에 저장돼요 — 그래도 운영 회사는 외국 회사라 [PRIVACY.md](PRIVACY.md)의 국외 이전 항목을 봐 주세요).
2. 데이터베이스 비밀번호는 길고 무작위로 만들어 비밀번호 관리자에만 둬요.
3. Database Settings 에서 **Enforce SSL on incoming connections** 를 켜요(데이터베이스에 직접 이을 때만 해당. API 는 늘 HTTPS).
4. Data API 설정(12-19 기준 Integrations > Data API > Settings)에서 **노출 스키마(Exposed schemas)가 `public`(과 기본으로 들어 있는 `graphql_public`)뿐인지** 확인해요. `mmk` 는 절대 넣지 않아요.
5. 쓰지 않는 기능은 꺼 둬요(선택): Database > Extensions 에서 `pg_graphql`. 이 앱은 Storage·Realtime·Edge Functions 도 쓰지 않아요.
6. Settings > API Keys 에서 **Publishable key**(`sb_publishable_…`)와 프로젝트 주소(`https://….supabase.co`)를 적어 둬요. 이 둘만 화면에 들어가요.

## 3. SQL 올리기

SQL Editor 에서 아래 차례로 **파일 하나씩 통째로** 붙여 넣고 돌려요. 여러 번 돌려도 되게 썼어요.

| 차례 | 파일 | 하는 일 |
|---|---|---|
| 1 | `server/sql/01_schema.sql` | 비공개 스키마 `mmk`, 표 15개(선생님 접속기록 `mmk.tlog` 포함), 조절값, 권한 거두기·RLS |
| 2 | `server/sql/02_functions.sql` | 진짜 일을 하는 함수(로그인·판·순위표·선생님) |
| 3 | `server/sql/03_api.sql` | 바깥 문 `public.mmk_*` 20개와 권한 |
| 4 | `server/sql/04_cron.sql` | 치우기 함수 `mmk.cleanup()`(보관 기간이 지난 것을 지움. 접속기록은 400일) |
| 5 | `server/sql/05_codes.sql` | 지도 코드 495개('함께 찾은 곳'에 가짜 코드가 못 섞이게) |
| 6 | 학교 목록(아래) | 학교 12,004곳 |

`server/test/` 아래의 SQL(`00_local.sql`, `01_clock.sql`)은 **로컬 시험 전용**이에요. 실제 서버에는 절대 돌리지 않아요(시계를 옮기는 함수가 들어 있어요).

**학교 목록.** 화면의 학교 찾기와 같은 자료(공공데이터포털 「전국초중등학교위치표준데이터」)를 서버 표에 넣어요.

```bash
node tools/schools/seed.js --sql mmk.schools > schools_seed.sql
```

만들어진 파일은 900KB쯤이고 500줄짜리 INSERT 25개예요. SQL Editor 에 한꺼번에 안 들어가면 INSERT 몇 개씩 나눠 붙여요.
또는 `psql` 로 한 번에 넣어요(이음 문자열은 대시보드의 Connect 에서. 비밀번호가 들어 있으니 터미널 기록에 남기지 않게 조심):

```bash
psql "<이음 문자열>" -v ON_ERROR_STOP=1 -f schools_seed.sql
```

끝나면 확인해요.

```sql
select (select count(*) from mmk.schools) as schools,            -- 12004
       (select count(*) from mmk.codes) as codes,                -- 495
       (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
         where n.nspname = 'public' and p.proname like 'mmk\_%') as doors;   -- 20
```

### 정렬 규칙(ko-x-icu)

순위표에서 같은 등수를 이름 가나다순으로 놓을 때 ICU 한국어 정렬(`ko-x-icu`)을 써요(화면과 끝자리까지 같게).
`01_schema.sql` 이 "ko-x-icu 정렬 규칙이 없어요"라며 멈추면 그 데이터베이스는 ICU 없이 만든 거예요.
Supabase 의 PostgreSQL 에는 ICU 가 들어 있다고 알고 있지만 **직접 확인하지는 못했어요.** 멈추면:

1. `select collname from pg_collation where collname like 'ko%';` 로 있는 이름을 봐요.
2. `ko-KR-x-icu` 만 있으면 `02_functions.sql` 의 `collate "ko-x-icu"` 두 곳을 그 이름으로 바꾸고, `01_schema.sql` 의 검사 줄도 같이 바꿔요.
3. 아무것도 없으면 `collate "C"` 로 바꿔도 돌아가요. 다만 같은 등수끼리의 줄 차례가 화면 시험용과 달라질 수 있어요(등수·점수는 같음).

## 4. 로그인(Auth) 설정

선생님만 Supabase Auth 로 **구글 계정**으로 로그인해요(12-19에 전자우편 6자리 숫자에서 바꿈). 학생은 Auth 를 쓰지 않아요.
메일을 보내지 않으니 SMTP·메일 템플릿은 필요 없어요. Email 로그인은 켜 둬도 되고 꺼도 돼요(화면이 쓰지 않아요). **Google 만 켜도 돼요.**

**가. 구글 쪽(Google Cloud Console)**

1. 새 프로젝트를 만들어요(이미 쓰는 프로젝트가 있으면 그것).
2. Google Auth Platform(또는 APIs & Services) > **OAuth 동의 화면**: User Type **External**, 앱 이름(예: 지도 마스터 코리아), 사용자 지원 이메일, 개발자 연락처 이메일을 넣어요. 범위는 기본(email·profile·openid)이면 돼요.
3. 사용자 인증 정보 > **OAuth 클라이언트 ID 만들기** > 유형 **웹 애플리케이션**.
4. **승인된 리디렉션 URI** 에 `https://<프로젝트 주소>.supabase.co/auth/v1/callback` 을 넣어요(Supabase 의 Google 설정 칸에 그대로 적혀 있어요).
5. 만들어지는 **Client ID** 와 **Client Secret** 을 복사해 둬요(Secret 은 저장소·채팅에 올리지 않아요).
6. 동의 화면을 '테스트' 상태로 두면 등록한 테스트 사용자만 들어와요. 선생님들이 쓰기 전에 **'프로덕션으로 게시'** 해요(email·profile 범위만 쓰면 따로 심사가 없어요).

**나. Supabase 쪽**

| 어디 | 무엇을 | 왜 |
|---|---|---|
| Authentication > Sign In / Providers > **Google** | 켜기, Client ID·Client Secret 붙여 넣기, **Skip nonce checks 는 끄기**(기본) | 선생님 로그인 길 |
| Authentication > **URL Configuration** | **Site URL** 을 올린 주소로, **Redirect URLs** 에 올린 화면 주소를 **그대로**(주소+경로, 예 `https://example.pages.dev/`)넣기. 시험 화면을 쓰면 그 주소도 | 화면은 `주소+경로` 로 돌아오라고 요청해요. 목록에 없으면 Supabase 가 Site URL 로 보내 로그인이 끝나지 않아요 |
| Authentication > Sign In / Providers | **Allow new users to sign up** 은 켜 두기 | 구글 로그인은 처음 들어올 때 사용자를 만들어요. 가입을 닫으면 새 선생님이 못 들어와요 |
| 같은 곳 | **Allow anonymous sign-ins 끄기**(기본 꺼짐) | 익명 사용자는 어차피 선생님 함수가 거절하지만, 쓸 일이 없어요 |
| Authentication > Rate Limits | 쓰임새에 맞게(구글 로그인은 메일 한도와 무관) | |
| Attack Protection(CAPTCHA) | **켜지 않기** | 화면이 아직 CAPTCHA 토큰을 보내지 않아서, 켜면 선생님 로그인이 막혀요 |

- 구글이 확인한 주소(`email_verified`)만 `email_confirmed_at` 이 채워져요. 서버 함수는 그 값이 있는 사용자만 선생님으로 쳐요(server/sql/02_functions.sql). 서버 SQL 은 바꿀 것이 없어요.
- 구글이 이름·프로필 사진을 `auth.users` 의 `raw_user_meta_data` 에 넣어 줘요. 우리는 **전자우편 주소만** 써요(PRIVACY.md).
- 화면은 PKCE 방식이에요: 구글로 갈 때 `code_challenge` 만 보내고, 돌아올 때 주소의 1회용 `?code=` 를 `code_verifier` 와 함께 POST 본문으로 보내 세션을 받아요. 토큰은 주소에 실리지 않고, `?code=` 는 읽자마자 주소창에서 지워요.
- 학교 구글 계정(Workspace)은 학교 관리자가 '외부 앱 접근'을 막아 둘 수 있어요. 그러면 화면이 안내하는 대로 개인 구글 계정으로 들어와요(그 학급은 '확인 전'이라 학교 순위에는 들어가지 않아요. 5번 참고).
- 구글 로그인 창으로 이동하는 것은 페이지 이동이라 보안 머리말(CSP)의 `connect-src` 와 무관하고, `form-action 'none'` 도 폼 제출만 막아서 그대로 둬도 돼요.
- 올린 화면의 **미리보기 창(iframe) 안에서는 구글 로그인이 열리지 않아요**(구글이 틀 안 로그인을 막아요). 올린 주소를 새 탭으로 열어 확인해요.

**시험 운영 동안은 가입을 닫아 두는 방법도 있어요.** Authentication > Sign In / Providers 의 "Allow new users to sign up"을 끄고,
쓸 선생님만 Authentication > Users 에서 손으로 넣어요(Auto Confirm 켜고). 그러면 모르는 사람이 선생님 계정을 만들 수 없어요.
※ **구글 로그인과 함께 쓸 때 주의**: 가입을 닫으면 처음 들어오는 선생님은 구글로도 못 들어와요. 미리 손으로 넣은 사용자(같은 전자우편)만 들어올 수 있어요. 잘 되는지는 실제 서버에서 확인해야 해요(LIVE_CHECK ⑥).

## 5. 확인된 선생님

확인된(verified) 선생님의 학급만 **학교 순위**에 들어가고, 같은 학교 다른 선생님의 '우리 학교' 화면에 나와요.
확인 전 선생님도 학급을 만들고 학생과 쓰는 데에는 아무 문제가 없어요.

**방법 1 — 도메인으로 저절로.** 교직원만 받는 전자우편 도메인을 넣어 두면 그 주소로 들어온 선생님은 저절로 확인돼요.

```sql
insert into mmk.verified_domains (domain, note) values ('<교육청-교직원-메일-도메인>', '○○교육청 교직원 메일');
```

- 도메인은 **직접 확인한 것만** 넣어요. 이 문서에 교육청 도메인을 적어 두지 않은 까닭은, 제가 목록을 확인하지 못해서예요(지어내지 않았어요).
- **학생도 주소를 받는 도메인은 넣지 마세요**(학교 구글 워크스페이스 등). 학생이 '확인된 선생님'이 될 수 있어요.
- `gmail.com` 같은 누구나 만드는 도메인도 넣지 않아요.

**방법 2 — 손으로.** 아는 선생님을 한 명씩 확인해요.

```sql
update mmk.teachers t set verified = true from auth.users u where u.id = t.uid and lower(u.email) = '<선생님 주소>';
```

되돌리기·멈춰 두기는 [SECURITY.md 의 "일이 났을 때"](SECURITY.md#6-일이-났을-때)에 있어요.

## 6. 화면 올리기

### 배포본 만들기

```bash
# 실제 서버에 이을 때 (키는 Publishable key 만. 관리 키를 넣으면 도구가 멈춰요)
MMK_SUPABASE_URL="https://<프로젝트>.supabase.co" MMK_SUPABASE_KEY="sb_publishable_…" \
  python3 tools/make_deploy.py --backend supabase

# 서버 없이 올릴 때
python3 tools/make_deploy.py
```

실제 서버에 이을 때는 **개인정보 처리방침**도 함께 넣어요([PRIVACY.md 12번](PRIVACY.md#12-처리방침-올리기)).

```bash
# 채운 처리방침 파일을 배포본에 싣기(dist/privacy.html) — 틀은 server/privacy_template.html
MMK_SUPABASE_URL="…" MMK_SUPABASE_KEY="…" python3 tools/make_deploy.py --backend supabase --privacy-file <채운 파일>

# 또는 학교 누리집에 올린 처리방침 주소 잇기(https 만)
MMK_SUPABASE_URL="…" MMK_SUPABASE_KEY="…" python3 tools/make_deploy.py --backend supabase --privacy-url https://<학교 누리집>/<처리방침>
```

- `dist/` 폴더가 생겨요(370여 개 파일, 15MB쯤). 시험·도구·서버 규칙·문서는 들어가지 않아요.
- `dist/js/config.js` 에 서버 주소와 공개용 키가 들어가요. 공개돼도 되는 값이에요.
- `dist/_headers` 에 보안 머리말(CSP·HSTS·틀 금지 등)이 들어가요. 보안 머리말의 `connect-src` 에는 방금 넣은 서버 주소 하나만 들어가요.
- 교실에서 배경음이 한꺼번에 울리는 것이 걱정되면 `--bgm off`, 저절로 나가는 시간은 학생 `--idle-min 20`, 선생님 `--teacher-idle-min 30`(분)으로 바꿔요. 0 은 끄기인데, 끄면 도구가 경고해요([SECURITY.md 5번](SECURITY.md#5-지키지-못하는-것알고-쓰기)의 11).
- 처리방침 파일에 채우지 않은 자리(`{{…}}`)나 스크립트·바깥 그림·입력 양식이 있으면 도구가 멈춰요. 서버에 이으면서 처리방침을 넣지 않으면 경고해요.
- 처리방침을 넣으면 학생 로그인 창·선생님 로그인 창·'내 기록' 아래에 '개인정보 처리방침' 링크가 생겨요.
- 올리기 전에 한 번 살펴요: `node tests/deploy_test.js` (로컬에서 머리말이 실제로 막는지까지 봄).

### 올리기

**Cloudflare Pages(권장).** `dist/` 폴더를 그대로 올려요(대시보드의 Pages > 직접 올리기, 또는 Wrangler). `_headers` 를 읽어 응답 머리말을 붙여 줘요.
**Netlify** 도 같은 `_headers` 를 읽어요.

**GitHub Pages(차선).** 응답 머리말을 정할 수 없어요. `<meta>` 로 넣은 보안 머리말과 틀 막기 스크립트는 듣지만, HSTS·`nosniff`·권한 끄기·`frame-ancestors` 는 빠져요.
GitHub 도움말도 Pages 를 비밀번호 같은 민감한 처리에 쓰지 말라고 해요. 학생 로그인을 켠다면 Cloudflare Pages 를 권해요.

주소를 정하면(예: `https://<이름>.pages.dev` 또는 내 도메인) Supabase 의 Site URL 도 그 주소로 맞춰요.

## 7. 올린 뒤 점검표

학생에게 열기 전에 차례대로 해요. `URL`·`KEY`·`SITE` 는 내 값으로 바꿔요.

```bash
URL="https://<프로젝트>.supabase.co"; KEY="sb_publishable_…"; SITE="https://<올린 주소>"
H=(-H "apikey: $KEY" -H "Authorization: Bearer $KEY" -H "Content-Type: application/json")
```

**가. 화면과 머리말**

- [ ] `curl -sI "$SITE/" | grep -i -E "content-security-policy|strict-transport|x-frame|x-content-type|referrer-policy|permissions-policy"` — 여섯 가지가 모두 보임(GitHub Pages 면 안 보이는 것이 정상)
- [ ] 휴대폰·태블릿·컴퓨터에서 첫 화면이 뜨고, 개발자 도구 Console 에 CSP 오류가 없음
- [ ] 놀이 한 판, 배경음, 순위표 창이 열림
- [ ] 로그인 창의 '개인정보 처리방침'을 누르면 새 탭에 처리방침이 열리고, 내용이 실제 설정(보관 기간·맡긴 회사)과 같음

**나. 서버의 문이 잠겨 있는지**

- [ ] 표를 직접 못 읽음: `curl -s "$URL/rest/v1/students?select=*" "${H[@]}"` 와 `curl -s "$URL/rest/v1/students?select=*" "${H[@]}" -H "Accept-Profile: mmk"` — 둘 다 오류(자료가 나오면 안 됨)
- [ ] 선생님 함수는 로그인 없이 못 부름: `curl -s -X POST "$URL/rest/v1/rpc/mmk_classes" "${H[@]}" -d '{}'` — 401/403(권한 없음)
- [ ] 학생 함수는 대답함: `curl -s -X POST "$URL/rest/v1/rpc/mmk_login" "${H[@]}" -d '{"code":"ZZZZZZ","num":1,"pin":"0000"}'` — `{"err":{"code":"bad","left":4}}`
- [ ] SQL Editor: `select count(*) from information_schema.role_table_grants where table_schema = 'mmk' and grantee in ('anon','authenticated','PUBLIC');` — 0
- [ ] SQL Editor: `select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'mmk' and c.relkind = 'r' and not c.relrowsecurity;` — 0

**다. 방문자 주소를 제대로 받는지** (횟수 한도가 여기에 달려 있어요)

- [ ] 위의 틀린 로그인을 한 번 보낸 뒤: `select k, win, n from mmk.rate where k like 'lf:ip:%' order by win desc limit 5;` — **내 진짜 인터넷 주소**가 적혀 있음(`lf:ip:?` 이거나 Supabase 쪽 주소면 안 됨)
- [ ] 가짜 머리말을 붙여 한 번 더: `curl -s -X POST "$URL/rest/v1/rpc/mmk_login" "${H[@]}" -H "X-Forwarded-For: 203.0.113.9" -d '{"code":"ZZZZZZ","num":2,"pin":"0000"}'` 뒤 같은 조회 — **여전히 내 진짜 주소**여야 해요.
  `203.0.113.9` 가 적히면 주소를 속여 한도를 피할 수 있다는 뜻이에요. 그때는 학생에게 열지 말고 `mmk.ip()`(02_functions.sql)가 읽는 머리말을 고쳐야 해요.

**라. 끝에서 끝까지**

- [ ] 선생님: '구글로 로그인' → 구글 계정 고르기 → 돌아와 학급 관리가 열림(주소에 `code=` 가 남지 않음). 로그인 창에서 취소하면 안내
- [ ] 학급 만들기(학교 찾기 포함) → 비밀번호 카드가 보임. **60명 학급**도 만들기·'비밀번호 새로'가 몇 초 안에 끝남(시간 제한 8초)
- [ ] 다른 기기에서 학생 로그인 → 한 판 → 선생님 '학생 목록'에 보임 → 순위표에 숫자가 오름
- [ ] 틀린 비밀번호 5번 → 잠김 안내 → 선생님이 '새 비밀번호' → 바로 풀림
- [ ] 학생 목록의 '초기화'로 한 번호의 기록이 사라짐(번호는 남음)
- [ ] 선생님 화면을 켜 둔 채 30분 넘게 두면(놀이만 하거나 다른 탭을 보는 것은 '쓰는 것'이 아님) 로그인 창으로 바뀌고 "로그인이 저절로 풀렸어요" 안내가 뜸
- [ ] 접속기록이 쌓임: `select at at time zone 'Asia/Seoul' as 때, left(email, 2) as 누구, ip, act, code, num from mmk.tlog order by at desc limit 10;` — 방금 한 일(open·class_create·roster·pin_reset·student_clear …)이 보이고 `ip` 가 **내 진짜 주소**임
- [ ] 선생님 '계정 지우기' → Authentication > Users 에서도 사라짐(안 사라지면 그 사용자를 손으로 지워요 — 서버 함수에 `auth.users` 를 지울 권한이 없는 경우). 접속기록에는 `teacher_delete` 가 남아 있음
- [ ] 손님으로 게임 하나를 열고 오른쪽 위 확성기(제보하기) → 하나 골라 보내기 → "고마워요" → `select at at time zone 'Asia/Seoul', kind, msg, ctx->>'game', ctx->>'key' from mmk.reports order by id desc limit 3;` 에 보임
- [ ] `select * from mmk.cfg order by k;` 의 값이 [SECURITY.md 의 한도 표](SECURITY.md#3-무엇을-어떻게-막나)와 같음

**마. 기록(로그)에 비밀번호가 남지 않는지**

- [ ] SQL Editor: `show log_statement;` 가 `none` 또는 `ddl` 인지, `show log_min_duration_statement;` 가 `-1`(꺼짐)인지 봄
- [ ] 둘 중 하나라도 다르면(모든 문장이나 느린 문장을 기록하는 설정이면) 요청 본문(비밀번호 4자리 포함)이 기록에 남을 수 있어요. 그때는 `alter role authenticator set log_parameter_max_length = 0;` 을 돌려요(`anon`·`authenticated` 에도 같이). ※ 이 설정이 Supabase 에서 그대로 듣는지는 확인하지 못했어요. 바꾼 뒤 로그인 한 번 하고 Logs 에서 직접 찾아봐 주세요.
- [ ] Logs 에서 방금 한 로그인 요청을 찾아 주소(URL)와 본문에 비밀번호·토큰이 보이지 않는지 봄

**바. 치우기 예약**

- [ ] Integrations > Cron(또는 Database > Extensions 에서 `pg_cron`)을 켠 뒤 `04_cron.sql` 끝의 두 줄을 돌림:

```sql
select cron.schedule('mmk-cleanup', '17 18 * * *', 'select mmk.cleanup()');   -- 날마다 한국 시간 새벽 3시 17분
select cron.schedule('mmk-cron-log', '27 18 * * 0', $$delete from cron.job_run_details where end_time < now() - interval '14 days'$$);
```

- [ ] 한 번 손으로 돌려 봄: `select mmk.cleanup();` — 지운 줄 수가 JSON 으로 나옴(`sessions`·`rate`·`login_fail`·`plays`·`classes`·`reps`·`tlog`)
- [ ] 다음 날 `select jobname, status, start_time from cron.job_run_details j join cron.job using (jobid) order by start_time desc limit 5;` 에 성공 기록

**사. Supabase 의 Security Advisor** 를 열어 봐요. 아래는 뜻한 대로라 그냥 둬도 돼요(12-21 시험 프로젝트에서 확인: 오류 0, 경고 42 = 아래 넷의 합, 알림 16).

- `mmk` 표에 "RLS 는 켜졌는데 정책이 없음": 일부러 그래요(정책 없음 = 바깥에서는 모두 거절).
- `mmk` 의 작은 도우미 함수 몇 개에 "search_path 가 정해지지 않음": 바깥에서 부를 수 없는 비공개 스키마의 함수이고, 바깥 문(`public.mmk_*`)이 `search_path` 를 비운 채로만 불러요.
- "Public Can Execute SECURITY DEFINER Function"(0028) 8개: 학생·손님용 바깥 문 `mmk_board`·`login`·`logout`·`play`·`pull`·`push`·`report`·`resume`. 로그인 없이 불러야 하는 문이라 일부러 열어 뒀고, 함수 안에서 학생 토큰·횟수 한도로 막아요. **선생님 문이 이 목록에 끼어 있으면 안 돼요.**
- "Signed-In Users Can Execute SECURITY DEFINER Function"(0029) 20개: 바깥 문 전부. 선생님 문은 함수 안에서 `auth.uid()` 로 주인을 확인해요.
- "Leaked Password Protection Disabled": 비밀번호 로그인을 쓰지 않아서(선생님은 구글) 상관없어요.
- 그 밖의 경고(특히 `public` 에 내가 모르는 표·함수가 보인다, 표가 바깥에 열려 있다)는 그냥 넘기지 마세요.

## 8. 운영

**무료 요금제로 쓸 때 알아 둘 것**

| 무엇 | 내용 | 할 일 |
|---|---|---|
| 프로젝트가 멈춤 | 일주일쯤 쓰임이 적으면 저절로 멈춰요(미리 메일이 와요). 방학 뒤 첫 수업에 로그인이 안 될 수 있어요 | 개학 전에 대시보드에서 되살리고 [7번 점검표](#7-올린-뒤-점검표)의 '나'를 한 번. 되살릴 수 있는 기간은 자료마다 달라요(90일이라는 글과 1년이라는 글이 있음 — 확인 필요) |
| 자동 백업 없음 | 프로젝트를 지우면 되돌릴 수 없어요 | 달마다, 그리고 큰 변경 전에 내려받기(아래) |
| 기록 보관 1일 | 일이 난 뒤 하루가 지나면 서버 기록이 없어요 | 이상한 일은 그날 Logs 에서 확인 |
| 저장 공간 500MB | 올린 판 낱낱(`mmk.plays`)이 가장 커요. 어림으로 한 학급이 넉 달에 3MB쯤 | `90_analysis.sql` 의 F4 로 크기 보기. 커지면 `update mmk.cfg set v = 30 where k = 'keep_plays_days';` (순위표는 날짜별 모음만 써서 그대로예요) |

**내려받기(백업).** 학생 기록이 들어 있으니 내려받은 파일도 개인정보예요. 암호를 건 곳에 두고, 필요 없어지면 지워요.

```bash
pg_dump "<이음 문자열>" --schema=mmk --no-owner --no-privileges -f mmk_$(date +%Y%m%d).sql
```

**살펴보기.** `server/sql/90_analysis.sql` 을 SQL Editor 에 한 덩어리씩 붙여 돌려요(읽기만 해요). 달마다 한 번:

- F1·F2: 잠긴 번호가 유난히 많은 학급, 횟수 한도에 자주 걸리는 주소 → 장난·공격 낌새
- F3: 학급·판이 유난히 많은 선생님 → 순위표를 노린 가짜 학급 낌새([SECURITY.md](SECURITY.md#6-일이-났을-때))
- F4: 표 크기
- G1: 확인 전 선생님의 도메인 → 확인 도메인에 더할지 판단
- **H1~H3: 선생님 접속기록 점검.** 지우기·비밀번호 새로 만들기가 유난히 많은 사람, 한밤의 지우기, 기록이 쌓인 양을 봐요.
  「개인정보의 안전성 확보조치 기준」 제8조는 접속기록을 1년 이상 보관하고 **점검 주기를 정해 지키라**고 해요. 돌린 날짜와 본 결과(이상 없음 등)를 학교 양식에 적어 두세요([PRIVACY.md 10번](PRIVACY.md#10-안전조치-고시와-맞대-보기)).
  접속기록은 400일 뒤에 저절로 지워져요(`keep_tlog_days`. 365 보다 작게 넣어도 365일은 지켜요). 어림으로 선생님 한 명이 하루에 1KB 안쪽이에요.

**열쇠와 계정**

- 화면에 들어간 공개용 키는 공개돼도 돼요. 그래도 바꾸고 싶으면 새 키로 배포본을 다시 만들어 올린 뒤 옛 키를 없애요.
- 예전 방식의 `anon`·`service_role` 키는 없어질 예정이에요(2026년 말이라는 글과 2027년 초라는 글이 있어요 — 확인 필요). 새 프로젝트는 Publishable key 를 쓰면 영향이 없어요.
- Supabase·Cloudflare·Google Cloud 계정에는 모두 2단계 인증을 켜요. 함께 관리하는 사람은 꼭 필요한 만큼만.

**새 학년도.** 학급은 만든 지 550일이 지나면 저절로 통째로 지워져요(`keep_class_days`). 3월에는 새 학급을 만들고, 지난 학급은 선생님이 '지우기'로 바로 지우는 것을 권해요.
처리방침에 "학년도가 끝나면 지운다"고 적었다면 그대로 해야 해요. 학년 말에 할 일은 [PRIVACY.md 8번](PRIVACY.md#8-보관-기간과-지우기)에 있어요.

**조절값 바꾸기.** 서버를 다시 올리지 않고 바꿀 수 있어요. 예: `update mmk.cfg set v = 200 where k = 'ip_fail_per_10m';` 전체 목록은 `select * from mmk.cfg order by k;`

**서버 규칙을 고쳤을 때.** 로컬에서 `server/test/run.sh` 가 모두 통과한 뒤, 바뀐 SQL 파일을 [3번](#3-sql-올리기) 차례대로 다시 돌려요(다시 돌려도 되게 썼어요). 그 뒤 점검표의 '나'·'라'.

**12-17 두 탭 고침(경험치가 줄어드는 올리기는 `stale`).** 바뀐 SQL 은 `02_functions.sql` 의 `mmk.push` 하나예요(주고받는 꼴은 그대로). 화면(`js/account.js`·`js/me.js`)과 어느 쪽을 먼저 올려도 돼요: 판 번호 고침 뒤의 화면은 `stale` 을 받으면 합쳐 다시 올리고, 새 화면은 이 규칙이 없는 서버에서도 예전처럼 돌아요(이 둘은 코드로 따져 본 것이고, 따로 돌려 보지는 않았어요). 로컬에서 바로 아래 판 번호 고침의 두 차례(화면 먼저·SQL 먼저)를 새 SQL 로 다시 돌려 봤어요(기록이 줄지 않음). 아직 판 번호 고침 전의 서버라면 아래 차례대로 01 → 02 → 03 을 돌리면 이것도 함께 올라가요.

### 12-17 고침(기록 묶음의 판 번호)을 이미 운영 중인 서버에 올리는 차례

이 고침은 서버(SQL)와 화면(`js/account.js`·`js/backend-supabase.js`)이 주고받는 꼴이 함께 바뀌어요. 그래서 **차례가 정해져 있어요.**

1. **SQL 을 먼저: `01_schema.sql` → `02_functions.sql` → `03_api.sql` 을 한 번에 이어서** 돌려요(셋 다. 04·05 는 바뀐 것이 없으면 건너뛰어도 돼요).
   - 01 이 `mmk.students.bundle_rev` 칸을 더하고, **기록 묶음이 이미 있는 줄의 판 번호를 1로** 올려요(`bundle_rev = 0 and bundle is not null` → 1). 0 으로 두면 기록이 빈 기기가 '맞는 판 번호 0'으로 올려 옛 기록을 통째로 덮을 수 있어요.
   - 02·03 이 예전 두 칸짜리 올리기 함수(`mmk.push(text, jsonb)`·`public.mmk_push(text, jsonb)`)를 지우고 `base` 를 받는 새 함수를 만들어요.
2. **그다음 바로 화면 파일**을 올려요([6번](#6-화면-올리기)). 사이를 길게 두지 않아요.
3. 확인해요.
   - `select p.oid::regprocedure from pg_proc p where p.proname = 'mmk_push';` → `mmk_push(text,jsonb,integer)` 한 줄
   - `select count(*) from mmk.students where bundle is not null and bundle_rev = 0;` → 0
   - 학생 기기 하나에서 새로 고친 뒤 로그인 → 한 판 → 다른 기기에서 로그인해 기록이 그대로인지

**SQL 과 화면 사이(옛 화면 + 새 SQL)에 생기는 일.** 열려 있던 옛 화면은 새로 고치기 전까지 옛 화면이에요.
- 옛 화면의 기록 묶음 올리기는 새 서버 함수를 찾지 못해 실패해요. 기록은 그 기기에 남아 있다가 새 화면이 되면 서버 것과 합쳐 올라가요(서버 기록은 줄지 않아요). 판·순위표를 올리는 바깥 문(`mmk_play` 등)은 이름과 받는 값이 그대로예요(옛 화면으로 판 올리기를 직접 돌려 보지는 않았어요).
- 그사이 옛 화면으로 **새로** 로그인한 기기는 받은 답(`{ bundle, rev }`)을 내 기록으로 잘못 읽어 내 기록이 비어 보여요. 서버 기록은 그대로이고, 새 화면이 되면 `bundle`·`rev` 라는 이름의 키는 빼고 서버 것과 합쳐요.
- 로컬에서 a460693 의 SQL·화면으로 두 차례를 모두 재현해 봤어요(이 차례에서는 기록이 줄지 않음).

**거꾸로(새 화면 + 옛 SQL)는 피해요.** 이 고침 전의 화면은 옛 서버의 받기 답을 판 번호 없는 새 꼴로 잘못 읽고 빈 사본으로 서버 기록을 덮을 수 있었어요(로컬 재현: 경험치 5000 → 50). 지금 화면은 받기 답이 `{ bundle, rev }` 꼴이 아니면 '서버를 새로 맞추는 중이에요. 조금 뒤에 다시 들어와 주세요.' 로 로그인을 멈추고 기기에 아무것도 적지 않아요. 그래도 그동안 학생이 로그인하지 못하니 SQL 이 먼저예요.

**PostgREST 의 함수 목록(schema cache).** 함수를 지우고 새로 만들면 PostgREST 가 목록을 다시 읽어야 새 함수를 찾아요. Supabase 는 SQL Editor 에서 바꾼 것을 저절로 다시 읽는다고 알고 있지만 **확인 필요**예요. SQL 을 돌린 뒤 화면에서 올리기가 "함수를 찾을 수 없음"(PGRST202)으로 실패하면 SQL Editor 에서 `notify pgrst, 'reload schema';` 를 한 번 돌려요.

**브라우저에 남은 옛 화면 파일.** 배포한 뒤 학생 기기가 새 `js/account.js` 를 바로 받는지(Cloudflare Pages 의 캐시 머리말)는 **확인 필요**예요. 교실에서는 올린 뒤 기기마다 한 번 새로 고치게 안내해요.

**접을 때.** [SECURITY.md 의 "일이 났을 때"](SECURITY.md#6-일이-났을-때) 마지막 줄.

## 9. 실제 서버에서 아직 확인하지 못한 것

로컬 시험으로는 알 수 없어서 [7번 점검표](#7-올린-뒤-점검표)에 넣어 둔 것들이에요.
**어떤 차례로, 무엇을 넣고, 무엇이 나오면 되는지는 [LIVE_CHECK.md](LIVE_CHECK.md)에 있어요(결과 적는 표 포함).**
터미널 점검은 `server/live_check.sh`, SQL Editor 조회는 `server/sql/91_live_check.sql` 로 묶어 뒀어요(둘 다 읽기만 해요).

| 무엇 | 왜 걱정인가 | 점검표 |
|---|---|---|
| 방문자 주소 머리말(`cf-connecting-ip`·`x-forwarded-for`)이 함수까지 오는지, 속일 수 있는지 | 주소별 횟수 한도의 바탕 | 다 |
| 공개용 키를 `Authorization: Bearer` 에도 실어 보내는 꼴을 서버가 받는지 | 화면이 그렇게 보내요(Supabase 라이브러리와 같은 꼴) | 나 |
| 함수 주인(`postgres`)이 `auth.users` 에서 사용자를 지울 수 있는지 | 선생님 '계정 지우기'. 안 되면 학급·기록만 지워지고 계정은 남아요 | 라 |
| `ko-x-icu` 정렬 규칙이 있는지 | 없으면 `01_schema.sql` 이 멈춤 | 3번 |
| SQL 을 바꾼 뒤 PostgREST 가 함수 목록을 저절로 다시 읽는지, 학생 기기가 새 화면 파일을 바로 받는지 | 12-17 고침을 올리는 사이 올리기 실패가 길어질 수 있음 | 8번 올리는 차례 |
| 시간 제한(로그인 없는 요청 3초·로그인한 요청 8초) 안에 60명 학급의 비밀번호 해시 만들기가 끝나는지 | 로컬에서는 1초 안쪽 | 라 |
| 서버 기록 설정 기본값 | 비밀번호가 기록에 남지 않게 | 마 |
| 구글 로그인(처음 들어오는 선생님의 사용자 만들기) | 가입을 닫아 두면 새 선생님이 못 들어와요(미리 넣은 사용자만) | 4번 |
| Security Advisor 가 무엇을 알리는지 | 뜻한 것과 아닌 것을 가리기 | 사 |
| 선생님 저절로 나가기 때 서버 쪽 로그아웃(`/auth/v1/logout?scope=local`)이 듣는지 | 안 들어도 이 기기의 로그인 정보는 지워져요. 서버의 접속 토큰은 길어도 1시간 뒤 끝남 | 라 |
| 접속기록의 인터넷 주소가 진짜 방문자 주소인지 | 방문자 주소 머리말과 같은 문제 | 다·라 |
| Table Editor 에서 `mmk` 스키마의 `reports` 표가 보이는지 | 제보를 읽는 길. 안 보이면 SQL Editor 에서 `server/sql/90_analysis.sql` 의 R 로 읽어요 | 라 |

**12-19 시험 프로젝트 결과**(자세한 것은 [LIVE_CHECK.md 결과 표](LIVE_CHECK.md#결과-적는-표)):

- **됨**: `ko-x-icu` 정렬 규칙, 서버 기록 설정 기본값·시간 제한(anon 3초·authenticated 8초), 공개용 키를 Bearer 에도 싣는 꼴(apikey 만도 됨), 방문자 주소 머리말(함수까지 오고, X-Forwarded-For 첫 칸으로 못 속임, 가짜 CF-Connecting-IP 는 403), 구글 로그인(GitHub Pages 시험 화면), 60명 학급 만들기(약 2초), 접속기록의 주소(진짜 방문자 주소), Security Advisor(뜻한 것뿐, 12-21), Table Editor 에서 `mmk.reports` 읽기, 저절로 나가기 때 서버 쪽 로그아웃(12-21). SQL 01~05·학교 목록이 오류 없이 올라감.
- **아직**: 계정 지우기, 함수 목록 다시 읽기·화면 캐시, '비밀번호 새로' 시간.

## 참고한 문서(2026-12-15 에 읽음)

- Supabase 문서: API keys, Securing your API, Row Level Security, Database functions, Auth(Login with Google·Redirect URLs·PKCE·Rate limits·Sessions), Cron, Platform(Regions·Backups·Pausing·Logs), Pricing — https://supabase.com/docs
- PostgREST 문서(함수 부르기·요청 머리말·오류) — https://docs.postgrest.org
- PostgreSQL 문서(pgcrypto·CREATE FUNCTION·Row Security·runtime-config-logging) — https://www.postgresql.org/docs/
- Cloudflare Pages: Headers(`_headers`) — https://developers.cloudflare.com/pages/configuration/headers/
- GitHub Pages 도움말(머리말 설정 없음·민감한 처리에 쓰지 말 것) — https://docs.github.com/pages
