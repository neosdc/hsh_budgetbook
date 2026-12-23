import { NOTE_LIMIT, fetchNotes, removeNote, saveNote } from './api';
import { $, lockButton, renderRows, toast } from './dom';
import { confirmDiscard, guardDialog } from './dialogGuard';
import { describeError } from './errors';
import { pinIcon } from './icons';
import { GpsField } from './gpsField';
import type { MapPicker } from './mapPicker';
import type { Note, NoteInput } from './types';
import { dateTimeLabel } from './util/dates';
import { esc } from './util/format';
import { formatLatLng, mapUrl, toLatLng } from './util/geo';

/** DB check 제약(notes.body 1~2000자)과 같다. */
export const NOTE_MAX = 2000;

/**
 * 텍스트 메모 대화상자(#notes-dlg): 최신순 목록과 등록/수정 폼.
 * 메모는 수입·지출 내역과 별개이며, 본문·등록 시각·GPS 위치만 가진다.
 */
export class NotesManager {
  private notes: Note[] = [];
  private truncated = false;
  private loaded = false;
  private editing: Note | null = null;
  private armedId: string | null = null;
  private armTimer: number | undefined;
  private busy = false;
  /** 늦게 도착한 이전 목록 요청을 버리기 위한 순번 */
  private seq = 0;

  private readonly dlg = $<HTMLDialogElement>('notes-dlg');
  private readonly bodyInput = $<HTMLTextAreaElement>('note-body');
  private readonly gps: GpsField;

  constructor(mapPicker: MapPicker) {
    this.gps = new GpsField('note-gps', mapPicker, () => this.dlg.open, (m) => this.showError(m));
    this.bind();
  }

  reset(): void {
    this.seq++;
    this.notes = [];
    this.truncated = false;
    this.loaded = false;
    this.disarm();
    if (this.dlg.open) this.dlg.close();
    this.startEdit(null);
  }

  async open(): Promise<void> {
    this.disarm();
    this.showError('');
    this.startEdit(null);
    if (!this.dlg.open) this.dlg.showModal();
    this.bodyInput.focus();
    await this.reload(true);
  }

  private async reload(showLoading: boolean): Promise<void> {
    const seq = ++this.seq;
    if (showLoading) this.renderList('불러오는 중입니다.');
    try {
      const { rows, truncated } = await fetchNotes();
      if (seq !== this.seq) return;
      this.notes = rows;
      this.truncated = truncated;
      this.loaded = true;
    } catch (e) {
      if (seq !== this.seq) return;
      this.loaded = false;
      this.renderList('');
      this.showError(describeError(e, '불러오기'));
      return;
    }
    this.renderList();
  }

  /* ---------- 렌더링 ---------- */

  private renderList(message = ''): void {
    const box = $('note-list');
    if (message || !this.loaded) {
      box.innerHTML = message ? `<li><p class="hint">${esc(message)}</p></li>` : '';
      return;
    }
    if (this.notes.length === 0) {
      renderRows(box, '<li><p class="hint">저장된 메모가 없습니다. 위 입력창에 적고 저장하세요.</p></li>', this.bodyInput);
      return;
    }
    const rows = this.notes.map((n) => {
      const armed = n.id === this.armedId;
      const p = toLatLng(n.lat, n.lng);
      const where = p
        ? ` · <a href="${esc(mapUrl(p))}" target="_blank" rel="noopener noreferrer" title="지도에서 보기">${pinIcon()} ${esc(formatLatLng(p))}</a>`
        : '';
      return (
        `<li class="note-row${n.id === this.editing?.id ? ' is-editing' : ''}" data-id="${esc(n.id)}">` +
        `<div class="note-main"><p class="note-text">${esc(n.body)}</p>` +
        `<div class="note-sub"><time datetime="${esc(n.created_at)}">${esc(dateTimeLabel(n.created_at))}</time>${where}</div></div>` +
        `<span class="cat-btns"><button type="button" class="btn ghost small" data-act="edit">수정</button>` +
        `<button type="button" class="btn danger small" data-act="delete">${armed ? '삭제 확인' : '삭제'}</button></span></li>`
      );
    });
    if (this.truncated) rows.push(`<li><p class="hint">최근 ${NOTE_LIMIT}개만 보여 줍니다.</p></li>`);
    renderRows(box, rows.join(''), this.bodyInput);
  }

  /** 입력 폼을 새 메모(null) 또는 고칠 메모로 채운다. */
  private startEdit(note: Note | null): void {
    this.editing = note;
    $('note-form-title').textContent = note ? `메모 수정 · ${dateTimeLabel(note.created_at)} 등록` : '새 메모';
    this.bodyInput.value = note?.body ?? '';
    this.gps.set(note ? toLatLng(note.lat, note.lng) : null);
    $('note-cancel-edit').hidden = note === null;
    $<HTMLButtonElement>('note-save').textContent = note ? '수정 저장' : '저장';
    this.updateCount();
  }

