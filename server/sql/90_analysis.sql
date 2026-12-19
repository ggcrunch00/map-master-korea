-- ───────── 운영자가 보는 숫자(읽기 전용) ─────────
-- 시험 운영이 끝나면 이 숫자를 보고 경험치·레벨을 더 잘게 나눌지, 이야기·캐릭터·꾸미기를 넣을지 정해요.
-- 쓰는 법: Supabase 대시보드 SQL Editor 에 한 덩어리씩(-- ■ 로 나눈 것) 붙여 넣고 돌려요. 아무것도 고치지 않아요.
-- 지킬 것
--   · A~E(쓰임새 살피기)에서 나오는 것은 모두 '모은 숫자'예요. 학급 코드·번호까지 내려가 한 학생을 들여다보는 질의는 일부러 넣지 않았어요.
--   · F~H(보안·접속기록 점검)는 장난과 잘못 쓰는 일을 찾는 것이라 학급 코드, 선생님 주소의 앞 두 글자, 지우기·비밀번호 새로 만들기의 대상 번호가 나와요.
--     점검하는 데에만 쓰고, 경험치·레벨을 손보는 분석에는 쓰지 않아요(server/PRIVACY.md 4번).
--   · 결과를 밖에 보일 때는 학교·학급 이름을 지우고, 학생 수가 적은(10명 미만) 칸은 합치거나 가려요.
--   · 올린 판(mmk.plays)은 120일, 학급은 550일 뒤에 저절로 지워져요(server/sql/04_cron.sql). 긴 흐름을 보려면 그 전에 '모은 숫자'만 따로 적어 두세요.
--   · 날짜는 모두 한국 날짜예요.

-- ■ A1. 규모: 선생님·학급·학생·학교
select (select count(*) from mmk.teachers) as 선생님,
       (select count(*) from mmk.teachers where verified) as 확인된_선생님,
       (select count(*) from mmk.classes) as 학급,
       (select count(*) from mmk.classes where board) as 순위표_참여_학급,
       (select coalesce(sum(size), 0) from mmk.classes) as 만든_번호,
       (select count(*) from mmk.students where last_day is not null) as 한_판이라도_한_학생,
       (select count(distinct school_id) from mmk.classes where school_id is not null and not school_custom) as 목록_학교,
       (select count(distinct school_id) from mmk.classes where school_custom) as 직접_쓴_학교;

-- ■ A2. 시도별 학급·학생(목록 학교만)
select school_sido as 시도, count(*) as 학급, sum(size) as 번호,
       (select count(*) from mmk.students s join mmk.classes k using (code) where k.school_sido = c.school_sido and not k.school_custom and s.last_day is not null) as 한_학생
from mmk.classes c where school_id is not null and not school_custom group by school_sido order by 2 desc;

-- ■ B1. 날마다: 한 학생 수·판 수·경험치(최근 60일)
select day as 날, count(*) as 한_학생, sum(n) as 판, sum(fin) as 끝까지_한_판, sum(xp) as 경험치,
       round(avg(xp)) as 한_사람_평균, count(*) filter (where xp > 500) as 하루_500_넘긴_학생
from mmk.days where day >= mmk.today() - 60 group by day order by day;

-- ■ B2. 요일·시간대(한국 시간)별 판 수 — 수업 시간에 쓰는지, 집에서도 하는지
select to_char(at at time zone 'Asia/Seoul', 'ID') as 요일_1월_7일, extract(hour from at at time zone 'Asia/Seoul')::int as 시, count(*) as 판
from mmk.plays group by 1, 2 order by 1, 2;

-- ■ B3. 놀이별: 판 수·그만둔 비율·한 번에 맞힌 비율·걸린 시간(가운데 값)·판 경험치(가운데 값)
select game as 놀이, atlas as 지도, count(*) as 판, count(distinct (code, num)) as 학생,
       round(100.0 * count(*) filter (where quit) / count(*), 1) as 그만둔_퍼센트,
       round(100.0 * sum(first) / nullif(sum(n), 0), 1) as 한_번에_맞힌_퍼센트,
       round((percentile_cont(0.5) within group (order by ms) / 1000)::numeric) as 걸린_초_가운데,
       percentile_cont(0.5) within group (order by xp) as 경험치_가운데
from mmk.plays group by game, atlas order by 판 desc;

