-- 로컬 시험 전용: 시계를 옮겨 볼 수 있게(설정 mmk.test_now = 1970년부터의 밀리초). 01_schema.sql 뒤에 돌려요. 실제 서버에는 돌리지 않아요.
create or replace function mmk.now() returns timestamptz language sql stable as
$$ select coalesce(to_timestamp(nullif(current_setting('mmk.test_now', true), '')::numeric / 1000.0), now()) $$;
