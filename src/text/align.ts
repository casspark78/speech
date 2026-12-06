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
  return { readEnd, distance, accuracy, ops, heardAt, leadingInsert: inserts[0] };
}

export interface WordResult {
  index: number;
  original: string;
  heard: string;
  status: 'ok' | 'error' | 'unread';
}

export interface ScriptAlignment extends AlignResult {
  tokens: TokenizedScript;
  words: WordResult[];
  problemWords: ProblemWord[];
}

/** 스크립트 원문과 인식 텍스트를 정렬하고 어절별 결과와 "원문 → 들린 말" 목록을 만든다. */
export function alignScript(scriptText: string, recognizedText: string): ScriptAlignment {
  const tokens = tokenizeScript(scriptText);
  const heard = normalize(recognizedText);
  const res = alignSyllables(tokens.syllables, heard);

  const words: WordResult[] = tokens.words.map((original, w) => {
    const start = tokens.wordStart[w];
    const end = w + 1 < tokens.words.length ? tokens.wordStart[w + 1] : tokens.syllables.length;
    if (start === end) {
      // 음절이 없는 어절(문장부호만 있음)
      const prevOk = start === 0 || start <= res.readEnd;
      return { index: w, original, heard: '', status: prevOk ? 'ok' : 'unread' };
    }
    if (start >= res.readEnd) return { index: w, original, heard: '', status: 'unread' };
    let heardText = w === 0 ? res.leadingInsert : '';
    let ok = w === 0 ? res.leadingInsert === '' : true;
    for (let k = start; k < end; k++) {
      const op = res.ops[k];
      if (op === 'unread') continue;
      heardText += res.heardAt[k];
      if (op !== 'match' || res.heardAt[k].length !== 1) ok = false;
    }
    return { index: w, original, heard: heardText, status: ok ? 'ok' : 'error' };
  });

  const problemWords = words
    .filter((w) => w.status === 'error')
    .map((w) => ({ original: w.original, heard: w.heard }));

  return { ...res, tokens, words, problemWords };
}
