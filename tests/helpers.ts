import type { Frame } from '../src/types';

export interface SynthSegment {
  ms: number;
  db: number;
  /** 덩어리 안에서 끝으로 갈수록 작아지는 정도 (dB) */
  fadeDb?: number;
  f0?: number | ((i: number) => number);
}

/** 테스트용 프레임 합성: 소리 구간과 무음 구간을 이어 붙인다 */
export function synthFrames(parts: SynthSegment[], frameMs = 50): Frame[] {
  const frames: Frame[] = [];
  let t = 0;
  for (const p of parts) {
    const n = Math.round(p.ms / frameMs);
    for (let i = 0; i < n; i++) {
      const fade = p.fadeDb ? (p.fadeDb * i) / Math.max(1, n - 1) : 0;
      const f0 = p.f0 === undefined ? null : typeof p.f0 === 'number' ? p.f0 : p.f0(frames.length);
      frames.push({ t, db: p.db - fade, f0 });
      t += frameMs;
    }
  }
  return frames;
}

export const silence = (ms: number): SynthSegment => ({ ms, db: -60 });
export const speech = (ms: number, extra: Partial<SynthSegment> = {}): SynthSegment => ({ ms, db: -20, f0: 150, ...extra });
