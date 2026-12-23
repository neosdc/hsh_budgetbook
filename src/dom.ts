import { digitsOnly } from './util/format';

export function $<T extends HTMLElement = HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`#${id} 요소를 찾을 수 없습니다.`);
  return el as T;
}

/** 문자열을 파일로 내려받는다. 이 페이지는 일반 웹 페이지라 Blob 링크 다운로드가 동작한다. */
export function downloadText(filename: string, text: string, mime = 'text/csv;charset=utf-8'): void {
  const url = URL.createObjectURL(new Blob([text], { type: mime }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** 입력창을 천 단위 쉼표가 있는 숫자로 고쳐 쓰고, 쉼표가 늘어나도 커서가 같은 숫자 뒤에 머물게 한다. */
export function formatAmountField(el: HTMLInputElement): void {
  const raw = el.value;
  const pos = el.selectionStart ?? raw.length;
  const digitsBefore = raw.slice(0, pos).replace(/\D/g, '').length;
  const digits = digitsOnly(raw);
  const formatted = digits ? Number(digits).toLocaleString('ko-KR') : '';
  el.value = formatted;
  let counted = 0;
  let next = 0;
  while (next < formatted.length && counted < digitsBefore) {
    if (/\d/.test(formatted[next])) counted++;
    next++;
  }
  el.setSelectionRange(next, next);
}

let toastTimer: number | undefined;

export function toast(message: string): void {
  const el = $('toast');
  const text = el.firstElementChild;
  // 열린 대화상자 밖은 어둡게 덮이고 화면 읽기 프로그램도 읽지 않으므로, 알림을 그 대화상자 안으로 옮긴다.
  const open = document.querySelectorAll<HTMLDialogElement>('dialog[open]');
  const dlg = document.activeElement?.closest<HTMLDialogElement>('dialog[open]') ?? open[open.length - 1];
  const parent = dlg ?? document.body;
  if (el.parentElement !== parent) {
    parent.append(el);
    dlg?.addEventListener('close', () => document.body.append(el), { once: true });
  }
  window.clearTimeout(toastTimer);
  if (text) text.textContent = '';
  // 옮긴 직후나 같은 문장이 이어질 때도 읽히도록 비운 뒤 잠깐 있다가 채운다.
  toastTimer = window.setTimeout(() => {
    if (text) text.textContent = message;
    el.classList.add('show');
    toastTimer = window.setTimeout(() => el.classList.remove('show'), 3500);
  }, 50);
}

/**
 * [data-id] 항목으로 된 목록을 다시 그리면서 키보드 포커스를 지킨다.
 * 같은 항목의 같은 버튼, 그 버튼이 없거나 막혔으면 그 항목의 다른 버튼,
 * 항목이 사라졌으면 그 자리에 온 항목, 목록이 비었으면 fallback으로 옮긴다.
 */
export function renderRows(box: HTMLElement, html: string, fallback?: HTMLElement): void {
  const active = document.activeElement as HTMLElement | null;
  const row = active && box.contains(active) ? active.closest<HTMLElement>('[data-id]') : null;
  const index = row ? [...box.querySelectorAll('[data-id]')].indexOf(row) : -1;
  box.innerHTML = html;
  if (!row || !active) return;

  const rows = [...box.querySelectorAll<HTMLElement>('[data-id]')];
  const next = rows.find((r) => r.dataset.id === row.dataset.id) ?? rows[Math.min(index, rows.length - 1)];
  if (!next) {
    fallback?.focus();
    return;
  }
  const act = active.dataset.act;
  const pick = (sel: string): HTMLElement | null => next.querySelector<HTMLElement>(sel);
  const target =
    active === row
      ? next
      : ((act ? pick(`[data-act="${act}"]:not(:disabled)`) : active.tagName === 'A' ? pick('a') : null) ??
        pick('[data-act="rename"]') ??
        pick('button:not(:disabled)'));
  target?.focus({ preventScroll: active === row });
}

/** 저장하는 동안 버튼을 막고, 푸는 함수를 돌려준다. 막으면서 잃은 포커스는 풀 때 되돌린다. */
export function lockButton(button: HTMLButtonElement): () => void {
  const hadFocus = document.activeElement === button;
  button.disabled = true;
  return () => {
    button.disabled = false;
    if (hadFocus && (document.activeElement === document.body || document.activeElement?.tagName === 'DIALOG')) button.focus();
  };
}
