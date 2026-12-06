import type { ProblemWord } from '../types';
import { normalize, tokenizeScript, type TokenizedScript } from './normalize';

export type SyllableOp = 'match' | 'sub' | 'del';

export interface AlignResult {
  /** 스크립트 음절 중 실제로 읽은 지점(이 인덱스 앞까지 읽음) */
  readEnd: number;
  /** 편집거리 (치환 + 누락 + 삽입) */
  distance: number;
  /** 1 − distance / readEnd, 0~1 */
  accuracy: number;
  /** 스크립트 음절별 결과 (readEnd 이후는 'unread') */
  ops: (SyllableOp | 'unread')[];
  /** 스크립트 음절별로 들린 음절 ('' = 누락). 삽입된 음절은 앞 음절 뒤에 붙인다. */
  heardAt: string[];
  /** 스크립트 첫 음절 앞에 삽입된 음절 */
  leadingInsert: string;
  /** inserts[i]: 스크립트 음절 i 앞에 삽입된 음절 (길이 n + 1) */
  inserts: string[];
}

const OP_MATCH = 0;
const OP_SUB = 1;
const OP_DEL = 2; // 스크립트 음절을 건너뜀 (누락)
const OP_INS = 3; // 스크립트에 없는 음절이 들림 (삽입)

/**
 * 음절 단위 semi-global 정렬.
 * 스크립트 쪽은 시작점 고정·끝점 자유, 인식 결과는 처음부터 끝까지 모두 사용한다.
 * → 사용자가 스크립트 끝까지 읽지 않아도 실제로 읽은 지점(readEnd)을 찾는다.
 */
export function alignSyllables(script: string[], heard: string[]): AlignResult {
  const n = script.length;
  const m = heard.length;
  const W = m + 1;
  const cost = new Uint32Array((n + 1) * W);
  const back = new Uint8Array((n + 1) * W);

  for (let j = 1; j <= m; j++) {
    cost[j] = j;
    back[j] = OP_INS;
  }
  for (let i = 1; i <= n; i++) {
    const row = i * W;
    const prev = (i - 1) * W;
    cost[row] = i;
    back[row] = OP_DEL;
    const s = script[i - 1];
    for (let j = 1; j <= m; j++) {
      const same = s === heard[j - 1];
      // 동점이면 일치/치환 > 누락 > 삽입 순으로 고른다.
      let best = cost[prev + j - 1] + (same ? 0 : 1);
      let op = same ? OP_MATCH : OP_SUB;
      const del = cost[prev + j] + 1;
      if (del < best) {
        best = del;
        op = OP_DEL;
      }
      const ins = cost[row + j - 1] + 1;
      if (ins < best) {
        best = ins;
        op = OP_INS;
      }
      cost[row + j] = best;
      back[row + j] = op;
    }
  }

  // 끝점 자유: 마지막 열에서 최소 비용 행. 동점이면 앞쪽(덜 읽은 것으로) 선택.
  let readEnd = 0;
  let distance = cost[m];
  for (let i = 1; i <= n; i++) {
    const c = cost[i * W + m];
    if (c < distance) {
      distance = c;
      readEnd = i;
    }
  }
  if (m === 0) {
    readEnd = 0;
    distance = 0;
  }

  const ops: (SyllableOp | 'unread')[] = new Array(n).fill('unread');
  const heardAt: string[] = new Array(n).fill('');
  const inserts: string[] = new Array(n + 1).fill(''); // inserts[i]: 스크립트 음절 i 앞에 삽입됨
  let i = readEnd;
  let j = m;
  while (i > 0 || j > 0) {
    const op = back[i * W + j];
    if (op === OP_MATCH || op === OP_SUB) {
      ops[i - 1] = op === OP_MATCH ? 'match' : 'sub';
      heardAt[i - 1] = heard[j - 1];
      i--;
      j--;
    } else if (op === OP_DEL) {
      ops[i - 1] = 'del';
      i--;
    } else {
      inserts[i] = heard[j - 1] + inserts[i];
      j--;
    }
  }
  for (let k = 1; k <= n; k++) {
    if (inserts[k]) heardAt[k - 1] += inserts[k];
  }

  const accuracy = readEnd === 0 ? 0 : Math.max(0, 1 - distance / readEnd);
  return { readEnd, distance, accuracy, ops, heardAt, leadingInsert: inserts[0], inserts };
}

export interface WordResult {
  index: number;
  original: string;
  heard: string;
  status: 'ok' | 'error' | 'unread';
  /** 숫자·영문 어절: 딕션 채점에서 뺀다 */
  lenient: boolean;
  /** 이 어절에서 생긴 편집 수 (치환·누락·삽입) */
  errors: number;
  /** 이 어절에서 읽은 음절 수 */
  readSyllables: number;
}

