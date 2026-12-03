import { describe, expect, it } from 'vitest';
import { MAX_QUERY, SEARCH_INTERVAL_MS, cleanQuery, geocodeUrl, parseGeocode, waitBeforeSearch } from './geocode';

describe('장소 검색', () => {
  it('검색어의 공백을 정리하고 너무 길면 자른다', () => {
    expect(cleanQuery('  서울   시청 \n')).toBe('서울 시청');
    expect(cleanQuery('   ')).toBe('');
    expect(cleanQuery('가'.repeat(500))).toHaveLength(MAX_QUERY);
  });

  it('Nominatim 주소에 검색어·형식·건수·언어를 넣는다', () => {
    const url = new URL(geocodeUrl(' 서울역 '));
    expect(url.origin + url.pathname).toBe('https://nominatim.openstreetmap.org/search');
    expect(url.searchParams.get('q')).toBe('서울역');
    expect(url.searchParams.get('format')).toBe('jsonv2');
    expect(url.searchParams.get('limit')).toBe('5');
    expect(url.searchParams.get('accept-language')).toBe('ko');
    expect(url.searchParams.has('viewbox')).toBe(false);
    expect(url.searchParams.has('bounded')).toBe(false);
  });

  it('지도 범위를 viewbox(서,북,동,남)로 넘기고 세계 범위를 넘으면 자른다', () => {
    const url = new URL(geocodeUrl('카페', { south: 37.5, west: 126.9, north: 37.6, east: 127.1 }));
    expect(url.searchParams.get('viewbox')).toBe('126.90000,37.60000,127.10000,37.50000');
    const wide = new URL(geocodeUrl('카페', { south: -80, west: -400, north: 80, east: 400 }));
    expect(wide.searchParams.get('viewbox')).toBe('-180.00000,80.00000,180.00000,-80.00000');
  });

  it('응답에서 좌표·이름·범위를 꺼내고 틀린 항목은 버린다', () => {
    const results = parseGeocode([
      { lat: '37.5662952', lon: '126.9779451', display_name: '서울특별시청, 세종대로', boundingbox: ['37.565', '37.567', '126.976', '126.979'] },
      { lat: 'abc', lon: '1', display_name: '좌표 오류' },
      { lat: '95', lon: '0', display_name: '범위 밖' },
      { lon: '127', display_name: '위도 없음' },
      { lat: '35.1', lon: '129.04', display_name: '', boundingbox: ['x'] },
      null,
    ]);
    expect(results).toEqual([
      {
        label: '서울특별시청, 세종대로',
        point: { lat: 37.566295, lng: 126.977945 },
        bounds: { south: 37.565, north: 37.567, west: 126.976, east: 126.979 },
      },
      { label: '35.1, 129.04', point: { lat: 35.1, lng: 129.04 }, bounds: null },
    ]);
    expect(parseGeocode({ error: 'x' })).toEqual([]);
  });

  it('요청 사이 간격을 1초 넘게 둔다', () => {
    expect(SEARCH_INTERVAL_MS).toBeGreaterThanOrEqual(1000);
    expect(waitBeforeSearch(null, 5000)).toBe(0);
    expect(waitBeforeSearch(5000, 5300)).toBe(SEARCH_INTERVAL_MS - 300);
    expect(waitBeforeSearch(5000, 5000 + SEARCH_INTERVAL_MS + 1)).toBe(0);
  });
});
