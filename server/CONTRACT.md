# 서버 계약서 (화면 ↔ 서버가 주고받는 꼴)

화면(`js/account.js`, `js/me.js`, `js/board.js`)은 **백엔드 객체 하나**만 불러요.
지금은 `MockBackend`(이 브라우저 안에서 서버 흉내, `js/account.js`)가 기본이고,
배포 때는 같은 꼴의 `SupabaseBackend`(`js/backend-supabase.js`)로 바꿔 끼워요(`js/config.js`의 `backend: "supabase"`).
두 백엔드는 **이 문서의 함수 꼴·뜻·오류를 똑같이** 지켜야 해요. 화면 코드는 어느 쪽인지 몰라도 돼요.

- 모든 함수는 Promise 를 돌려줘요.
- 실패하면 `Error` 로 reject. `err.message` 는 **아이에게 그대로 보여 줄 한국어 문장**, `err.code` 는 아래 기계용 코드.
  - 실제 서버의 함수(`public.mmk_*`, server/sql/03_api.sql)는 예외를 내지 않고 `{"ok": 값}` 또는 `{"err": {"code", "left"?, "wait"?, "msg"?}}` 를 돌려줘요
    (예외를 내면 '틀린 횟수 세기'까지 되돌려져서). `js/backend-supabase.js` 가 이것을 위의 `Error` 꼴로 바꿔요. 문장은 화면 쪽(`js/account.js` 의 MSG)에 한 벌만 둬요.
- 날짜·기간은 모두 **한국 시간(Asia/Seoul)** 기준.
- 이름·전화번호·이메일 등 학생 개인 정보는 어떤 함수로도 주고받지 않아요(학급 코드 + 번호 + 비밀번호 4자리만).

## 오류 코드

| code | 뜻 | 덧붙는 값 |
|---|---|---|
| `bad` | 학급 코드·번호·비밀번호가 맞지 않음(어느 것이 틀렸는지 알려 주지 않음) | `left`: 잠기기까지 남은 횟수(없을 수 있음) |
| `locked` | 여러 번 틀려 잠김 | `wait`: 다시 해 볼 수 있을 때까지 초(2시간이 넘으면 화면은 "선생님께 새 비밀번호를 받아요"라고 알림) |
| `auth` | 로그인이 필요하거나 세션이 끝남(선생님·학생) | |
| `forbidden` | 내 것이 아닌 학급·학생을 건드림 | |
| `limit` | 너무 자주·너무 많이(학급 수, 요청 횟수, 묶음 크기) | `wait`: 초(있을 때만) |
| `invalid` | 값의 꼴이 틀림 | |
| `net` | 서버에 닿지 못함 | |
| `stale` | 기록 묶음을 올리는데 내가 아는 판 번호(base)가 서버의 것과 다름(그사이 다른 기기가 올림) | `bundle`·`rev`: 지금 서버의 묶음과 판 번호 |

## 자료 꼴

