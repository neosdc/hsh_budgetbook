/*
 * 입력 대화상자 닫기 공통 처리. 닫기·취소 버튼, Esc(뒤로 가기), 바깥 누르기를 한곳에서 받아
 * 저장하지 않은 내용이 있을 때만 버릴지 묻는다.
 */

/** 저장하지 않은 내용이 있으면 버려도 되는지 묻는다. 바뀐 것이 없으면 묻지 않고 true다. */
export function confirmDiscard(dirty: boolean): boolean {
  return !dirty || window.confirm('저장하지 않은 내용이 있습니다. 버리고 계속할까요?');
}

export interface DialogGuardOptions {
  /** 저장하지 않은 내용이 있는지 */
  isDirty(): boolean;
  /** 닫기·취소 버튼 */
  buttons: readonly HTMLElement[];
  /** 실제로 닫는 동작. 생략하면 dialog.close() */
  close?(): void;
}

export function guardDialog(dlg: HTMLDialogElement, opts: DialogGuardOptions): void {
  const request = (): void => {
    if (!confirmDiscard(opts.isDirty())) return;
    if (opts.close) opts.close();
    else dlg.close();
  };
  for (const b of opts.buttons) b.addEventListener('click', request);

  // 글자를 끌어 선택하다 창 밖에서 떼어도 click의 target은 dialog가 된다. 누르기 시작한 곳도 바깥일 때만 닫는다.
  let downOnBackdrop = false;
  dlg.addEventListener('pointerdown', (e) => {
    downOnBackdrop = e.target === dlg;
  });
  dlg.addEventListener('click', (e) => {
    if (e.target === dlg && downOnBackdrop) request();
    downOnBackdrop = false;
  });

  // Esc를 연달아 누르면 브라우저가 cancel을 막지 못하게 하고 닫을 수 있어 keydown에서 먼저 받는다.
  dlg.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || e.isComposing) return;
    e.preventDefault();
    request();
  });
  // 안드로이드 뒤로 가기처럼 키 입력 없이 오는 닫기 요청
  dlg.addEventListener('cancel', (e) => {
    if (e.target !== dlg) return;
    e.preventDefault();
    request();
  });
}
