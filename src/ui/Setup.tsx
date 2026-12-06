import { useState } from 'preact/hooks';
import { WARMUP } from '../data/scripts';
import { isWebSpeechSupported } from '../asr/webSpeech';

export interface StartRequest {
  title: string;
  text: string;
  useAsr: boolean;
}

const CUSTOM_KEY = 'speech-coach:custom-script';
const ASR_KEY = 'speech-coach:use-asr';

/** 빈 줄(또는 줄바꿈)로 문단을 나눈다 */
export function splitParagraphs(text: string): string[] {
  const byBlank = text.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  if (byBlank.length > 1) return byBlank;
  return text.split(/\n/).map((p) => p.trim()).filter(Boolean);
}

export function Setup({ onStart }: { onStart: (r: StartRequest) => void }) {
  const [source, setSource] = useState<'warmup' | 'custom'>('warmup');
  const [custom, setCustom] = useState(() => localStorage.getItem(CUSTOM_KEY) ?? '');
  const [range, setRange] = useState<'all' | number>('all');
  const [useAsr, setUseAsr] = useState(() => localStorage.getItem(ASR_KEY) !== 'false');
  const asrSupported = isWebSpeechSupported();

  const paragraphs = source === 'warmup' ? WARMUP.paragraphs : splitParagraphs(custom);
  const safeRange = range === 'all' || range < paragraphs.length ? range : 'all';
  const text = safeRange === 'all' ? paragraphs.join('\n\n') : paragraphs[safeRange];

  const start = () => {
    if (source === 'custom') localStorage.setItem(CUSTOM_KEY, custom);
    localStorage.setItem(ASR_KEY, String(useAsr));
    const title = source === 'warmup' ? WARMUP.title : '직접 입력한 스크립트';
    onStart({ title: safeRange === 'all' ? title : `${title} · ${safeRange + 1}문단`, text, useAsr: useAsr && asrSupported });
  };

  return (
    <section>
      <h2>1. 스크립트 고르기</h2>
      <div class="seg">
        <button class={source === 'warmup' ? 'on' : ''} onClick={() => { setSource('warmup'); setRange('all'); }}>딕션 워밍업</button>
        <button class={source === 'custom' ? 'on' : ''} onClick={() => { setSource('custom'); setRange('all'); }}>직접 붙여넣기</button>
      </div>
      {source === 'custom' && (
        <textarea
          rows={8}
          placeholder="발표 스크립트를 붙여 넣으세요. 빈 줄로 문단을 나눕니다. 숫자·영어는 한글로 적으면 더 정확합니다."
          value={custom}
          onInput={(e) => setCustom((e.target as HTMLTextAreaElement).value)}
        />
      )}

      <h2>2. 연습 범위</h2>
      <select
        value={String(safeRange)}
        onChange={(e) => {
          const v = (e.target as HTMLSelectElement).value;
          setRange(v === 'all' ? 'all' : Number(v));
        }}
      >
        <option value="all">전체 ({paragraphs.length}문단)</option>
        {paragraphs.map((p, i) => (
          <option value={String(i)}>{i + 1}문단: {p.slice(0, 20)}…</option>
        ))}
      </select>

      <h2>3. 음성 인식</h2>
      {asrSupported ? (
        <label class="check">
          <input type="checkbox" checked={useAsr} onChange={(e) => setUseAsr((e.target as HTMLInputElement).checked)} />
          <span>
            음성 인식으로 딕션 채점하기
            <small class="muted">
              브라우저 음성 인식은 녹음된 소리를 Google 등 브라우저 회사의 서버로 보냅니다. 끄면 딕션을 빼고 채점하며,
              녹음과 분석은 이 기기 안에서만 이루어집니다.
            </small>
          </span>
        </label>
      ) : (
        <p class="muted">이 브라우저는 음성 인식을 지원하지 않아 딕션을 빼고 채점합니다. 딕션 채점은 Chrome이나 Edge에서 가장 잘 됩니다.</p>
      )}

      <button class="primary" disabled={!text.trim()} onClick={start}>녹음 시작</button>
      <p class="muted small">기기와 입 사이를 약 30cm로 유지하고, 같은 환경에서 녹음해야 기록을 비교할 수 있습니다.</p>
    </section>
  );
}
