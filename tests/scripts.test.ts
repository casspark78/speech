import { describe, expect, it } from 'vitest';
import { DEFAULT_SCRIPTS } from '../src/data/scripts';
import { normalize, tokenizeScript } from '../src/text/normalize';

describe('기본 스크립트', () => {
  it.each(DEFAULT_SCRIPTS.map((s) => [s.title, s] as const))('%s: 출처·라이선스, 숫자·영문 없음, 3~6분 분량', (_t, s) => {
    expect(s.source?.license).toContain('제1유형');
    expect(s.source?.url).toMatch(/^https:\/\/www\.korea\.kr\//);
    const text = s.paragraphs.join(' ');
    expect(tokenizeScript(text).lenient.some(Boolean)).toBe(false);
    const n = normalize(text).length;
    // 분당 310음절 기준 약 3~6분
    expect(n).toBeGreaterThan(900);
    expect(n).toBeLessThan(1800);
  });
});