```js
School  = { id: "B000005274",        // 공공데이터(전국초중등학교위치표준데이터)의 학교ID. 목록에 없어 직접 쓴 학교는 "X" 로 시작하고 custom: true
            name: "서경초등학교", sido: "충청북도", sgg: "청주시 흥덕구", custom?: true }
            // 학교 목록은 data/schools.js(화면용)와 같은 자료. 서버용 CSV 는 `node tools/schools/seed.js` 로 뽑아요(id,name,sido,sgg,lv)
Class   = { code: "Q7M2KD",          // 학급 코드 6자(ABCDEFGHJKLMNPQRSTUVWXYZ23456789)
            school: School | null,
            grade: "5",              // 직접 쓴 글자 0~8자: "5", "5~6", "특수" … (비어도 됨)
            name: "3",               // 직접 쓴 글자 1~12자: "3", "가람", "누리반", "도움반" …
            label: "5학년 3반",      // 화면에 보일 이름(서버가 만들어 줌. 규칙은 아래)
            size: 24,                // 번호 1..size
            board: true,             // 순위표에 우리 학급을 넣을지
            year: 2026,              // 학년도(3월~다음 해 2월)
            at: 1765760000000 }      // 만든 때(ms)
Acct    = { uid: "Q7M2KD-7", code, num, className: Class.label, school: { id, name } | null,
            gen: 0,                  // 기록 세대 번호. 선생님이 이 번호의 기록을 지울 때마다 1씩 커짐(아래 clearStudent)
            token?: "…", exp?: ms }  // token·exp 는 실제 서버만. 화면은 mmk.acct(기기 설정)에 그대로 저장
Play    = { id: "k3f9…",             // 화면이 만든 판 id(16자 이상 무작위). 같은 id 를 두 번 올려도 한 번만 셈(멱등)
            at: 1765760000000,       // 끝난 때(화면 시계, ms). 서버는 48시간 넘게 옛날이거나 미래면 받은 때로 고쳐 씀
            game: "find", kind: "pos",       // 놀이 id [a-z0-9]{1,16}, 묶음 [a-z]{1,8}
            atlas: "korea", lv: 1,   // 지도 [a-z0-9]{1,16}("korea"·"world"·"dong11" …), 단계 0~9
            n: 10, ok: 9, first: 7,  // 문제 수, 맞힘, 한 번에 맞힘 (0 ≤ first ≤ ok ≤ n ≤ 1000. '전부' 를 고르면 수백 문제가 될 수 있음)
            fill: null | { found, total },   // 빈 지도 채우기만 (0 ≤ found ≤ total ≤ 1000, total ≥ 1). 이때 n·ok·first 는 0
            quit: false, retry: false, team: false, daily: false,
            ms: 93000,               // 걸린 시간
            g: ["11"], u: ["11110"] }// 이번 판에 맞힌 묶음(시도·대륙)·단위(시군구·나라) 코드. 각각 최대 300개, 코드는 [A-Za-z0-9_-]{1,12}
                                     // 화면은 atlas 가 "korea"·"world" 일 때만 보냄(읍면동 지도는 빈 배열). 서버도 그 둘만 '함께 찾은 곳'에 모음
```

### 학급 이름표(label) 만드는 규칙 — 두 백엔드가 똑같이
`grade`·`name` 은 앞뒤 공백을 떼고, 줄바꿈·꺾쇠(<>)는 지워요.
- 학년: 비면 없음. 숫자·물결·가운뎃점·쉼표·하이픈으로만 되어 있으면(`^[0-9~·,\-\s]+$`) 뒤에 "학년"을 붙임("5" → "5학년", "5~6" → "5~6학년"). 그 밖에는 쓴 그대로("특수", "돌봄").
- 학급: 숫자로만 되어 있으면 뒤에 "반"("3" → "3반"). "반"·"학급"·"교실"로 끝나면 그대로("누리반"). 그 밖에는 뒤에 "반"("가람" → "가람반").
- label = 학년 표기 + " " + 학급 표기 (학년이 없으면 학급 표기만).

## 학생

```
studentLogin(code, num, pin)  → Acct
resume(acct)                  → void     // 페이지를 다시 열었을 때 저장해 둔 Acct 로 세션을 되살림(시험용은 아무 일도 안 함)
studentLogout()               → void     // 세션 끊기(서버의 토큰을 지움). 실패해도 화면은 나감
pull(uid)                     → { bundle: {…} | null, rev: n }   // 내 기록 묶음 { 키: 값 } 과 그 판 번호(0부터, 올릴 때마다 +1)
push(uid, bundle, base)       → { rev }             // 통째로 올림. 최대 256KB(넘으면 limit). base = 내가 마지막으로 받은(올린) rev
                                                    //   서버의 rev 와 같을 때만 받고 rev+1. 다르면(base 가 없어도) stale 에 { bundle, rev }(지금 서버 것)를 실어 줌. 아무것도 바꾸지 않음
submitPlay(uid, play)         → { xp, day } | null  // 한 판 올리기. xp 는 서버가 다시 셈한 '판 경험치'
```

