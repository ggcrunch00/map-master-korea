-- ───────── 진짜 Supabase 에서 처음 확인할 때 쓰는 조회(읽기 전용) ─────────
-- server/LIVE_CHECK.md 의 🔑 단계에서 SQL Editor 에 붙여 넣는 것들을 모았어요.
-- 쓰는 법: 한 덩어리씩(-- ■ 로 나눈 것) 붙여 넣고 돌려요. SQL Editor 는 마지막 문장의 결과만 보여 주니 덩어리를 섞지 않아요.
-- 아무것도 고치지 않아요(select 뿐). 결과 표는 그대로 복사해 작업 세션에 줘도 돼요 — 단, D·F 에는 내 인터넷 주소가 나와요.
-- 이 파일은 서버에 "올리는" 파일이 아니에요(01~05 와 달리 돌려도 남는 것이 없어요).

-- ■ A. SQL 을 올리기 **전에** (LIVE_CHECK ①②) — '판정'이 모두 '됨'이면 01_schema.sql 로 가요
select * from (values
  (1, 'ko-x-icu 정렬 규칙',
      coalesce((select string_agg(collname, ', ' order by collname) from pg_collation where collname like 'ko%'), '(없음)'),
      case when exists (select 1 from pg_collation where collname = 'ko-x-icu') then '됨' else '안 됨 → DEPLOY.md 「정렬 규칙」' end),
  (2, 'log_statement', current_setting('log_statement'),
      case when current_setting('log_statement') in ('none', 'ddl') then '됨' else '안 됨 → LIVE_CHECK ②' end),
  (3, 'log_min_duration_statement', current_setting('log_min_duration_statement'),
      case when current_setting('log_min_duration_statement') in ('-1', '-1ms') then '됨' else '안 됨 → LIVE_CHECK ②' end),
  (4, 'anon 의 시간 제한(3초)',
      coalesce((select array_to_string(rolconfig, ', ') from pg_roles where rolname = 'anon'), '(역할 없음·설정 없음)'),
      case when exists (select 1 from pg_roles where rolname = 'anon' and 'statement_timeout=3s' = any (rolconfig)) then '됨' else '다름 → 값을 적어 알려 주세요' end),
  (5, 'authenticated 의 시간 제한(8초)',
      coalesce((select array_to_string(rolconfig, ', ') from pg_roles where rolname = 'authenticated'), '(역할 없음·설정 없음)'),
      case when exists (select 1 from pg_roles where rolname = 'authenticated' and 'statement_timeout=8s' = any (rolconfig)) then '됨' else '다름 → 값을 적어 알려 주세요' end),
  (6, 'pgcrypto(비밀번호 해시)',
      coalesce((select n.nspname || ' 스키마, ' || e.extversion from pg_extension e join pg_namespace n on n.oid = e.extnamespace where e.extname = 'pgcrypto'), '(아직 없음)'),
      case when exists (select 1 from pg_extension e join pg_namespace n on n.oid = e.extnamespace where e.extname = 'pgcrypto' and n.nspname = 'extensions') then '됨' else '없으면 01_schema.sql 이 만들어요. 다른 스키마에 있으면 알려 주세요' end),
  (7, 'PostgreSQL 판', current_setting('server_version'), '적어 두기')
) as t(차례, 무엇, 본_값, 판정) order by 1;

