import { $ } from './dom';
import type { MapPicker } from './mapPicker';
import { esc } from './util/format';
import { formatLatLng, geoErrorMessage, isValidLatLng, mapUrl, roundCoord, type LatLng } from './util/geo';

/**
 * 입력 대화상자 안의 "GPS 위치" 칸 하나(좌표 표시, 현재 위치 넣기, 지도에서 고르기, 지우기).
 * 요소 id는 `${prefix}-value`, `${prefix}-btn`, `${prefix}-pick`, `${prefix}-clear`다.
 * 위치 권한은 사용자가 버튼을 누를 때만 묻는다(자동 수집 없음).
 */
export class GpsField {
  private current: LatLng | null = null;
  /** 위치 요청마다 늘린다. 대화상자를 닫거나 다시 열면 늦게 온 응답을 버린다. */
  private token = 0;

  /**
   * @param isOpen 이 칸이 들어 있는 대화상자가 열려 있는지(지도에서 돌아왔을 때 확인)
   * @param showError 대화상자의 오류 문장을 바꾼다(빈 문자열이면 숨김)
   */
  constructor(
    private readonly prefix: string,
    private readonly mapPicker: MapPicker,
    private readonly isOpen: () => boolean,
    private readonly showError: (message: string) => void,
  ) {
    $(`${prefix}-btn`).addEventListener('click', () => this.requestCurrent());
    $(`${prefix}-pick`).addEventListener('click', () => void this.pickOnMap());
    $(`${prefix}-clear`).addEventListener('click', () => this.set(null));
  }

  get value(): LatLng | null {
    return this.current;
  }

  /** 좌표를 바꾸고, 진행 중인 위치 요청은 버린다. 대화상자를 열거나 닫을 때도 부른다. */
  set(p: LatLng | null): void {
    this.token++;
    this.render(p);
  }

  /** 진행 중인 위치 요청을 버린다(좌표는 그대로). 대화상자를 닫을 때 부른다. */
  cancel(): void {
    this.set(this.current);
  }

  private render(p: LatLng | null): void {
    this.current = p;
    const value = $(`${this.prefix}-value`);
    value.classList.toggle('is-empty', !p);
    value.innerHTML = p
      ? `<a href="${esc(mapUrl(p))}" target="_blank" rel="noopener noreferrer" title="지도에서 보기">${esc(formatLatLng(p))}</a>`
      : '없음';
    $(`${this.prefix}-clear`).hidden = !p;
    const btn = $<HTMLButtonElement>(`${this.prefix}-btn`);
    btn.disabled = false;
    btn.textContent = p ? '다시 가져오기' : '현재 위치 넣기';
  }

  /** 지도 창을 열어 고른 좌표를 넣는다. 진행 중인 "현재 위치" 요청은 버린다. 취소하면 그대로 둔다. */
  private async pickOnMap(): Promise<void> {
    const token = ++this.token;
    this.render(this.current);
    this.showError('');
    const p = await this.mapPicker.open(this.current);
    if (p && token === this.token && this.isOpen()) this.render(p);
  }

  /** 브라우저 Geolocation으로 현재 위치를 가져와 넣는다. */
  private requestCurrent(): void {
    if (!('geolocation' in navigator)) {
      this.showError('이 브라우저는 위치 정보를 지원하지 않습니다.');
      return;
    }
    const token = ++this.token;
    const btn = $<HTMLButtonElement>(`${this.prefix}-btn`);
    btn.disabled = true;
    btn.textContent = '가져오는 중…';
    this.showError('');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        if (token !== this.token) return;
        const lat = roundCoord(pos.coords.latitude);
        const lng = roundCoord(pos.coords.longitude);
        this.render(isValidLatLng(lat, lng) ? { lat, lng } : this.current);
      },
      (err) => {
        if (token !== this.token) return;
        this.render(this.current);
        this.showError(geoErrorMessage(err.code));
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 },
    );
  }
}