- `studentLogin` 실패: `bad`(코드 없음·번호 범위 밖·비밀번호 틀림을 **구분하지 않음**), `locked`.
  - 잠금: 같은 학급·번호로 5번 연달아 틀리면 5분, 그 뒤로 틀릴 때마다 두 배(최대 1시간). 맞게 들어오면 틀린 횟수가 지워져요.
  - 긴 잠금: **20번 연달아** 틀리면 하루(86,400초) 동안 잠겨요. 4자리 비밀번호를 끝없이 찍어 보지 못하게 하려는 거예요.
    장난으로는 닿기 어려워요(잠금을 기다려 가며 12시간쯤 걸림). 선생님이 비밀번호를 새로 만들면 어느 잠금이든 바로 풀려요.
  - 잠긴 동안에는 맞는 비밀번호도 `locked`. 없는 학급 코드·없는 번호로 틀려도 똑같이 세고 똑같이 대답해요(있는지 없는지 드러나지 않게).
  - 실제 서버는 여기에 더해 같은 인터넷 주소(IP)에서 10분 동안 100번 넘게 틀리면 그 주소를 잠깐 쉬게 해요(`limit` + `wait`). 자세한 것은 server/SECURITY.md.
- 세션: 실제 서버는 `token`(무작위 256비트)을 돌려주고 서버에는 해시만 둬요. `exp` 가 지나면 `auth`. 학생용 함수는 모두 이 토큰이 있어야 돼요.
- `push` 의 묶음은 화면이 쓰는 저장 값 그대로라 **서버는 믿지 않아요**(개인 화면 복원용). 순위표는 `submitPlay` 로 올라온 판만으로 셈해요.
- **판 번호(rev)와 두 기기.** 한 학생이 기기 두 대를 쓰면, 앞 기기에 남은 옛 사본(나가기를 안 누르고 떠나 저절로 나가기로 올라가는 것, 못 올린 채 다시 로그인한 것)이
  서버의 새 기록을 통째로 덮어쓸 수 있었어요. 그래서 `push` 는 화면이 아는 번호(`base`)가 서버 번호와 같을 때만 받아요.
  - 실제 서버는 `update … set bundle_rev = bundle_rev + 1 … where … and bundle_rev = base` 한 문장으로 견주고 바꿔요. 둘이 같은 `base` 로 동시에 올려도 하나만 되고, 다른 하나는 `stale`.
  - `stale` 을 받으면 화면(`js/account.js` 의 `pushNow`)이 지금 사본과 서버 묶음을 **합친 뒤**(`ACCOUNT.merge`) `base = rev` 로 다시 올려요(많아야 3번). 로그인할 때 못 올린 사본이 있으면 받은 묶음과 합쳐서 올려요.
  - 합치기는 '늘기만 하는' 규칙이라(경험치·판 수는 큰 쪽, 날짜별 횟수는 키마다 큰 쪽, 도전과제·도감·맞힌 곳은 합집합, 최고 기록은 좋은 쪽) 몇 번을 합쳐도 같고, 올린 것이 서버에 닿았는데 답만 못 받았어도 숫자가 부풀지 않아요.
  - **한계**: 두 기기에서 **따로** 쌓인 경험치·판 수는 더하지 않고 큰 쪽으로 맞춰요(작은 쪽에서 쌓은 만큼은 내 기록 창에서 빠짐). 순위표는 판으로 따로 세서 상관없어요.
  - `clearStudent` 는 rev 도 +1(옛 기기가 아는 번호가 다시 맞지 않게), `deleteClass` 는 학생과 함께 지워요.
  실제 서버는 한 학급 학생들의 묶음을 모두 더한 크기도 3MB 를 넘지 못하게 해요(`limit`).
  실제 서버는 올리기는 한 학생이 한 시간에 240번, 내려받기(`pull`)는 120번까지만 받아요(넘으면 `limit` + `wait`). 화면은 보통 한 시간에 몇 번만 써요.
- `g`·`u` 의 코드: 실제 서버는 지도 자료에 **진짜 있는 코드만** '함께 찾은 곳'에 모아요(server/sql/05_codes.sql). 시험용은 꼴만 살펴요.

