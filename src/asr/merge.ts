import { normalize } from '../text/normalize';

/**
 * 확정 결과(final) 누적기.
 * Android Chrome은 continuous 모드에서 새 확정 결과가 직전 결과를 포함해서 다시 오는 경우가 있다.
 * → 새 결과가 직전 결과로 시작하면 차이 부분만 덧붙인다(직전 결과를 새 결과로 교체).
 *   완전히 같은 결과가 다시 오면 버린다.
 */
export class FinalAccumulator {
  private chunks: string[] = [];

  add(text: string): void {
    const t = text.trim();
    if (!t) return;
    const last = this.chunks[this.chunks.length - 1];
    if (last !== undefined) {
      const nl = normalize(last).join('');
      const nt = normalize(t).join('');
      if (nt === nl) return;
      if (nl.length > 0 && nt.startsWith(nl)) {
        this.chunks[this.chunks.length - 1] = t;
        return;
      }
    }
    this.chunks.push(t);
  }

  get text(): string {
    return this.chunks.join(' ');
  }

  reset(): void {
    this.chunks = [];
  }
}
