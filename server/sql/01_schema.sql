-- 지도 마스터 코리아 · 서버 1/4: 표와 권한
-- Supabase(SQL Editor) 또는 psql 에서 01 → 02 → 03 → 04 순서로 한 번씩 돌려요. 다시 돌려도 되게(if not exists) 썼어요.
-- 원칙
--   · 자료는 모두 비공개 스키마 mmk 에 두고, 바깥(브라우저)에서는 public 의 mmk_* 함수로만 드나들어요.
--   · mmk 의 표에는 anon·authenticated 권한을 하나도 주지 않고, 줄 단위 보안(RLS)도 켜 둬요(정책 없음 = 모두 거절).
--     누가 실수로 표 권한을 주더라도 RLS 가 한 번 더 막아요.
--   · 학생 이름·전화번호 같은 것은 어떤 표에도 없어요. 학급 코드 + 번호 + 비밀번호(해시)뿐이에요.

create schema if not exists mmk;
revoke all on schema mmk from public;
create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;
-- 이름을 가나다순으로 놓을 때 쓰는 정렬 규칙(화면의 localeCompare(…, "ko") 와 같은 ICU). 없으면 여기서 멈춰요
do $$ begin
  if not exists (select 1 from pg_collation where collname = 'ko-x-icu') then
    raise exception '이 데이터베이스에는 ko-x-icu 정렬 규칙이 없어요(ICU 없이 만든 PostgreSQL). server/DEPLOY.md 의 "정렬 규칙" 을 봐 주세요.';
  end if;
end $$;

-- 시계: 서버 시각. (시험할 때만 server/test/00_local.sql 이 이 함수를 바꿔 날짜를 옮겨 봐요. 실제 서버에는 그 파일을 돌리지 않아요)
create or replace function mmk.now() returns timestamptz language sql stable as $$ select now() $$;
create or replace function mmk.today() returns date language sql stable as $$ select (mmk.now() at time zone 'Asia/Seoul')::date $$;

-- 조절값(숫자). 바꾸려면: update mmk.cfg set v = 200 where k = 'ip_fail_per_h';
create table if not exists mmk.cfg (k text primary key, v int not null, note text not null default '');
insert into mmk.cfg (k, v, note) values
  ('fail_lock_n', 5, '같은 학급·번호로 이만큼 연달아 틀리면 잠금'),
  ('lock_base_s', 300, '첫 잠금(초). 그 뒤 틀릴 때마다 두 배'),
  ('lock_max_s', 3600, '잠금 최대(초)'),
  ('hard_lock_n', 20, '같은 학급·번호로 이만큼 연달아 틀리면 긴 잠금(4자리 비밀번호를 끝없이 찍어 보지 못하게)'),
  ('hard_lock_s', 86400, '긴 잠금(초). 선생님이 비밀번호를 새로 만들면 바로 풀림'),
  ('ip_fail_per_10m', 100, '같은 인터넷 주소에서 10분 동안 틀릴 수 있는 로그인 횟수(학교는 한 주소를 같이 쓰므로 넉넉히. 자동으로 찍어 대는 것만 걸러요)'),
  ('session_h', 12, '학생 로그인이 유지되는 시간'),
  ('plays_per_day', 300, '학생 한 명이 하루에 올릴 수 있는 판'),
  ('teacher_plays_per_day', 30000, '한 선생님의 학급 전체에서 하루에 올릴 수 있는 판(가짜 학급으로 저장 공간을 채우는 것을 막음)'),
  ('push_per_h', 240, '학생 한 명이 1시간에 기록 묶음을 올릴 수 있는 횟수'),
  ('pull_per_h', 120, '학생 한 명이 1시간에 기록 묶음을 받을 수 있는 횟수(받기를 되풀이해 전송량을 채우는 것 막기)'),
  ('teacher_read_per_h', 600, '선생님 한 명이 1시간에 학급 기록(roster)을 볼 수 있는 횟수'),
  ('class_bundle_kb', 3072, '한 학급 학생들의 기록 묶음을 모두 더한 크기 상한(KB)'),
  ('board_per_5m', 300, '같은 인터넷 주소에서 5분 동안 순위표를 볼 수 있는 횟수'),
  ('teacher_classes', 60, '확인된 선생님 한 명이 만들 수 있는 학급 수'),
  ('teacher_classes_unverified', 20, '확인 전 선생님 한 명이 만들 수 있는 학급 수'),
  ('teacher_write_per_h', 200, '선생님 한 명이 1시간에 할 수 있는 만들기·고치기·비밀번호 새로 만들기'),
  ('bcrypt_cost', 8, '비밀번호 해시 세기(4자리 숫자라 세게 해도 큰 뜻이 없어 빠른 쪽으로. 진짜 방어는 잠금과 표 권한)'),
  ('keep_plays_days', 120, '올린 판 낱낱의 기록을 지우기까지(모은 숫자는 남음)'),
  ('keep_class_days', 550, '만든 지 이만큼 지난 학급을 통째로 지움(한 학년도 + 여유). 0 이면 지우지 않음'),
  ('report_per_10m', 30, '같은 인터넷 주소에서 10분 동안 보낼 수 있는 제보(한 교실이 한 주소를 같이 쓰므로 넉넉히)'),
  ('reports_per_day', 2000, '하루에 받는 제보 전체 상한(장난으로 저장 공간을 채우는 것 막기)'),
  ('keep_report_days', 365, '받은 제보를 지우기까지'),
  ('keep_tlog_days', 400, '선생님 접속기록을 지우기까지(안전성 확보조치 기준 제8조: 1년 이상 보관. 365 보다 작게 하지 마세요)')
