/** 지도 핀 아이콘. label이 있으면 화면 읽기 프로그램이 읽고, 없으면 옆 글자를 꾸미는 장식으로 숨긴다. */
export function pinIcon(label = ''): string {
  return (
    `<svg class="pin-icon" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" ` +
    `${label ? `role="img" aria-label="${label}"` : 'aria-hidden="true"'}>` +
    `<path d="M10 17.5s5.5-5 5.5-9.3a5.5 5.5 0 0 0-11 0c0 4.3 5.5 9.3 5.5 9.3z" /><circle cx="10" cy="8.2" r="1.8" /></svg>`
  );
}
