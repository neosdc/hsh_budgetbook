import type * as Leaflet from 'leaflet';
import { $ } from './dom';
import { esc } from './util/format';
import { DEFAULT_CENTER, formatLatLng, geoErrorMessage, normalizeLatLng, type LatLng } from './util/geo';
import { cleanQuery, geocodeUrl, parseGeocode, waitBeforeSearch, type PlaceResult } from './util/geocode';

type L = typeof Leaflet;

/** Leaflet은 지도 창을 처음 열 때만 불러온다. 가계부 첫 화면의 번들 크기는 그대로다. */
let leafletPromise: Promise<L> | null = null;
function loadLeaflet(): Promise<L> {
  leafletPromise ??= Promise.all([import('leaflet'), import('leaflet/dist/leaflet.css')]).then(([m]) => m.default ?? m);
  return leafletPromise;
}

/**
 * 지도에서 위치를 고르는 대화상자(#map-dlg).
 * 지도를 누르거나 핀을 끌어 점을 정하고 "이 위치로"를 누르면 그 좌표로, 닫거나 취소하면 null로 끝난다.
 * 지도 그림은 OpenStreetMap 타일 서버에서 받는다(좌표 자체는 보내지 않는다).
 * 장소 검색은 검색 버튼을 눌렀을 때만 검색어를 OpenStreetMap Nominatim에 보낸다(src/util/geocode.ts).
 */
export class MapPicker {
  private readonly dlg = $<HTMLDialogElement>('map-dlg');
  private map: Leaflet.Map | null = null;
  private marker: Leaflet.Marker | null = null;
  private picked: LatLng | null = null;
  private resolve: ((p: LatLng | null) => void) | null = null;
  private locateToken = 0;
  /** 검색마다 늘린다. 창을 닫거나 다시 검색하면 늦게 온 응답을 버린다. */
  private searchToken = 0;
  private lastSearchAt: number | null = null;
  private results: PlaceResult[] = [];
  private leaflet: L | null = null;

