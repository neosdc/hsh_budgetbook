import { describe, expect, it } from 'vitest';
import migrationSql from '../../supabase/migrations/20261203000000_add_gps.sql?raw';
import { formatLatLng, geoErrorMessage, isValidLatLng, mapUrl, normalizeLatLng, roundCoord, toLatLng } from './geo';

describe('geo', () => {
  it('좌표를 소수점 6자리로 자른다', () => {
    expect(roundCoord(37.566535123456)).toBe(37.566535);
    expect(roundCoord(-151.20930049)).toBe(-151.2093);
  });

  it('위도 -90~90, 경도 -180~180 범위만 받는다', () => {
    expect(isValidLatLng(0, 0)).toBe(true);
    expect(isValidLatLng(90, 180)).toBe(true);
    expect(isValidLatLng(-90, -180)).toBe(true);
    expect(isValidLatLng(90.1, 0)).toBe(false);
    expect(isValidLatLng(0, -180.1)).toBe(false);
    expect(isValidLatLng(Number.NaN, 0)).toBe(false);
  });

  it('행의 lat/lng는 둘 다 있고 범위 안일 때만 좌표가 된다', () => {
    expect(toLatLng(37.5665, 126.978)).toEqual({ lat: 37.5665, lng: 126.978 });
    expect(toLatLng(0, 0)).toEqual({ lat: 0, lng: 0 });
    expect(toLatLng(null, null)).toBeNull();
    expect(toLatLng(37.5, null)).toBeNull();
    expect(toLatLng(undefined, 126.9)).toBeNull();
    expect(toLatLng(100, 0)).toBeNull();
  });

  it('지도에서 고른 점은 경도를 -180~180으로 감고 6자리로 자른다', () => {
    expect(normalizeLatLng(37.56653512, 126.97796945)).toEqual({ lat: 37.566535, lng: 126.977969 });
    // 세계 지도를 오른쪽으로 한 바퀴 넘겨서 누른 경우
    expect(normalizeLatLng(37.5665, 126.978 + 360)).toEqual({ lat: 37.5665, lng: 126.978 });
    expect(normalizeLatLng(-33.8688, -151.2093 - 360)).toEqual({ lat: -33.8688, lng: -151.2093 });
    expect(normalizeLatLng(0, 190)).toEqual({ lat: 0, lng: -170 });
    expect(normalizeLatLng(0, 180)).toEqual({ lat: 0, lng: 180 });
    expect(normalizeLatLng(0, -180)).toEqual({ lat: 0, lng: -180 });
  });

  it('위도가 범위를 벗어나거나 숫자가 아니면 고르지 않은 것으로 본다', () => {
    expect(normalizeLatLng(91, 0)).toBeNull();
    expect(normalizeLatLng(Number.NaN, 0)).toBeNull();
    expect(normalizeLatLng(0, Number.POSITIVE_INFINITY)).toBeNull();
  });

  it('표시는 소수점 5자리, 지도 주소는 OpenStreetMap', () => {
    const p = { lat: 37.5665, lng: 126.978 };
    expect(formatLatLng(p)).toBe('37.56650, 126.97800');
    expect(mapUrl(p)).toBe('https://www.openstreetmap.org/?mlat=37.5665&mlon=126.978#map=17/37.5665/126.978');
  });

  it('위치 오류 코드마다 다른 안내를 준다', () => {
    expect(geoErrorMessage(1)).toContain('권한');
    expect(geoErrorMessage(2)).toContain('알 수 없습니다');
    expect(geoErrorMessage(3)).toContain('오래');
    expect(geoErrorMessage(99)).toBe('위치를 가져오지 못했습니다.');
  });

  it('범위 검사는 DB check 제약과 같다', () => {
    expect(migrationSql).toContain('lat between -90 and 90 and lng between -180 and 180');
    expect(migrationSql).toContain('(lat is null and lng is null)');
  });
});
