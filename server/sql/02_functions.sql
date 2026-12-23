-- 지도 마스터 코리아 · 서버 2/4: 속 함수(비공개 스키마 mmk). 브라우저는 이 함수들을 직접 부를 수 없고 03_api.sql 의 public.mmk_* 로만 들어와요.
-- 돌려주는 꼴: 성공 {"ok": 값}, 실패 {"err": {"code": "bad", …}}.
--   실패를 예외(raise)로 내지 않는 까닭: 예외는 트랜잭션을 되돌려서 '틀린 횟수 세기'·'요청 횟수 세기'까지 없던 일이 되기 때문이에요.
-- 셈법은 server/CONTRACT.md 와 js/account.js(MockBackend)·js/progress.js(xpOf) 와 한 글자도 다르지 않게.

create or replace function mmk.ok(p jsonb) returns jsonb language sql immutable as $$ select jsonb_build_object('ok', p) $$;
create or replace function mmk.err(p_code text, p_extra jsonb default '{}'::jsonb) returns jsonb language sql immutable as
$$ select jsonb_build_object('err', jsonb_build_object('code', p_code) || coalesce(p_extra, '{}'::jsonb)) $$;

-- 요청한 쪽의 인터넷 주소. Cloudflare 가 붙이는 cf-connecting-ip(손님이 꾸밀 수 없음)를 먼저, 없으면 x-forwarded-for 의 첫 값.
-- 주소를 알 수 없으면 '?' 한 바구니에 모아 세요(모르는 쪽이 유리해지지 않게).
create or replace function mmk.ip() returns text language plpgsql stable set search_path = '' as $$
declare h json; v text;
begin
  begin h := nullif(current_setting('request.headers', true), '')::json; exception when others then h := null; end;
  if h is null then return '?'; end if;
  v := coalesce(nullif(btrim(h->>'cf-connecting-ip'), ''), nullif(btrim(split_part(coalesce(h->>'x-forwarded-for', ''), ',', 1)), ''), '?');
  -- IPv6 는 한 집·한 기기가 주소를 2^64 개까지 바꿔 쓸 수 있어서 앞 64비트(/64)로 묶어 세요
  begin if family(v::inet) = 6 then v := host(network(set_masklen(v::inet, 64))) || '/64'; else v := host(v::inet); end if;
  exception when others then v := left(v, 64); end;
  return v;
end $$;

-- 횟수 제한(고정 창). hit: 한 번 세고, 넘었으면 true.  over: 세지 않고 넘었는지만.  left_s: 지금 창이 끝날 때까지 초
create or replace function mmk.win(p_win int) returns timestamptz language sql stable set search_path = '' as
$$ select to_timestamp(floor(extract(epoch from mmk.now()) / p_win) * p_win) $$;
create or replace function mmk.hit(p_k text, p_win int, p_lim int) returns boolean language plpgsql volatile set search_path = '' as $$
declare c int;
begin
  insert into mmk.rate as r (k, win, n) values (p_k, mmk.win(p_win), 1)
    on conflict (k, win) do update set n = r.n + 1 returning r.n into c;
  return c > p_lim;
end $$;
create or replace function mmk.over(p_k text, p_win int, p_lim int) returns boolean language sql stable set search_path = '' as
$$ select coalesce((select n from mmk.rate where k = p_k and win = mmk.win(p_win)), 0) >= p_lim $$;
create or replace function mmk.left_s(p_win int) returns int language sql stable set search_path = '' as
$$ select greatest(1, ceil(extract(epoch from (mmk.win(p_win) + make_interval(secs => p_win) - mmk.now())))::int) $$;

-- 글 다듬기·이름표(계약서의 규칙 그대로)
create or replace function mmk.clean(p text, p_max int) returns text language sql immutable as
$$ select left(regexp_replace(regexp_replace(coalesce(p, ''), '[\r\n<>]', '', 'g'), '^\s+|\s+$', '', 'g'), p_max) $$;
create or replace function mmk.label(p_grade text, p_name text) returns text language sql immutable set search_path = '' as $$
  select case when g = '' then n else g || ' ' || n end from (
    select case when gr = '' then '' when gr ~ '^[0-9~·,\-\s]+$' then gr || '학년' else gr end as g,
           case when nm ~ '^[0-9]+$' then nm || '반' when nm ~ '(반|학급|교실)$' then nm else nm || '반' end as n
    from (select mmk.clean(p_grade, 8) as gr, mmk.clean(p_name, 12) as nm) a) b $$;

-- 반올림: 0.5 는 올림(자바스크립트의 Math.round 와 같게). a ÷ b 를 소수 첫째·셋째 자리까지
create or replace function mmk.q1(a numeric, b numeric) returns numeric language sql immutable as $$ select floor(a * 10 / b + 0.5) / 10 $$;
create or replace function mmk.q3(a numeric, b numeric) returns numeric language sql immutable as $$ select floor(a * 1000 / b + 0.5) / 1000 $$;
-- 성장: 앞 기간 점수가 30 미만이면 없음
create or replace function mmk.grow(cur numeric, prev numeric) returns numeric language sql immutable set search_path = '' as
$$ select case when prev >= 30 then mmk.q3(cur - prev, prev) end $$;

-- 무작위(암호용 난수)
create or replace function mmk.new_pin() returns text language plpgsql volatile set search_path = '' as $$
declare p text; b bytea;
begin
  loop
    b := extensions.gen_random_bytes(4);
    p := lpad((((get_byte(b, 0)::bigint << 24) | (get_byte(b, 1) << 16) | (get_byte(b, 2) << 8) | get_byte(b, 3)) % 10000)::text, 4, '0');
    exit when p !~ '^(\d)\1{3}$' and position(p in '0123456789') = 0 and position(p in '9876543210') = 0; -- 1111·1234·4321 같은 것은 안 만듦
  end loop;
  return p;
end $$;
create or replace function mmk.new_code() returns text language plpgsql volatile set search_path = '' as $$
declare abc constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; b bytea := extensions.gen_random_bytes(6); s text := '';
begin
  for i in 0..5 loop s := s || substr(abc, (get_byte(b, i) & 31) + 1, 1); end loop;
  return s;
end $$;
create or replace function mmk.pin_hash(p_pin text) returns text language sql volatile set search_path = '' as
$$ select extensions.crypt(p_pin, extensions.gen_salt('bf', mmk.cfg('bcrypt_cost'))) $$;
create or replace function mmk.th(p_token text) returns bytea language sql immutable as $$ select sha256(convert_to(p_token, 'UTF8')) $$;

-- 자료 → 화면에 줄 꼴
create or replace function mmk.school_json(c mmk.classes, p_full boolean) returns jsonb language sql immutable as $$
  select case when c.school_id is null then null
    when p_full then jsonb_build_object('id', c.school_id, 'name', c.school_name, 'sido', c.school_sido, 'sgg', c.school_sgg) || case when c.school_custom then '{"custom":true}'::jsonb else '{}'::jsonb end
    else jsonb_build_object('id', c.school_id, 'name', c.school_name) end $$;
create or replace function mmk.cls_json(c mmk.classes) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('code', c.code, 'school', mmk.school_json(c, true), 'grade', c.grade, 'name', c.name, 'label', mmk.label(c.grade, c.name),
    'size', c.size, 'board', c.board, 'year', c.year, 'at', floor(extract(epoch from c.created_at) * 1000)::bigint,
    'nums', coalesce((select jsonb_agg(s.num order by s.num) from mmk.students s where s.code = c.code and not s.off), '[]'::jsonb)) $$;
create or replace function mmk.acct_json(c mmk.classes, p_num int) returns jsonb language sql immutable set search_path = '' as $$
  select jsonb_build_object('uid', c.code || '-' || p_num, 'code', c.code, 'num', p_num, 'className', mmk.label(c.grade, c.name), 'school', mmk.school_json(c, false)) $$;

-- ── 학생: 로그인 ──
-- 막는 것 세 겹: ① 같은 학급·번호로 5번 연달아 틀리면 잠금(5분 → 두 배씩 → 최대 1시간), ② 20번 연달아 틀리면 하루 잠금(선생님이 풀어 줌),
--   ③ 같은 인터넷 주소에서 10분에 100번 넘게 틀리면 그 주소는 잠깐 쉬게. 없는 학급·번호로 틀려도 똑같이 세고 똑같이 대답해요.
create or replace function mmk.login(p_code text, p_num int, p_pin text) returns jsonb language plpgsql volatile set search_path = '' as $$
declare
  v_now timestamptz := mmk.now(); v_code text := upper(btrim(coalesce(p_code, ''))); v_ip text := mmk.ip();
  f mmk.login_fail; s mmk.students; c mmk.classes; v_ok boolean := false; v_tok text; v_exp timestamptz;