### 판 경험치(서버가 다시 셈) — `js/progress.js` 의 `game()` 과 같은 규칙
1. 바탕: `fill` 이면 `min(150, round(found/total*100) + min(50, found))`, 아니면 `min(150, ok*8 + first*4)`. `team` 이면 `min(바탕, 40)`.
   - 여기의 `round` 는 **정수로만** 셈해요(소수 계산은 언어마다 끝자리가 달라질 수 있어서): `(found × 200 + total)` 을 `(2 × total)` 로 나눈 몫(0.5 는 올림).
2. `quit` 이 아니고 문제가 있었으면 +20(끝까지 함).
3. `quit`·`retry` 가 아니고 이 학생이 이 `game` 을 **처음** 끝낸 판이면 +30.
4. `quit`·`retry` 가 아니고 `daily` 이며 이 학생이 그날 처음 끝낸 오늘의 문제면 +50.
5. `retry` 면 합의 반. 아니면서 그날 이 `game` 을 이미 4판 끝냈으면(`quit`·`retry` 아닌 판만 셈, 5판째부터) 합의 반.
   - 반은 `(합 + 1)` 을 2 로 나눈 몫(홀수면 올림: 75 → 38).
6. 도전과제 보상은 순위표에 넣지 않아요.
- 받지 않는 판(`invalid`): 범위를 벗어난 값, `ms < n × 300`(너무 빠름. `fill` 판은 `ms < found × 300`).
- 하루에 한 학생이 올릴 수 있는 판은 300개(넘으면 `limit`). 실제 서버는 한 선생님의 학급 전체에서 하루 30,000판도 넘지 못하게 해요(가짜 학급으로 저장 공간을 채우는 것 막기).
  판과 판 사이 간격은 따지지 않아요
  (인터넷이 끊겼다가 이어지면 화면이 모아 둔 판을 한꺼번에 올림. 하루 센 경험치가 500 에서 멈추므로 몰아 올려도 얻는 것이 없음).
- 같은 `id` 를 다시 올리면 처음 셈한 값을 그대로 돌려줘요(새로 셈하지 않음).

## 순위표

학생 개인 순위는 없어요. 학급·학교 단위만 보여 줘요.

```
board(q) → BoardResult
  q = { view: "class" | "school" | "schools",
        period: "week" | "month",      // week: 월요일 0시~다음 월요일 0시, month: 1일 0시~다음 달 1일 0시
        back: 0 | 1,                   // 0 이번 기간, 1 지난 기간
        metric: "xp" | "join" | "acc" | "grow",   // class 에서는 안 씀
        scope: "sido" | "all",         // schools 에서만
        code?: "Q7M2KD" }              // 선생님이 자기 학급을 볼 때. 학생은 자기 학급이 저절로 쓰임
```
로그인하지 않은 손님은 `view: "schools"` 만 볼 수 있어요(그 밖에는 `auth`).

