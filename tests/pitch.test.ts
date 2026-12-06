import { describe, expect, it } from 'vitest';
import { detectPitch, rmsDb } from '../src/audio/pitch';

const SR = 48_000;
const N = 2048;

function tone(partials: [number, number][], noise = 0): Float32Array {
  const b = new Float32Array(N);
  let seed = 1;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
  for (let i = 0; i < N; i++) {
    let v = 0;
    for (const [f, a] of partials) v += a * Math.sin((2 * Math.PI * f * i) / SR);
    b[i] = v + noise * rand();
  }
  return b;
}

describe('detectPitch', () => {
  it.each([80, 120, 150, 220, 300, 380])('%iHz 사인파', (f) => {
    expect(detectPitch(tone([[f, 0.5]]), SR)).toBeCloseTo(f, -0.5);
  });

  it('배음이 강해도 기본 주파수를 고른다 (옥타브 오류 방지)', () => {
    // 2배음이 기본음보다 큰 목소리 같은 신호
    const f0 = detectPitch(tone([[130, 0.3], [260, 0.6], [390, 0.3]]), SR);
    expect(f0).not.toBeNull();
    expect(Math.abs(f0! - 130)).toBeLessThan(3);
  });

  it('잡음이 섞여도 추정한다', () => {
    const f0 = detectPitch(tone([[200, 0.5]], 0.1), SR);
    expect(Math.abs(f0! - 200)).toBeLessThan(3);
  });

  it('백색잡음은 null', () => {
    expect(detectPitch(tone([], 0.5), SR)).toBeNull();
  });

  it('무음은 null', () => {
    expect(detectPitch(new Float32Array(N), SR)).toBeNull();
  });
});

describe('rmsDb', () => {
  it('진폭 1 사인파는 약 −3dBFS', () => {
    expect(rmsDb(tone([[440, 1]]))).toBeCloseTo(-3.01, 1);
  });
  it('무음은 −100dB', () => {
    expect(rmsDb(new Float32Array(N))).toBe(-100);
  });
});
