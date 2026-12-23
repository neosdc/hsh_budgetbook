/*
 * 보고 있는 달을 주소의 ?month=YYYY-MM 에 둔다. 가계부와 대시보드를 오가거나, 뒤로 가거나,
 * 새로 고쳐도 같은 달이 보이게 한다. 이번 달이면 주소에 붙이지 않는다.
 */
import { monthOf, todayStr } from './util/dates';

const VALID = /^\d{4}-(0[1-9]|1[0-2])$/;

/** 주소에 적힌 달. 없거나 형식이 틀리면 null */
export function readMonthParam(): string | null {
  const v = new URL(window.location.href).searchParams.get('month');
  return v !== null && VALID.test(v) ? v : null;
}

/** path에 달을 붙인 주소 */
export function monthHref(path: string, month: string): string {
  return month === monthOf(todayStr()) ? path : `${path}?month=${month}`;
}

/** 지금 주소의 달을 바꾼다. 달을 넘길 때마다 뒤로 가기가 쌓이지 않도록 기록은 추가하지 않는다. */
export function writeMonthParam(month: string): void {
  const url = new URL(window.location.href);
  if (month === monthOf(todayStr())) url.searchParams.delete('month');
  else url.searchParams.set('month', month);
  window.history.replaceState(null, '', url.pathname + url.search + url.hash);
}