### 셈하는 법 (두 백엔드가 똑같이)
- **센 경험치**: 학생·날짜마다 `min(그날 올린 판 경험치의 합, 500)`. (몇 사람이 몰아서 하는 것보다 여럿이 꾸준히 하는 쪽이 유리하도록)
- **학급 점수(per)** = 기간 안 센 경험치의 합 ÷ 학급 정원(size). 소수 첫째 자리까지.
- **참여(joined)** = 기간 안에 끝까지 한 판(`quit` 아님)이 하나라도 있는 학생 수. **참여율(join)** = joined ÷ size.
- **한 번에 맞힌 비율(acc)** = Σfirst ÷ Σn (끝까지 한, `team`·`fill` 아닌 판). Σn 이 100 미만이면 `null`.
- **성장(grow)** = 이번 기간 per ÷ 바로 앞 기간 per − 1. 앞 기간 per 가 30 미만이면 `null`.
- **협동 목표(goal)** = 주간 `size × 300`, 월간 `size × 1200` (센 경험치의 합과 견줌).
- **함께 찾은 곳(found)** = 학급 학생들이 맞힌 곳의 합집합 크기(전 기간): `{ korea: { g, u }, world: { g, u } }`.
- **순위에 드는 조건**: 학급은 joined ≥ 3, 학교는 순위표에 넣은(board) 학급 가운데 joined ≥ 3 인 학급들의 joined 합 ≥ 5. 못 미치면 `rank: null`.
- **한두 명의 점수가 드러나지 않게 가리기** — 원칙: 함께한 사람(joined)이 3명 못 되는 학급의 점수는 **학생에게 보여 주지도, 다른 숫자에 섞지도 않아요**.
  (예전에는 학교 점수에 그런 학급이 섞여 '학교 점수 × 정원 합 − 보이는 학급들의 경험치'로, 우리 반이 두 명이면 '우리 반 합 − 내가 보탠 것'으로 한 사람의 점수가 나왔어요.)
  - 학교 순위(schools): 학교 점수·정원 합·`joined`·`join`·`classes` 를 모두 joined ≥ 3 인 board 학급만으로 셈해요. 앞 기간(`prevRank`·`grow`)도 같아요.
    순위 밖 학교는 `rows` 에 없고, `mine`(우리 학교)으로만 보이는데 이때 `per`·`join`·`grow`·`rank`·`prevRank` 가 `null`.
  - 우리 학교(school): joined < 3 인 학급 줄은 `low: true` 이고 `per`·`xp`·`join`·`acc`·`grow`·`rank`·`prevRank` 가 모두 `null`(함께한 사람 수 `joined`·정원 `size` 만).
    학생이 볼 때는 **내 학급 줄도** 그래요. 선생님이 볼 때(`q.code`)만 내 학급 줄을 그대로 줘요(`low: true`, 등수만 없음).
    `grow` 는 앞 기간에도 joined ≥ 3 일 때만 내요(아니면 `null`. 앞 기간 한두 명의 점수가 성장률로 드러나지 않게).
  - 우리 반(class): 학생이 볼 때 joined < 3 이면 `low: true` 를 붙이고 `xp`·`per`·`acc` 는 `null`. `prev` 는 앞 기간 joined < 3 이면 `{ xp: null, per: null, joined }`.
    `mine`·`joined`·`goal`·`days`·`found` 는 그대로. 선생님이 볼 때는 가리지 않아요(`low` 없음).
  - `streak`(연달아 목표를 이룬 기간): 누가 보든, 그 기간의 센 경험치 합 ≥ `goal` 이고 joined ≥ 3 인 기간만 이룬 것으로 셈해요(한두 명 학급의 합이 목표를 넘었는지가 새지 않게).
- **학교 점수** = 그 학교의 board 학급 중 **기간에 3명부터 함께한 학급**(joined ≥ 3)의 센 경험치 합 ÷ 그 학급들의 정원 합.
- **학교 순위(schools)에 나오는 학교**: 공공데이터 목록에 있는 학교(`custom` 아님)이고, 실제 서버에서는 확인된 선생님(verified)의 학급만 셈. `scope: "sido"` 는 보는 사람 학교와 같은 시도.
- 등수: 지표가 큰 순서, 같은 값은 같은 등수(1, 2, 2, 4). `prevRank` 는 바로 앞 기간에 같은 지표로 매긴 등수(그때 순위에 못 들었으면 null).
- **반올림**: `per` 는 소수 첫째 자리까지, `join`·`acc`·`grow` 는 소수 셋째 자리까지(0.667). 0.5 는 올림. 등수는 **돌려주는(반올림한) 값**으로 매겨요(보이는 값이 같으면 같은 등수).
  - 두 백엔드가 끝자리까지 같도록 **나누기 전에 먼저 곱해요**: `per = round(xp × 10 ÷ size) ÷ 10`, `join = round(joined × 1000 ÷ size) ÷ 1000`.
    `grow` 는 반올림한 per 로 셈해요: `round((per − 앞 per) × 1000 ÷ 앞 per) ÷ 1000`.
