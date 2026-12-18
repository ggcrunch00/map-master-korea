-- 지도 마스터 코리아 · 서버 4/4: 치우기(오래된 것 지우기)
-- 개인정보는 필요한 동안만 둔다는 원칙에 맞춰, 날마다 한 번 돌려요.
create or replace function mmk.cleanup() returns jsonb language plpgsql volatile set search_path = '' as $$
declare v_now timestamptz := mmk.now(); n1 int; n2 int; n3 int; n4 int; n5 int := 0; n6 int; n7 int; n8 int;
begin
  delete from mmk.sessions where exp < v_now - interval '1 day'; get diagnostics n1 = row_count;
  delete from mmk.rate where win < v_now - interval '2 days'; get diagnostics n2 = row_count;
  delete from mmk.login_fail where at < v_now - interval '2 days' and (until is null or until < v_now); get diagnostics n3 = row_count;
  delete from mmk.plays where got < v_now - make_interval(days => mmk.cfg('keep_plays_days')); get diagnostics n4 = row_count;
  delete from mmk.reps where day < mmk.today() - 3; get diagnostics n6 = row_count;
  -- 선생님 접속기록: 1년 이상 둔 뒤 지움(조절값을 잘못 줄여도 365일보다 먼저 지우지 않음)
  delete from mmk.tlog where at < v_now - make_interval(days => greatest(365, mmk.cfg('keep_tlog_days'))); get diagnostics n7 = row_count;
  delete from mmk.reports where at < v_now - make_interval(days => mmk.cfg('keep_report_days')); get diagnostics n8 = row_count;
  if mmk.cfg('keep_class_days') > 0 then
    delete from mmk.login_fail f where f.code in (select code from mmk.classes where created_at < v_now - make_interval(days => mmk.cfg('keep_class_days')));
    delete from mmk.classes where created_at < v_now - make_interval(days => mmk.cfg('keep_class_days')); get diagnostics n5 = row_count;
  end if;
  return jsonb_build_object('sessions', n1, 'rate', n2, 'login_fail', n3, 'plays', n4, 'classes', n5, 'reps', n6, 'tlog', n7, 'reports', n8);
end $$;
revoke execute on function mmk.cleanup() from public;

-- 날마다 한국 시간 새벽 3시 17분(UTC 18:17)에 돌리기. Supabase: Database > Extensions 에서 pg_cron 을 켠 뒤 아래 줄을 SQL Editor 에서 돌려요.
--   select cron.schedule('mmk-cleanup', '17 18 * * *', 'select mmk.cleanup()');
-- pg_cron 의 실행 기록(cron.job_run_details)은 저절로 지워지지 않으니 함께 예약해요.
--   select cron.schedule('mmk-cron-log', '27 18 * * 0', $$delete from cron.job_run_details where end_time < now() - interval '14 days'$$);