  /** 입력 폼에 저장하지 않은 내용이 있는지. 새 메모는 빈 칸, 수정은 원래 메모와 비교한다. */
  private isDirty(): boolean {
    const p = this.gps.value;
    return (
      this.bodyInput.value !== (this.editing?.body ?? '') ||
      (p?.lat ?? null) !== (this.editing?.lat ?? null) ||
      (p?.lng ?? null) !== (this.editing?.lng ?? null)
    );
  }

  private updateCount(): void {
    const n = this.bodyInput.value.trim().length;
    const el = $('note-count');
    el.textContent = `${n.toLocaleString('ko-KR')} / ${NOTE_MAX.toLocaleString('ko-KR')}자`;
    el.classList.toggle('over', n > NOTE_MAX);
  }

  private showError(message: string): void {
    const el = $('note-error');
    el.textContent = message;
    el.hidden = message === '';
  }

  /* ---------- 동작 ---------- */

  private readForm(): NoteInput | string {
    const body = this.bodyInput.value.trim();
    if (!body) return '메모 내용을 입력하세요.';
    if (body.length > NOTE_MAX) return `메모는 ${NOTE_MAX.toLocaleString('ko-KR')}자까지 쓸 수 있습니다.`;
    const p = this.gps.value;
    return { body, lat: p?.lat ?? null, lng: p?.lng ?? null };
  }

  private async submit(): Promise<void> {
    if (this.busy) return;
    const input = this.readForm();
    if (typeof input === 'string') {
      this.showError(input);
      this.bodyInput.focus();
      return;
    }
    this.busy = true;
    const unlock = lockButton($<HTMLButtonElement>('note-save'));
    this.showError('');
    try {
      const wasEditing = this.editing !== null;
      await saveNote(this.editing?.id ?? null, input);
      this.startEdit(null);
      toast(wasEditing ? '메모를 수정했습니다.' : '메모를 저장했습니다.');
      await this.reload(false);
    } catch (e) {
      this.showError(e instanceof Error && e.message === 'not_found' ? '메모를 찾을 수 없습니다. 이미 삭제되었을 수 있습니다.' : describeError(e, '저장'));
    } finally {
      this.busy = false;
      unlock();
    }
  }

  private disarm(): void {
    this.armedId = null;
    window.clearTimeout(this.armTimer);
  }

  /** 삭제는 두 번 눌러야 한다(첫 번째는 "삭제 확인"으로 바뀌고 3.5초 뒤 되돌아감). */
  private async remove(note: Note): Promise<void> {
    if (this.armedId !== note.id) {
      this.disarm();
      this.armedId = note.id;
      this.armTimer = window.setTimeout(() => {
        this.armedId = null;
        this.renderList();
      }, 3500);
      this.renderList();
      return;
    }
    this.disarm();
    try {
      await removeNote(note.id);
      if (this.editing?.id === note.id) this.startEdit(null);
      toast('메모를 삭제했습니다.');
      await this.reload(false);
    } catch (e) {
      this.showError(describeError(e, '삭제'));
    }
  }

  /* ---------- 이벤트 ---------- */

  private bind(): void {
    guardDialog(this.dlg, { isDirty: () => this.isDirty(), buttons: [$('notes-close'), $('notes-done')] });
    this.dlg.addEventListener('close', () => {
      this.disarm();
      this.gps.cancel();
    });
    $('note-form').addEventListener('submit', (e) => {
      e.preventDefault();
      void this.submit();
    });
    // Ctrl+Enter(맥은 Cmd+Enter)로 저장. Enter만 누르면 줄바꿈이다.
    this.bodyInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && !e.isComposing) {
        e.preventDefault();
        void this.submit();
      }
    });
    this.bodyInput.addEventListener('input', () => this.updateCount());
    $('note-cancel-edit').addEventListener('click', () => {
      if (!confirmDiscard(this.isDirty())) return;
      this.showError('');
      this.startEdit(null);
      this.renderList();
      this.bodyInput.focus();
    });
    $('note-list').addEventListener('click', (e) => {
      const button = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-act]');
      const note = this.notes.find((n) => n.id === button?.closest<HTMLElement>('.note-row')?.dataset.id);
      if (!button || !note) return;
      if (button.dataset.act === 'edit') {
        if (!confirmDiscard(this.isDirty())) return;
        this.disarm();
        this.showError('');
        this.startEdit(note);
        this.renderList();
        $('note-form').scrollIntoView({ block: 'nearest' });
        this.bodyInput.focus();
      } else if (button.dataset.act === 'delete') {
        void this.remove(note);
      }
    });
  }
}
