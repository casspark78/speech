/**
 * 자기상관 기반 F0 추정.
 * - 정규화 자기상관(NSDF 형태)을 lag 범위(70~400Hz)에서 계산한다.
 * - 옥타브 오류를 줄이기 위해 최댓값의 85% 이상인 "첫 번째" 피크를 고른다.
 * - 포물선 보간으로 lag를 소수점까지 다듬는다.
 */
export interface PitchOptions {
  minHz: number;
  maxHz: number;
  /** 최댓값 대비 이 비율 이상인 첫 피크를 고른다 */
  peakRatio: number;
  /** 이보다 주기성이 약하면 무성으로 본다 (0~1) */
  minClarity: number;
}

export const PITCH_DEFAULTS: PitchOptions = { minHz: 70, maxHz: 400, peakRatio: 0.85, minClarity: 0.5 };

export function detectPitch(buf: Float32Array, sampleRate: number, opt: PitchOptions = PITCH_DEFAULTS): number | null {
  const n = buf.length;
  const minLag = Math.max(2, Math.floor(sampleRate / opt.maxHz));
  const maxLag = Math.min(n - 2, Math.ceil(sampleRate / opt.minHz));
  if (maxLag <= minLag) return null;

  // DC 제거
  let dc = 0;
  for (let i = 0; i < n; i++) dc += buf[i];
  dc /= n;
  const x = new Float32Array(n);
  for (let i = 0; i < n; i++) x[i] = buf[i] - dc;

  // nsdf[lag] = 2·Σ x[i]x[i+lag] / Σ (x[i]² + x[i+lag]²)
  const nsdf = new Float32Array(maxLag + 2);
  for (let lag = minLag - 1; lag <= maxLag + 1; lag++) {
    let acf = 0;
    let energy = 0;
    for (let i = 0; i + lag < n; i++) {
      const a = x[i];
      const b = x[i + lag];
      acf += a * b;
      energy += a * a + b * b;
    }
    nsdf[lag] = energy > 0 ? (2 * acf) / energy : 0;
  }

  let max = 0;
  for (let lag = minLag; lag <= maxLag; lag++) if (nsdf[lag] > max) max = nsdf[lag];
  if (max < opt.minClarity) return null;

  const isPeak = (l: number) => nsdf[l] >= nsdf[l - 1] && nsdf[l] >= nsdf[l + 1];
  let lag = -1;
  for (let l = minLag; l <= maxLag; l++) {
    if (nsdf[l] >= opt.peakRatio * max && isPeak(l)) {
      lag = l;
      break;
    }
  }
  if (lag < 0) return null;

  // 포물선 보간
  const a = nsdf[lag - 1];
  const b = nsdf[lag];
  const c = nsdf[lag + 1];
  const denom = a - 2 * b + c;
  const shift = denom !== 0 ? (0.5 * (a - c)) / denom : 0;
  const f0 = sampleRate / (lag + shift);
  return f0 >= opt.minHz && f0 <= opt.maxHz ? f0 : null;
}

/** RMS → dBFS (무음은 −100dB로 자른다) */
export function rmsDb(buf: Float32Array): number {
  let s = 0;
  for (let i = 0; i < buf.length; i++) s += buf[i] * buf[i];
  const rms = Math.sqrt(s / Math.max(1, buf.length));
  return rms > 0 ? Math.max(-100, 20 * Math.log10(rms)) : -100;
}