-- ■ B. SQL 01~05 와 학교 목록을 올린 **뒤에** (DEPLOY 3번·7번 '나') — '판정'이 모두 '됨'
select * from (values
  (1, '학교 목록', (select count(*) from mmk.schools)::text, case when (select count(*) from mmk.schools) = 12004 then '됨' else '안 됨(12004 여야 해요)' end),
  (2, '지도 코드', (select count(*) from mmk.codes)::text, case when (select count(*) from mmk.codes) = 495 then '됨' else '안 됨(495 여야 해요)' end),
  (3, '바깥 문 public.mmk_*',
      (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname like 'mmk\_%')::text,
      case when (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname like 'mmk\_%') = 20 then '됨' else '안 됨(20 이어야 해요)' end),
  (4, 'mmk 표에 바깥 역할 권한',
      (select count(*) from information_schema.role_table_grants where table_schema = 'mmk' and grantee in ('anon', 'authenticated', 'PUBLIC'))::text,
      case when (select count(*) from information_schema.role_table_grants where table_schema = 'mmk' and grantee in ('anon', 'authenticated', 'PUBLIC')) = 0 then '됨' else '안 됨(0 이어야 해요)' end),
  (5, 'RLS 가 꺼진 mmk 표',
      (select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'mmk' and c.relkind = 'r' and not c.relrowsecurity)::text,
      case when (select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'mmk' and c.relkind = 'r' and not c.relrowsecurity) = 0 then '됨' else '안 됨(0 이어야 해요)' end),
  (6, 'public 에 있는 mmk 가 아닌 표·함수',
      (select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind in ('r', 'v', 'm'))::text || ' 표, ' ||
      (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname not like 'mmk\_%')::text || ' 함수',
      case when (select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind in ('r', 'v', 'm')) = 0
            and (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname not like 'mmk\_%') = 0 then '됨' else '봐 주세요(내가 만든 것이 아니면 알려 주세요)' end),
  (7, '바깥 문의 주인', coalesce((select string_agg(distinct r.rolname, ', ') from pg_proc p join pg_namespace n on n.oid = p.pronamespace join pg_roles r on r.oid = p.proowner where n.nspname = 'public' and p.proname like 'mmk\_%'), '(없음)'), '적어 두기(보통 postgres)')
) as t(차례, 무엇, 본_값, 판정) order by 1;

-- ■ C. 방문자 주소 (LIVE_CHECK ④) — server/live_check.sh 를 돌린 **바로 뒤에**
--   됨: 'lf:ip:<내 진짜 주소>' 한 가지뿐.   안 됨: 'lf:ip:?', 203.0.113.9, 198.51.100.7, 모르는 주소
select k as 열쇠, win at time zone 'Asia/Seoul' as 창_시작, n as 횟수,
       case when k = 'lf:ip:?' then '안 됨: 머리말이 함수까지 안 와요'
            when k like '%203.0.113.9%' then '안 됨: X-Forwarded-For 를 속일 수 있어요'
            when k like '%198.51.100.7%' then '안 됨: CF-Connecting-IP 를 속일 수 있어요'
            else '내 진짜 주소와 같은지 보기' end as 판정
from mmk.rate where k like 'lf:ip:%' order by win desc, k limit 10;

-- ■ D. 접속기록 (LIVE_CHECK ⑧·⑩) — 선생님으로 학급 만들기·비밀번호 새로를 한 뒤
--   됨: open·class_create·pin_reset 이 보이고 ip 가 C 에서 본 내 진짜 주소.  계정 지우기를 했다면 teacher_delete 도.
select at at time zone 'Asia/Seoul' as 때, left(email, 2) as 누구, ip, act, code, num from mmk.tlog order by at desc limit 15;

-- ■ E. 60명 학급 (LIVE_CHECK ⑦) — 학급마다 정한 인원과 만들어진 번호 수가 같아야 해요(번호 고치기로 뺀 번호는 off 라 세지 않아요)
select c.code as 학급, c.size as 정한_인원, count(s.num) filter (where not s.off) as 만든_번호, count(s.num) filter (where s.off) as 뺀_번호,
       case when c.size = count(s.num) filter (where not s.off) then '됨' else '안 됨' end as 판정
from mmk.classes c left join mmk.students s on s.code = c.code group by c.code, c.size order by c.code;

-- ■ F. 선생님 계정과 세션 (LIVE_CHECK ⑥·⑨·⑩) — 주소는 앞 두 글자만 보여요
--   ⑥ 손으로 넣은 사용자로 로그인한 뒤: 한 줄, 전자우편_확인 = true, 세션 1 이상
--   ⑨ 저절로 나가기 **뒤에** 다시: 세션이 하나 줄어야 해요(이 기기뿐이면 0)
--   ⑩ 계정 지우기 **뒤에** 다시: 그 줄이 사라져야 해요(남아 있으면 Authentication > Users 에서 손으로 지워요)
select left(u.email, 2) as 누구, u.email_confirmed_at is not null as 전자우편_확인, t.uid is not null as 선생님_줄, coalesce(t.verified, false) as 확인된_선생님,
       (select count(*) from auth.sessions s where s.user_id = u.id) as 세션
from auth.users u left join mmk.teachers t on t.uid = u.id order by u.created_at desc limit 10;

-- ■ G. 치우기 예약 (DEPLOY 7번 '바') — pg_cron 을 켜고 예약 두 줄을 돌린 뒤
select jobname as 예약, schedule as 때, active as 켜짐 from cron.job order by jobname;