- 지표 값이 `null` 인 줄(`acc`·`grow` 를 못 내는 경우)은 그 지표의 등수가 없어요(`rank: null`).
- 줄 차례: 등수가 있는 줄을 등수 순(같은 등수는 이름 가나다순)으로, 그 뒤에 등수가 없는 줄을 이름 가나다순으로.
- **우리 학교에 보이는 학급(실제 서버)**: 같은 학교의 board 학급 가운데 **확인된 선생님(verified)의 학급**과 **내 학급과 같은 선생님의 학급**만 보여요.
  확인되지 않은 사람이 남의 학교 이름으로 학급을 만들어 그 학교 아이들 화면에 끼어드는 일을 막으려는 거예요(시험용은 이 기기의 학급이 모두 내 학급).

### 돌려주는 꼴
```js
Period = { kind: "week", from: "2026-12-14", to: "2026-12-20", left: 6, back: 0 }   // from·to: 첫날·마지막 날(둘 다 기간 안)
            // left: 오늘을 넣어 센 남은 날(오늘이 12-15 화요일이면 화~일 6, 마지막 날이면 1, 지난 기간이면 0)

// view: "class" — 우리 반 현황(순위 아님)
{ view: "class", period: Period, cls: { label, size, school: { id, name } | null, board },
  xp, per, goal, joined, acc, days,           // days: 기간 중 학급에 판이 있었던 날 수. 학생이 볼 때 joined < 3 이면 xp·per·acc 는 null 이고 low: true
  low?: true,
  prev: { xp, per, joined } | null,           // 바로 앞 기간(학생이 볼 때 그때 joined < 3 이면 xp·per 는 null)
  streak,                                     // 연달아 목표를 이룬 기간 수(이번 기간이 아직 못 이뤘으면 지난 기간까지)
  found: { korea: { g, u }, world: { g, u } },
  mine: { xp } | null }                       // 내가 보탠 센 경험치(등수 없음). 선생님이 볼 때는 null

// view: "school" — 우리 학교 안 학급 순위
{ view: "school", period: Period, school: { id, name } | null, metric,
  rows: [ { label, size, per, xp, joined, join, acc, grow, rank, prevRank, low, me } ] }   // me: 내 학급
  // 학교를 고르지 않은 학급이면 school: null, rows 에 내 학급만(rank: null)
  // 내 학급이 순위표에 들어가지 않기로 했으면(board: false) off: true 를 붙이고 rows 에 내 학급만(rank: null).
  //   다른 학급이 볼 때 그 학급은 rows 에 나오지 않아요

// view: "schools" — 학교 순위
{ view: "schools", period: Period, scope, sido: "충청북도" | null, metric,
  rows: [ { name, sido, sgg, per, joined, join, classes, grow, rank, prevRank, me } ],     // 위에서 50개까지
  mine: { …row } | null,                      // 내 학교(50위 밖이어도, 조건에 못 미치면 rank: null)
  total }                                     // 순위에 든 학교 수
```
`schools` 의 `metric` 은 `xp`·`join`·`grow` 만(`acc` 는 학교 단위로 안 냄).
- `schools` 줄의 값: `classes` = 그 학교의 board 학급 중 기간에 3명부터 함께한(joined ≥ 3) 학급 수, `joined` = 그 학급들의 joined 합,
  `join` = joined 합 ÷ 그 학급들의 정원 합, `per` = 학교 점수, `grow` = per ÷ 앞 기간의 학교 점수 − 1(앞 기간 점수가 30 미만이면 null).
- `scope: "sido"` 인데 보는 사람의 학교가 없거나(손님·학교를 고르지 않은 학급) 직접 쓴 학교면 `all` 로 바꿔 돌려줘요(결과의 `scope: "all"`, `sido: null`).
- `metric` 이 `xp` 일 때는 `per` 로 등수를 매겨요.

## 선생님

실제 서버는 선생님이 전자우편으로 받은 6자리 숫자로 로그인해요. 시험용은 로그인이 없어요(이 기기에서 만든 학급이 곧 내 학급).

