-- Cairn(NAS 앱)이 notes를 읽어 가기 위한 읽기 전용 함수.
--   - Cairn은 로그인하지 않으므로 RLS를 통과할 수 없다. service_role 키도 쓰지 않는다.
--     대신 notes 한 가지만 돌려주는 함수를 만들고, 긴 비밀값을 아는 호출만 허용한다.
--   - 비밀값은 이 파일에 없다. DB에는 SHA-256 해시만 두고(cairn_export_config), 해시는 아래 안내대로 직접 넣는다.
--     원본 비밀값은 Cairn이 도는 NAS 컨테이너의 환경변수에만 둔다.
--   - 함수는 notes를 읽기만 한다. notes의 수정·삭제 권한과 RLS 정책은 건드리지 않는다.
--   - 돌려주는 열: id, body, lat, lng, created_at. user_id는 내보내지 않는다.
--   - 호출 순서는 (created_at, id)이며, 마지막으로 받은 값을 p_after_*로 넘기면 그 다음부터 받는다.
--
-- 비밀값 설정(SQL Editor에서 한 번 실행. <긴 임의 문자열>은 직접 만든 값으로 바꾼다):
--   insert into public.cairn_export_config (id, secret_hash)
--   values (true, sha256(convert_to('<긴 임의 문자열>', 'utf8')))
--   on conflict (id) do update set secret_hash = excluded.secret_hash;
-- 비밀값을 바꾸거나 막으려면 같은 문장으로 덮어쓰거나 `delete from public.cairn_export_config;`를 실행한다.

create table if not exists public.cairn_export_config (
  id          boolean primary key default true check (id), -- 한 행만 허용
  secret_hash bytea not null
);

-- 아무 역할도 직접 읽거나 쓰지 못하게 한다(함수 안에서만 읽는다).
alter table public.cairn_export_config enable row level security;
revoke all on public.cairn_export_config from anon, authenticated;

create or replace function public.cairn_export_notes(
  p_secret           text,
  p_after_created_at timestamptz default null,
  p_after_id         uuid default null,
  p_limit            int default 200
)
returns table (id uuid, body text, lat double precision, lng double precision, created_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hash bytea;
begin
  select c.secret_hash into v_hash from public.cairn_export_config c;
  if v_hash is null
     or p_secret is null
     or sha256(convert_to(p_secret, 'utf8')) <> v_hash then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  return query
    select n.id, n.body, n.lat, n.lng, n.created_at
    from public.notes n
    where p_after_created_at is null
       or (n.created_at, n.id) > (p_after_created_at, coalesce(p_after_id, '00000000-0000-0000-0000-000000000000'::uuid))
    order by n.created_at, n.id
    limit greatest(1, least(coalesce(p_limit, 200), 500));
end;
$$;

-- 기본값은 PUBLIC 실행 허용이므로 먼저 거두고, 비로그인(anon) 호출만 허용한다.
revoke all on function public.cairn_export_notes(text, timestamptz, uuid, int) from public;
grant execute on function public.cairn_export_notes(text, timestamptz, uuid, int) to anon;
