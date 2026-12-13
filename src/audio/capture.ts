import type { Frame } from '../types';
import { detectPitch, rmsDb } from './pitch';
import { NoiseFloorTracker } from './level';

export const FRAME_MS = 50;

export interface CaptureCallbacks {
  /** floor: 지금까지 추정한 배경 소음 수준(dBFS) */
  onFrame?: (f: Frame, floor: number) => void;
}

export interface CaptureOptions {
  /**
   * 브라우저 자동 볼륨 조절. 끄면 발성 크기를 정확히 잴 수 있지만 기기에 따라 입력이 매우 작다.
   * 입력이 너무 작은 기기에서만 켠다.
   */
  autoGainControl: boolean;
}

export interface CaptureResult {
  frames: Frame[];
  blob: Blob | null;
  mimeType: string;
  durationMs: number;
  /** 브라우저가 실제로 적용한 마이크 설정 (자동 볼륨 조절이 꺼졌는지 확인용) */
  settings: MediaTrackSettings;
}

/** 브라우저가 지원하는 녹음 형식을 고른다 (iOS Safari는 mp4/aac) */
export function pickMimeType(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4;codecs=mp4a.40.2', 'audio/mp4', 'audio/ogg;codecs=opus'];
  return candidates.find((t) => MediaRecorder.isTypeSupported(t)) ?? '';
}

export class MicCapture {
  private stream: MediaStream | null = null;
  private ctx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private timer: number | null = null;
  private recorder: MediaRecorder | null = null;
  private chunks: Blob[] = [];
  private frames: Frame[] = [];
  private t0 = 0;
  private mimeType = '';

  constructor(private cb: CaptureCallbacks = {}, private opt: CaptureOptions = { autoGainControl: false }) {}

  /** 마이크 권한을 얻고 측정·녹음을 시작한다. */
  async start(): Promise<void> {
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        // 자동 볼륨 조절을 끄지 않으면 발성 크기를 정확히 측정할 수 없다.
        autoGainControl: this.opt.autoGainControl,
        noiseSuppression: false,
        echoCancellation: false,
        channelCount: 1,
      },
    });
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    this.ctx = new Ctx();
    if (this.ctx.state === 'suspended') await this.ctx.resume();
    const src = this.ctx.createMediaStreamSource(this.stream);
    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 2048;
    this.analyser.smoothingTimeConstant = 0;
    src.connect(this.analyser);

    this.mimeType = pickMimeType();
    if (typeof MediaRecorder !== 'undefined') {
      this.recorder = new MediaRecorder(this.stream, this.mimeType ? { mimeType: this.mimeType } : undefined);
      this.mimeType = this.recorder.mimeType || this.mimeType;
      this.recorder.ondataavailable = (e) => e.data.size > 0 && this.chunks.push(e.data);
      this.recorder.start(1000);
    }

    this.frames = [];
    this.t0 = performance.now();
    const buf = new Float32Array(this.analyser.fftSize);
    const sr = this.ctx.sampleRate;
    const floor = new NoiseFloorTracker();
    this.timer = window.setInterval(() => {
      if (!this.analyser) return;
      this.analyser.getFloatTimeDomainData(buf);
      const db = rmsDb(buf);
      const fl = floor.update(db);
      // 피치는 배경 소음보다 뚜렷이 큰 프레임에서만 잰다 (기기마다 입력 크기가 달라 고정 dB 기준은 쓰지 않는다)
      const f: Frame = { t: Math.round(performance.now() - this.t0), db, f0: db > fl + 6 ? detectPitch(buf, sr) : null };
      this.frames.push(f);
      this.cb.onFrame?.(f, fl);
    }, FRAME_MS);
  }

  /** 녹음 시작 후 경과 시간(ms) */
  now(): number {
    return performance.now() - this.t0;
  }

  async stop(): Promise<CaptureResult> {
    if (this.timer !== null) clearInterval(this.timer);
    this.timer = null;
    const durationMs = this.now();
    const settings = this.stream?.getAudioTracks()[0]?.getSettings() ?? {};

    let blob: Blob | null = null;
    if (this.recorder && this.recorder.state !== 'inactive') {
      const rec = this.recorder;
      await new Promise<void>((resolve) => {
        rec.onstop = () => resolve();
        rec.stop();
      });
    }
    if (this.chunks.length) blob = new Blob(this.chunks, { type: this.mimeType || 'audio/webm' });

    this.stream?.getTracks().forEach((t) => t.stop());
    await this.ctx?.close().catch(() => undefined);
    this.stream = null;
    this.ctx = null;
    this.analyser = null;
    this.recorder = null;
    this.chunks = [];
    return { frames: this.frames, blob, mimeType: this.mimeType, durationMs, settings };
  }
}
