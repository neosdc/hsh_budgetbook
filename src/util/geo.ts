/** 위도·경도 한 쌍(WGS84). DB의 transactions.lat / lng와 같다. */
export interface LatLng {
  lat: number;
  lng: number;
}

/** 소수점 6자리(약 0.1m)로 자른다. 브라우저가 주는 15자리를 그대로 저장할 필요는 없다. */
export function roundCoord(n: number): number {
  return Math.round(n * 1e6) / 1e6;
}

/** DB check 제약(transactions_gps_check)과 같은 범위인지 확인한다. */
export function isValidLatLng(lat: number, lng: number): boolean {
  return Number.isFinite(lat) && Number.isFinite(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180;
}

/** 지도에서 고른 점을 저장할 좌표로 바꾼다. 세계 지도를 옆으로 넘겨 경도가 ±180을 넘어도 범위 안으로 감고, 6자리로 자른다. */
export function normalizeLatLng(lat: number, lng: number): LatLng | null {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  const wrapped = ((((lng + 180) % 360) + 360) % 360) - 180;
  const p = { lat: roundCoord(lat), lng: roundCoord(wrapped === -180 && lng > 0 ? 180 : wrapped) };
  return isValidLatLng(p.lat, p.lng) ? p : null;
}

/** 지도를 처음 열 때 좌표가 없으면 보여 줄 곳(서울시청) */
export const DEFAULT_CENTER: LatLng = { lat: 37.5665, lng: 126.978 };

/** 행의 lat/lng에서 좌표를 꺼낸다. 하나라도 비었거나 범위를 벗어나면 null. */
export function toLatLng(lat: number | null | undefined, lng: number | null | undefined): LatLng | null {
  if (lat == null || lng == null || !isValidLatLng(lat, lng)) return null;
  return { lat, lng };
}

/** 화면 표시용: "37.56650, 126.97800" (소수점 5자리, 약 1m) */
export function formatLatLng(p: LatLng): string {
  return `${p.lat.toFixed(5)}, ${p.lng.toFixed(5)}`;
}

/** 좌표를 지도에서 여는 OpenStreetMap 주소 */
export function mapUrl(p: LatLng): string {
  return `https://www.openstreetmap.org/?mlat=${p.lat}&mlon=${p.lng}#map=17/${p.lat}/${p.lng}`;
}

/** GeolocationPositionError.code → 사용자에게 보여 줄 문장 */
export function geoErrorMessage(code: number): string {
  switch (code) {
    case 1:
      return '위치 권한이 거부되었습니다. 브라우저의 사이트 설정에서 위치를 허용하세요.';
    case 2:
      return '현재 위치를 알 수 없습니다. 잠시 후 다시 시도하세요.';
    case 3:
      return '위치를 가져오는 데 시간이 너무 오래 걸립니다. 다시 시도하세요.';
    default:
      return '위치를 가져오지 못했습니다.';
  }
}
