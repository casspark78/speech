import { describe, expect, it } from 'vitest';
import { computeMetrics, segmentVoice, speedCv } from '../src/analysis/metrics';
import { silence, speech, synthFrames } from './helpers';

describe('segmentVoice', () => {
  it('300ms 미만 공백은 합치고, 그 이상은 쉼으로 센다', () => {
    const frames = synthFrames([
      silence(1000), speech(2000), silence(200), speech(1000), silence(500), speech(1000), silence(1000),
    ]);
    const seg = segmentVoice(frames);
    expect(seg.chunks).toHaveLength(2);
    expect(seg.pausesMs).toEqual([500]);
  });
});

describe('computeMetrics', () => {
  it('속도·쉼 비율·긴 멈춤을 계산한다', () => {
    // 말하는 시간: 20s + 3s 멈춤 + 20s + 1s 쉼 + 16s = 60s, 쉼 4s
    const frames = synthFrames([
      silence(2000), speech(20_000), silence(3000), speech(20_000), silence(1000), speech(16_000), silence(2000),
    ]);
    const m = computeMetrics({ frames, readSyllables: 300, accuracy: 0.95 });
    expect(m.spm).toBeCloseTo(300, 0);
    expect(m.articulationRate).toBeCloseTo(300 / (56 / 60), 0);
    expect(m.pauseRatio).toBeCloseTo(4 / 60, 2);
    expect(m.longPauses).toBe(1);
    expect(m.snr).toBeCloseTo(40, 0);
    expect(m.dbStd).toBeCloseTo(0, 5);
    expect(m.accuracy).toBe(0.95);
  });

  it('문장 끝 흐림 비율을 계산한다', () => {
    const frames = synthFrames([
      silence(1000),
      speech(2000, { fadeDb: 20 }), silence(500), // 흐려짐
      speech(2000), silence(500), // 일정
      speech(2000, { fadeDb: 20 }), silence(500), // 흐려짐
      speech(800, { fadeDb: 20 }), silence(1000), // 1.2초 미만이라 제외
    ]);
    const m = computeMetrics({ frames, readSyllables: 30, accuracy: null });
    expect(m.endDropRate).toBeCloseTo(2 / 3);
  });

  it('피치 변화를 반음 표준편차로 계산한다', () => {
    // 150Hz와 150·2^(4/12)Hz를 번갈아 → 중앙값 기준 0/4반음, 표준편차 2
    const hi = 150 * 2 ** (4 / 12);
    const frames = synthFrames([
      silence(500), speech(4000, { f0: (i) => (Math.floor(i / 10) % 2 ? hi : 150) }), silence(500),
    ]);
    const m = computeMetrics({ frames, readSyllables: 20, accuracy: null });
    expect(m.pitchStSd).not.toBeNull();
    expect(m.pitchStSd!).toBeGreaterThan(1.8);
    expect(m.pitchStSd!).toBeLessThan(2.2);
  });

  it('소리가 없으면 0과 null을 돌려준다', () => {
    const frames = synthFrames([silence(3000)]);
    const m = computeMetrics({ frames, readSyllables: 0, accuracy: null });
    expect(m.spm).toBe(0);
    expect(m.pitchStSd).toBeNull();
  });
});

describe('speedCv', () => {
  it('일정한 속도면 0에 가깝다', () => {
    const progress = Array.from({ length: 121 }, (_, i) => ({ t: i * 1000, pos: i * 5 }));
    expect(speedCv(progress, 0, 120_000, 30_000)).toBeCloseTo(0, 5);
  });
  it('구간마다 속도가 다르면 커진다', () => {
    // 0~30s: 분당 200, 30~60s: 분당 400
    const progress = [
      { t: 0, pos: 0 }, { t: 30_000, pos: 100 }, { t: 60_000, pos: 300 },
    ];
    expect(speedCv(progress, 0, 60_000, 30_000)).toBeCloseTo(1 / 3, 5);
  });
  it('구간이 2개 미만이면 null', () => {
    expect(speedCv([{ t: 0, pos: 0 }, { t: 20_000, pos: 100 }], 0, 40_000, 30_000)).toBeNull();
  });
});
