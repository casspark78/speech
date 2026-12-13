import { describe, expect, it } from 'vitest';
import { cleanArticle } from '../src/text/article';
import { normalize } from '../src/text/normalize';

const SAMPLE = `(서울=연합뉴스) 홍길동 기자 = 올해 겨울은 평년보다 따뜻할 것으로 보인다고 기상청이 밝혔습니다.
기상청은 이번 겨울 기온이 대체로 평년과 비슷하거나 높겠다고 예보했습니다.
[사진 제공=기상청]
눈이 내린 서울 도심 풍경 /연합뉴스
다만 일시적으로 강한 한파가 찾아올 수 있어 건강관리에 유의해야 한다고 덧붙였습니다.
관련 기사
홍길동 기자 hong@example.com
<저작권자(c) 연합뉴스, 무단 전재-재배포 금지>
https://example.com/news/1`;

describe('cleanArticle', () => {
  it('머리말·사진 설명·기자·저작권 문구·링크를 지운다', () => {
    const r = cleanArticle(SAMPLE);
    expect(r.paragraphs).toEqual([
      '올해 겨울은 평년보다 따뜻할 것으로 보인다고 기상청이 밝혔습니다.',
      '기상청은 이번 겨울 기온이 대체로 평년과 비슷하거나 높겠다고 예보했습니다.',
      '다만 일시적으로 강한 한파가 찾아올 수 있어 건강관리에 유의해야 한다고 덧붙였습니다.',
    ]);
    expect(r.removed).toHaveLength(6);
    expect(r.truncated).toBe(false);
  });

  it('(사진=…) 같은 괄호 설명은 문장 안에서만 지운다', () => {
    const r = cleanArticle('시민들이 공원을 걷고 있습니다(사진=홍길동). 날씨가 좋습니다.');
    expect(r.paragraphs[0]).toBe('시민들이 공원을 걷고 있습니다. 날씨가 좋습니다.');
  });

  it('소제목처럼 짧고 문장으로 끝나지 않는 줄은 지운다', () => {
    const r = cleanArticle('겨울철 건강관리 요령\n실내 습도를 알맞게 유지하는 것이 좋습니다.');
    expect(r.paragraphs).toEqual(['실내 습도를 알맞게 유지하는 것이 좋습니다.']);
  });

  it('목표 음절 수 근처에서 문단 단위로 자른다', () => {
    const para = '가나다라마바사아자차카타파하 '.repeat(10).trim() + '다.'; // 141음절
    const raw = Array.from({ length: 20 }, () => para).join('\n');
    const r = cleanArticle(raw, 500);
    expect(r.truncated).toBe(true);
    expect(r.paragraphs).toHaveLength(3);
    expect(r.syllables).toBeLessThanOrEqual(550);
  });

  it('첫 문단이 너무 길면 문장 단위로 자른다', () => {
    const s = '오늘은 발표 연습을 하는 날입니다. ';
    const r = cleanArticle(s.repeat(200), 100);
    expect(r.truncated).toBe(true);
    expect(normalize(r.paragraphs[0]).length).toBeLessThanOrEqual(100);
    expect(r.paragraphs[0].endsWith('니다.')).toBe(true);
  });
});
