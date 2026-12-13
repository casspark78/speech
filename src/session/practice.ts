import { MicCapture, type CaptureResult } from '../audio/capture';
import { VOICE_ABOVE_FLOOR_DB, meterLevel } from '../audio/level';
import { WebSpeechRecognizer, isWebSpeechSupported } from '../asr/webSpeech';
import type { Recognizer, RecognizerError } from '../asr/types';
import { computeMetrics } from '../analysis/metrics';
import { DEFAULT_SCORE_SETTINGS, score, type ScoreResult, type ScoreSettings } from '../analysis/score';
import { buildFeedback, type Feedback } from '../analysis/feedback';
import { alignScript, type ScriptAlignment } from '../text/align';
import { normalize, tokenizeScript, type TokenizedScript } from '../text/normalize';
import { trackPosition } from '../text/track';
import type { Metrics, ProgressSample } from '../types';

export type AsrStatus = 'off' | 'listening' | 'unsupported' | 'denied' | 'offline' | 'error';

export interface LiveState {
  phase: 'idle' | 'starting' | 'recording' | 'analyzing' | 'done' | 'error';
  elapsedMs: number;
  db: number;
  /** 볼륨 미터 0~1 (배경 소음 대비) */
  level: number;
  /** 읽은 음절 수 (실시간 추적, 음성 인식이 없으면 목표 속도로 진행하는 안내 위치) */
  pos: number;
  /** 최근 15초 속도 (음절/분), 계산할 수 없으면 null */
  liveSpm: number | null;
  asr: AsrStatus;
  transcript: string;
  error?: string;
}

export interface PracticeResult {
  metrics: Metrics;
  result: ScoreResult;
  feedback: Feedback;
  alignment: ScriptAlignment | null;
  capture: CaptureResult;
  transcript: string;
  /** 자동 볼륨 조절이 꺼지지 않은 기기면 true */
  agcStillOn: boolean;
}

export interface PracticeOptions {
  text: string;
  useAsr: boolean;
  settings?: ScoreSettings;
  /** 마이크 자동 볼륨 조절 사용 (입력이 너무 작은 기기용) */
  micAgc?: boolean;
}

const LIVE_SPM_WINDOW_MS = 15_000;

export class PracticeSession {
  readonly tokens: TokenizedScript;
  private scriptStr: string;
  private capture: MicCapture;
  private asr: Recognizer | null = null;
  private progress: ProgressSample[] = [];
  private firstVoiceMs: number | null = null;
  private state: LiveState;
  private listeners = new Set<(s: LiveState) => void>();
  private settings: ScoreSettings;

  constructor(private opt: PracticeOptions) {
    this.tokens = tokenizeScript(opt.text);
    this.scriptStr = this.tokens.syllables.join('');
    this.settings = opt.settings ?? DEFAULT_SCORE_SETTINGS;
    this.state = { phase: 'idle', elapsedMs: 0, db: -100, level: 0, pos: 0, liveSpm: null, asr: 'off', transcript: '' };
    this.capture = new MicCapture({ onFrame: (f, floor) => this.onFrame(f.t, f.db, floor) }, { autoGainControl: opt.micAgc ?? false });
  }

  get phase(): LiveState['phase'] {
    return this.state.phase;
  }

  subscribe(fn: (s: LiveState) => void): () => void {
    this.listeners.add(fn);
    fn(this.state);
    return () => this.listeners.delete(fn);
  }

  private set(patch: Partial<LiveState>): void {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((fn) => fn(this.state));
  }

  async start(): Promise<void> {
    this.set({ phase: 'starting' });
    try {
      await this.capture.start();
    } catch (err) {
      const name = (err as DOMException)?.name;
      this.set({
        phase: 'error',
        error: name === 'NotAllowedError' ? '마이크 권한이 거부되었습니다. 브라우저 설정에서 마이크를 허용해 주세요.'
          : name === 'NotFoundError' ? '마이크를 찾을 수 없습니다.'
          : `마이크를 시작할 수 없습니다 (${name ?? err}).`,
      });
      return;
    }
    if (this.opt.useAsr) {
      if (!isWebSpeechSupported()) {
        this.set({ asr: 'unsupported' });
      } else if (!navigator.onLine) {
        this.set({ asr: 'offline' });
      } else {
        const r = new WebSpeechRecognizer();
        r.onUpdate = (u) => this.onTranscript(u.finalText, u.interimText);
        r.onError = (e) => this.onAsrError(e);
        this.asr = r;
        r.start();
        this.set({ asr: 'listening' });
      }
    }
    this.set({ phase: 'recording' });
  }

