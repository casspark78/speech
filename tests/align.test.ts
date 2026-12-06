import { describe, expect, it } from 'vitest';
import { alignScript, alignSyllables } from '../src/text/align';

const s = (x: string) => [...x];

describe('alignSyllables', () => {
  it('완전히 일치하면 정확도 1', () => {
    const r = alignSyllables(s('간장공장'), s('간장공장'));
    expect(r).toMatchObject({ readEnd: 4, distance: 0, accuracy: 1 });
    expect(r.ops).toEqual(['match', 'match', 'match', 'match']);
  });

  it('끝까지 읽지 않으면 읽은 지점(readEnd)을 찾는다', () => {
    const r = alignSyllables(s('간장공장공장장은'), s('간장공장'));
    expect(r.readEnd).toBe(4);
    expect(r.distance).toBe(0);
    expect(r.ops.slice(4)).toEqual(['unread', 'unread', 'unread', 'unread']);
  });

  it('치환·누락·삽입을 구분한다', () => {
    // 공 → 곰 (치환), 장 누락, 끝에 '어' 삽입
    const r = alignSyllables(s('간장공장공장장'), s('간장곰장공장어'));
    // 간장곰장공장 + 장 누락 vs 어 치환: 편집거리 2
    expect(r.distance).toBe(2);
    expect(r.ops[2]).toBe('sub');
    expect(r.heardAt[2]).toBe('곰');
  });

  it('중간 누락을 표시한다', () => {
    const r = alignSyllables(s('가나다라마'), s('가나라마'));
    expect(r.readEnd).toBe(5);
    expect(r.ops).toEqual(['match', 'match', 'del', 'match', 'match']);
    expect(r.accuracy).toBeCloseTo(0.8);
  });

  it('삽입된 음절은 앞 음절 뒤에 붙인다', () => {
    const r = alignSyllables(s('가나다'), s('가나음다'));
    expect(r.distance).toBe(1);
    expect(r.heardAt).toEqual(['가', '나음', '다']);
  });

  it('인식 결과가 비어 있으면 아무것도 읽지 않은 것으로 본다', () => {
    const r = alignSyllables(s('가나다'), []);
    expect(r).toMatchObject({ readEnd: 0, distance: 0, accuracy: 0 });
  });

  it('5분 분량(1,500음절)도 빠르게 정렬한다', () => {
    const base = '우리는오늘새로운발표연습방법을알아봅니다';
    const script = s(base.repeat(75)); // 1,500음절
    const heard = [...script];
    heard[100] = '뷁';
    heard.splice(700, 1);
    const t0 = performance.now();
    const r = alignSyllables(script, heard);
    expect(performance.now() - t0).toBeLessThan(2000);
    expect(r.readEnd).toBe(1500);
    expect(r.distance).toBe(2);
  });
});

describe('alignScript', () => {
  it('어절별로 묶어 "원문 → 들린 말" 목록을 만든다', () => {
    const r = alignScript('간장 공장 공장장은 강 공장장이고', '간장 공장 공장잔은 강 공장장이고');
    expect(r.problemWords).toEqual([{ original: '공장장은', heard: '공장잔은' }]);
    expect(r.accuracy).toBeCloseTo(1 - 1 / 14);
  });

  it('누락된 어절은 들린 말이 비어 있다', () => {
    const r = alignScript('오늘 저는 발표를 합니다', '오늘 발표를 합니다');
    expect(r.problemWords).toEqual([{ original: '저는', heard: '' }]);
  });

  it('읽지 않은 뒷부분은 unread로 표시하고 문제 단어에 넣지 않는다', () => {
    const r = alignScript('첫째 문장입니다. 둘째 문장입니다.', '첫째 문장입니다');
    expect(r.words.map((w) => w.status)).toEqual(['ok', 'ok', 'unread', 'unread']);
    expect(r.problemWords).toEqual([]);
    expect(r.accuracy).toBe(1);
  });

  it('퍼센트 표기 차이를 흡수한다', () => {
    const r = alignScript('삼십 퍼센트가', '삼십%가');
    expect(r.distance).toBe(0);
  });
});

describe('숫자·영문 어절', () => {
  it('숫자 어절은 표기가 달라도 딕션 정확도에서 뺀다', () => {
    const r = alignScript('올해 성장률은 2.5% 수준입니다', '올해 성장률은 이점오 퍼센트 수준입니다');
    expect(r.accuracy).toBe(1);
    expect(r.lenientWords).toBe(1);
    expect(r.problemWords).toEqual([]);
    expect(r.words.find((w) => w.original === '2.5%')!.lenient).toBe(true);
  });

  it('숫자 어절이 있어도 다른 어절 오류는 잡는다', () => {
    const r = alignScript('AI 기술이 발전합니다', 'AI 기수리 발전합니다');
    expect(r.problemWords).toEqual([{ original: '기술이', heard: '기수리' }]);
    expect(r.accuracy).toBeCloseTo(1 - 2 / 8); // 술→수, 이→리
  });

  it('숫자·영문이 없으면 1 − 편집거리 / readEnd와 같다', () => {
    const r = alignScript('간장 공장 공장장은 강 공장장이고', '간장 공장장 공장잔은 강 공장장이고 된장');
    expect(r.accuracy).toBeCloseTo(1 - r.distance / r.readEnd);
  });
});

describe('어절별 오류 합계', () => {
  it('무작위 치환·누락·삽입에서도 어절별 오류 합 = 편집거리', () => {
    let seed = 7;
    const rand = (n: number) => (seed = (seed * 16807) % 2147483647) % n;
    const pool = [...'가나다라마바사아자차카타파하공장된간'];
    for (let trial = 0; trial < 200; trial++) {
      const words = Array.from({ length: 3 + rand(6) }, () => Array.from({ length: 1 + rand(4) }, () => pool[rand(pool.length)]).join(''));
      const script = words.join(' ');
      const heard = [...words.join('')];
      for (let e = rand(5); e > 0; e--) {
        const k = rand(heard.length + 1);
        const kind = rand(3);
        if (kind === 0 && k < heard.length) heard[k] = pool[rand(pool.length)];
        else if (kind === 1 && k < heard.length) heard.splice(k, 1);
        else heard.splice(k, 0, pool[rand(pool.length)]);
      }
      const r = alignScript(script, heard.join(''));
      const errSum = r.words.reduce((a, w) => a + w.errors, 0);
      expect(errSum).toBe(r.distance);
      if (r.readEnd > 0) expect(r.accuracy).toBeCloseTo(1 - r.distance / r.readEnd);
    }
  });

  it('숫자 어절 앞 경계 삽입은 숫자 어절에 붙는다', () => {
    const r = alignScript('올해 성장률은 2.5% 수준입니다', '올해 성장률은 이점오 퍼센트 수준입니다');
    expect(r.words[1]).toMatchObject({ original: '성장률은', status: 'ok' });
    expect(r.words[2].heard).toBe('이점오퍼센트');
  });
});
