/**
 * 배경 소음 수준 추적기.
 * 자동 볼륨 조절을 끈 마이크는 기기마다 입력 크기가 크게 달라서(휴대폰은 −50dBFS 안팎도 흔함)
 * 고정 dB 기준 대신 "배경 소음 대비"로 판정한다.
 * - 더 조용한 프레임이 오면 바로 내려가고, 시끄러우면 천천히(초당 약 1dB) 올라간다.
 */
export class NoiseFloorTracker {
  private floor: number | null = null;

  constructor(private risePerFrameDb = 0.05) {}

  update(db: number): number {
    if (this.floor === null || db < this.floor) this.floor = db;
    else this.floor += this.risePerFrameDb;
    return this.floor;
  }

  get value(): number {
    return this.floor ?? -100;
  }
}

/** 배경 소음보다 이만큼 크면 말소리로 본다 (실시간 판정용) */
export const VOICE_ABOVE_FLOOR_DB = 12;

/** 볼륨 미터: 배경 소음 대비 0~45dB를 0~1로 */
export function meterLevel(db: number, floor: number, spanDb = 45): number {
  return Math.max(0, Math.min(1, (db - floor) / spanDb));
}

/**
 * 재생용 보정 이득(dB).
 * 클릭 잡음 한두 개에 끌려가지 않게 절댓값의 99.9 백분위를 최댓값으로 보고 −1dBFS에 맞춘다.
 * 소리가 거의 없으면 키우지 않고, 배경 소음이 지나치게 커지지 않도록 최대 +40dB까지만 키운다.
 */
export function playbackGainDb(samples: Float32Array, targetDb = -1, maxGainDb = 40): number {
  if (samples.length === 0) return 0;
  // dB 단위 히스토그램(−100~0dB, 0.1dB 간격)으로 99.9 백분위 근사 (정렬 없이 O(n))
  const BINS = 1000;
  const hist = new Uint32Array(BINS);
  for (let i = 0; i < samples.length; i++) {
    const a = Math.abs(samples[i]);
    const db = a > 0 ? 20 * Math.log10(Math.min(1, a)) : -100;
    hist[Math.max(0, Math.min(BINS - 1, Math.floor((db + 100) * 10)))]++;
  }
  const want = samples.length * 0.999;
  let acc = 0;
  let bin = 0;
  for (; bin < BINS; bin++) {
    acc += hist[bin];
    if (acc >= want) break;
  }
  const peakDb = (bin + 1) / 10 - 100;
  if (peakDb < -80) return 0;
  return Math.max(0, Math.min(maxGainDb, targetDb - peakDb));
}

/** 모노 16비트 WAV 인코딩 */
export function encodeWav(samples: Float32Array, sampleRate: number): ArrayBuffer {
  const buf = new ArrayBuffer(44 + samples.length * 2);
  const v = new DataView(buf);
  const str = (o: number, s: string) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  str(0, 'RIFF');
  v.setUint32(4, 36 + samples.length * 2, true);
  str(8, 'WAVE');
  str(12, 'fmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); // PCM
  v.setUint16(22, 1, true); // mono
  v.setUint32(24, sampleRate, true);
  v.setUint32(28, sampleRate * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  str(36, 'data');
  v.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    v.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  return buf;
}