-- ■ B4. 난이도(단계)별: 어려운 단계가 실제로 더 어려운지
select game as 놀이, lv as 단계, count(*) as 판, round(100.0 * sum(first) / nullif(sum(n), 0), 1) as 한_번에_맞힌_퍼센트,
       round(100.0 * count(*) filter (where quit) / count(*), 1) as 그만둔_퍼센트
from mmk.plays where not team group by game, lv having count(*) >= 20 order by game, lv;

-- ■ C1. 학생별 판 경험치의 퍼짐(서버가 셈한 값, 도전과제 덤은 빼고)
--    레벨 곡선을 정할 때 가장 먼저 볼 표: 가운데 학생이 어디쯤이고, 위쪽 10%가 얼마나 앞서 있는지
with s as (select code, num, sum(xp) as xp, count(*) as days from mmk.days group by code, num)
select count(*) as 학생, round(avg(xp)) as 평균,
       percentile_cont(0.10) within group (order by xp) as p10, percentile_cont(0.25) within group (order by xp) as p25,
       percentile_cont(0.50) within group (order by xp) as 가운데, percentile_cont(0.75) within group (order by xp) as p75,
       percentile_cont(0.90) within group (order by xp) as p90, percentile_cont(0.99) within group (order by xp) as p99, max(xp) as 가장_많은
from s;

-- ■ C2. 레벨 분포(화면이 알려 준 누적 경험치로 셈: 도전과제 덤까지 든 값. 학생 기기가 올린 값이라 조금 부풀 수 있어요)
--    레벨 L 에 닿는 경험치 = 150(L-1) + 25(L-1)(L-2), 가장 높은 레벨 40 = 42,900  (js/progress.js 와 같은 식)
with s as (select case when jsonb_typeof(bundle->'prog'->'xp') = 'number' then least(greatest((bundle->'prog'->>'xp')::numeric, 0), 1e7) else 0 end as xp
           from mmk.students where bundle is not null),
     l as (select least(40, 1 + floor((-125 + sqrt(15625 + 100 * xp)) / 50))::int as lv from s)
select lv as 레벨,
       case when lv >= 40 then '지도 마스터' when lv >= 30 then '지구' when lv >= 20 then '대륙' when lv >= 15 then '국토' when lv >= 10 then '시도' when lv >= 5 then '고장' else '동네' end as 단계,
       count(*) as 학생, round(100.0 * count(*) / sum(count(*)) over (), 1) as 퍼센트
from l group by lv order by lv;

-- ■ C3. 한 날에 얻는 경험치(학생·날 단위): 하루 상한 500 과 '같은 놀이 5판째부터 반'이 알맞은지
select width_bucket(xp, 0, 1000, 10) as 칸_100씩, min(xp) as 부터, max(xp) as 까지, count(*) as 학생_날,
       round(100.0 * count(*) / sum(count(*)) over (), 1) as 퍼센트
from mmk.days where n > 0 group by 1 order by 1;

-- ■ C4. 같은 놀이를 하루에 몇 판 하는지(5판째부터 경험치가 반) — 한 놀이만 되풀이하는 일이 잦은지
select least(n, 10) as 하루_판수_10이상은_10, count(*) as 학생_날_놀이, round(100.0 * count(*) / sum(count(*)) over (), 1) as 퍼센트
from mmk.reps group by 1 order by 1;

-- ■ C5. 해 본 놀이 가짓수(첫 도전 덤 +30 이 여러 놀이를 해 보게 만드는지)
with s as (select code, num, count(*) as kinds from mmk.tried group by code, num)
select kinds as 해_본_놀이, count(*) as 학생 from s group by kinds order by kinds;

-- ■ C6. 쓴 날 수에 따른 누적 경험치(가운데 값): "몇 시간 쓰면 몇 레벨"의 실제 모습
with d as (select code, num, day, xp, row_number() over (partition by code, num order by day) as k,
                  sum(xp) over (partition by code, num order by day) as cum from mmk.days where n > 0)
select k as 쓴_날째, count(*) as 학생, percentile_cont(0.5) within group (order by cum) as 누적_경험치_가운데,
       percentile_cont(0.9) within group (order by cum) as 위쪽_10퍼센트
from d where k <= 30 group by k order by k;

-- ■ D1. 다시 오는지: 처음 한 주(월요일 시작)별로, 그 뒤 1~4주째에도 한 학생의 비율
with f as (select code, num, date_trunc('week', min(day))::date as w0 from mmk.days where n > 0 group by code, num),
     a as (select distinct d.code, d.num, f.w0, ((date_trunc('week', d.day)::date - f.w0) / 7)::int as wk from mmk.days d join f using (code, num) where d.n > 0)
