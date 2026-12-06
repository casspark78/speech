import { describe, expect, it } from 'vitest';
import { trackPosition } from '../src/text/track';

const script = '간장공장공장장은강공장장이고된장공장공장장은공공장장이다';

describe('trackPosition', () => {
  it('인식 텍스트 끝 8음절로 위치를 찾는다', () => {
    expect(trackPosition(script, '간장공장공장장은강공장', 0)).toBe(11);
  });

  it('8음절이 안 맞으면 5, 3음절로 다시 찾는다', () => {
    // 앞부분이 잘못 인식되어 8음절 꼬리는 없지만 3음절 꼬리는 있다
    expect(trackPosition(script, '뷁뷁뷁뷁뷁강공장', 0)).toBe(11);
  });

  it('뒤로는 움직이지 않는다', () => {
    expect(trackPosition(script, '간장공장', 20)).toBe(20);
  });

  it('반복되는 구절에서는 현재 위치 근처를 고른다', () => {
    // '공장장은'은 4~8, 18~22 두 곳에 있다
    expect(trackPosition(script, '공장장은', 10)).toBe(22);
    expect(trackPosition(script, '공장장은', 0)).toBe(8);
  });

  it('찾지 못하면 현재 위치를 유지한다', () => {
    expect(trackPosition(script, '전혀다른말', 5)).toBe(5);
  });

  it('범위(+250) 밖은 찾지 않는다', () => {
    const long = '가'.repeat(300) + '나다라마바';
    expect(trackPosition(long, '나다라마바', 0)).toBe(0);
    expect(trackPosition(long, '나다라마바', 100)).toBe(305);
  });
});