begin
  if v_code !~ '^[A-Z0-9]{6}$' or p_num is null or p_num not between 1 and 99 or coalesce(p_pin, '') !~ '^[0-9]{4}$' then return mmk.err('bad'); end if;
  if mmk.over('lf:ip:' || v_ip, 600, mmk.cfg('ip_fail_per_10m')) then return mmk.err('limit', jsonb_build_object('wait', mmk.left_s(600))); end if;
  -- 틀린 횟수 줄을 먼저 잡아 둠(없으면 0 으로 만들어서). 같은 번호로 한꺼번에 여러 번 찔러도 차례로 세게 돼요
  insert into mmk.login_fail (code, num, n, at) values (v_code, p_num, 0, v_now) on conflict (code, num) do nothing;
  select * into f from mmk.login_fail where code = v_code and num = p_num for update;
  if f.until is not null and f.until > v_now then return mmk.err('locked', jsonb_build_object('wait', ceil(extract(epoch from (f.until - v_now)))::int)); end if;
  select * into s from mmk.students where code = v_code and num = p_num and not off; -- 뺀 번호는 없는 번호와 똑같이
  if s.code is not null then v_ok := coalesce(s.pin_hash = extensions.crypt(p_pin, s.pin_hash), false);
  else perform extensions.crypt(p_pin, extensions.gen_salt('bf', mmk.cfg('bcrypt_cost'))); -- 없는 학급·번호도 걸리는 시간이 비슷하게
  end if;
  if not v_ok then
    f.n := f.n + 1;
    perform mmk.hit('lf:ip:' || v_ip, 600, 0);
    if f.n >= mmk.cfg('hard_lock_n') then f.lock_s := mmk.cfg('hard_lock_s');
    elsif f.n >= mmk.cfg('fail_lock_n') then f.lock_s := case when f.lock_s > 0 then least(f.lock_s * 2, mmk.cfg('lock_max_s')) else mmk.cfg('lock_base_s') end;
    end if;
    if f.n >= mmk.cfg('fail_lock_n') then
      update mmk.login_fail set n = f.n, at = v_now, lock_s = f.lock_s, until = v_now + make_interval(secs => f.lock_s) where code = v_code and num = p_num;
      return mmk.err('locked', jsonb_build_object('wait', f.lock_s));
    end if;
    update mmk.login_fail set n = f.n, at = v_now where code = v_code and num = p_num;
    return mmk.err('bad', jsonb_build_object('left', mmk.cfg('fail_lock_n') - f.n));
  end if;
  delete from mmk.login_fail where code = v_code and num = p_num;
  select * into c from mmk.classes where code = v_code;
  v_tok := encode(extensions.gen_random_bytes(32), 'hex'); v_exp := v_now + make_interval(hours => mmk.cfg('session_h'));
  delete from mmk.sessions where code = v_code and num = p_num and exp <= v_now;
  -- 한 번호에 살아 있는 세션은 5개까지(오래된 것부터 지움): 같은 번호를 여러 기기에 켜 두고 잊는 일이 쌓이지 않게
  delete from mmk.sessions where th in (select th from mmk.sessions where code = v_code and num = p_num order by at desc offset 4);
  insert into mmk.sessions (th, code, num, exp, at) values (mmk.th(v_tok), v_code, p_num, v_exp, v_now);
  return mmk.ok(mmk.acct_json(c, p_num) || jsonb_build_object('gen', s.gen, 'token', v_tok, 'exp', floor(extract(epoch from v_exp) * 1000)::bigint));
end $$;

-- 토큰 → 학생. 틀리거나 끝난 토큰이면 code 가 null
create or replace function mmk.sess(p_token text, out code text, out num int) language sql stable set search_path = '' as $$
  select s.code, s.num from mmk.sessions s
  where coalesce(p_token, '') ~ '^[0-9a-f]{64}$' and s.th = mmk.th(p_token) and s.exp > mmk.now() $$;

create or replace function mmk.resume(p_token text) returns jsonb language plpgsql stable set search_path = '' as $$
declare v_code text; v_num int; c mmk.classes; v_exp timestamptz;
begin
  select s.code, s.num into v_code, v_num from mmk.sess(p_token) s;
  if v_code is null then return mmk.err('auth'); end if;
  select * into c from mmk.classes where code = v_code;
  select exp into v_exp from mmk.sessions where th = mmk.th(p_token);
  return mmk.ok(mmk.acct_json(c, v_num) || jsonb_build_object('exp', floor(extract(epoch from v_exp) * 1000)::bigint));
end $$;
create or replace function mmk.logout(p_token text) returns jsonb language plpgsql volatile set search_path = '' as $$
begin
  if coalesce(p_token, '') ~ '^[0-9a-f]{64}$' then delete from mmk.sessions where th = mmk.th(p_token); end if;
  return mmk.ok(null);
end $$;

-- ── 학생: 내 기록 묶음(화면 복원용) ──
-- 묶음에는 판 번호(bundle_rev)가 붙어요. pull 은 { bundle, rev } 를 주고, push 는 화면이 아는 번호(base)가 지금 번호와 같을 때만 받고 +1.
-- 다르면 stale 에 지금 서버 것({ bundle, rev })을 실어 돌려줘요(아무것도 안 바꿈). 화면이 둘을 합쳐 다시 올려요(js/account.js 의 merge).
-- 번호가 맞아도 들어온 묶음의 경험치(prog.xp)가 저장된 것보다 작으면 똑같이 stale(server/CONTRACT.md '경험치가 줄어드는 올리기'). 경험치가 정당하게 줄어드는 길은 없어서
--   (합치기는 큰 쪽, 기록 지우기는 묶음을 null 로), 화면 쪽에 아직 못 찾은 틈이 있어도 서버 기록이 줄지 않게 한 번 더 막아요.
--   두 쪽 모두 0 이상 정수로 읽힐 때만 견줘요(mmk.jint). 빈 기록·이상한 꼴이면 예전처럼 받아요
create or replace function mmk.pull(p_token text) returns jsonb language plpgsql volatile set search_path = '' as $$
declare v_code text; v_num int;
begin
  select s.code, s.num into v_code, v_num from mmk.sess(p_token) s;
  if v_code is null then return mmk.err('auth'); end if;
  if mmk.hit('pull:' || v_code || '-' || v_num, 3600, mmk.cfg('pull_per_h')) then return mmk.err('limit'); end if;
  return mmk.ok((select jsonb_build_object('bundle', bundle, 'rev', bundle_rev) from mmk.students where code = v_code and num = v_num));
end $$;
drop function if exists mmk.push(text, jsonb); -- 예전 두 칸짜리(판 번호 없음)
create or replace function mmk.push(p_token text, p_bundle jsonb, p_base int) returns jsonb language plpgsql volatile set search_path = '' as $$
declare v_code text; v_num int; v_bytes int; v_rev int; v_cur jsonb;
begin
  select s.code, s.num into v_code, v_num from mmk.sess(p_token) s;
  if v_code is null then return mmk.err('auth'); end if;
  if p_bundle is null or jsonb_typeof(p_bundle) <> 'object' then return mmk.err('invalid'); end if;
  v_bytes := octet_length(p_bundle::text);
  if v_bytes > 262144 then return mmk.err('limit', jsonb_build_object('msg', '기록이 너무 커서 올리지 못했어요.')); end if;
  if mmk.hit('push:' || v_code || '-' || v_num, 3600, mmk.cfg('push_per_h')) then return mmk.err('limit'); end if;
  -- 학급 전체 묶음 크기 상한(가짜 학급으로 저장 공간을 채우지 못하게). 보통 학급은 한참 못 미쳐요
  if v_bytes + (select coalesce(sum(bundle_bytes), 0) from mmk.students where code = v_code and num <> v_num) > mmk.cfg('class_bundle_kb')::bigint * 1024 then
    return mmk.err('limit', jsonb_build_object('msg', '기록이 너무 커서 올리지 못했어요.'));
  end if;
  -- 한 문장으로 견주고 바꿔요: 둘이 같은 base 로 동시에 올려도 하나만 됨(뒤의 것은 줄 잠금을 기다렸다가 바뀐 번호를 보고 0줄)
  update mmk.students set bundle = p_bundle, bundle_at = mmk.now(), bundle_bytes = v_bytes, bundle_rev = bundle_rev + 1
    where code = v_code and num = v_num and bundle_rev = p_base
      -- 경험치가 줄면 받지 않아요. 서버 묶음에 경험치가 있는데 새 묶음에 경험치가 없거나 꼴이 틀려도 받지 않아요(prog 가 빠진 묶음이 기록을 통째로 덮지 못하게)
      and not coalesce(mmk.jint(p_bundle->'prog', 'xp', 0, 999999999999999) < mmk.jint(bundle->'prog', 'xp', 0, 999999999999999),
                       mmk.jint(bundle->'prog', 'xp', 0, 999999999999999) is not null)
    returning bundle_rev into v_rev;
  if v_rev is null then
    select jsonb_build_object('bundle', bundle, 'rev', bundle_rev) into v_cur from mmk.students where code = v_code and num = v_num;
    return mmk.err('stale', v_cur);
  end if;
  return mmk.ok(jsonb_build_object('rev', v_rev));
end $$;

