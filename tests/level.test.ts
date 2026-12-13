import { describe, expect, it } from 'vitest';
import { NoiseFloorTracker, encodeWav, meterLevel, playbackGainDb } from '../src/audio/level';

describe('NoiseFloorTracker', () => {
  it('조용한 프레임에서는 바로 내려가고 말소리에서는 천천히 올라간다', () => {
    const t = new NoiseFloorTracker(0.05);
    t.update(-60);
    for (let i = 0; i < 20; i++) t.update(-30); // 1초 동안 말소리
    expect(t.value).toBeCloseTo(-59, 5);
    t.update(-62);
    expect(t.value).toBe(-62);
  });
});

describe('meterLevel', () => {
  it('배경 소음 대비로 0~1', () => {
    expect(meterLevel(-60, -60)).toBe(0);
    expect(meterLevel(-37.5, -60)).toBeCloseTo(0.5);
    expect(meterLevel(0, -60)).toBe(1);
  });
});

describe('playbackGainDb', () => {
  const sine = (amp: number, n = 48_000) => Float32Array.from({ length: n }, (_, i) => amp * Math.sin(i / 7));

  it('작은 녹음은 최댓값이 −1dBFS가 되도록 키운다', () => {
    // 진폭 0.01 = −40dBFS → 약 +39dB
    expect(playbackGainDb(sine(0.01))).toBeCloseTo(39, 0);
    // 진폭 0.001 = −60dBFS → +59dB가 필요하지만 최대 +40dB
    expect(playbackGainDb(sine(0.001))).toBe(40);
    // 진폭 0.1 = −20dBFS → 약 +19dB
    expect(playbackGainDb(sine(0.1))).toBeCloseTo(19, 0);
  });

  it('이미 충분히 크면 키우지 않는다', () => {
    expect(playbackGainDb(sine(0.95))).toBeLessThan(1);
  });

  it('짧은 클릭 잡음에 끌려가지 않는다', () => {
    const s = sine(0.05);
    s[100] = 1; // 0.002% 표본
    expect(playbackGainDb(s)).toBeGreaterThan(20);
  });

  it('무음은 키우지 않는다', () => {
    expect(playbackGainDb(new Float32Array(1000))).toBe(0);
  });
});

describe('encodeWav', () => {
  it('RIFF 머리와 16비트 표본을 쓴다', () => {
    const buf = encodeWav(Float32Array.from([0, 1, -1]), 24_000);
    const v = new DataView(buf);
    expect(String.fromCharCode(...new Uint8Array(buf, 0, 4))).toBe('RIFF');
    expect(v.getUint32(24, true)).toBe(24_000);
    expect(v.getInt16(46, true)).toBe(32767);
    expect(v.getInt16(48, true)).toBe(-32768);
    expect(buf.byteLength).toBe(44 + 6);
  });
});
