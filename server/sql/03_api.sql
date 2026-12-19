-- 지도 마스터 코리아 · 서버 3/4: 바깥에서 부르는 문(public.mmk_*)
-- 브라우저가 부를 수 있는 것은 이 파일의 함수뿐이에요(POST /rest/v1/rpc/mmk_…).
--   · security definer + search_path 비움: 함수 주인 권한으로 mmk 스키마를 건드리되, 이름은 모두 스키마를 붙여 써서 가로채기를 막아요.
--   · 모두 VOLATILE 이라 POST 로만 불려요(GET 주소에 비밀번호·토큰이 남지 않게).
--   · 학생 쪽은 anon(로그인 없는 열쇠)도 부를 수 있고, 선생님 쪽은 authenticated(전자우편 로그인)만.

create or replace function public.mmk_login(code text, num int, pin text) returns jsonb language sql volatile security definer set search_path = '' as $$ select mmk.login(code, num, pin) $$;
create or replace function public.mmk_resume(token text) returns jsonb language sql volatile security definer set search_path = '' as $$ select mmk.resume(token) $$;
create or replace function public.mmk_logout(token text) returns jsonb language sql volatile security definer set search_path = '' as $$ select mmk.logout(token) $$;
create or replace function public.mmk_pull(token text) returns jsonb language sql volatile security definer set search_path = '' as $$ select mmk.pull(token) $$;
drop function if exists public.mmk_push(text, jsonb); -- 예전 두 칸짜리. 같은 이름이 둘이면 PostgREST 가 어느 것을 부를지 못 골라요
-- base: 화면이 마지막으로 받은(올린) 판 번호(없으면 null → stale 로 지금 서버 것을 돌려줌)
create or replace function public.mmk_push(token text, bundle jsonb, base int) returns jsonb language sql volatile security definer set search_path = '' as $$ select mmk.push(token, bundle, base) $$;
create or replace function public.mmk_play(token text, play jsonb) returns jsonb language sql volatile security definer set search_path = '' as $$ select mmk.play(token, play) $$;
create or replace function public.mmk_board(token text, q jsonb) returns jsonb language sql volatile security definer set search_path = '' as $$ select mmk.board(token, q) $$;
-- 제보(손님도): 로그인과 상관없이 받아요. 누가 보냈는지는 넘기지 않아요
create or replace function public.mmk_report(rep jsonb) returns jsonb language sql volatile security definer set search_path = '' as $$ select mmk.report(rep) $$;

create or replace function public.mmk_teacher() returns jsonb language sql volatile security definer set search_path = '' as $$ select mmk.teacher() $$;
create or replace function public.mmk_class_create(school jsonb, grade text, name text, size int, board boolean) returns jsonb language sql volatile security definer set search_path = '' as $$ select mmk.class_create(school, grade, name, size, board) $$;
create or replace function public.mmk_classes() returns jsonb language sql volatile security definer set search_path = '' as $$ select mmk.classes_list() $$;
create or replace function public.mmk_class_update(code text, patch jsonb) returns jsonb language sql volatile security definer set search_path = '' as $$ select mmk.class_update(code, patch) $$;
create or replace function public.mmk_students_add(code text, n int) returns jsonb language sql volatile security definer set search_path = '' as $$ select mmk.students_add(code, n) $$;
create or replace function public.mmk_nums_set(code text, nums jsonb) returns jsonb language sql volatile security definer set search_path = '' as $$ select mmk.nums_set(code, nums) $$;
create or replace function public.mmk_roster(code text) returns jsonb language sql volatile security definer set search_path = '' as $$ select mmk.roster(code) $$;
create or replace function public.mmk_pin_reset(code text, num int) returns jsonb language sql volatile security definer set search_path = '' as $$ select mmk.pin_reset(code, num) $$;
create or replace function public.mmk_pins_reset(code text) returns jsonb language sql volatile security definer set search_path = '' as $$ select mmk.pins_reset(code) $$;
create or replace function public.mmk_student_clear(code text, num int) returns jsonb language sql volatile security definer set search_path = '' as $$ select mmk.student_clear(code, num) $$;
create or replace function public.mmk_class_delete(code text) returns jsonb language sql volatile security definer set search_path = '' as $$ select mmk.class_delete(code) $$;
create or replace function public.mmk_teacher_delete() returns jsonb language sql volatile security definer set search_path = '' as $$ select mmk.teacher_delete() $$;

-- 권한: 먼저 모두 거두고, 필요한 역할에만
do $$ declare f record; begin
  for f in select p.oid::regprocedure as sig, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname like 'mmk\_%' loop
    execute format('revoke all on function %s from public', f.sig);
    if exists (select 1 from pg_roles where rolname = 'anon') then execute format('revoke all on function %s from anon', f.sig); end if;
    if exists (select 1 from pg_roles where rolname = 'authenticated') then execute format('revoke all on function %s from authenticated', f.sig); end if;
    if f.proname in ('mmk_login', 'mmk_resume', 'mmk_logout', 'mmk_pull', 'mmk_push', 'mmk_play', 'mmk_board', 'mmk_report') then
      execute format('grant execute on function %s to anon, authenticated', f.sig);
    else
      execute format('grant execute on function %s to authenticated', f.sig);
    end if;
  end loop;
end $$;