-- ── 학생: 판 올리기 ──
-- 판 경험치(정수로만 셈). js/progress.js 의 xpOf 와 같아야 해요(server/test 가 수천 판을 견줘 봐요)
create or replace function mmk.play_xp(p_n int, p_ok int, p_first int, p_found int, p_total int, p_quit boolean, p_retry boolean, p_team boolean,
                                       p_first_game boolean, p_first_daily boolean, p_reps int) returns int language sql immutable as $$
  select case when p_retry or p_reps >= 4 then (s + 1) / 2 else s end
  from (select (case when p_team then least(b, 40) else b end)
             + (case when not p_quit and (p_n > 0 or p_total is not null) then 20 else 0 end)
             + (case when p_first_game then 30 else 0 end) + (case when p_first_daily then 50 else 0 end) as s
        from (select case when p_total is not null then least(150, (p_found * 200 + p_total) / (2 * p_total) + least(50, p_found))
                          else least(150, p_ok * 8 + p_first * 4) end as b) x) y $$;
-- JSON 의 정수(꼴과 범위가 맞을 때만 값, 아니면 null)
create or replace function mmk.jint(p jsonb, p_k text, p_lo bigint, p_hi bigint) returns bigint language sql immutable as $$
  select case when jsonb_typeof(p->p_k) = 'number' and (p->>p_k) ~ '^[0-9]{1,15}$' and (p->>p_k)::bigint between p_lo and p_hi then (p->>p_k)::bigint end $$;