on conflict (k) do nothing;
create or replace function mmk.cfg(p_k text) returns int language sql stable set search_path = '' as $$ select v from mmk.cfg where k = p_k $$;

-- 학교 목록(공공데이터: 전국초중등학교위치표준데이터). `node tools/schools/seed.js --sql mmk.schools` 로 만든 SQL 을 돌려 채워요
create table if not exists mmk.schools (
  id text primary key check (id ~ '^B[0-9]{9}$'),
  name text not null, sido text not null, sgg text not null default '', lv text not null default '');

-- 지도 코드(시도·시군구·대륙·나라). '함께 찾은 곳'에 없는 코드가 섞이지 않게. server/sql/05_codes.sql(도구가 만든 파일)로 채워요
create table if not exists mmk.codes (atlas text not null check (atlas in ('korea', 'world')), t text not null check (t in ('g', 'u')), c text not null, primary key (atlas, t, c));

-- 선생님: Supabase Auth 의 사용자(auth.users.id)와 1:1. 전자우편 주소는 여기에 따로 두지 않아요(auth.users 한 곳에만).
-- verified 는 운영자가 확인한 선생님(학교 순위에 들어가고, 같은 학교의 다른 선생님 학급과 함께 보이는 조건).
-- Auth 에서 사용자를 지우면 선생님 줄·학급·학생·기록이 줄줄이 함께 지워져요(on delete cascade).
-- hold 는 운영자가 거는 멈춤: 확인된 도메인의 주소라도 다시 저절로 확인되지 않아요(이상한 학급을 학교 순위에서 빼 둘 때).
create table if not exists mmk.teachers (
  uid uuid primary key references auth.users (id) on delete cascade,
  verified boolean not null default false,
  hold boolean not null default false,
  created_at timestamptz not null default now());
alter table mmk.teachers add column if not exists hold boolean not null default false; -- 먼저 올린 서버에 다시 돌릴 때
-- 이 도메인의 전자우편으로 들어온 선생님은 저절로 verified (예: 교육청 메일). 비워 두면 운영자가 손으로 확인해요
create table if not exists mmk.verified_domains (domain text primary key check (domain = lower(domain) and domain !~ '@'), note text not null default '');

create table if not exists mmk.classes (
  code text primary key check (code ~ '^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$'),
  teacher uuid not null references mmk.teachers (uid) on delete cascade,
  school_id text, school_name text, school_sido text not null default '', school_sgg text not null default '', school_custom boolean not null default false,
  grade text not null default '' check (char_length(grade) <= 8),
  name text not null check (char_length(name) between 1 and 12),
  size int not null check (size between 1 and 60),
  board boolean not null default true,
  year int not null,
  created_at timestamptz not null);
create index if not exists classes_teacher on mmk.classes (teacher);
create index if not exists classes_school on mmk.classes (school_id) where school_id is not null;

