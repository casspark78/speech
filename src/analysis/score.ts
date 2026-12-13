import type { Metrics, Scores } from '../types';
import { ramp } from './stats';

export interface ScoreSettings {
  /** 권장 속도 범위 (음절/분, 쉼 포함) */
  spmMin: number;
  spmMax: number;
}

export const DEFAULT_SCORE_SETTINGS: ScoreSettings = { spmMin: 280, spmMax: 340 };

/** 튜닝 대상 상수 (실제 음성으로 조정) */
export const SCORE_RULES = {
  diction: { max: 35, good: 0.97, bad: 0.8 },
  speedRange: { max: 18, falloffSpm: 90 },
  consistency: { max: 7, good: 0.12, bad: 0.4 },
  snr: { max: 10, good: 30, bad: 10 },
  stability: { max: 7, good: 3, bad: 9 },
  endDrop: { max: 8, good: 0.1, bad: 0.6 },
  // 2.5~6반음 만점, 1반음 이하 또는 10반음 이상 0점
  pitch: { max: 8, lowGood: 2.5, lowBad: 1, highGood: 6, highBad: 10 },
  // 12~35% 만점, 범위에서 15%p 벗어나면 0점
  pause: { max: 4, min: 0.12, maxRatio: 0.35, falloff: 0.15 },
  longPause: { max: 3, perPause: 1 },
} as const;

export type ScoreItemKey =
  | 'diction' | 'speedRange' | 'consistency'
  | 'snr' | 'stability' | 'endDrop'
  | 'pitch' | 'pause' | 'longPause';

export type Area = 'diction' | 'speed' | 'voice' | 'expression';

export interface ScoreItem {
  key: ScoreItemKey;
  area: Area;
  got: number;
  max: number;
}

export interface ScoreResult {
  scores: Scores;
  items: ScoreItem[];
  grade: Grade;
  /** 음성 인식이 없어 딕션을 빼고 환산했는지 */
  dictionExcluded: boolean;
}

export type Grade = 'S' | 'A' | 'B' | 'C' | 'D';

export function gradeOf(total: number): Grade {
  if (total >= 90) return 'S';
  if (total >= 80) return 'A';
  if (total >= 70) return 'B';
  if (total >= 60) return 'C';
  return 'D';
}

function speedRangeScore(spm: number, s: ScoreSettings): number {
  const R = SCORE_RULES.speedRange;
  if (spm >= s.spmMin && spm <= s.spmMax) return R.max;
  const d = spm < s.spmMin ? s.spmMin - spm : spm - s.spmMax;
  return R.max * Math.max(0, 1 - d / R.falloffSpm);
}

function pitchScore(sd: number | null): number {
  const P = SCORE_RULES.pitch;
  if (sd === null) return P.max; // 피치를 못 쟀으면 감점하지 않는다
  if (sd < P.lowGood) return P.max * ramp(sd, P.lowBad, P.lowGood);
  if (sd > P.highGood) return P.max * ramp(sd, P.highBad, P.highGood);
  return P.max;
}

function pauseScore(ratio: number): number {
  const P = SCORE_RULES.pause;
  if (ratio >= P.min && ratio <= P.maxRatio) return P.max;
  const d = ratio < P.min ? P.min - ratio : ratio - P.maxRatio;
  return P.max * Math.max(0, 1 - d / P.falloff);
}

const round1 = (x: number) => Math.round(x * 10) / 10;

/** 5절 채점표에 따라 점수를 계산한다. */
export function score(m: Metrics, settings: ScoreSettings = DEFAULT_SCORE_SETTINGS): ScoreResult {
  const R = SCORE_RULES;
  const items: ScoreItem[] = [];
  const dictionExcluded = m.accuracy === null;
  if (!dictionExcluded) {
    items.push({
      key: 'diction', area: 'diction', max: R.diction.max,
      got: R.diction.max * ramp(m.accuracy as number, R.diction.bad, R.diction.good),
    });
  }
  items.push(
    { key: 'speedRange', area: 'speed', max: R.speedRange.max, got: speedRangeScore(m.spm, settings) },
    {
      key: 'consistency', area: 'speed', max: R.consistency.max,
      // 구간이 2개 미만(짧은 연습)이면 감점하지 않는다
      got: m.cv === null ? R.consistency.max : R.consistency.max * ramp(m.cv, R.consistency.bad, R.consistency.good),
    },
    { key: 'snr', area: 'voice', max: R.snr.max, got: R.snr.max * ramp(m.snr, R.snr.bad, R.snr.good) },
    { key: 'stability', area: 'voice', max: R.stability.max, got: R.stability.max * ramp(m.dbStd, R.stability.bad, R.stability.good) },
    {
      key: 'endDrop', area: 'voice', max: R.endDrop.max,
      got: m.endDropRate === null ? R.endDrop.max : R.endDrop.max * ramp(m.endDropRate, R.endDrop.bad, R.endDrop.good),
    },
    { key: 'pitch', area: 'expression', max: R.pitch.max, got: pitchScore(m.pitchStSd) },
    { key: 'pause', area: 'expression', max: R.pause.max, got: pauseScore(m.pauseRatio) },
    { key: 'longPause', area: 'expression', max: R.longPause.max, got: Math.max(0, R.longPause.max - m.longPauses * R.longPause.perPause) },
  );

  const sum = (area: Area) => items.filter((i) => i.area === area).reduce((a, i) => a + i.got, 0);
  const speed = sum('speed');
  const voice = sum('voice');
  const expression = sum('expression');
  const diction = dictionExcluded ? null : sum('diction');
  const raw = speed + voice + expression + (diction ?? 0);
  const total = dictionExcluded ? (raw / 65) * 100 : raw;

  return {
    scores: {
      diction: diction === null ? null : round1(diction),
      speed: round1(speed),
      voice: round1(voice),
      expression: round1(expression),
      total: Math.round(total),
    },
    items,
    grade: gradeOf(Math.round(total)),
    dictionExcluded,
  };
}
