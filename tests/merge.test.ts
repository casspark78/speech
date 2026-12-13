import { describe, expect, it } from 'vitest';
import { FinalAccumulator } from '../src/asr/merge';

describe('FinalAccumulator', () => {
  it('보통은 이어 붙인다', () => {
    const a = new FinalAccumulator();
    a.add('안녕하세요');
    a.add('오늘 발표를 시작하겠습니다');
    expect(a.text).toBe('안녕하세요 오늘 발표를 시작하겠습니다');
  });

  it('Android 중복: 새 결과가 직전 결과로 시작하면 차이만 반영한다', () => {
    const a = new FinalAccumulator();
    a.add('안녕하세요');
    a.add('안녕하세요 오늘 발표를');
    a.add('안녕하세요 오늘 발표를 시작하겠습니다');
    expect(a.text).toBe('안녕하세요 오늘 발표를 시작하겠습니다');
  });

  it('띄어쓰기·문장부호만 다른 중복도 걸러 낸다', () => {
    const a = new FinalAccumulator();
    a.add('간장 공장');
    a.add('간장공장.');
    a.add('간장 공장 공장장은');
    expect(a.text).toBe('간장 공장 공장장은');
  });

  it('빈 결과는 무시한다', () => {
    const a = new FinalAccumulator();
    a.add('  ');
    expect(a.text).toBe('');
  });
});
