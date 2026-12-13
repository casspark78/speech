import { describe, expect, it } from 'vitest';
import { normalize, tokenizeScript } from '../src/text/normalize';

describe('normalize', () => {
  it('한글·숫자·영문만 남기고 음절 배열로 만든다', () => {
    expect(normalize('안녕하세요, 여러분! (2026)')).toEqual([...'안녕하세요여러분2026']);
  });
  it("'%'를 '퍼센트'로 바꾼다", () => {
    expect(normalize('50%').join('')).toBe('50퍼센트');
  });
  it('영문은 소문자로 맞춘다', () => {
    expect(normalize('AI 시대').join('')).toBe('ai시대');
  });
  it('분해된 자모(NFD)를 합친다', () => {
    expect(normalize('한글'.normalize('NFD')).join('')).toBe('한글');
  });
});

describe('tokenizeScript', () => {
  it('음절마다 어절 번호를 매긴다', () => {
    const t = tokenizeScript('간장 공장, 공장장은');
    expect(t.words).toEqual(['간장', '공장,', '공장장은']);
    expect(t.syllables.join('')).toBe('간장공장공장장은');
    expect(t.wordOf).toEqual([0, 0, 1, 1, 2, 2, 2, 2]);
    expect(t.wordStart).toEqual([0, 2, 4]);
  });
  it('문장부호만 있는 어절도 처리한다', () => {
    const t = tokenizeScript('네 — 맞습니다');
    expect(t.words).toEqual(['네', '—', '맞습니다']);
    expect(t.wordStart).toEqual([0, 1, 1]);
  });
});