create table if not exists mmk.students (
  code text not null references mmk.classes (code) on delete cascade,
  num int not null check (num between 1 and 99),
  pin_hash text not null,
  bundle jsonb, bundle_at timestamptz,          -- 학생 화면의 기록 묶음(화면 복원용. 서버는 믿지 않음)
  bundle_rev int not null default 0,            -- 묶음의 판 번호: 올릴 때마다 +1. 화면이 아는 번호(base)와 같을 때만 받아요(앞 기기의 옛 사본이 새 기록을 덮어쓰지 않게)
  bundle_bytes int not null default 0,          -- 묶음 크기(학급 전체 상한을 싸게 살피려고)
  last_day date,                                -- 마지막으로 판을 올린 날
  kg text[] not null default '{}', ku text[] not null default '{}', wg text[] not null default '{}', wu text[] not null default '{}', -- 맞힌 곳(우리나라 시도·시군구, 세계 대륙·나라)
  gen int not null default 0,                   -- 기록 세대 번호: 선생님이 이 번호의 기록을 지울 때마다 +1 (기기에 남은 옛 사본이 다시 올라오지 못하게 화면이 견줌)
  primary key (code, num));
alter table mmk.students add column if not exists gen int not null default 0; -- 먼저 올린 서버에 다시 돌릴 때
alter table mmk.students add column if not exists bundle_rev int not null default 0; -- 먼저 올린 서버에 다시 돌릴 때
-- 번호 고치기(12-19): 번호는 1~99(여학생 1~, 남학생 31~ 처럼 떨어진 번호). 선생님이 뺀 번호(전출 등)는 기록을 지우고 줄만 남겨 off 로 둬요.
--   줄을 남기는 까닭: 뺀 번호를 다시 넣을 때 gen·bundle_rev 를 이어 가야, 그 번호를 쓰던 기기의 옛 사본이 새 학생 기록으로 올라가지 않아요
alter table mmk.students add column if not exists off boolean not null default false;
alter table mmk.students drop constraint if exists students_num_check;
alter table mmk.students add constraint students_num_check check (num between 1 and 99);
-- 판 번호가 생기기 전부터 묶음이 있던 줄은 1 로 올려 둬요. 새 규칙에서는 묶음이 있으면 판 번호가 1 이상이라(올릴 때마다 +1, 지우기는 묶음을 비우고 +1)
--   여러 번 돌려도 같아요. 0 으로 두면 화면이 아는 번호가 없거나(base 없음) 0 인 올리기가 그대로 받아들여져, 합치지 않고 서버 기록을 덮어쓸 수 있어요
--   (화면 파일이 먼저 올라가 옛 서버의 받기 답을 '빈 묶음·0'으로 읽은 기기 등. server/DEPLOY.md 의 '올리는 차례')
update mmk.students set bundle_rev = 1 where bundle_rev = 0 and bundle is not null;

-- 틀린 횟수·잠금. 없는 학급·번호로 틀려도 똑같이 세요(있는지 없는지 드러나지 않게). 오래된 줄은 mmk.cleanup() 이 지워요
create table if not exists mmk.login_fail (
  code text not null, num int not null, n int not null default 0, lock_s int not null default 0, until timestamptz, at timestamptz not null,
  primary key (code, num));

-- 학생 세션: 토큰(무작위 256비트)의 SHA-256 만 둬요. 표를 훔쳐봐도 토큰을 되살릴 수 없어요
create table if not exists mmk.sessions (
  th bytea primary key, code text not null, num int not null, exp timestamptz not null, at timestamptz not null,
  foreign key (code, num) references mmk.students (code, num) on delete cascade);
create index if not exists sessions_student on mmk.sessions (code, num);
create index if not exists sessions_exp on mmk.sessions (exp);

-- 올린 판 낱낱(같은 판을 두 번 세지 않으려고 id 를 기억). keep_plays_days 뒤에 지워요
create table if not exists mmk.plays (
  code text not null, num int not null, id text not null,
  at timestamptz not null, day date not null, game text not null, kind text not null, atlas text not null, lv int not null,
  n int not null, ok int not null, first int not null, fill_found int, fill_total int,
  quit boolean not null, retry boolean not null, team boolean not null, daily boolean not null, ms int not null,
  xp int not null, got timestamptz not null,
  primary key (code, num, id),
  foreign key (code, num) references mmk.students (code, num) on delete cascade);
create index if not exists plays_got on mmk.plays (got);

-- 학생·날짜별 모음(순위표는 이것만 봐요)
create table if not exists mmk.days (
  code text not null, num int not null, day date not null,
  xp int not null default 0, n int not null default 0, fin int not null default 0, first int not null default 0, qn int not null default 0,
  daily boolean not null default false,        -- 그날 '오늘의 문제' 덤을 이미 받았는지
  primary key (code, num, day),
  foreign key (code, num) references mmk.students (code, num) on delete cascade);