```
teacher()                     → { signedIn, email?, verified?, mock? }
teacherSignIn(email)          → { sent: true }                 // 전자우편으로 6자리 숫자 보냄
teacherVerify(email, otp, keep?) → { signedIn: true, verified }   // keep: 이 기기에서 로그인 유지(안 고르면 창을 닫을 때 풀림). caps.teacherKeep 이 false 면 무시
teacherSignOut()              → void
teacherTouch()                → void                           // 선생님 화면(학급 관리)을 쓰고 있다고 알림. 저절로 나가기 시계를 되돌림. 실제 서버만(동기 함수)
teacherDelete()               → void                           // 탈퇴: 내 학급·학생 기록과 로그인 계정(전자우편)까지 서버에서 지움. 실제 서버만

createClass({ school, grade, name, size, board }) → { cls: Class, pins: { 번호: "1234" } }
classes()                     → [ Class ]                      // 최근 만든 순. 비밀번호는 들어 있지 않음
updateClass(code, { grade?, name?, board?, school? }) → Class
addStudents(code, n)          → { cls: Class, pins: { 새 번호: "1234" } }   // 번호를 뒤에 n개 더함(size ≤ 60)
roster(code)                  → [ { num, prog: {…} | null, last: "2026-12-15" | null, locked: bool } ]
resetPin(code, num)           → { pin }                        // 그 번호의 세션도 끊김, 잠금도 풀림
resetPins(code)               → { pins }                       // 학급 전체 새 비밀번호
clearStudent(code, num)       → { pin }                        // 그 번호의 기록을 모두 지우고(묶음·올린 판·날짜별 모음·맞힌 곳) 새 비밀번호를 줌. 번호는 남음
deleteClass(code)             → void                           // 학급·학생·기록·올린 판 모두 지움. 내 학급이 아니거나 없는 코드면 아무 일도 안 함
```

- **비밀번호(PIN)는 만들 때·새로 만들 때 한 번만** 돌려줘요. 서버에는 해시로만 남아 다시 볼 수 없어요(시험용도 같은 흐름).
  - PIN 은 4자리 숫자. 같은 숫자 네 개(1111), 이어지는 숫자(1234·4321)는 만들지 않음.
- `clearStudent` 는 보호자가 기록을 지워 달라고 하거나, 전학 간 번호를 새 학생에게 줄 때 써요. 그 번호의 세션이 끊기고 순위표에 보탠 숫자도 빠져요.
  - 지울 때마다 그 번호의 `gen`(기록 세대 번호)이 1씩 커져요. 화면(`js/account.js` 의 login)은 로그인할 때 이 기기에 적어 둔 `gen` 과 다르면
    이 기기에 남아 있던 그 번호의 사본·못 올린 판을 버려요(지운 기록이 다른 기기의 옛 사본으로 되살아나지 않게).
  - 시험용은 세션이 없어서, `resume` 이 저장해 둔 `gen` 과 지금 값이 다르면 `auth` 로 대답해요(진짜 서버가 세션을 끊는 것과 같은 결과).
- `roster` 의 `prog` 는 학생 묶음의 `prog`(경험치·도전과제·날짜별 기록)만. 다른 키는 주지 않아요. `last` 는 마지막으로 판을 올린 날(한국 날짜), 없으면 null.
  - `prog` 는 **학생 기기가 올린 값 그대로**예요. 선생님 화면은 이 값을 믿지 않고, 숫자는 숫자로 바꿔서만 쓰고 글은 태그로 넣지 않아요(학생이 꾸민 값으로 선생님 화면을 건드리지 못하게).
  - 실제 서버는 `roster` 를 한 선생님이 한 시간에 600번까지만 받아요(넘으면 `limit` + `wait`).
- **학교는 서버가 확인해요.** `createClass`·`updateClass` 의 `school`:
  - 목록 학교: 화면이 보낸 것 중 `id` 만 믿고, 서버의 학교 표에서 name·sido·sgg 를 찾아 넣어요. 표에 없는 id 면 `invalid`.
  - 직접 쓴 학교(`custom: true`): `name`(1~30자, 줄바꿈·꺾쇠 지움)만 받아요. id 는 서버가 정해요 — 같은 선생님이 같은 이름을 쓰면 같은 id(`X` 로 시작)라서
    그 선생님의 학급끼리는 '우리 학교'로 묶이고, 다른 선생님이 쓴 같은 이름과는 묶이지 않아요. sido·sgg 는 비워요. 학교 순위(schools)에는 나오지 않아요.
  - `null` 이면 학교 없음.
