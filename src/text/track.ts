/**
 * 실시간 진행 위치 추적 (텔레프롬프터용).
 * 인식 텍스트의 끝 8음절(실패하면 5, 3음절)을 스크립트의
 * [현재 위치 − 30, 현재 위치 + 250] 범위에서 찾는다. 위치는 앞으로만 움직인다.
 *
 * @param script 정규화된 스크립트 음절을 이어 붙인 문자열
 * @param heard 정규화된 인식 음절을 이어 붙인 문자열
 * @param current 지금까지 읽은 음절 수
 * @returns 새 위치(읽은 음절 수)
 */
export function trackPosition(script: string, heard: string, current: number): number {
  const lo = Math.max(0, current - 30);
  const hi = Math.min(script.length, current + 250);
  const window = script.slice(lo, hi);
  for (const len of [8, 5, 3]) {
    if (heard.length < len) continue;
    const tail = heard.slice(-len);
    // 같은 꼬리가 범위 안에 여러 번 있으면 현재 위치에 가장 가까운 앞쪽 것을 쓴다.
    let found = -1;
    let from = 0;
    for (;;) {
      const k = window.indexOf(tail, from);
      if (k < 0) break;
      found = k;
      if (lo + k + len >= current) break;
      from = k + 1;
    }
    if (found >= 0) return Math.max(current, lo + found + len);
  }
  return current;
}
