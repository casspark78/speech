import { useEffect, useRef } from 'preact/hooks';
import type { TokenizedScript } from '../text/normalize';

/**
 * 텔레프롬프터: 읽은 부분은 흐리게, 현재 어절은 강조, 현재 위치를 화면 가운데쯤으로 자동 스크롤.
 * 문단 구분(빈 줄)은 줄바꿈으로 보여 준다.
 */
export function Prompter({ text, tokens, pos }: { text: string; tokens: TokenizedScript; pos: number }) {
  const current = pos < tokens.syllables.length ? tokens.wordOf[pos] : tokens.words.length;
  const curRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    curRef.current?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, [current]);

  // 원문의 문단 경계를 어절 번호로 기억한다
  const breaksBefore = new Set<number>();
  let w = 0;
  for (const para of text.split(/\n\s*\n|\n/)) {
    const n = para.split(/\s+/).filter(Boolean).length;
    if (w > 0 && n > 0) breaksBefore.add(w);
    w += n;
  }

  return (
    <div class="prompter big">
      {tokens.words.map((word, i) => {
        const cls = (i < current ? 'read' : i === current ? 'current' : 'todo') + (tokens.lenient[i] ? ' lenient' : '');
        return (
          <>
            {breaksBefore.has(i) && <span class="para-break" />}
            <span ref={i === current ? curRef : undefined} class={`w ${cls}`}>{word}</span>{' '}
          </>
        );
      })}
    </div>
  );
}
