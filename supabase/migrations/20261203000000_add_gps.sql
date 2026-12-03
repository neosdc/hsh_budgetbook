-- 내역의 실제 GPS 위치(위도·경도).
-- place(위치·사람)는 "누구 몫/집 안 어디"를 고르는 값이고, 이 두 열은 기록한 곳의 좌표다. 서로 관계없다.
--   - 둘 다 null 허용: 위치를 넣지 않은 내역, 기존 내역, 반복 내역으로 자동 생성된 내역은 비어 있다.
--   - 입력 화면에서 "현재 위치 넣기"를 눌렀을 때만 브라우저 Geolocation으로 채운다(자동 수집 없음).
--   - 둘 중 하나만 있는 행은 막는다. 범위는 WGS84 위도 -90~90, 경도 -180~180.
-- 상수 기본값(null) 열 추가라 테이블을 다시 쓰지 않는다.

alter table public.transactions add column if not exists lat double precision;
alter table public.transactions add column if not exists lng double precision;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'transactions_gps_check') then
    alter table public.transactions add constraint transactions_gps_check check (
      (lat is null and lng is null)
      or (lat between -90 and 90 and lng between -180 and 180)
    );
  end if;
end $$;