  private onFrame(t: number, db: number, floor: number): void {
    const patch: Partial<LiveState> = { elapsedMs: t, db, level: meterLevel(db, floor) };
    // 처음 0.5초는 배경 소음을 익히는 시간
    if (this.firstVoiceMs === null && t > 500 && db > floor + VOICE_ABOVE_FLOOR_DB) this.firstVoiceMs = t;
    if (this.state.asr !== 'listening' && this.firstVoiceMs !== null) {
      // 음성 인식이 없으면 권장 속도 중간값으로 진행 위치를 안내한다
      const target = (this.settings.spmMin + this.settings.spmMax) / 2;
      const paced = Math.floor(((t - this.firstVoiceMs) / 60_000) * target);
      patch.pos = Math.min(this.tokens.syllables.length, Math.max(this.state.pos, paced));
    }
    if (this.state.asr === 'listening') patch.liveSpm = this.liveSpm(t);
    this.set(patch);
  }

  private onTranscript(finalText: string, interimText: string): void {
    const heard = normalize(`${finalText} ${interimText}`).join('');
    const pos = trackPosition(this.scriptStr, heard, this.state.pos);
    if (pos !== this.state.pos) this.progress.push({ t: Math.round(this.capture.now()), pos });
    this.set({ pos, transcript: `${finalText} ${interimText}`.trim() });
  }

  private onAsrError(e: RecognizerError): void {
    const map: Record<RecognizerError, AsrStatus> = {
      unsupported: 'unsupported', 'not-allowed': 'denied', network: 'offline', other: 'error',
    };
    // 'other'는 일시적인 오류일 수 있어 인식을 계속한다
    if (e !== 'other') this.set({ asr: map[e] });
  }

  private liveSpm(now: number): number | null {
    if (this.firstVoiceMs === null) return null;
    const from = Math.max(this.firstVoiceMs, now - LIVE_SPM_WINDOW_MS);
    const span = now - from;
    if (span < 5_000) return null;
    let posFrom = 0;
    for (const s of this.progress) {
      if (s.t <= from) posFrom = s.pos;
      else break;
    }
    return ((this.state.pos - posFrom) / span) * 60_000;
  }

  async finish(): Promise<PracticeResult> {
    this.set({ phase: 'analyzing' });
    const asrOk = this.asr !== null && this.state.asr === 'listening';
    const [capture, transcript] = await Promise.all([
      this.capture.stop(),
      this.asr ? this.asr.stop().then((u) => u.finalText) : Promise.resolve(''),
    ]);

    const alignment = asrOk && normalize(transcript).length > 0 ? alignScript(this.opt.text, transcript) : null;
    const metrics = computeMetrics({
      frames: capture.frames,
      // 음성 인식이 없으면 연습 범위를 모두 읽었다고 본다
      readSyllables: alignment ? alignment.readEnd : this.tokens.syllables.length,
      accuracy: alignment ? alignment.accuracy : null,
      progress: alignment ? this.progress : [],
    });
    const result = score(metrics, this.settings);
    const feedback = buildFeedback({ metrics, result, problemWords: alignment?.problemWords ?? [], settings: this.settings });
    this.set({ phase: 'done' });
    return {
      metrics, result, feedback, alignment, capture, transcript,
      agcStillOn: capture.settings.autoGainControl === true,
    };
  }

  /** 결과 없이 중단 */
  async cancel(): Promise<void> {
    await Promise.all([this.capture.stop(), this.asr?.stop()]);
    this.set({ phase: 'idle' });
  }
}