create or replace function mmk.jcodes(p jsonb, p_k text) returns text[] language sql immutable as $$
  select case when jsonb_typeof(p->p_k) = 'array' and jsonb_array_length(p->p_k) <= 300
              and not exists (select 1 from jsonb_array_elements(p->p_k) e where jsonb_typeof(e) <> 'string' or (e #>> '{}') !~ '^[A-Za-z0-9_-]{1,12}$')
         then coalesce((select array_agg(e #>> '{}') from jsonb_array_elements(p->p_k) e), '{}'::text[]) end $$;

-- 서버가 받는 게임 이름(js/app.js 의 GAMES 의 id 와 같아야 해요. server/test/server_test.js 가 견줘요).
--   새 게임을 넣으면 여기에도 더하고 02 를 다시 올려요. 모르는 이름으로 판을 지어 올려 '첫 도전' 경험치를 거듭 받지 못하게
create or replace function mmk.games() returns text[] language sql immutable as $$
  select array['find', 'quiz', 'latlon', 'spot', 'memory', 'nbr', 'fill', 'shape', 'where', 'cho', 'flagpick', 'flag', 'capital', 'rush', 'hot', 'route', 'climate', 'twenty', 'between', 'season', 'bigger', 'dist', 'order', 'top', 'choro', 'dir', 'cont', 'hemi', 'belong', 'era', 'odd', 'photo', 'timeline', 'puzzle', 'color', 'label', 'daily',
    'pair', 'bingo', 'land', 'ox', 'words', 'swap', 'trip', 'cappin', 'arrive', 'jumble', 'missing', 'sort', 'cross', 'near', 'edge', 'gather', 'snake']::text[] $$;
create or replace function mmk.play(p_token text, p jsonb) returns jsonb language plpgsql volatile set search_path = '' as $$
declare
  v_code text; v_num int; v_now timestamptz := mmk.now(); v_at timestamptz; v_day date; v_ms numeric;
  v_id text; v_game text; v_kind text; v_atlas text; v_lv int; v_n int; v_ok int; v_first int; v_msx int; v_found int; v_total int;
  v_quit boolean; v_retry boolean; v_team boolean; v_daily boolean; v_g text[]; v_u text[];
  d mmk.days; v_done boolean; v_fg boolean; v_fd boolean; v_reps int; v_xp int; old record;
begin
  select s.code, s.num into v_code, v_num from mmk.sess(p_token) s;
  if v_code is null then return mmk.err('auth'); end if;
  -- 꼴 살피기(js/account.js 의 okPlay 와 같게)
  if p is null or jsonb_typeof(p) <> 'object' then return mmk.err('invalid'); end if;
  v_id := p->>'id'; v_game := p->>'game'; v_kind := p->>'kind'; v_atlas := p->>'atlas';
  if jsonb_typeof(p->'id') is distinct from 'string' or v_id !~ '^[A-Za-z0-9_-]{16,64}$'
     or jsonb_typeof(p->'game') is distinct from 'string' or v_game !~ '^[a-z0-9]{1,16}$' or not (v_game = any (mmk.games()))
     or jsonb_typeof(p->'kind') is distinct from 'string' or v_kind !~ '^[a-z]{1,8}$'
     or jsonb_typeof(p->'atlas') is distinct from 'string' or v_atlas !~ '^[a-z0-9]{1,16}$' then return mmk.err('invalid'); end if;
  v_lv := mmk.jint(p, 'lv', 0, 9); v_n := mmk.jint(p, 'n', 0, 1000); v_msx := mmk.jint(p, 'ms', 0, 86400000);
  if v_lv is null or v_n is null or v_msx is null then return mmk.err('invalid'); end if;
  v_ok := mmk.jint(p, 'ok', 0, v_n); if v_ok is null then return mmk.err('invalid'); end if;
  v_first := mmk.jint(p, 'first', 0, v_ok); if v_first is null then return mmk.err('invalid'); end if;
  if jsonb_typeof(p->'at') is distinct from 'number' then return mmk.err('invalid'); end if;
  if jsonb_typeof(p->'quit') is distinct from 'boolean' or jsonb_typeof(p->'retry') is distinct from 'boolean'
     or jsonb_typeof(p->'team') is distinct from 'boolean' or jsonb_typeof(p->'daily') is distinct from 'boolean' then return mmk.err('invalid'); end if;
  v_quit := (p->>'quit')::boolean; v_retry := (p->>'retry')::boolean; v_team := (p->>'team')::boolean; v_daily := (p->>'daily')::boolean;
  if p->'fill' is not null and jsonb_typeof(p->'fill') <> 'null' then
    if jsonb_typeof(p->'fill') <> 'object' then return mmk.err('invalid'); end if;
    v_total := mmk.jint(p->'fill', 'total', 1, 1000); if v_total is null then return mmk.err('invalid'); end if;
    v_found := mmk.jint(p->'fill', 'found', 0, v_total); if v_found is null then return mmk.err('invalid'); end if;
    if v_n <> 0 or v_ok <> 0 or v_first <> 0 or v_msx < v_found * 300 then return mmk.err('invalid'); end if;
  elsif v_msx < v_n * 300 then return mmk.err('invalid'); -- 너무 빠름
  end if;
  v_g := mmk.jcodes(p, 'g'); v_u := mmk.jcodes(p, 'u');
  if v_g is null or v_u is null then return mmk.err('invalid'); end if;
  -- 끝난 때: 미래(1분 넘게)거나 이틀 넘게 옛날이면 받은 때로
  v_ms := (p->>'at')::numeric;
  if v_ms > extract(epoch from v_now) * 1000 + 60000 or v_ms < extract(epoch from v_now) * 1000 - 172800000 then v_at := v_now;
  else v_at := to_timestamp(v_ms / 1000.0); end if;
  v_day := (v_at at time zone 'Asia/Seoul')::date;
  -- 같은 판을 두 번 올리면 처음 값을 그대로
  select xp, day into old from mmk.plays where code = v_code and num = v_num and id = v_id;
  if found then return mmk.ok(jsonb_build_object('xp', old.xp, 'day', to_char(old.day, 'YYYY-MM-DD'))); end if;
  -- 그날 줄을 잡고(동시에 올라와도 차례로) 하루 판 수를 살핌
  insert into mmk.days (code, num, day) values (v_code, v_num, v_day) on conflict do nothing;
  select * into d from mmk.days where code = v_code and num = v_num and day = v_day for update;
  select xp, day into old from mmk.plays where code = v_code and num = v_num and id = v_id; -- 기다리는 사이 같은 판이 들어왔을 수 있음
  if found then return mmk.ok(jsonb_build_object('xp', old.xp, 'day', to_char(old.day, 'YYYY-MM-DD'))); end if;
  if d.n >= mmk.cfg('plays_per_day') then return mmk.err('limit', jsonb_build_object('msg', '오늘은 판을 아주 많이 했어요. 내일 또 해요.')); end if;
  if mmk.hit('tp:' || (select teacher from mmk.classes where code = v_code), 86400, mmk.cfg('teacher_plays_per_day')) then return mmk.err('limit'); end if;
  v_done := not v_quit and not v_retry;
  v_fg := v_done and not exists (select 1 from mmk.tried where code = v_code and num = v_num and game = v_game);
  v_fd := v_done and v_daily and not d.daily;
  v_reps := coalesce((select n from mmk.reps where code = v_code and num = v_num and day = v_day and game = v_game), 0);
  v_xp := mmk.play_xp(v_n, v_ok, v_first, v_found, v_total, v_quit, v_retry, v_team, v_fg, v_fd, v_reps);
  insert into mmk.plays (code, num, id, at, day, game, kind, atlas, lv, n, ok, first, fill_found, fill_total, quit, retry, team, daily, ms, xp, got)
    values (v_code, v_num, v_id, v_at, v_day, v_game, v_kind, v_atlas, v_lv, v_n, v_ok, v_first, v_found, v_total, v_quit, v_retry, v_team, v_daily, v_msx, v_xp, v_now);
  update mmk.days set xp = xp + v_xp, n = n + 1, fin = fin + (case when v_quit then 0 else 1 end),
      first = first + (case when not v_quit and not v_team and v_total is null then v_first else 0 end),
      qn = qn + (case when not v_quit and not v_team and v_total is null then v_n else 0 end),
      daily = daily or (v_done and v_daily)
    where code = v_code and num = v_num and day = v_day;
  if v_done then
    insert into mmk.tried (code, num, game) values (v_code, v_num, v_game) on conflict do nothing;
    insert into mmk.reps as r (code, num, day, game, n) values (v_code, v_num, v_day, v_game, 1) on conflict (code, num, day, game) do update set n = r.n + 1;
  end if;
  -- 맞힌 곳: 우리나라·세계 지도만, 그리고 진짜 있는 코드만 모음
  if v_atlas = 'korea' then
    update mmk.students s set last_day = greatest(coalesce(s.last_day, v_day), v_day),
      kg = (select coalesce(array_agg(distinct x), '{}') from unnest(s.kg || array(select k.c from mmk.codes k where k.atlas = 'korea' and k.t = 'g' and k.c = any (v_g))) x),
      ku = (select coalesce(array_agg(distinct x), '{}') from unnest(s.ku || array(select k.c from mmk.codes k where k.atlas = 'korea' and k.t = 'u' and k.c = any (v_u))) x)
    where s.code = v_code and s.num = v_num;
  elsif v_atlas = 'world' then
    update mmk.students s set last_day = greatest(coalesce(s.last_day, v_day), v_day),
      wg = (select coalesce(array_agg(distinct x), '{}') from unnest(s.wg || array(select k.c from mmk.codes k where k.atlas = 'world' and k.t = 'g' and k.c = any (v_g))) x),
      wu = (select coalesce(array_agg(distinct x), '{}') from unnest(s.wu || array(select k.c from mmk.codes k where k.atlas = 'world' and k.t = 'u' and k.c = any (v_u))) x)
    where s.code = v_code and s.num = v_num;
  else
    update mmk.students s set last_day = greatest(coalesce(s.last_day, v_day), v_day) where s.code = v_code and s.num = v_num;
  end if;
  return mmk.ok(jsonb_build_object('xp', v_xp, 'day', to_char(v_day, 'YYYY-MM-DD')));
end $$;

-- ── 순위표 ──
-- 기간: 주(월요일~일요일)·달(1일~말일), 한국 날짜. a 첫날, b 다음 기간 첫날, lft 오늘을 넣어 센 남은 날(지난 기간은 0)
create or replace function mmk.period(p_kind text, p_back int, out a date, out b date, out lft int) language plpgsql stable set search_path = '' as $$
declare t date := mmk.today();
begin
  if p_kind = 'month' then a := (date_trunc('month', t::timestamp) - make_interval(months => p_back))::date; b := (a + interval '1 month')::date;
  else a := date_trunc('week', t::timestamp)::date - 7 * p_back; b := a + 7; end if;
  lft := case when p_back = 0 then b - t else 0 end;
end $$;
create or replace function mmk.period_json(p_kind text, p_back int) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('kind', case when p_kind = 'month' then 'month' else 'week' end, 'from', to_char(p.a, 'YYYY-MM-DD'), 'to', to_char(p.b - 1, 'YYYY-MM-DD'), 'left', p.lft, 'back', p_back)
  from mmk.period(p_kind, p_back) p $$;

-- 한 학급의 기간 [a, b) 모음. 센 경험치 = 학생·날짜마다 min(그날 경험치, 500)
create or replace function mmk.agg(p_code text, p_a date, p_b date, out xp int, out joined int, out first int, out qn int, out days int) language sql stable set search_path = '' as $$
  with s as (select d.num, sum(least(d.xp, 500)) x, sum(d.fin) f, sum(d.first) fi, sum(d.qn) q
             from mmk.days d where d.code = p_code and d.day >= p_a and d.day < p_b group by d.num)
  select coalesce(sum(x), 0)::int, (count(*) filter (where f > 0))::int, coalesce(sum(fi), 0)::int, coalesce(sum(q), 0)::int,
         (select count(distinct d.day) from mmk.days d where d.code = p_code and d.day >= p_a and d.day < p_b and d.n > 0)::int
  from s $$;

-- 우리 반 현황. p_num: 보는 학생의 번호(선생님이 볼 때는 null)
--   학생이 볼 때 함께한 사람이 3명 못 되면 점수(xp·per·acc)를 가리고 low 를 붙여요(우리 반 합 − 내가 보탠 것 = 짝의 점수가 되지 않게). 앞 기간도 같게.
create or replace function mmk.board_class(c mmk.classes, p_kind text, p_back int, p_num int) returns jsonb language plpgsql stable set search_path = '' as $$
declare
  p0 record; p1 record; pi record; cur record; prev record; x record;
  v_goal int := c.size * (case when p_kind = 'month' then 1200 else 300 end);
  v_made date := (c.created_at at time zone 'Asia/Seoul')::date; v_streak int := 0; v_mine jsonb := null; v_found jsonb; v_low boolean;
begin
  select * into p0 from mmk.period(p_kind, p_back); select * into p1 from mmk.period(p_kind, p_back + 1);
  select * into cur from mmk.agg(c.code, p0.a, p0.b); select * into prev from mmk.agg(c.code, p1.a, p1.b);
  v_low := p_num is not null and cur.joined < 3;
  -- 목표를 이룬 기간: 경험치 합 ≥ 목표이고 함께한 사람이 3명부터(누가 보든. 한두 명의 합이 목표를 넘었는지가 새지 않게)
  for i in p_back .. p_back + 59 loop
    select * into pi from mmk.period(p_kind, i);
    exit when pi.b <= v_made;
    if i = p_back then x := cur; else select * into x from mmk.agg(c.code, pi.a, pi.b); end if;
    if x.xp >= v_goal and x.joined >= 3 then v_streak := v_streak + 1; elsif i > p_back then exit; end if;
  end loop;
  select jsonb_build_object(
      'korea', jsonb_build_object('g', (select count(distinct v) from mmk.students s, unnest(s.kg) v where s.code = c.code), 'u', (select count(distinct v) from mmk.students s, unnest(s.ku) v where s.code = c.code)),
      'world', jsonb_build_object('g', (select count(distinct v) from mmk.students s, unnest(s.wg) v where s.code = c.code), 'u', (select count(distinct v) from mmk.students s, unnest(s.wu) v where s.code = c.code)))
    into v_found;
  if p_num is not null then
    v_mine := jsonb_build_object('xp', (select coalesce(sum(least(d.xp, 500)), 0)::int from mmk.days d where d.code = c.code and d.num = p_num and d.day >= p0.a and d.day < p0.b));
  end if;
  return jsonb_build_object('view', 'class', 'period', mmk.period_json(p_kind, p_back),
    'cls', jsonb_build_object('label', mmk.label(c.grade, c.name), 'size', c.size, 'school', mmk.school_json(c, false), 'board', c.board),
    'xp', case when not v_low then cur.xp end, 'per', case when not v_low then mmk.q1(cur.xp, c.size) end, 'goal', v_goal, 'joined', cur.joined,
    'acc', case when not v_low and cur.qn >= 100 then mmk.q3(cur.first, cur.qn) end, 'days', cur.days,
    'prev', case when p1.b <= v_made then null
                 when p_num is not null and prev.joined < 3 then jsonb_build_object('xp', null, 'per', null, 'joined', prev.joined)
                 else jsonb_build_object('xp', prev.xp, 'per', mmk.q1(prev.xp, c.size), 'joined', prev.joined) end,
    'streak', v_streak, 'found', v_found, 'mine', v_mine) || case when v_low then '{"low":true}'::jsonb else '{}'::jsonb end;
end $$;

-- 우리 학교 안 학급 순위.
--   같은 학교의 '순위표에 넣은' 학급 가운데 (확인된 선생님의 학급) 또는 (나와 같은 선생님의 학급)만 보여요.
--   확인되지 않은 사람이 남의 학교 이름으로 학급을 만들어 그 학교 아이들 화면에 끼어드는 일을 막으려는 거예요.
--   거꾸로 확인되지 않은 선생님의 학급에서 볼 때는 같은 선생님의 학급만 보여요(학교만 골라 남의 학급 이름·인원을 엿보지 못하게).
--   p_teacher: 선생님이 자기 학급으로 볼 때(내 학급 줄은 참여가 적어도 그대로). 학생이 볼 때는 내 학급 줄도 가려요.
drop function if exists mmk.board_school(mmk.classes, text, int, text); -- 예전 꼴(p_teacher 없음)
create or replace function mmk.board_school(c mmk.classes, p_kind text, p_back int, p_metric text, p_teacher boolean) returns jsonb language plpgsql stable set search_path = '' as $$
declare
  p0 record; p1 record; p2 record; v_metric text := case when p_metric in ('xp', 'join', 'acc', 'grow') then p_metric else 'xp' end;
  v_solo boolean := c.school_id is null or not c.board; v_rows jsonb;
begin
  select * into p0 from mmk.period(p_kind, p_back); select * into p1 from mmk.period(p_kind, p_back + 1); select * into p2 from mmk.period(p_kind, p_back + 2);
  with list as (
    select k.* from mmk.classes k
    where k.code = c.code
       or (not v_solo and k.school_id = c.school_id and k.board
           and (k.teacher = c.teacher
                -- 남의 학급은 보는 쪽(이 학급의 선생님)도 확인된 선생님일 때만. 확인 안 된 사람이 학교만 골라 그 학교 학급들을 엿보지 못하게
                or (exists (select 1 from mmk.teachers t where t.uid = c.teacher and t.verified)
                    and exists (select 1 from mmk.teachers t where t.uid = k.teacher and t.verified))))),
  a as (select k.code, mmk.label(k.grade, k.name) as label, k.size, g0.xp, g0.joined, g0.first, g0.qn, g1.xp as xp1, g1.joined as joined1, g1.first as first1, g1.qn as qn1, g2.xp as xp2, g2.joined as joined2
        from list k, mmk.agg(k.code, p0.a, p0.b) g0, mmk.agg(k.code, p1.a, p1.b) g1, mmk.agg(k.code, p2.a, p2.b) g2),
  m as (select a.*, mmk.q1(xp, size) as per, mmk.q3(joined, size) as jn, case when qn >= 100 then mmk.q3(first, qn) end as acc,
               mmk.q1(xp1, size) as per1, mmk.q3(joined1, size) as jn1, case when qn1 >= 100 then mmk.q3(first1, qn1) end as acc1, mmk.q1(xp2, size) as per2
        from a),
  -- 성장은 앞 기간에도 3명부터 함께했을 때만(앞 기간 한두 명의 점수가 성장률로 새지 않게)
  v as (select m.*, case when joined1 >= 3 then mmk.grow(per, per1) end as grow, case when joined2 >= 3 then mmk.grow(per1, per2) end as grow1 from m),
  w as (select v.*, case v_metric when 'xp' then per when 'join' then jn when 'acc' then acc else grow end as val,
               case v_metric when 'xp' then per1 when 'join' then jn1 when 'acc' then acc1 else grow1 end as val1 from v),
  r as (select w.*,
          case when not v_solo and joined >= 3 and val is not null then rank() over (partition by (not v_solo and joined >= 3 and val is not null) order by val desc) end as rk,
          case when not v_solo and joined1 >= 3 and val1 is not null then rank() over (partition by (not v_solo and joined1 >= 3 and val1 is not null) order by val1 desc) end as rk1
        from w)
  -- 참여가 3명 못 되는 학급은 점수를 주지 않아요(한두 명의 점수가 드러나지 않게). 함께한 사람 수만 보여요.
  -- 학생이 볼 때는 내 학급 줄도 가려요. 선생님이 자기 학급으로 볼 때만 내 학급 줄을 그대로
  select coalesce(jsonb_agg(
           case when joined < 3 and (code <> c.code or not coalesce(p_teacher, false))
             then jsonb_build_object('label', label, 'size', size, 'per', null, 'xp', null, 'joined', joined, 'join', null, 'acc', null, 'grow', null,
                                     'rank', null, 'prevRank', null, 'low', true, 'me', code = c.code)
             else jsonb_build_object('label', label, 'size', size, 'per', per, 'xp', xp, 'joined', joined, 'join', jn, 'acc', acc, 'grow', grow,
                                     'rank', rk, 'prevRank', rk1, 'low', joined < 3, 'me', code = c.code) end
           order by (rk is null), rk, label collate "ko-x-icu", code), '[]'::jsonb)
    into v_rows from r;
  return jsonb_build_object('view', 'school', 'period', mmk.period_json(p_kind, p_back), 'school', mmk.school_json(c, false), 'metric', v_metric, 'rows', v_rows)
    || case when not c.board then '{"off":true}'::jsonb else '{}'::jsonb end;
end $$;

-- 학교 순위: 목록에 있는 학교 · 순위표에 넣은 학급 · 확인된 선생님의 학급만.
--   학교 점수·정원 합·joined·학급 수는 함께한 사람이 3명부터인 학급만으로 셈해요(가린 학급의 점수가 학교 점수에 섞여 뺄셈으로 드러나지 않게)
create or replace function mmk.board_schools(c mmk.classes, p_kind text, p_back int, p_metric text, p_scope text) returns jsonb language plpgsql stable set search_path = '' as $$
declare
  p0 record; p1 record; p2 record; v_metric text := case when p_metric in ('xp', 'join', 'grow') then p_metric else 'xp' end;
  v_my text := case when c.code is not null and c.school_id is not null and not c.school_custom then c.school_id end;
  v_sido text := case when p_scope = 'sido' and v_my is not null and c.school_sido <> '' then c.school_sido end;
  v_out jsonb;
begin
  select * into p0 from mmk.period(p_kind, p_back); select * into p1 from mmk.period(p_kind, p_back + 1); select * into p2 from mmk.period(p_kind, p_back + 2);
  with cls as (
    select k.code, k.size, k.school_id from mmk.classes k join mmk.teachers t on t.uid = k.teacher
    where k.school_id is not null and not k.school_custom and k.board and t.verified and (v_sido is null or k.school_sido = v_sido)),
  per as (select * from (values (0, p0.a, p0.b), (1, p1.a, p1.b), (2, p2.a, p2.b)) v(i, a, b)),
  stu as (select p.i, d.code, d.num, sum(least(d.xp, 500)) x, sum(d.fin) f
          from mmk.days d join cls using (code) join per p on d.day >= p.a and d.day < p.b group by p.i, d.code, d.num),
  ca as (select i, code, sum(x) xp, count(*) filter (where f > 0) joined from stu group by i, code),
  sa as (select k.school_id, p.i,
           coalesce(sum(ca.xp) filter (where ca.joined >= 3), 0) xp, coalesce(sum(k.size) filter (where ca.joined >= 3), 0) size,
           coalesce(sum(ca.joined) filter (where ca.joined >= 3), 0) joined, count(*) filter (where ca.joined >= 3) classes
         from cls k cross join per p left join ca on ca.code = k.code and ca.i = p.i group by k.school_id, p.i),
  s as (select school_id, i, joined, classes, joined >= 5 as ok,
               case when size > 0 then mmk.q1(xp, size) else 0 end as per, case when size > 0 then mmk.q3(joined, size) else 0 end as jn from sa),
  -- 성장은 앞 기간에도 학교가 순위에 들 만큼(5명부터) 함께했을 때만. 앞 기간에 가린 학교 점수가 성장률로 거꾸로 셈해지지 않게(앞 순위의 성장도 같게)
  t as (select s0.school_id, s0.per, s0.joined, s0.jn, s0.classes, s0.ok, case when s1.ok then mmk.grow(s0.per, s1.per) end as grow,
               s1.per as per1, s1.jn as jn1, s1.ok as ok1, case when s2.ok then mmk.grow(s1.per, s2.per) end as grow1
        from s s0 join s s1 on s1.school_id = s0.school_id and s1.i = 1 join s s2 on s2.school_id = s0.school_id and s2.i = 2 where s0.i = 0),
  w as (select t.*, case v_metric when 'xp' then per when 'join' then jn else grow end as val, case v_metric when 'xp' then per1 when 'join' then jn1 else grow1 end as val1 from t),
  r as (select w.*, sc.name, sc.sido, sc.sgg,
          case when ok and val is not null then rank() over (partition by (ok and val is not null) order by val desc) end as rk,
          case when ok1 and val1 is not null then rank() over (partition by (ok1 and val1 is not null) order by val1 desc) end as rk1
        from w join mmk.schools sc on sc.id = w.school_id),
  -- 함께한 사람이 5명 못 되는 학교는 점수를 주지 않아요(우리 학교 줄에서도)
  j as (select rk, school_id, name, case when ok
          then jsonb_build_object('name', name, 'sido', sido, 'sgg', sgg, 'per', per, 'joined', joined, 'join', jn, 'classes', classes,
                 'grow', grow, 'rank', rk, 'prevRank', rk1, 'me', school_id is not distinct from v_my)
          else jsonb_build_object('name', name, 'sido', sido, 'sgg', sgg, 'per', null, 'joined', joined, 'join', null, 'classes', classes,
                 'grow', null, 'rank', null, 'prevRank', null, 'me', school_id is not distinct from v_my) end as row from r)
  select jsonb_build_object(
      'rows', coalesce((select jsonb_agg(row order by rk, name collate "ko-x-icu") from (select * from j where rk is not null order by rk, name collate "ko-x-icu" limit 50) z), '[]'::jsonb),
      'mine', (select row from j where school_id = v_my),
      'total', (select count(*) from j where rk is not null))
    into v_out;
  return jsonb_build_object('view', 'schools', 'period', mmk.period_json(p_kind, p_back), 'scope', case when v_sido is null then 'all' else 'sido' end, 'sido', v_sido, 'metric', v_metric) || v_out;
end $$;

-- ── 선생님 ── (Supabase Auth 로 로그인한 사람. 전자우편이 확인된 사용자만)
create or replace function mmk.me_teacher() returns mmk.teachers language plpgsql volatile set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_email text; t mmk.teachers;
begin
  if v_uid is null then return null; end if;
  select lower(u.email) into v_email from auth.users u where u.id = v_uid and u.email is not null and u.email_confirmed_at is not null;
  if v_email is null then return null; end if; -- 전자우편을 확인하지 않은 사용자(익명 로그인 등)는 선생님이 아님
  insert into mmk.teachers as x (uid, verified, created_at)
    values (v_uid, exists (select 1 from mmk.verified_domains d where d.domain = split_part(v_email, '@', 2)), mmk.now())
    on conflict (uid) do update set verified = (x.verified or excluded.verified) and not x.hold -- 운영자가 멈춰 둔(hold) 선생님은 다시 확인되지 않음
    returning * into t;
  return t;
end $$;
-- 접속기록 한 줄(mmk.tlog). p_quiet_s: 같은 선생님이 같은 일을 같은 학급·같은 주소에서 이 시간(초) 안에 또 하면 적지 않음(자주 불리는 '열기'·'보기'가 표를 채우지 않게)
create or replace function mmk.tlog_add(p_uid uuid, p_act text, p_code text default null, p_num int default null, p_quiet_s int default 0) returns void language plpgsql volatile set search_path = '' as $$
declare v_now timestamptz := mmk.now(); v_ip text := mmk.ip();
begin
  if p_quiet_s > 0 and exists (select 1 from mmk.tlog l where l.uid = p_uid and l.act = p_act and l.at > v_now - make_interval(secs => p_quiet_s)
      and l.code is not distinct from p_code and l.ip = v_ip) then return; end if;
  insert into mmk.tlog (at, uid, email, ip, act, code, num)
    values (v_now, p_uid, coalesce((select lower(u.email) from auth.users u where u.id = p_uid), ''), v_ip, p_act, p_code, p_num);
end $$;
create or replace function mmk.teacher() returns jsonb language plpgsql volatile set search_path = '' as $$
declare t mmk.teachers := mmk.me_teacher();
begin
  if t.uid is null then return mmk.ok(jsonb_build_object('signedIn', false)); end if;
  perform mmk.tlog_add(t.uid, 'open', null, null, 1800); -- 학급 관리 열기(30분에 한 줄)
  return mmk.ok(jsonb_build_object('signedIn', true, 'email', (select u.email from auth.users u where u.id = t.uid), 'verified', t.verified));
end $$;

-- 학교: 목록 학교는 id 만 믿고 나머지는 서버 표에서. 직접 쓴 학교는 이름만 받고 id 는 (선생님, 이름)으로 서버가 정함
create or replace function mmk.school_of(p jsonb, p_uid uuid, out id text, out name text, out sido text, out sgg text, out custom boolean, out bad text) language plpgsql stable set search_path = '' as $$
declare s mmk.schools;
begin
  custom := false; sido := ''; sgg := '';
  if p is null or jsonb_typeof(p) <> 'object' then id := null; return; end if; -- 학교 없음
  if coalesce((p->>'custom')::boolean, false) or coalesce(p->>'id', '') !~ '^B[0-9]{9}$' then
    name := mmk.clean(p->>'name', 30);
    if name = '' then bad := '학교 이름을 적어 주세요.'; return; end if;
    id := 'X' || left(encode(sha256(convert_to(p_uid::text || ':' || name, 'UTF8')), 'hex'), 20); custom := true; return;
  end if;
  select * into s from mmk.schools x where x.id = p->>'id';
  if s.id is null then bad := '학교를 목록에서 다시 골라 주세요.'; return; end if;
  id := s.id; name := s.name; sido := s.sido; sgg := s.sgg;
end $$;

create or replace function mmk.class_create(p_school jsonb, p_grade text, p_name text, p_size int, p_board boolean) returns jsonb language plpgsql volatile set search_path = '' as $$
declare t mmk.teachers := mmk.me_teacher(); v_grade text := mmk.clean(p_grade, 8); v_name text := mmk.clean(p_name, 12); sc record; c mmk.classes; v_code text; v_pin text; v_pins jsonb := '{}'; v_now timestamptz := mmk.now(); v_max int;
begin
  if t.uid is null then return mmk.err('auth'); end if;
  if mmk.hit('tw:' || t.uid, 3600, mmk.cfg('teacher_write_per_h')) then return mmk.err('limit'); end if;
  if v_name = '' then return mmk.err('invalid', jsonb_build_object('msg', '학급 이름을 적어 주세요.')); end if;
  if p_size is null or p_size not between 1 and 60 then return mmk.err('invalid', jsonb_build_object('msg', '학생 수는 1명부터 60명까지예요.')); end if;
  v_max := mmk.cfg(case when t.verified then 'teacher_classes' else 'teacher_classes_unverified' end);
  if (select count(*) from mmk.classes where teacher = t.uid) >= v_max then return mmk.err('limit', jsonb_build_object('msg', '학급은 ' || v_max || '개까지 만들 수 있어요.')); end if;
  select * into sc from mmk.school_of(p_school, t.uid);
  if sc.bad is not null then return mmk.err('invalid', jsonb_build_object('msg', sc.bad)); end if;
  loop v_code := mmk.new_code(); exit when not exists (select 1 from mmk.classes where code = v_code); end loop;
  insert into mmk.classes (code, teacher, school_id, school_name, school_sido, school_sgg, school_custom, grade, name, size, board, year, created_at)
    values (v_code, t.uid, sc.id, sc.name, coalesce(sc.sido, ''), coalesce(sc.sgg, ''), coalesce(sc.custom, false), v_grade, v_name, p_size, coalesce(p_board, true),
            (extract(year from (v_now at time zone 'Asia/Seoul')) - (case when extract(month from (v_now at time zone 'Asia/Seoul')) >= 3 then 0 else 1 end))::int, v_now)
    returning * into c;
  delete from mmk.login_fail where code = v_code;
  for i in 1 .. p_size loop
    v_pin := mmk.new_pin(); insert into mmk.students (code, num, pin_hash) values (v_code, i, mmk.pin_hash(v_pin)); v_pins := v_pins || jsonb_build_object(i::text, v_pin);
  end loop;
  perform mmk.tlog_add(t.uid, 'class_create', v_code);
  return mmk.ok(jsonb_build_object('cls', mmk.cls_json(c), 'pins', v_pins));
end $$;

-- 내 학급인지 살펴 돌려줌(아니면 null). 선생님 함수는 모두 이것을 거쳐요
create or replace function mmk.own(p_uid uuid, p_code text) returns mmk.classes language sql stable set search_path = '' as
$$ select c from mmk.classes c where c.code = upper(btrim(coalesce(p_code, ''))) and c.teacher = p_uid $$;

create or replace function mmk.classes_list() returns jsonb language plpgsql volatile set search_path = '' as $$
declare t mmk.teachers := mmk.me_teacher();
begin
  if t.uid is null then return mmk.err('auth'); end if;
  return mmk.ok(coalesce((select jsonb_agg(mmk.cls_json(c) order by c.created_at desc, c.code) from mmk.classes c where c.teacher = t.uid), '[]'::jsonb));
end $$;

create or replace function mmk.class_update(p_code text, p_patch jsonb) returns jsonb language plpgsql volatile set search_path = '' as $$
declare t mmk.teachers := mmk.me_teacher(); c mmk.classes; sc record; v_name text;
begin
  if t.uid is null then return mmk.err('auth'); end if;
  c := mmk.own(t.uid, p_code); if c.code is null then return mmk.err('forbidden'); end if;
  if mmk.hit('tw:' || t.uid, 3600, mmk.cfg('teacher_write_per_h')) then return mmk.err('limit'); end if;
  p_patch := coalesce(p_patch, '{}'::jsonb);
  if jsonb_typeof(p_patch) <> 'object' then return mmk.err('invalid'); end if;
  if p_patch ? 'grade' then c.grade := mmk.clean(p_patch->>'grade', 8); end if;
  if p_patch ? 'name' then v_name := mmk.clean(p_patch->>'name', 12); if v_name = '' then return mmk.err('invalid', jsonb_build_object('msg', '학급 이름을 적어 주세요.')); end if; c.name := v_name; end if;
  if p_patch ? 'board' then c.board := coalesce((p_patch->>'board')::boolean, false); end if;
  if p_patch ? 'school' then
    select * into sc from mmk.school_of(case when jsonb_typeof(p_patch->'school') = 'object' then p_patch->'school' end, t.uid);
    if sc.bad is not null then return mmk.err('invalid', jsonb_build_object('msg', sc.bad)); end if;
    c.school_id := sc.id; c.school_name := sc.name; c.school_sido := coalesce(sc.sido, ''); c.school_sgg := coalesce(sc.sgg, ''); c.school_custom := coalesce(sc.custom, false);
  end if;
  update mmk.classes k set grade = c.grade, name = c.name, board = c.board, school_id = c.school_id, school_name = c.school_name,
    school_sido = c.school_sido, school_sgg = c.school_sgg, school_custom = c.school_custom where k.code = c.code;
  perform mmk.tlog_add(t.uid, 'class_update', c.code);
  return mmk.ok(mmk.cls_json(c));
end $$;

create or replace function mmk.students_add(p_code text, p_n int) returns jsonb language plpgsql volatile set search_path = '' as $$
declare t mmk.teachers := mmk.me_teacher(); c mmk.classes; v_max int; r jsonb;
begin
  if t.uid is null then return mmk.err('auth'); end if;
  c := mmk.own(t.uid, p_code); if c.code is null then return mmk.err('forbidden'); end if;
  if mmk.hit('tw:' || t.uid, 3600, mmk.cfg('teacher_write_per_h')) then return mmk.err('limit'); end if;
  if p_n is null or p_n < 1 or c.size + p_n > 60 then return mmk.err('limit', jsonb_build_object('msg', '한 학급은 60명까지예요.')); end if;
  -- 지금 가장 큰 번호 뒤에 이어서(1~13·31~43 이면 44번부터)
  select coalesce(max(num), 0) into v_max from mmk.students where code = c.code and not off;
  if v_max + p_n > 99 then return mmk.err('limit', jsonb_build_object('msg', '번호는 99번까지예요. 번호 고치기로 빈 번호를 넣어 주세요.')); end if;
  r := mmk.nums_apply(c, array(select num from mmk.students where code = c.code and not off union select generate_series(v_max + 1, v_max + p_n) order by 1));
  perform mmk.tlog_add(t.uid, 'students_add', c.code);
  return mmk.ok(r - 'removed');
end $$;

-- 학급 기록: 번호별 진행(prog 만)·마지막 날·잠김. 다른 키는 주지 않아요
create or replace function mmk.roster(p_code text) returns jsonb language plpgsql volatile set search_path = '' as $$
declare t mmk.teachers := mmk.me_teacher(); c mmk.classes; v_now timestamptz := mmk.now();
begin
  if t.uid is null then return mmk.err('auth'); end if;
  c := mmk.own(t.uid, p_code); if c.code is null then return mmk.err('forbidden'); end if;
  if mmk.hit('tr:' || t.uid, 3600, mmk.cfg('teacher_read_per_h')) then return mmk.err('limit'); end if;
  perform mmk.tlog_add(t.uid, 'roster', c.code, null, 600); -- 학급 기록 보기(같은 학급은 10분에 한 줄)
  return mmk.ok(coalesce((select jsonb_agg(jsonb_build_object('num', s.num, 'prog', case when jsonb_typeof(s.bundle->'prog') = 'object' then s.bundle->'prog' end,
      'last', to_char(s.last_day, 'YYYY-MM-DD'),
      'locked', exists (select 1 from mmk.login_fail f where f.code = s.code and f.num = s.num and f.until > v_now)) order by s.num)
    from mmk.students s where s.code = c.code and not s.off), '[]'::jsonb));
end $$;

create or replace function mmk.pin_reset(p_code text, p_num int) returns jsonb language plpgsql volatile set search_path = '' as $$
declare t mmk.teachers := mmk.me_teacher(); c mmk.classes; v_pin text;
begin
  if t.uid is null then return mmk.err('auth'); end if;
  c := mmk.own(t.uid, p_code); if c.code is null then return mmk.err('forbidden'); end if;
  if mmk.hit('tw:' || t.uid, 3600, mmk.cfg('teacher_write_per_h')) then return mmk.err('limit'); end if;
  if not exists (select 1 from mmk.students where code = c.code and num = p_num and not off) then return mmk.err('invalid'); end if;
  v_pin := mmk.new_pin();
  update mmk.students set pin_hash = mmk.pin_hash(v_pin) where code = c.code and num = p_num;
  delete from mmk.sessions where code = c.code and num = p_num;   -- 그 번호로 들어와 있던 기기는 나가짐
  delete from mmk.login_fail where code = c.code and num = p_num; -- 잠금도 풀림
  perform mmk.tlog_add(t.uid, 'pin_reset', c.code, p_num);
  return mmk.ok(jsonb_build_object('pin', v_pin));
end $$;
create or replace function mmk.pins_reset(p_code text) returns jsonb language plpgsql volatile set search_path = '' as $$
declare t mmk.teachers := mmk.me_teacher(); c mmk.classes; v_pin text; v_pins jsonb := '{}'; i int;
begin
  if t.uid is null then return mmk.err('auth'); end if;
  c := mmk.own(t.uid, p_code); if c.code is null then return mmk.err('forbidden'); end if;
  if mmk.hit('tw:' || t.uid, 3600, mmk.cfg('teacher_write_per_h')) then return mmk.err('limit'); end if;
  for i in select num from mmk.students where code = c.code and not off order by num loop
    v_pin := mmk.new_pin(); update mmk.students set pin_hash = mmk.pin_hash(v_pin) where code = c.code and num = i; v_pins := v_pins || jsonb_build_object(i::text, v_pin);
  end loop;
  delete from mmk.sessions where code = c.code; delete from mmk.login_fail where code = c.code;
  perform mmk.tlog_add(t.uid, 'pins_reset', c.code);
  return mmk.ok(jsonb_build_object('pins', v_pins));
end $$;
-- 한 번호의 기록을 모두 지우고 비밀번호를 바꿈(student_clear·nums_apply 가 함께 씀). 줄(번호)과 off 는 그대로
create or replace function mmk.wipe(p_code text, p_num int, p_hash text) returns void language plpgsql volatile set search_path = '' as $$
begin
  delete from mmk.sessions where code = p_code and num = p_num;   -- 들어와 있던 기기는 나가짐(그 기기가 옛 기록을 다시 올리지 못하게 먼저)
  delete from mmk.plays where code = p_code and num = p_num;
  delete from mmk.days where code = p_code and num = p_num;       -- 순위표에 보탠 숫자도 함께 빠져요
  delete from mmk.reps where code = p_code and num = p_num;
  delete from mmk.tried where code = p_code and num = p_num;
  delete from mmk.login_fail where code = p_code and num = p_num;
  delete from mmk.rate where k in ('push:' || p_code || '-' || p_num, 'pull:' || p_code || '-' || p_num);
  update mmk.students set pin_hash = p_hash, bundle = null, bundle_at = null, bundle_bytes = 0, last_day = null, kg = '{}', ku = '{}', wg = '{}', wu = '{}',
      gen = gen + 1, -- 기기에 남은 옛 사본·못 올린 판을 화면이 버리게(js/account.js 의 login)
      bundle_rev = bundle_rev + 1 -- 판 번호는 이어서 올려요(옛 기기가 아는 번호가 다시 맞지 않게)
    where code = p_code and num = p_num;
end $$;

-- 번호 목록을 그대로 맞춤: 없던 번호는 새로(새 비밀번호), 빠진 번호는 기록을 지우고 off. 뺐던 번호를 다시 넣으면 그 줄을 되살림(gen 은 이어 감)
--   p_new: 1~99 의 서로 다른 번호, 1~60개(부르는 쪽이 살핌). 돌려줌: { cls, pins: { 새 번호: 비밀번호 }, removed: [뺀 번호] }
create or replace function mmk.nums_apply(c mmk.classes, p_new int[]) returns jsonb language plpgsql volatile set search_path = '' as $$
declare v_cur int[]; v_add int[]; v_del int[]; v_pin text; v_pins jsonb := '{}'; i int;
begin
  select coalesce(array_agg(num order by num), '{}') into v_cur from mmk.students where code = c.code and not off;
  v_add := array(select x from unnest(p_new) x except select y from unnest(v_cur) y order by 1);
  v_del := array(select y from unnest(v_cur) y except select x from unnest(p_new) x order by 1);
  foreach i in array v_del loop
    perform mmk.wipe(c.code, i, mmk.pin_hash(mmk.new_pin()));
    update mmk.students set off = true where code = c.code and num = i;
  end loop;
  foreach i in array v_add loop
    v_pin := mmk.new_pin();
    insert into mmk.students (code, num, pin_hash) values (c.code, i, mmk.pin_hash(v_pin))
      on conflict (code, num) do update set off = false, pin_hash = excluded.pin_hash;
    delete from mmk.login_fail where code = c.code and num = i;
    v_pins := v_pins || jsonb_build_object(i::text, v_pin);
  end loop;
  update mmk.classes k set size = cardinality(p_new) where k.code = c.code returning * into c;
  return jsonb_build_object('cls', mmk.cls_json(c), 'pins', v_pins, 'removed', to_jsonb(v_del));
end $$;

create or replace function mmk.nums_set(p_code text, p_nums jsonb) returns jsonb language plpgsql volatile set search_path = '' as $$
declare t mmk.teachers := mmk.me_teacher(); c mmk.classes; v_new int[]; r jsonb;
begin
  if t.uid is null then return mmk.err('auth'); end if;
  c := mmk.own(t.uid, p_code); if c.code is null then return mmk.err('forbidden'); end if;
  if mmk.hit('tw:' || t.uid, 3600, mmk.cfg('teacher_write_per_h')) then return mmk.err('limit'); end if;
  if p_nums is null or jsonb_typeof(p_nums) <> 'array' or jsonb_array_length(p_nums) > 200 then return mmk.err('invalid'); end if;
  if exists (select 1 from jsonb_array_elements(p_nums) e where jsonb_typeof(e) <> 'number' or (e #>> '{}')::numeric not between 1 and 99 or (e #>> '{}')::numeric <> floor((e #>> '{}')::numeric)) then
    return mmk.err('invalid', jsonb_build_object('msg', '번호는 1번부터 99번까지예요.'));
  end if;
  select array_agg(distinct (e #>> '{}')::int order by (e #>> '{}')::int) into v_new from jsonb_array_elements(p_nums) e;
  if v_new is null then return mmk.err('invalid', jsonb_build_object('msg', '번호를 하나 넘게 적어 주세요.')); end if;
  if cardinality(v_new) > 60 then return mmk.err('limit', jsonb_build_object('msg', '한 학급은 60명까지예요.')); end if;
  r := mmk.nums_apply(c, v_new);
  perform mmk.tlog_add(t.uid, 'nums_set', c.code);
  return mmk.ok(r);
end $$;

-- 내 학급이 아니거나 없는 코드면 아무 일도 하지 않고 똑같이 대답해요(그 코드가 있는지 떠볼 수 없게)
-- 한 번호의 기록을 모두 지우기(보호자가 지워 달라고 하거나, 전학 간 번호를 새 학생에게 줄 때). 번호는 남고 새 비밀번호가 나와요
create or replace function mmk.student_clear(p_code text, p_num int) returns jsonb language plpgsql volatile set search_path = '' as $$
declare t mmk.teachers := mmk.me_teacher(); c mmk.classes; v_pin text;
begin
  if t.uid is null then return mmk.err('auth'); end if;
  c := mmk.own(t.uid, p_code); if c.code is null then return mmk.err('forbidden'); end if;
  if mmk.hit('tw:' || t.uid, 3600, mmk.cfg('teacher_write_per_h')) then return mmk.err('limit'); end if;
  if not exists (select 1 from mmk.students where code = c.code and num = p_num and not off) then return mmk.err('invalid'); end if;
  v_pin := mmk.new_pin();
  perform mmk.wipe(c.code, p_num, mmk.pin_hash(v_pin));
  perform mmk.tlog_add(t.uid, 'student_clear', c.code, p_num);
  return mmk.ok(jsonb_build_object('pin', v_pin));
end $$;

create or replace function mmk.class_delete(p_code text) returns jsonb language plpgsql volatile set search_path = '' as $$
declare t mmk.teachers := mmk.me_teacher(); c mmk.classes;
begin
  if t.uid is null then return mmk.err('auth'); end if;
  c := mmk.own(t.uid, p_code); if c.code is null then return mmk.ok(null); end if;
  delete from mmk.classes where code = c.code; -- 학생·세션·기록·올린 판이 함께 지워져요(on delete cascade)
  delete from mmk.login_fail where code = c.code;
  perform mmk.tlog_add(t.uid, 'class_delete', c.code);
  return mmk.ok(null);
end $$;
-- 선생님 탈퇴: 내 학급과 그 안의 모든 기록, 그리고 로그인 계정(전자우편)까지 지움
create or replace function mmk.teacher_delete() returns jsonb language plpgsql volatile set search_path = '' as $$
declare t mmk.teachers := mmk.me_teacher(); v_acct boolean := true;
begin
  if t.uid is null then return mmk.err('auth'); end if;
  perform mmk.tlog_add(t.uid, 'teacher_delete'); -- 계정을 지우기 전에 적어요(전자우편을 함께 남기려고). 이 기록은 계정이 사라져도 keep_tlog_days 동안 남아요
  delete from mmk.login_fail f where f.code in (select code from mmk.classes where teacher = t.uid);
  delete from mmk.teachers where uid = t.uid;
  begin delete from auth.users where id = t.uid; -- 권한이 없는 환경이면 학급·기록만 지워지고, 계정은 운영자가 관리 화면에서 지워요
  exception when others then v_acct := false; end;
  return mmk.ok(jsonb_build_object('account', v_acct));
end $$;

-- 순위표 들머리: 누가 보는지 가려서 세 화면 중 하나로
create or replace function mmk.board(p_token text, q jsonb) returns jsonb language plpgsql volatile set search_path = '' as $$
declare
  v_view text; v_kind text; v_back int; c mmk.classes; v_code text; v_num int; t mmk.teachers;
begin
  q := coalesce(q, '{}'::jsonb);
  if jsonb_typeof(q) <> 'object' then return mmk.err('invalid'); end if;
  if mmk.hit('bd:ip:' || mmk.ip(), 300, mmk.cfg('board_per_5m')) then return mmk.err('limit'); end if;
  v_view := case when q->>'view' in ('class', 'school', 'schools') then q->>'view' else 'class' end;
  v_kind := case when q->>'period' = 'month' then 'month' else 'week' end;
  v_back := case when coalesce(q->>'back', '0') in ('0', 'false', '') then 0 else 1 end;
  if q ? 'code' and coalesce(q->>'code', '') <> '' then -- 선생님이 자기 학급을 볼 때
    t := mmk.me_teacher(); if t.uid is null then return mmk.err('auth'); end if;
    c := mmk.own(t.uid, q->>'code'); if c.code is null then return mmk.err('forbidden'); end if;
  else
    select s.code, s.num into v_code, v_num from mmk.sess(p_token) s;
    if v_code is not null then select * into c from mmk.classes where code = v_code; end if;
  end if;
  if c.code is null and v_view <> 'schools' then return mmk.err('auth', jsonb_build_object('msg', '로그인하면 볼 수 있어요.')); end if;
  if v_view = 'class' then return mmk.ok(mmk.board_class(c, v_kind, v_back, v_num)); end if;
  if v_view = 'school' then return mmk.ok(mmk.board_school(c, v_kind, v_back, q->>'metric', v_num is null)); end if;
  return mmk.ok(mmk.board_schools(c, v_kind, v_back, q->>'metric', q->>'scope'));
end $$;

-- 제보 받기(손님도 보낼 수 있어요). 계정·인터넷 주소는 적지 않아요. server/CONTRACT.md 의 '제보'
--   ctx 는 화면이 붙인 상황: 이름이 [a-z]{1,12} 이고 값이 글·숫자·참거짓인 것만 30개까지, 글은 300자까지 받아요(나머지는 버림)
create or replace function mmk.mask(p text) returns text language sql immutable set search_path = '' as $$
  select regexp_replace(regexp_replace(p,
    '[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}', '(가림)', 'g'),
    '\d{2,4}[-. ]?\d{3,4}[-. ]?\d{4}', '(가림)', 'g') $$;
create or replace function mmk.report(p jsonb) returns jsonb language plpgsql volatile set search_path = '' as $$
declare v_kind text; v_msg text; c jsonb := '{}'::jsonb; e record; n int := 0;
begin
  if mmk.hit('rp:ip:' || mmk.ip(), 600, mmk.cfg('report_per_10m')) then return mmk.err('limit', jsonb_build_object('wait', mmk.left_s(600))); end if;
  if p is null or jsonb_typeof(p) <> 'object' then return mmk.err('invalid'); end if;
  v_kind := case when jsonb_typeof(p->'kind') = 'string' then p->>'kind' end;
  if v_kind is null or v_kind not in ('fact', 'answer', 'bug', 'etc') then return mmk.err('invalid'); end if;
  v_msg := case when jsonb_typeof(p->'msg') = 'string' then p->>'msg' else '' end;
  if length(v_msg) > 2000 then return mmk.err('invalid'); end if;
  v_msg := mmk.mask(mmk.clean(regexp_replace(v_msg, '[[:cntrl:]]+', ' ', 'g'), 300));
  if jsonb_typeof(p->'ctx') = 'object' then
    for e in select key, value from jsonb_each(p->'ctx') order by key loop
      exit when n >= 30;
      if e.key ~ '^[a-z]{1,12}$' and jsonb_typeof(e.value) in ('string', 'number', 'boolean') then
        c := c || jsonb_build_object(e.key, case when jsonb_typeof(e.value) = 'string' then to_jsonb(left(e.value #>> '{}', 300)) else e.value end);
        n := n + 1;
      end if;
    end loop;
  end if;
  if mmk.hit('rp:day', 86400, mmk.cfg('reports_per_day')) then return mmk.err('limit', jsonb_build_object('msg', '오늘은 제보가 아주 많이 왔어요. 내일 다시 보내 주세요.')); end if;
  insert into mmk.reports (at, kind, msg, ctx) values (mmk.now(), v_kind, v_msg, c);
  return mmk.ok('true'::jsonb);
end $$;

revoke execute on all functions in schema mmk from public;