export interface ScriptAlignment extends AlignResult {
  /**
   * 딕션 정확도: 숫자·영문 어절을 뺀 나머지에서 1 − 편집 수 / 읽은 음절 수.
   * (숫자·영문 어절이 없으면 1 − distance / readEnd와 같다)
   */
  accuracy: number;
  /** 숫자·영문이 섞여 채점에서 뺀 어절 수 (읽은 범위 안) */
  lenientWords: number;
  tokens: TokenizedScript;
  words: WordResult[];
  problemWords: ProblemWord[];
}

/** 스크립트 원문과 인식 텍스트를 정렬하고 어절별 결과와 "원문 → 들린 말" 목록을 만든다. */
export function alignScript(scriptText: string, recognizedText: string): ScriptAlignment {
  const tokens = tokenizeScript(scriptText);
  const heard = normalize(recognizedText);
  const res = alignSyllables(tokens.syllables, heard);

  // 삽입된 음절을 어절에 배정한다. 어절 경계의 삽입은 앞 어절에 붙이되,
  // 뒤 어절만 숫자·영문 어절이면 뒤 어절에 붙인다('2.5%' → '이점오 퍼센트').
  const n = tokens.syllables.length;
  const insertOwner = (k: number): number => {
    if (k === 0) return tokens.wordOf[0] ?? 0;
    const prev = tokens.wordOf[k - 1];
    const next = k < n ? tokens.wordOf[k] : -1;
    if (next >= 0 && next !== prev && tokens.lenient[next] && !tokens.lenient[prev]) return next;
    return prev;
  };
  const wordInserts: string[] = new Array(tokens.words.length).fill('');
  const before: string[] = new Array(tokens.words.length).fill(''); // 어절 앞에 붙는 삽입
  for (let k = 0; k <= Math.min(res.readEnd, n); k++) {
    const ins = res.inserts[k];
    if (!ins) continue;
    // 어절 안쪽 삽입은 아래에서 어절별로 처리한다
    if (k > 0 && k < n && tokens.wordOf[k - 1] === tokens.wordOf[k]) continue;
    const owner = insertOwner(k);
    if (k < n && owner === tokens.wordOf[k] && (k === 0 || tokens.wordOf[k - 1] !== owner)) before[owner] += ins;
    else wordInserts[owner] += ins;
  }

  const words: WordResult[] = tokens.words.map((original, w) => {
    const start = tokens.wordStart[w];
    const end = w + 1 < tokens.words.length ? tokens.wordStart[w + 1] : n;
    const lenient = tokens.lenient[w];
    const base = { index: w, original, lenient };
    if (start === end) {
      // 음절이 없는 어절(문장부호만 있음)
      const prevOk = start === 0 || start <= res.readEnd;
      return { ...base, heard: '', status: prevOk ? 'ok' : 'unread', errors: 0, readSyllables: 0 };
    }
    if (start >= res.readEnd) return { ...base, heard: '', status: 'unread', errors: 0, readSyllables: 0 };
    let heardText = before[w];
    let errors = before[w].length;
    let read = 0;
    for (let k = start; k < end; k++) {
      const op = res.ops[k];
      if (op === 'unread') continue;
      read++;
      if (op === 'match' || op === 'sub') heardText += res.heardAt[k][0];
      if (op !== 'match') errors++;
      // 어절 안쪽 삽입 (다음 음절 앞)
      if (k + 1 < end && res.inserts[k + 1]) {
        heardText += res.inserts[k + 1];
        errors += res.inserts[k + 1].length;
      }
    }
    // 어절 끝 경계에 배정된 삽입
    const endIns = wordInserts[w];
    heardText += endIns;
    errors += endIns.length;
    return { ...base, heard: heardText, status: errors === 0 ? 'ok' : 'error', errors, readSyllables: read };
  });

  let errSum = 0;
  let readSum = 0;
  let lenientWords = 0;
  for (const w of words) {
    if (w.status === 'unread') continue;
    if (w.lenient) {
      lenientWords++;
      continue;
    }
    errSum += w.errors;
    readSum += w.readSyllables;
  }
  const accuracy = readSum === 0 ? 0 : Math.max(0, 1 - errSum / readSum);

  const problemWords = words
    .filter((w) => w.status === 'error' && !w.lenient)
    .map((w) => ({ original: w.original, heard: w.heard }));

  return { ...res, accuracy, lenientWords, tokens, words, problemWords };
}
