-- 텍스트 메모. 수입·지출 내역(transactions)과는 별개의 기록이다.
--   - body: 메모 본문(1~2000자, 줄바꿈 허용). 앞뒤 공백은 앱에서 지우고 저장한다.
--   - created_at: 등록 시각. DB가 저장할 때 채우며, 메모를 고쳐도 바뀌지 않는다.
--   - lat / lng: 등록한 곳의 GPS 위치(WGS84). transactions.lat / lng와 같은 규칙이다.
--     입력 화면에서 "현재 위치 넣기"나 "지도에서 고르기"를 했을 때만 채우고, 아니면 둘 다 null.
--     둘 중 하나만 있는 행은 막는다.
--   - 가족 구성원·방(transactions.place)에 해당하는 열은 두지 않는다.

create table if not exists public.notes (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  body        text not null check (char_length(body) between 1 and 2000),
  lat         double precision,
  lng         double precision,
  created_at  timestamptz not null default now(),
  -- (lat is null) = (lng is null)로 둘 중 하나만 있는 행을 막는다. "둘 다 null 또는 범위 안"만 쓰면
  -- 한쪽이 null일 때 식이 NULL이 되어 check를 통과해 버린다(check는 false만 거부).
  constraint notes_gps_check check (
    (lat is null) = (lng is null)
    and (lat is null or (lat between -90 and 90 and lng between -180 and 180))
  )
);

-- 목록은 본인 메모를 최신순으로 읽는다.
create index if not exists notes_user_id_created_at_idx
  on public.notes (user_id, created_at desc);

-- 브라우저에 공개되는 publishable key로 접근하므로 RLS가 유일한 방어선이다.
alter table public.notes enable row level security;

drop policy if exists "own rows" on public.notes;
create policy "own rows" on public.notes
  for all
  to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

revoke all on public.notes from anon;
revoke truncate, references, trigger on public.notes from authenticated;
-- 등록 시각(created_at)과 id, user_id는 DB 기본값으로만 정해지게 한다.
-- 브라우저는 본문과 좌표만 넣고 고칠 수 있다.
revoke insert, update on public.notes from authenticated;
grant insert (body, lat, lng) on public.notes to authenticated;
grant update (body, lat, lng) on public.notes to authenticated;
