import type { Frame, Metrics, ProgressSample } from '../types';
import { mean, median, percentile, std } from './stats';

export const METRIC_DEFAULTS = {
  frameMs: 50,
  minVoicedGapDb: 6, // 임계값 = floor + max(6, 0.3 × (loud − floor))
  gapMergeMs: 300, // 이보다 짧은 공백은 합친다
  longPauseMs: 2500,
  endDropMinChunkMs: 1200,
  endDropDb: 6,
  cvWindowMs: 30_000,
  pitchOutlierSt: 12,
  minPitchFrames: 20,
};

export type MetricOptions = typeof METRIC_DEFAULTS;

export interface Chunk {
  start: number; // 프레임 인덱스 (포함)
  end: number; // 프레임 인덱스 (포함)
}

export interface VoiceSegmentation {
  floor: number;
  loud: number;
  threshold: number;
  voiced: boolean[];
  chunks: Chunk[]; // 300ms 미만 공백을 합친 발화 덩어리
  pausesMs: number[]; // 덩어리 사이 공백(모두 300ms 이상)
}

/** 4-2. 적응형 유성 구간·쉼 검출 */
export function segmentVoice(frames: Frame[], opt: MetricOptions = METRIC_DEFAULTS): VoiceSegmentation {
  const dbs = frames.map((f) => f.db);
  const floor = percentile(dbs, 10);
  const loud = percentile(dbs, 90);
  const threshold = floor + Math.max(opt.minVoicedGapDb, 0.3 * (loud - floor));
  const voiced = dbs.map((d) => d >= threshold);

  const raw: Chunk[] = [];
  let s = -1;
  voiced.forEach((v, i) => {
    if (v && s < 0) s = i;
    if (!v && s >= 0) {
      raw.push({ start: s, end: i - 1 });
      s = -1;
    }
  });
  if (s >= 0) raw.push({ start: s, end: voiced.length - 1 });

  const chunks: Chunk[] = [];
  const pausesMs: number[] = [];
  for (const c of raw) {
    const last = chunks[chunks.length - 1];
    if (last) {
      const gap = frames[c.start].t - frames[last.end].t - opt.frameMs;
      if (gap < opt.gapMergeMs) {
        last.end = c.end;
        continue;
      }
      pausesMs.push(gap);
    }
    chunks.push({ ...c });
  }
  return { floor, loud, threshold, voiced, chunks, pausesMs };
}

/** 30초 구간별 SPM의 변동계수. 완전한 구간이 2개 미만이면 null. */
export function speedCv(
  progress: ProgressSample[],
  speakStart: number,
  speakEnd: number,
  windowMs: number,
): number | null {
  if (progress.length < 2) return null;
  const posAt = (t: number): number => {
    // t 이전 마지막 표본의 위치 (계단 함수)
    let p = 0;
    for (const s of progress) {
      if (s.t <= t) p = s.pos;
      else break;
    }
    return p;
  };
  const spms: number[] = [];
  for (let t = speakStart; t + windowMs <= speakEnd; t += windowMs) {
    spms.push((posAt(t + windowMs) - posAt(t)) / (windowMs / 60_000));
  }
  if (spms.length < 2) return null;
  const m = mean(spms);
  return m > 0 ? std(spms) / m : null;
}

export interface MetricInput {
  frames: Frame[];
  /** 읽은 음절 수 (음성 인식이 없으면 연습 범위 전체 음절 수) */
  readSyllables: number;
  /** 정렬 정확도, 음성 인식이 없으면 null */
  accuracy: number | null;
  /** 실시간 추적 표본 (속도 일관성 계산용) */
  progress?: ProgressSample[];
}

/** 녹음이 끝난 뒤 프레임 전체로 지표를 계산한다. */
export function computeMetrics(input: MetricInput, opt: MetricOptions = METRIC_DEFAULTS): Metrics {
  const { frames, readSyllables, accuracy } = input;
  const seg = segmentVoice(frames, opt);
  const { chunks, pausesMs, floor, voiced } = seg;

  if (chunks.length === 0) {
    return {
      spm: 0, articulationRate: 0, cv: null, accuracy, snr: 0, dbStd: 0,
      endDropRate: null, pitchStSd: null, pauseRatio: 0, longPauses: 0,
    };
  }

  const speakStart = frames[chunks[0].start].t;
  const speakEnd = frames[chunks[chunks.length - 1].end].t + opt.frameMs;
  const speakTime = speakEnd - speakStart;
  const pauseTotal = pausesMs.reduce((a, b) => a + b, 0);
  const minutes = speakTime / 60_000;
  const spm = minutes > 0 ? readSyllables / minutes : 0;
  const artMinutes = (speakTime - pauseTotal) / 60_000;
  const articulationRate = artMinutes > 0 ? readSyllables / artMinutes : 0;

  // 발성
  const voicedDb = frames.filter((_, i) => voiced[i]).map((f) => f.db);
  const snr = median(voicedDb) - floor;
  const chunkMeans = chunks.map((c) => mean(voicedDbIn(frames, voiced, c.start, c.end)));
  const dbStd = std(chunkMeans);

  // 문장 끝 흐림
  let eligible = 0;
  let dropped = 0;
  for (const c of chunks) {
    const dur = frames[c.end].t - frames[c.start].t + opt.frameMs;
    if (dur < opt.endDropMinChunkMs) continue;
    const split = c.start + Math.floor((c.end - c.start + 1) * 0.7);
    const head = voicedDbIn(frames, voiced, c.start, split - 1);
    const tail = voicedDbIn(frames, voiced, split, c.end);
    if (head.length === 0 || tail.length === 0) continue;
    eligible++;
    if (mean(head) - mean(tail) > opt.endDropDb) dropped++;
  }
  const endDropRate = eligible > 0 ? dropped / eligible : null;

  // 억양
  const f0s = frames.filter((f, i) => voiced[i] && f.f0 !== null && f.f0 > 0).map((f) => f.f0 as number);
  let pitchStSd: number | null = null;
  if (f0s.length >= opt.minPitchFrames) {
    const ref = median(f0s);
    const st = f0s.map((f) => 12 * Math.log2(f / ref)).filter((x) => Math.abs(x) <= opt.pitchOutlierSt);
    if (st.length >= opt.minPitchFrames) pitchStSd = std(st);
  }

  return {
    spm,
    articulationRate,
    cv: speedCv(input.progress ?? [], speakStart, speakEnd, opt.cvWindowMs),
    accuracy,
    snr,
    dbStd,
    endDropRate,
    pitchStSd,
    pauseRatio: speakTime > 0 ? pauseTotal / speakTime : 0,
    longPauses: pausesMs.filter((p) => p >= opt.longPauseMs).length,
    levelDb: median(voicedDb),
  };
}

function voicedDbIn(frames: Frame[], voiced: boolean[], from: number, to: number): number[] {
  const out: number[] = [];
  for (let i = from; i <= to; i++) if (voiced[i]) out.push(frames[i].db);
  return out;
}