- 한 선생님이 만들 수 있는 학급은 60개까지(전담 교사). 실제 서버에서 확인 전 선생님은 20개까지. `size` 는 1~60.
- 확인되지 않은 선생님(verified 아님)도 학급을 만들고 쓸 수 있지만, 그 학급은 **학교 순위(schools)에 들어가지 않고**
  같은 학교 다른 선생님 학급의 '우리 학교' 화면에도 나오지 않아요.
- 남의 학급 코드로 부르면 `forbidden`(없는 코드도 똑같이 `forbidden` — 그 코드가 있는지 떠볼 수 없게), 로그인 안 했으면 `auth`.
- **저절로 나가기(실제 서버).** 선생님이 학급 관리를 `teacherIdleMin` 분(`js/config.js`, 기본 30. 0 이면 끔) 동안 쓰지 않으면 백엔드가 이 기기의 로그인 정보를 지우고
  서버에도 로그아웃을 알린 뒤 `window` 에 `mmk:teacher-out` 사건을 내요(`detail: { why: "idle", min }`). 그 뒤 선생님 함수는 `auth`.
  - '쓴다'는 것은 선생님 함수를 부르거나, 선생님 화면 안에서 누르고 글자를 넣는 일(`teacherTouch()`)뿐이에요. 놀이를 하는 것은 치지 않아요.
  - 마지막으로 쓴 때는 `sessionStorage` 의 `mmk.tseen` 에 적어요. 화면은 20초마다, 그리고 탭으로 돌아올 때 살펴요.
  - 저절로 나가기가 켜져 있으면 `caps.teacherKeep` 이 false 라 화면이 "로그인 유지"를 보여 주지 않아요.
- **접속기록(실제 서버).** 선생님 함수는 한 일을 서버의 `mmk.tlog` 에 적어요(누가·언제·어느 인터넷 주소에서·무슨 일을·어느 학급 몇 번에게).
  적는 일: `open`(선생님 화면 열기, 30분에 한 번) · `roster`(학급 기록 보기, 같은 학급·주소는 10분에 한 번) · `class_create` · `class_update` · `students_add` ·
  `pin_reset` · `pins_reset` · `student_clear` · `class_delete` · `teacher_delete`. 거절된 요청(`auth`·`forbidden`·`limit`·`invalid`)은 적지 않아요.
  400일 뒤 지워지고(`keep_tlog_days`, 365일보다 짧게는 안 됨) 선생님이 탈퇴해도 남아요. 화면으로는 돌려주지 않아요(운영자가 SQL 로 점검. server/sql/90_analysis.sql 의 H1~H3).
- 선생님 확인(verified): 운영자가 정해 둔 도메인(예: 교육청 전자우편)으로 들어오면 저절로, 그 밖에는 운영자가 손으로 확인해요(server/DEPLOY.md).
  운영자가 멈춰 둔(hold) 선생님은 도메인이 맞아도 확인되지 않아요(이상한 학급을 학교 순위에서 빼 둘 때. server/SECURITY.md).

## 백엔드마다 다른 것(caps)
- 시험용: `caps: { teacherAuth: false, demo: true }` — 화면이 선생님 로그인 칸을 감추고, 순위표에 '예시 자료' 단추를 보여 줘요.
- 실제 서버: `caps: { teacherAuth: true, demo: false, teacherKeep, teacherIdleMin }` — `teacherIdleMin` 은 저절로 나가기까지의 분(0 이면 끔),
  `teacherKeep` 은 "로그인 유지"를 고를 수 있는지(저절로 나가기를 끈 배포에서만 true).

## 시험용(Mock)만의 것
- `demoBoard(on)` — 순위표 화면을 미리 볼 수 있게 **가짜 학교·학급 예시**를 섞어 줌(이름에 '예시'가 붙고 실제 학교 이름은 쓰지 않음). 실제 서버에는 없음.
- 보안은 없어요: 자료가 이 기기의 localStorage 에 있어 누구나 볼 수 있어요. 흐름을 미리 보는 용도.
