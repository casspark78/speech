import { DEFAULT_SCORE_SETTINGS, type ScoreSettings } from '../analysis/score';

export interface AppSettings extends ScoreSettings {
  useAsr: boolean;
  /** 마이크 자동 볼륨 조절 (기본 끔: 발성 크기를 정확히 재기 위해) */
  micAgc: boolean;
}

const KEY = 'speech-coach:settings';

export const DEFAULT_SETTINGS: AppSettings = { ...DEFAULT_SCORE_SETTINGS, useAsr: true, micAgc: false };

export function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    return sanitize({ ...DEFAULT_SETTINGS, ...JSON.parse(raw) });
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(s: AppSettings): AppSettings {
  const clean = sanitize(s);
  localStorage.setItem(KEY, JSON.stringify(clean));
  return clean;
}

/** 속도 범위를 상식적인 값으로 맞춘다 (분당 100~600음절, 최소 폭 10) */
export function sanitize(s: AppSettings): AppSettings {
  const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Math.round(Number(x) || 0)));
  let spmMin = clamp(s.spmMin, 100, 590);
  let spmMax = clamp(s.spmMax, 110, 600);
  if (spmMax - spmMin < 10) spmMax = Math.min(600, spmMin + 10);
  if (spmMax - spmMin < 10) spmMin = spmMax - 10;
  return { spmMin, spmMax, useAsr: s.useAsr !== false, micAgc: s.micAgc === true };
}