select w0 as 처음_한_주, count(*) filter (where wk = 0) as 학생,
       round(100.0 * count(*) filter (where wk = 1) / nullif(count(*) filter (where wk = 0), 0)) as 한_주_뒤_퍼센트,
       round(100.0 * count(*) filter (where wk = 2) / nullif(count(*) filter (where wk = 0), 0)) as 두_주_뒤,
       round(100.0 * count(*) filter (where wk = 3) / nullif(count(*) filter (where wk = 0), 0)) as 세_주_뒤,
       round(100.0 * count(*) filter (where wk = 4) / nullif(count(*) filter (where wk = 0), 0)) as 네_주_뒤
from a group by w0 order by w0;

-- ■ E1. 순위표: 이번 주(월~일) 학급별 참여율의 퍼짐 — 협동 목표(학생 수 × 300)가 닿을 만한지
with w as (select date_trunc('week', mmk.today())::date as a),
     c as (select k.code, k.size, count(distinct d.num) as joined, coalesce(sum(least(d.xp, 500)), 0) as xp
           from mmk.classes k cross join w left join mmk.days d on d.code = k.code and d.day >= w.a and d.day < w.a + 7 and d.n > 0
           where k.board group by k.code, k.size)
select count(*) as 순위표_학급, count(*) filter (where joined >= 3) as 순위에_든_학급,
       round(avg(100.0 * joined / size)) as 평균_참여_퍼센트,
       count(*) filter (where xp >= size * 300) as 주간_목표_이룬_학급,
       round(avg(xp::numeric / size), 1) as 한_사람_평균_경험치
from c;

-- ■ F1. 보안 살피기: 지금 잠긴 번호 수, 하루 잠금(20번 넘게 틀림)까지 간 번호 수
select count(*) filter (where until > mmk.now()) as 지금_잠긴_번호, count(*) filter (where n >= 20) as 하루_잠금,
       count(*) filter (where n >= 5) as 다섯_번_넘게_틀린_번호, max(n) as 가장_많이_틀린_횟수
from mmk.login_fail;

-- ■ F2. 보안 살피기: 최근 한 시간 동안 횟수 한도에 가장 가까이 간 것(열쇠 앞머리가 무엇인지는 server/SECURITY.md)
--    ip: 로 시작하는 줄의 주소가 진짜 방문자 주소인지(모두 같은 값이면 서버가 방문자 주소를 못 받고 있는 것) 배포 뒤 한 번 꼭 보세요
select split_part(k, ':', 1) as 종류, k as 열쇠, sum(n) as 횟수 from mmk.rate where win > mmk.now() - interval '1 hour' group by k order by 3 desc limit 30;

-- ■ F3. 남용 살피기: 학급을 많이 만든 선생님(전자우편은 보이지 않게 앞 두 글자만)
select left(u.email, 2) || '…@' || split_part(u.email, '@', 2) as 선생님, t.verified as 확인됨, count(c.code) as 학급, coalesce(sum(c.size), 0) as 번호,
       (select count(*) from mmk.plays p join mmk.classes k on k.code = p.code where k.teacher = t.uid and p.day = mmk.today()) as 오늘_판
from mmk.teachers t join auth.users u on u.id = t.uid left join mmk.classes c on c.teacher = t.uid
group by t.uid, u.email, t.verified order by 학급 desc limit 20;

-- ■ F4. 저장 공간: 표 크기와 학급별 기록 묶음 합(큰 것부터)
select relname as 표, pg_size_pretty(pg_total_relation_size(relid)) as 크기, n_live_tup as 줄_어림
from pg_stat_user_tables where schemaname = 'mmk' order by pg_total_relation_size(relid) desc;
select code as 학급_코드, sum(bundle_bytes) / 1024 as 묶음_KB from mmk.students group by code order by 2 desc limit 10;

-- ■ G1. 선생님 확인 대기: 아직 확인되지 않은 선생님의 전자우편 도메인별 수(어느 도메인을 '확인된 도메인'에 넣을지 볼 때)
select split_part(u.email, '@', 2) as 도메인, count(*) as 선생님, count(c.code) as 학급
from mmk.teachers t join auth.users u on u.id = t.uid left join mmk.classes c on c.teacher = t.uid
where not t.verified group by 1 order by 2 desc;