create index if not exists days_day on mmk.days (day);
-- 그날 그 놀이를 끝낸 판 수(5판째부터 반), 이 놀이를 끝낸 적이 있는지(첫 도전 덤)
create table if not exists mmk.reps (
  code text not null, num int not null, day date not null, game text not null, n int not null default 0,
  primary key (code, num, day, game),
  foreign key (code, num) references mmk.students (code, num) on delete cascade);
create table if not exists mmk.tried (
  code text not null, num int not null, game text not null,
  primary key (code, num, game),
  foreign key (code, num) references mmk.students (code, num) on delete cascade);

-- 횟수 제한용 창(고정 창). k 예: 'lf:ip:1.2.3.4'. 오래된 줄은 mmk.cleanup() 이 지워요
create table if not exists mmk.rate (k text not null, win timestamptz not null, n int not null default 0, primary key (k, win));

-- 선생님 접속기록: 누가(uid·전자우편) · 언제(at) · 어디서(ip) · 누구의 정보를(code·num) · 무엇을 했는지(act).
--   「개인정보의 안전성 확보조치 기준」 제8조(개인정보취급자의 접속기록 1년 이상 보관). keep_tlog_days 뒤에 mmk.cleanup() 이 지워요.
--   선생님이 탈퇴해도 이 기록은 남아야 해서(누가 무엇을 지웠는지) 다른 표에 매달지 않고(외래 키 없음) 전자우편을 함께 적어 둬요.
--   act: open(학급 관리 열기) · roster(학급 기록 보기) · class_create · class_update · students_add · pin_reset · pins_reset ·
--        student_clear(한 번호 기록 지우기) · nums_set(번호 고치기: 빠진 번호의 기록도 지움) · class_delete · teacher_delete(탈퇴)
create table if not exists mmk.tlog (
  id bigint generated always as identity primary key,
  at timestamptz not null, uid uuid not null, email text not null default '', ip text not null default '',
  act text not null, code text, num int);
create index if not exists tlog_at on mmk.tlog (at);
create index if not exists tlog_who on mmk.tlog (uid, act, at);

-- 제보: 학생·손님이 화면의 '제보하기'로 보낸 것(문제 내용이 틀림·정답 자리가 틀림·게임이 이상함). 관리자가 모아 보고 고쳐요(server/sql/90_analysis.sql).
--   누가 보냈는지는 적지 않아요(계정·학급·인터넷 주소 없음). 횟수 제한만 mmk.rate 에서 인터넷 주소로 세요(이틀 뒤 지워짐).
--   kind: fact(문제 내용이 틀림) · answer(정답 자리가 틀림) · bug(게임이 이상함) · etc(그 밖의 것)
--   msg: 아이가 쓴 글(300자까지. 전화번호·전자우편처럼 보이는 것은 가려서 둠). ctx: 화면이 붙인 상황(게임·문제·화면 크기 등)
--   done·note: 관리자가 살펴봤는지·메모. keep_report_days 뒤에 mmk.cleanup() 이 지워요
create table if not exists mmk.reports (
  id bigint generated always as identity primary key,
  at timestamptz not null, kind text not null check (kind in ('fact', 'answer', 'bug', 'etc')),
  msg text not null default '', ctx jsonb not null default '{}'::jsonb,
  done boolean not null default false, note text not null default '');
create index if not exists reports_at on mmk.reports (at);

-- 줄 단위 보안: 정책 없이 켜 두기(= API 역할은 표를 직접 못 봄)
do $$ declare t text; begin
  for t in select tablename from pg_tables where schemaname = 'mmk' loop
    execute format('alter table mmk.%I enable row level security', t);
    execute format('revoke all on table mmk.%I from public', t);
  end loop;
end $$;
do $$ declare r text; begin
  foreach r in array array['anon', 'authenticated'] loop
    if exists (select 1 from pg_roles where rolname = r) then
      execute format('revoke all on schema mmk from %I', r);
      execute format('revoke all on all tables in schema mmk from %I', r);
      execute format('revoke all on all functions in schema mmk from %I', r);
      execute format('alter default privileges in schema mmk revoke all on tables from %I', r);
      execute format('alter default privileges in schema mmk revoke all on functions from %I', r);
    end if;
  end loop;
end $$;
alter default privileges in schema mmk revoke execute on functions from public;
revoke execute on all functions in schema mmk from public;
