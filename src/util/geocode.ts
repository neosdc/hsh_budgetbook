import { normalizeLatLng, type LatLng } from './geo';

/**
 * 장소 검색(지오코딩). OpenStreetMap의 Nominatim 공개 서버를 쓴다.
 * 이용 정책(https://operations.osmfoundation.org/policies/nominatim/)에 따라
 *   - 입력할 때마다 묻는 자동완성은 하지 않고, 검색 버튼(Enter)을 눌렀을 때만 요청한다.
 *   - 요청 사이 간격을 1초 이상 둔다(SEARCH_INTERVAL_MS).
 *   - 지도 화면에 OpenStreetMap 출처를 표시한다(지도 타일과 같은 표시).
 */
export const GEOCODE_ENDPOINT = 'https://nominatim.openstreetmap.org/search';
export const SEARCH_LIMIT = 5;
export const SEARCH_INTERVAL_MS = 1100;
/** 검색어 최대 길이. 너무 긴 문장은 잘라서 보낸다. */
export const MAX_QUERY = 120;

/** 지도의 현재 보이는 범위. 이 근처 결과가 먼저 나오게 할 때 쓴다(범위 밖 결과도 나온다). */
export interface Bounds {
  south: number;
  west: number;
  north: number;
  east: number;
}

export interface PlaceResult {
  /** 화면에 보일 이름 (예: "서울특별시청, 세종대로, 중구, 서울특별시, 대한민국") */
  label: string;
  point: LatLng;
  /** 결과가 넓은 곳(시·구 등)일 때 그 범위. 지도를 이 범위에 맞춘다. 없으면 null */
  bounds: Bounds | null;
}

/** 검색어를 다듬는다. 공백만 있으면 빈 문자열. */
export function cleanQuery(q: string): string {
  return q.replace(/\s+/g, ' ').trim().slice(0, MAX_QUERY);
}

/** Nominatim 검색 주소. bias가 있으면 그 범위 근처 결과를 앞세운다. */
export function geocodeUrl(query: string, bias: Bounds | null = null): string {
  const p = new URLSearchParams({
    q: cleanQuery(query),
    format: 'jsonv2',
    limit: String(SEARCH_LIMIT),
    'accept-language': 'ko',
  });
  if (bias && [bias.west, bias.north, bias.east, bias.south].every(Number.isFinite)) {
    // viewbox=<x1>,<y1>,<x2>,<y2> (경도,위도). bounded를 주지 않으므로 범위 밖 결과도 나온다.
    const west = Math.max(-180, bias.west);
    const east = Math.min(180, bias.east);
    p.set('viewbox', [west, bias.north, east, bias.south].map((n) => n.toFixed(5)).join(','));
  }
  return `${GEOCODE_ENDPOINT}?${p.toString()}`;
}

/** Nominatim 응답(JSON 배열)을 결과 목록으로 바꾼다. 형식이 틀린 항목은 버린다. */
export function parseGeocode(data: unknown): PlaceResult[] {
  if (!Array.isArray(data)) return [];
  const out: PlaceResult[] = [];
  for (const item of data) {
    if (!item || typeof item !== 'object') continue;
    const r = item as { lat?: unknown; lon?: unknown; display_name?: unknown; boundingbox?: unknown };
    const point = normalizeLatLng(Number(r.lat), Number(r.lon));
    if (!point || r.lat === undefined || r.lon === undefined) continue;
    const label = typeof r.display_name === 'string' && r.display_name.trim() ? r.display_name.trim() : `${point.lat}, ${point.lng}`;
    out.push({ label, point, bounds: parseBox(r.boundingbox) });
  }
  return out;
}

/** boundingbox: ["남쪽 위도", "북쪽 위도", "서쪽 경도", "동쪽 경도"] (문자열) */
function parseBox(box: unknown): Bounds | null {
  if (!Array.isArray(box) || box.length !== 4) return null;
  const [south, north, west, east] = box.map(Number);
  if (![south, north, west, east].every(Number.isFinite)) return null;
  if (south > north || south < -90 || north > 90 || west < -180 || east > 180) return null;
  return { south, west, north, east };
}

/** 이전 검색 시각(ms)과 지금(ms)으로, 다음 요청까지 기다려야 하는 시간(ms) */
export function waitBeforeSearch(lastAt: number | null, now: number): number {
  if (lastAt === null) return 0;
  return Math.max(0, lastAt + SEARCH_INTERVAL_MS - now);
}