  constructor() {
    $('map-close').addEventListener('click', () => this.finish(null));
    $('map-cancel').addEventListener('click', () => this.finish(null));
    $('map-ok').addEventListener('click', () => this.finish(this.picked));
    $('map-locate').addEventListener('click', () => this.locate());
    $('map-search').addEventListener('submit', (e) => {
      e.preventDefault();
      void this.search();
    });
    $('map-results').addEventListener('click', (e) => {
      const i = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-i]')?.dataset.i;
      const r = i === undefined ? undefined : this.results[Number(i)];
      if (r) this.goTo(r);
    });
    // Esc로 닫을 때
    this.dlg.addEventListener('cancel', (e) => {
      e.preventDefault();
      this.finish(null);
    });
  }

  /** 지도를 열고 사용자가 고른 좌표를 돌려준다. initial이 있으면 그 자리에 핀을 놓고 시작한다. */
  async open(initial: LatLng | null): Promise<LatLng | null> {
    this.finish(null);
    this.showError('');
    this.setPicked(null);
    this.clearResults();
    $<HTMLInputElement>('map-q').value = '';
    $<HTMLButtonElement>('map-search-btn').disabled = true;
    $('map-status').textContent = '지도를 불러오는 중…';
    this.dlg.showModal();
    const result = new Promise<LatLng | null>((r) => (this.resolve = r));

    let leaflet: L;
    try {
      leaflet = await loadLeaflet();
    } catch {
      leafletPromise = null;
      this.showError('지도를 불러오지 못했습니다. 인터넷 연결을 확인하고 다시 여세요.');
      $('map-status').textContent = '';
      return result;
    }
    if (!this.dlg.open) return result;

    this.leaflet = leaflet;
    $<HTMLButtonElement>('map-search-btn').disabled = false;
    this.ensureMap(leaflet);
    const map = this.map!;
    // 대화상자가 보인 뒤에 크기를 다시 재야 타일이 빈칸 없이 채워진다.
    map.invalidateSize();
    if (initial) {
      map.setView([initial.lat, initial.lng], 17);
      this.place(leaflet, initial);
    } else {
      map.setView([DEFAULT_CENTER.lat, DEFAULT_CENTER.lng], 12);
      this.setPicked(null);
    }
    return result;
  }

  private ensureMap(leaflet: L): void {
    if (this.map) return;
    const map = leaflet.map($('map-canvas'), { zoomControl: true, attributionControl: true });
    leaflet
      .tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a>',
      })
      .addTo(map);
    map.on('click', (e: Leaflet.LeafletMouseEvent) => {
      const p = normalizeLatLng(e.latlng.lat, e.latlng.lng);
      if (p) this.place(leaflet, p);
    });
    this.map = map;
  }

  /** 핀을 p에 놓는다. 핀은 끌어서 옮길 수 있다. */
  private place(leaflet: L, p: LatLng): void {
    if (!this.map) return;
    if (!this.marker) {
      const icon = leaflet.divIcon({ className: 'map-pin', html: '<span></span>', iconSize: [28, 28], iconAnchor: [14, 28] });
      this.marker = leaflet.marker([p.lat, p.lng], { draggable: true, icon, keyboard: false }).addTo(this.map);
      this.marker.on('dragend', () => {
        const ll = this.marker!.getLatLng();
        const q = normalizeLatLng(ll.lat, ll.lng);
        if (q) this.setPicked(q);
      });
    } else {
      this.marker.setLatLng([p.lat, p.lng]);
      if (!this.map.hasLayer(this.marker)) this.marker.addTo(this.map);
    }
    this.setPicked(p);
  }

  private setPicked(p: LatLng | null): void {
    this.picked = p;
    if (!p && this.marker && this.map) this.marker.remove();
    $<HTMLButtonElement>('map-ok').disabled = !p;
    $('map-status').textContent = p ? formatLatLng(p) : '지도를 누르면 그 자리에 핀을 놓습니다.';
  }

  /** "내 위치로": 현재 위치로 지도를 옮기고 핀을 놓는다. */
  private locate(): void {
    if (!('geolocation' in navigator)) {
      this.showError('이 브라우저는 위치 정보를 지원하지 않습니다.');
      return;
    }
    const token = ++this.locateToken;
    const btn = $<HTMLButtonElement>('map-locate');
    btn.disabled = true;
    this.showError('');
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        btn.disabled = false;
        if (token !== this.locateToken || !this.dlg.open || !this.map) return;
        const p = normalizeLatLng(pos.coords.latitude, pos.coords.longitude);
        if (!p) return;
        this.map.setView([p.lat, p.lng], 17);
        this.place(await loadLeaflet(), p);
      },
      (err) => {
        btn.disabled = false;
        if (token !== this.locateToken) return;
        this.showError(geoErrorMessage(err.code));
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 },
    );
  }

  /** 검색어로 장소를 찾는다. 결과가 하나면 바로 옮기고, 여럿이면 목록을 보여 준다. */
  private async search(): Promise<void> {
    const q = cleanQuery($<HTMLInputElement>('map-q').value);
    if (!q || !this.map) return;
    const token = ++this.searchToken;
    const btn = $<HTMLButtonElement>('map-search-btn');
    btn.disabled = true;
    this.showError('');
    this.renderResults('검색하는 중…');
    try {
      // 공개 서버 이용 정책: 요청 사이 1초 이상
      const wait = waitBeforeSearch(this.lastSearchAt, Date.now());
      if (wait > 0) await new Promise((r) => window.setTimeout(r, wait));
      if (token !== this.searchToken) return;
      this.lastSearchAt = Date.now();
      const b = this.map.getBounds();
      const res = await fetch(
        geocodeUrl(q, { south: b.getSouth(), west: b.getWest(), north: b.getNorth(), east: b.getEast() }),
        { headers: { Accept: 'application/json' } },
      );
      if (token !== this.searchToken) return;
      if (!res.ok) throw new Error(res.status === 429 ? 'busy' : 'http');
      const results = parseGeocode(await res.json());
      if (token !== this.searchToken) return;
      this.results = results;
      if (results.length === 0) this.renderResults('찾은 곳이 없습니다. 다른 이름이나 주소로 검색해 보세요.');
      else if (results.length === 1) this.goTo(results[0]);
      else this.renderResults();
    } catch (e) {
      if (token !== this.searchToken) return;
      this.clearResults();
      this.showError(
        e instanceof Error && e.message === 'busy'
          ? '검색 요청이 많습니다. 잠시 후 다시 검색하세요.'
          : '장소를 검색하지 못했습니다. 인터넷 연결을 확인하고 다시 시도하세요.',
      );
    } finally {
      if (token === this.searchToken) btn.disabled = false;
    }
  }

  private renderResults(message = ''): void {
    const box = $('map-results');
    box.hidden = false;
    box.innerHTML = message
      ? `<li><p class="hint">${esc(message)}</p></li>`
      : this.results.map((r, i) => `<li><button type="button" data-i="${i}">${esc(r.label)}</button></li>`).join('');
  }

  private clearResults(): void {
    this.results = [];
    const box = $('map-results');
    box.hidden = true;
    box.innerHTML = '';
  }

  /** 검색 결과로 지도를 옮기고 그 자리에 핀을 놓는다. 넓은 곳이면 그 범위가 보이게 맞춘다. */
  private goTo(r: PlaceResult): void {
    if (!this.map || !this.leaflet) return;
    this.clearResults();
    const b = r.bounds;
    if (b && (b.north - b.south > 0.015 || b.east - b.west > 0.015)) {
      this.map.fitBounds([[b.south, b.west], [b.north, b.east]], { maxZoom: 17 });
    } else {
      this.map.setView([r.point.lat, r.point.lng], 17);
    }
    this.place(this.leaflet, r.point);
    $('map-status').textContent = `${formatLatLng(r.point)} · ${r.label}`;
  }

  private showError(message: string): void {
    const el = $('map-error');
    el.textContent = message;
    el.hidden = message === '';
  }

  private finish(p: LatLng | null): void {
    this.locateToken++;
    this.searchToken++;
    $<HTMLButtonElement>('map-search-btn').disabled = false;
    $<HTMLButtonElement>('map-locate').disabled = false;
    if (this.dlg.open) this.dlg.close();
    const r = this.resolve;
    this.resolve = null;
    r?.(p);
  }
}
