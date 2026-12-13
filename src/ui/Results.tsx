import type { ResultView } from '../session/result';
import { NormalizedAudio } from './NormalizedAudio';

/** 말소리 입력이 이보다 작으면 마이크 안내를 띄운다 (dBFS) */
const QUIET_INPUT_DB = -45;

const AREAS: { key: 'diction' | 'speed' | 'voice' | 'expression'; label: string; max: number }[] = [
  { key: 'diction', label: '딕션', max: 35 },
  { key: 'speed', label: '속도', max: 25 },
  { key: 'voice', label: '발성', max: 25 },
  { key: 'expression', label: '억양·쉼', max: 15 },
];

const fmtDate = (iso: string) =>
  new Date(iso).toLocaleString('ko-KR', { month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' });
const mmss = (ms: number) => `${Math.floor(ms / 60000)}분 ${String(Math.round((ms % 60000) / 1000)).padStart(2, '0')}초`;

export interface ResultsActions {
  onAgain?: () => void;
  onHome: () => void;
  onDelete?: () => void;
}

export function Results({ v, actions }: { v: ResultView; actions: ResultsActions }) {
  const { scores } = v.result;
  const m = v.attempt.metrics;
  const a = v.attempt;

  return (
    <section>
      <p class="muted small center">
        {a.title}{a.range === 'all' ? '' : ` · ${a.range + 1}문단`} · {fmtDate(a.date)} · {mmss(a.durationMs)}
      </p>
      <div class="total">
        <div class="grade">{v.result.grade}</div>
        <div><b>{scores.total}</b>점</div>
      </div>

      <dl class="stats">
        {AREAS.map((ar) => (
          <div>
            <dt>{ar.label}</dt>
            <dd>{scores[ar.key] === null ? '—' : `${scores[ar.key]}/${ar.max}`}</dd>
          </div>
        ))}
      </dl>

      <h3>핵심 지표</h3>
      <dl class="stats small grid4">
        <div><dt>속도</dt><dd>{Math.round(m.spm)}<small>음절/분</small></dd></div>
        <div><dt>쉼 뺀 속도</dt><dd>{Math.round(m.articulationRate)}<small>음절/분</small></dd></div>
        <div><dt>딕션 정확도</dt><dd>{m.accuracy === null ? '—' : `${Math.round(m.accuracy * 1000) / 10}%`}</dd></div>
        <div><dt>속도 편차</dt><dd>{m.cv === null ? '—' : `${Math.round(m.cv * 100)}%`}</dd></div>
        <div><dt>목소리 크기(SNR)</dt><dd>{Math.round(m.snr)}dB</dd></div>
        <div><dt>문장 끝 흐림</dt><dd>{m.endDropRate === null ? '—' : `${Math.round(m.endDropRate * 100)}%`}</dd></div>
        <div><dt>피치 변화</dt><dd>{m.pitchStSd === null ? '—' : `${Math.round(m.pitchStSd * 10) / 10}반음`}</dd></div>
        <div><dt>쉼 비율 · 긴 멈춤</dt><dd>{Math.round(m.pauseRatio * 100)}% · {m.longPauses}회</dd></div>
      </dl>

      {v.feedback.cards.length > 0 && <h3>개선 방안</h3>}
      {v.feedback.cards.map((c) => (
        <article class="card">
          <h4>{c.title} <small class="muted">−{c.lost}점</small></h4>
          <p>{c.diagnosis}</p>
          <p class="muted">{c.why}</p>
          <ul>{c.drills.map((d) => <li>{d}</li>)}</ul>
        </article>
      ))}

      {a.problemWords.length > 0 && (
        <article class="card">
          <h4>점검이 필요한 단어</h4>
          <ul class="problems">
            {a.problemWords.slice(0, 20).map((w) => (
              <li><b>{w.original}</b> → {w.heard || <i>(안 들림)</i>}</li>
            ))}
          </ul>
          {a.problemWords.length > 20 && <p class="muted small">외 {a.problemWords.length - 20}개</p>}
        </article>
      )}

      {v.feedback.strengths.length > 0 && (
        <article class="card strengths">
          <h4>강점</h4>
          <ul>{v.feedback.strengths.map((s) => <li>{s.title}</li>)}</ul>
        </article>
      )}

      {m.levelDb !== undefined && m.levelDb < QUIET_INPUT_DB && (
        <article class="card notice">
          <h4>마이크 입력이 작게 잡혔습니다</h4>
          <p>말소리 평균 입력 {Math.round(m.levelDb)}dBFS. 점수는 배경 소음 대비로 계산해서 영향이 적지만, 너무 작으면 측정이 부정확해질 수 있습니다.</p>
          <ul>
            <li>휴대폰 아래쪽(또는 위쪽) 마이크 구멍을 손이나 케이스가 가리지 않았는지 확인하세요.</li>
            <li>기기와 입 사이를 약 30cm로 유지하세요. 블루투스 이어폰이 연결돼 있으면 그쪽 마이크가 쓰일 수 있습니다.</li>
            <li>계속 작으면 설정에서 '마이크 자동 볼륨 조절'을 켜 보세요(발성 점수 정확도는 낮아집니다).</li>
          </ul>
        </article>
      )}

      <h3>녹음 다시 듣기</h3>
      {v.blob ? <NormalizedAudio blob={v.blob} /> : <p class="muted small">녹음 파일이 없습니다. 녹음은 최근 10회분만 보관합니다.</p>}

      {a.transcript && (
        <details>
          <summary>들린 말 보기</summary>
          <p>{a.transcript}</p>
        </details>
      )}

      <ul class="notes muted small">
        {(a.lenientWords ?? 0) > 0 && <li>숫자·영문이 들어간 어절 {a.lenientWords}개는 딕션 채점에서 뺐습니다.</li>}
        {a.agcStillOn && <li>자동 볼륨 조절이 켜진 상태로 녹음되어 발성 점수(크기·안정성·끝 흐림)가 실제와 다를 수 있습니다.</li>}
        {v.feedback.notes.map((n) => <li>{n}</li>)}
      </ul>

      <div class="row">
        {actions.onAgain && <button class="primary" onClick={actions.onAgain}>다시 연습</button>}
        <button class="ghost" onClick={actions.onHome}>처음으로</button>
        {actions.onDelete && <button class="ghost danger" onClick={actions.onDelete}>기록 삭제</button>}
      </div>
    </section>
  );
}
