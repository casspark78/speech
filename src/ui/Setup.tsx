import { useEffect, useState } from 'preact/hooks';
import { DEFAULT_SCRIPTS, WARMUP } from '../data/scripts';
import { isWebSpeechSupported } from '../asr/webSpeech';
import { deleteScript, listScripts, saveScript } from '../storage/db';
import { loadSettings, saveSettings, type AppSettings } from '../storage/settings';
import { normalize } from '../text/normalize';
import type { Script } from '../types';
import { ArticleImport } from './ArticleImport';
import { SourceLine } from './SourceLine';

export interface StartRequest {
  script: Script;
  range: 'all' | number;
  title: string;
  text: string;
  settings: AppSettings;
}

const LAST_KEY = 'speech-coach:last-script';
const minutes = (text: string) => Math.max(0.1, Math.round((normalize(text).length / 310) * 10) / 10);

export function Setup({ onStart }: { onStart: (r: StartRequest) => void }) {
  const [custom, setCustom] = useState<Script[]>([]);
  const [selectedId, setSelectedId] = useState(() => localStorage.getItem(LAST_KEY) ?? DEFAULT_SCRIPTS[0].id);
  const [importing, setImporting] = useState(false);
  const [range, setRange] = useState<'all' | number>('all');
  const [settings, setSettings] = useState<AppSettings>(loadSettings);
  const asrSupported = isWebSpeechSupported();

  useEffect(() => {
    listScripts().then(setCustom).catch(() => setCustom([]));
  }, []);

  const all = [...DEFAULT_SCRIPTS, WARMUP, ...custom];
  const script = all.find((s) => s.id === selectedId) ?? DEFAULT_SCRIPTS[0];
  const safeRange = range === 'all' || range < script.paragraphs.length ? range : 'all';
  const text = safeRange === 'all' ? script.paragraphs.join('\n\n') : script.paragraphs[safeRange];

  const select = (id: string) => {
    setSelectedId(id);
    setRange('all');
    localStorage.setItem(LAST_KEY, id);
  };

  const updateSettings = (patch: Partial<AppSettings>) => setSettings((s) => ({ ...s, ...patch }));

  const start = () => {
    const saved = saveSettings(settings);
    setSettings(saved);
    onStart({
      script,
      range: safeRange,
      title: script.title,
      text,
      settings: { ...saved, useAsr: saved.useAsr && asrSupported },
    });
  };

  const onImported = async (s: Script) => {
    await saveScript(s);
    setCustom(await listScripts());
    select(s.id);
    setImporting(false);
  };

  const remove = async (s: Script) => {
    if (!confirm(`'${s.title}' 스크립트를 지울까요? 연습 기록은 남습니다.`)) return;
    await deleteScript(s.id);
    setCustom(await listScripts());
    if (selectedId === s.id) select(DEFAULT_SCRIPTS[0].id);
  };

  const item = (s: Script) => (
    <li>
      <label class={`script-item ${s.id === script.id ? 'on' : ''}`}>
        <input type="radio" name="script" checked={s.id === script.id} onChange={() => select(s.id)} />
        <span class="si-main">
          <span class="si-title">{s.title}</span>
          <span class="muted small">
            {s.paragraphs.length}문단 · 약 {minutes(s.paragraphs.join(' '))}분{s.source ? ` · ${s.source.name}` : ''}
          </span>
        </span>
        {s.custom && <button class="ghost small" onClick={(e) => { e.preventDefault(); void remove(s); }} aria-label={`${s.title} 삭제`}>삭제</button>}
      </label>
    </li>
  );

  if (importing) {
    return (
      <section>
        <h2>기사 붙여넣기</h2>
        <ArticleImport onSave={onImported} onCancel={() => setImporting(false)} />
      </section>
    );
  }

  return (
    <section>
      <h2>1. 스크립트 고르기</h2>
      <h3 class="group">기본 스크립트 <small class="muted">정책브리핑 기사</small></h3>
      <ul class="script-list">{DEFAULT_SCRIPTS.map(item)}{item(WARMUP)}</ul>
      <h3 class="group">내 스크립트</h3>
      <ul class="script-list">{custom.map(item)}</ul>
      <button class="outline" onClick={() => setImporting(true)}>+ 오늘 읽은 기사 붙여넣기</button>
      {script.source && <SourceLine source={script.source} />}

      <h2>2. 연습 범위</h2>
      <select
        value={String(safeRange)}
        onChange={(e) => {
          const val = (e.target as HTMLSelectElement).value;
          setRange(val === 'all' ? 'all' : Number(val));
        }}
      >
        <option value="all">전체 ({script.paragraphs.length}문단, 약 {minutes(script.paragraphs.join(' '))}분)</option>
        {script.paragraphs.map((p, i) => (
          <option value={String(i)}>{i + 1}문단: {p.slice(0, 18)}… (약 {minutes(p)}분)</option>
        ))}
      </select>

      <h2>3. 음성 인식</h2>
      {asrSupported ? (
        <label class="check">
          <input type="checkbox" checked={settings.useAsr} onChange={(e) => updateSettings({ useAsr: (e.target as HTMLInputElement).checked })} />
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

      <details class="settings">
        <summary>권장 속도: 분당 {settings.spmMin}~{settings.spmMax}음절</summary>
        <div class="row">
          <label>최소<input type="number" inputMode="numeric" min={100} max={590} step={10} value={settings.spmMin}
            onChange={(e) => updateSettings({ spmMin: Number((e.target as HTMLInputElement).value) })} /></label>
          <label>최대<input type="number" inputMode="numeric" min={110} max={600} step={10} value={settings.spmMax}
            onChange={(e) => updateSettings({ spmMax: Number((e.target as HTMLInputElement).value) })} /></label>
        </div>
        <p class="muted small">쉼을 포함한 속도입니다. 뉴스 앵커는 대략 분당 300음절 안팎으로 읽습니다. 바꾼 기준은 다음 연습부터 적용됩니다.</p>
      </details>

      <details class="settings">
        <summary>마이크: 자동 볼륨 조절 {settings.micAgc ? '켬' : '끔'}</summary>
        <label class="check">
          <input type="checkbox" checked={settings.micAgc} onChange={(e) => updateSettings({ micAgc: (e.target as HTMLInputElement).checked })} />
          <span>
            마이크 자동 볼륨 조절 켜기
            <small class="muted">
              기본은 꺼 두어 목소리 크기를 그대로 잽니다. 녹음이 계속 너무 작게 잡히는 기기에서만 켜세요.
              켜면 녹음은 커지지만 기기가 소리 크기를 바꿔 '발성' 점수(크기·안정성·끝 흐림)가 실제와 달라질 수 있습니다.
              다시 듣기 음량은 켜지 않아도 자동으로 보정됩니다.
            </small>
          </span>
        </label>
      </details>

      <button class="primary" disabled={!text.trim()} onClick={start}>녹음 시작</button>
      <p class="muted small">기기와 입 사이를 약 30cm로 유지하고, 같은 환경에서 녹음해야 기록을 비교할 수 있습니다.</p>
    </section>
  );
}
