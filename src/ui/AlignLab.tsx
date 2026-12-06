import { useMemo, useState } from 'preact/hooks';
import { alignScript } from '../text/align';
import { WARMUP } from '../data/scripts';

/**
 * 정렬 실험실: 스크립트와 받아쓰기 결과를 붙여 넣어 딕션 정렬을 확인한다.
 * (녹음·실시간 인식은 다음 단계에서 붙인다)
 */
export function AlignLab() {
  const [script, setScript] = useState(WARMUP.paragraphs[0]);
  const [heard, setHeard] = useState('간장 공장 공장잔은 강 공장장이고 된장 공장');

  const result = useMemo(() => alignScript(script, heard), [script, heard]);

  return (
    <section>
      <h2>정렬 실험실</h2>
      <p class="muted">스크립트와 받아쓰기 결과를 넣으면 읽은 지점, 정확도, 점검할 단어를 보여 줍니다.</p>

      <label>
        스크립트
        <select
          onChange={(e) => setScript((e.target as HTMLSelectElement).value)}
          value={WARMUP.paragraphs.includes(script) ? script : ''}
        >
          <option value="" disabled>직접 입력</option>
          {WARMUP.paragraphs.map((p) => (
            <option value={p}>{p.slice(0, 24)}…</option>
          ))}
        </select>
        <textarea rows={3} value={script} onInput={(e) => setScript((e.target as HTMLTextAreaElement).value)} />
      </label>

      <label>
        들린 말 (받아쓰기)
        <textarea rows={3} value={heard} onInput={(e) => setHeard((e.target as HTMLTextAreaElement).value)} />
      </label>

      <div class="prompter" aria-label="정렬 결과">
        {result.words.map((w) => (
          <span class={`w ${w.status}`} title={w.status === 'error' ? `들린 말: ${w.heard || '(안 들림)'}` : undefined}>
            {w.original}{' '}
          </span>
        ))}
      </div>

      <dl class="stats">
        <div><dt>정확도</dt><dd>{Math.round(result.accuracy * 1000) / 10}%</dd></div>
        <div><dt>읽은 음절</dt><dd>{result.readEnd} / {result.tokens.syllables.length}</dd></div>
        <div><dt>편집거리</dt><dd>{result.distance}</dd></div>
      </dl>

      {result.problemWords.length > 0 && (
        <>
          <h3>점검이 필요한 단어</h3>
          <ul class="problems">
            {result.problemWords.map((p) => (
              <li>
                <b>{p.original}</b> → {p.heard || <i>(안 들림)</i>}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
