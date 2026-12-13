import { describe, expect, it } from 'vitest';
import { viewFromAttempt } from '../src/session/result';
import type { Attempt } from '../src/types';

describe('viewFromAttempt', () => {
  it('저장된 지표로 같은 점수와 피드백을 다시 만든다', () => {
    const a: Attempt = {
      id: 'x', date: '2026-01-01T00:00:00Z', scriptId: 's', title: 't', range: 'all', durationMs: 60_000,
      metrics: { spm: 400, articulationRate: 450, cv: 0.1, accuracy: 0.98, snr: 35, dbStd: 2, endDropRate: 0.05, pitchStSd: 4, pauseRatio: 0.2, longPauses: 0 },
      scores: { diction: 35, speed: 13, voice: 25, expression: 15, total: 88 }, grade: 'A',
      problemWords: [], spmMin: 280, spmMax: 340,
    };
    const v = viewFromAttempt(a, null);
    expect(v.result.scores.total).toBe(88);
    expect(v.feedback.cards[0].title).toContain('빠릅니다');
    // 사용자가 기준을 바꿨어도 기록 당시 기준으로 다시 계산한다
    expect(viewFromAttempt({ ...a, spmMin: 350, spmMax: 450 }, null).result.scores.speed).toBe(25);
  });
});
