import { useEffect, useMemo } from 'preact/hooks';
import type { PracticeResult } from '../session/practice';

const AREAS: { key: 'diction' | 'speed' | 'voice' | 'expression'; label: string; max: number }[] = [
  { key: 'diction', label: '딕션', max: 35 },
  { key: 'speed', label: '속도', max: 25 },
  { key: 'voice', label: '발성', max: 25 },
  { key: 'expression', label: '억양·쉼', max: 15 },
];

/** 간단한 결과 요약 (3단계에서 결과 화면·기록으로 확장) */
export function Summary({ r, onAgain, onHome }: { r: PracticeResult; onAgain: () => void; onHome: () => void }) {
  const url = useMemo(() => (r.capture.blob ? URL.createObjectURL(r.capture.blob) : null), [r]);
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
  const { scores } = r.result;
  const m = r.metrics;

  return (
    <section>
      <div class="total">
        <div class="grade">{r.result.grade}</div>
        <div><b>{scores.total}</b>점</div>
      </div>

      <dl class="stats">
        {AREAS.map((a) => (
          <div>
            <dt>{a.label}</dt>
            <dd>{scores[a.key] === null ? '—' : `${scores[a.key]}/${a.max}`}</dd>
          </div>
        ))}
      </dl>

      <dl class="stats small">
        <div><dt>속도</dt><dd>{Math.round(m.spm)}<small>음절/분</small></dd></div>
        <div><dt>정확도</dt><dd>{m.accuracy === null ? '—' : `${Math.round(m.accuracy * 1000) / 10}%`}</dd></div>
        <div><dt>SNR</dt><dd>{Math.round(m.snr)}dB</dd></div>
        <div><dt>피치 변화</dt><dd>{m.pitchStSd === null ? '—' : `${Math.round(m.pitchStSd * 10) / 10}반음`}</dd></div>
      </dl>

      {r.feedback.cards.map((c) => (
        <article class="card">
          <h3>{c.title} <small class="muted">−{c.lost}점</small></h3>
          <p>{c.diagnosis}</p>
          <p class="muted">{c.why}</p>
          <ul>{c.drills.map((d) => <li>{d}</li>)}</ul>
        </article>
      ))}

      {r.alignment && r.alignment.problemWords.length > 0 && (
        <article class="card">
          <h3>점검이 필요한 단어</h3>
          <ul class="problems">
            {r.alignment.problemWords.slice(0, 20).map((w) => (
              <li><b>{w.original}</b> → {w.heard || <i>(안 들림)</i>}</li>
            ))}
          </ul>
        </article>
      )}

      {r.feedback.strengths.length > 0 && (
        <article class="card strengths">
          <h3>강점</h3>
          <ul>{r.feedback.strengths.map((s) => <li>{s.title}</li>)}</ul>
        </article>
      )}

      {url && (
        <>
          <h3>녹음 다시 듣기</h3>
          <audio controls src={url} />
        </>
      )}

      {r.transcript && (
        <details>
          <summary>들린 말 보기</summary>
          <p>{r.transcript}</p>
        </details>
      )}

      <ul class="notes muted small">
        {r.agcStillOn && <li>이 기기는 자동 볼륨 조절을 끌 수 없어 발성 점수가 실제와 다를 수 있습니다.</li>}
        {r.feedback.notes.map((n) => <li>{n}</li>)}
      </ul>

      <div class="row">
        <button class="primary" onClick={onAgain}>다시 연습</button>
        <button class="ghost" onClick={onHome}>처음으로</button>
      </div>
    </section>
  );
}
