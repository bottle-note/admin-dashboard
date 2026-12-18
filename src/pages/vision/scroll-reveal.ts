/**
 * 라벨 사진 분석 화면의 스크롤 보조 함수
 */

export function findScrollContainer(element: HTMLElement) {
  let current = element.parentElement;
  while (current) {
    if (/(auto|scroll)/.test(getComputedStyle(current).overflowY)) return current;
    current = current.parentElement;
  }
  return null;
}

export function prefersReducedMotion() {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/**
 * 요소의 윗부분이 화면에 보이지 않으면 가장 가까운 스크롤 영역만 움직여 보이게 한다
 * - scrollIntoView는 바깥 창까지 밀어 레이아웃 아래에 빈 공간을 만들므로 쓰지 않는다
 */
export function revealInScrollContainer(element: HTMLElement, minVisiblePx = 0) {
  const container = findScrollContainer(element);
  if (!container) return;
  const rect = element.getBoundingClientRect();
  const containerRect = container.getBoundingClientRect();
  const visibleHeight = Math.min(rect.height, minVisiblePx || rect.height);
  if (rect.top >= containerRect.top && rect.top + visibleHeight <= containerRect.bottom) return;
  container.scrollTo({
    top: container.scrollTop + rect.top - containerRect.top - 16,
    behavior: prefersReducedMotion() ? 'auto' : 'smooth',
  });
}
