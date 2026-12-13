import { describe, expect, it } from 'vitest';
import { gradeOf, score } from '../src/analysis/score';
import type { Metrics } from '../src/types';

export const perfect: Metrics = {
  spm: 310, articulationRate: 380, cv: 0.08, accuracy: 0.98, snr: 35, dbStd: 2,
  endDropRate: 0.05, pitchStSd: 4, pauseRatio: 0.2, longPauses: 0,
};

const item = (r: ReturnType<typeof score>, key: string) => r.items.find((i) => i.key === key)!.got;

describe('score', () => {
  it('모든 지표가 좋으면 100점, S등급', () => {
    const r = score(perfect);
    expect(r.scores).toEqual({ diction: 35, speed: 25, voice: 25, expression: 15, total: 100 });
    expect(r.grade).toBe('S');
  });

  it('딕션: 97% 이상 만점, 80% 이하 0점, 사이는 선형', () => {
    expect(item(score({ ...perfect, accuracy: 0.8 }), 'diction')).toBe(0);
    expect(item(score({ ...perfect, accuracy: 0.885 }), 'diction')).toBeCloseTo(17.5);
  });

  it('속도: 범위를 벗어나면 90SPM까지 선형 감점', () => {
    expect(item(score({ ...perfect, spm: 385 }), 'speedRange')).toBeCloseTo(9);
    expect(item(score({ ...perfect, spm: 235 }), 'speedRange')).toBeCloseTo(9);
    expect(item(score({ ...perfect, spm: 500 }), 'speedRange')).toBe(0);
    expect(item(score({ ...perfect, spm: 385 }, { spmMin: 300, spmMax: 400 }), 'speedRange')).toBe(18);
  });

  it('일관성: CV 0.12 이하 만점, 0.4 이상 0점, null이면 만점', () => {
    expect(item(score({ ...perfect, cv: 0.26 }), 'consistency')).toBeCloseTo(3.5);
    expect(item(score({ ...perfect, cv: 0.5 }), 'consistency')).toBe(0);
    expect(item(score({ ...perfect, cv: null }), 'consistency')).toBe(7);
  });

  it('발성 세부 점수', () => {
    expect(item(score({ ...perfect, snr: 20 }), 'snr')).toBeCloseTo(5);
    expect(item(score({ ...perfect, dbStd: 6 }), 'stability')).toBeCloseTo(3.5);
    expect(item(score({ ...perfect, endDropRate: 0.35 }), 'endDrop')).toBeCloseTo(4);
  });

  it('억양·쉼 세부 점수', () => {
    expect(item(score({ ...perfect, pitchStSd: 1 }), 'pitch')).toBe(0);
    expect(item(score({ ...perfect, pitchStSd: 7 }), 'pitch')).toBeCloseTo(6);
    expect(item(score({ ...perfect, pauseRatio: 0.05 }), 'pause')).toBeCloseTo(4 * (1 - 0.07 / 0.15));
    expect(item(score({ ...perfect, longPauses: 2 }), 'longPause')).toBe(1);
    expect(item(score({ ...perfect, longPauses: 5 }), 'longPause')).toBe(0);
  });

  it('음성 인식이 없으면 딕션을 빼고 65점 만점을 100점으로 환산', () => {
    const r = score({ ...perfect, accuracy: null, snr: 20 }); // 발성 5점 감점 → 60/65
    expect(r.dictionExcluded).toBe(true);
    expect(r.scores.diction).toBeNull();
    expect(r.scores.total).toBe(Math.round((60 / 65) * 100));
  });
});

describe('gradeOf', () => {
  it('등급 경계', () => {
    expect([90, 89, 80, 70, 60, 59].map(gradeOf)).toEqual(['S', 'A', 'A', 'B', 'C', 'D']);
  });
});