-- ■ H1. 접속기록 점검(달마다): 선생님이 한 일의 수 — 지우기·비밀번호 새로 만들기가 유난히 많은 사람이 있는지
--    「개인정보의 안전성 확보조치 기준」 제8조②의 '접속기록 점검'에 쓰는 표예요. 전자우편은 앞 두 글자만 보여요.
select left(email, 2) || '…@' || split_part(email, '@', 2) as 선생님, count(*) filter (where act = 'open') as 열기, count(*) filter (where act = 'roster') as 학급_기록_보기,
       count(*) filter (where act in ('pin_reset', 'pins_reset')) as 비밀번호_새로, count(*) filter (where act in ('student_clear', 'nums_set')) as 기록_지우기,
       count(*) filter (where act in ('class_delete', 'teacher_delete')) as 학급_계정_지우기, count(distinct ip) as 접속한_주소_수, max(at) as 마지막
  from mmk.tlog where at > mmk.now() - interval '31 days' group by uid, email order by 기록_지우기 desc, 비밀번호_새로 desc, 접속한_주소_수 desc limit 50;

-- ■ H2. 접속기록 점검: 한밤(한국 시간 23시~5시)이나 여러 주소에서 한 지우기·비밀번호 새로 만들기(최근 31일)
select at at time zone 'Asia/Seoul' as 때, left(email, 2) || '…@' || split_part(email, '@', 2) as 선생님, ip as 주소, act as 한_일, code as 학급, num as 번호
  from mmk.tlog where at > mmk.now() - interval '31 days' and act in ('pin_reset', 'pins_reset', 'student_clear', 'nums_set', 'class_delete', 'teacher_delete')
   and (extract(hour from at at time zone 'Asia/Seoul') >= 23 or extract(hour from at at time zone 'Asia/Seoul') < 5) order by at desc limit 100;

-- ■ H3. 접속기록이 얼마나 쌓였는지와 가장 오래된 날(keep_tlog_days 가 지난 것은 mmk.cleanup() 이 지워요)
select count(*) as 줄, min(at) as 가장_오래된_것, pg_size_pretty(pg_total_relation_size('mmk.tlog')) as 크기 from mmk.tlog;

-- ───────── R. 제보 모아 보기(화면의 '제보하기'로 온 것) ─────────
-- 누가 보냈는지는 적혀 있지 않아요. 글(msg)은 아이가 쓴 것이라 밖에 보이지 않아요.
-- kind: fact(문제 내용이 틀림) · answer(정답 자리가 틀림) · bug(게임이 이상함) · etc(그 밖의 것)

-- ■ R1. 아직 살펴보지 않은 제보(최근 것부터 100개)
select id, to_char(at at time zone 'Asia/Seoul', 'MM-DD HH24:MI') as 때, kind as 까닭, msg as 글,
       ctx->>'gtitle' as 게임, ctx->>'qn' as 몇째, ctx->>'key' as 문제_열쇠, ctx->>'title' as 문제, ctx->>'label' as 정답,
       ctx->>'scr' as 화면, ctx->>'atlas' as 지도, ctx->>'vw' || '×' || (ctx->>'vh') as 화면_크기, ctx->>'ua' as 브라우저
from mmk.reports where not done order by at desc limit 100;

-- ■ R2. 같은 문제에 모인 제보(여럿이 같은 곳을 짚으면 먼저 고쳐요)
select ctx->>'key' as 문제_열쇠, min(ctx->>'title') as 문제, min(ctx->>'label') as 정답, count(*) as 제보,
       count(*) filter (where kind = 'fact') as 내용, count(*) filter (where kind = 'answer') as 정답_자리, count(*) filter (where kind = 'bug') as 버그,
       to_char(max(at) at time zone 'Asia/Seoul', 'MM-DD') as 마지막
from mmk.reports where not done and coalesce(ctx->>'key', '') <> '' group by 1 order by 4 desc, 8 desc limit 50;

-- ■ R3. (고치는 것) 살펴본 제보 표시하기. 이 파일에서 유일하게 표를 바꾸는 줄이라 막아 두었어요. id 를 넣고 앞의 -- 를 지운 뒤 돌려요
-- update mmk.reports set done = true, note = '고침: 해설 문장 바꿈' where id in (0);
-- (문제 하나에 온 것을 한꺼번에) update mmk.reports set done = true where ctx->>'key' = 'G142' and not done;
