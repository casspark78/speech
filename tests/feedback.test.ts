import { describe, expect, it } from 'vitest';
import { buildFeedback } from '../src/analysis/feedback';
import { score } from '../src/analysis/score';
import type { Metrics } from '../src/types';

const good: Metrics = {
  spm: 310, articulationRate: 380, cv: 0.08, accuracy: 0.98, snr: 35, dbStd: 2,
  endDropRate: 0.05, pitchStSd: 4, pauseRatio: 0.2, longPauses: 0,
};

const fb = (m: Metrics, problemWords = [] as { original: string; heard: string }[]) =>
  buildFeedback({ metrics: m, result: score(m), problemWords });

describe('buildFeedback', () => {
  it('모두 좋으면 개선 카드 없이 강점만', () => {
    const f = fb(good);
    expect(f.cards).toEqual([]);
    expect(f.strengths).toHaveLength(9);
  });

  it('측정하지 못한 항목은 강점에 넣지 않는다', () => {
    const f = fb({ ...good, cv: null, endDropRate: null, pitchStSd: null });
    expect(f.strengths.map((x) => x.key)).not.toContain('consistency');
    expect(f.strengths.map((x) => x.key)).not.toContain('endDrop');
    expect(f.strengths.map((x) => x.key)).not.toContain('pitch');
    expect(f.strengths).toHaveLength(6);
  });

  it('잃은 점수가 큰 순서로 최대 4개', () => {
    const f = fb({
      ...good, accuracy: 0.85, spm: 400, snr: 15, endDropRate: 0.5, pitchStSd: 1.5, longPauses: 3,
    });
    expect(f.cards).toHaveLength(4);
    const lost = f.cards.map((c) => c.lost);
    expect([...lost].sort((a, b) => b - a)).toEqual(lost);
    expect(f.cards[0].key).toBe('diction');
  });

  it('빠름과 느림을 구분한다', () => {
    expect(fb({ ...good, spm: 420 }).cards[0].title).toContain('빠릅니다');
    expect(fb({ ...good, spm: 200 }).cards[0].title).toContain('느리거나');
  });

  it('딕션 카드에 문제 단어를 보여 준다', () => {
    const f = fb({ ...good, accuracy: 0.85 }, [{ original: '공장장은', heard: '공장잔은' }]);
    expect(f.cards[0].diagnosis).toContain("'공장장은'→'공장잔은'");
    expect(f.cards[0].drills.length).toBeGreaterThanOrEqual(2);
  });

  it('음성 인식이 없으면 환산 안내를 맨 앞에 둔다', () => {
    const f = fb({ ...good, accuracy: null });
    expect(f.notes[0]).toContain('65점');
  });
});
