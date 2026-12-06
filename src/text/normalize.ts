/**
 * 텍스트 정규화.
 * - '%'는 '퍼센트'로 바꾼다.
 * - [가-힣0-9a-zA-Z]만 남기고, 한 글자를 한 음절로 본다.
 *   (한글 음절은 UTF-16 한 글자이므로 문자열 인덱스 = 음절 인덱스)
 * - 영문은 소문자로 맞춘다.
 */
const KEEP = /[가-힣0-9a-zA-Z]/;

function prepare(text: string): string {
  return text.normalize('NFC').replace(/%/g, '퍼센트').toLowerCase();
}

/** 텍스트를 음절 배열로 바꾼다. */
export function normalize(text: string): string[] {
  const out: string[] = [];
  for (const ch of prepare(text)) {
    if (KEEP.test(ch)) out.push(ch);
  }
  return out;
}

export interface TokenizedScript {
  /** 원문 어절(공백 기준, 문장부호 포함) */
  words: string[];
  /** 정규화된 음절 */
  syllables: string[];
  /** syllables[i]가 속한 어절 번호 */
  wordOf: number[];
  /** 어절 w의 첫 음절 인덱스 (음절이 없는 어절은 다음 어절 시작과 같다) */
  wordStart: number[];
  /**
   * 숫자·영문·'%'가 들어 있는 어절. 음성 인식이 '2026년'/'이천이십육 년'처럼
   * 표기를 바꿔 적기 때문에 딕션 채점에서 뺀다.
   */
  lenient: boolean[];
}

/** 숫자·영문·'%'가 들어 있어 음성 인식 표기가 흔들리는 어절인지 */
export function isLenientWord(word: string): boolean {
  return /[0-9a-zA-Z%０-９Ａ-Ｚａ-ｚ]/.test(word);
}

/** 스크립트를 어절과 음절로 나누고, 음절 → 어절 대응표를 만든다. */
export function tokenizeScript(text: string): TokenizedScript {
  const words = text.split(/\s+/).filter((w) => w.length > 0);
  const syllables: string[] = [];
  const wordOf: number[] = [];
  const wordStart: number[] = [];
  const lenient = words.map(isLenientWord);
  words.forEach((word, w) => {
    wordStart.push(syllables.length);
    for (const s of normalize(word)) {
      syllables.push(s);
      wordOf.push(w);
    }
  });
  return { words, syllables, wordOf, wordStart, lenient };
}
