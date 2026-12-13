import { normalize } from './normalize';

/**
 * 붙여넣은 기사 정리.
 * - 기자 이름·이메일, 통신사 머리말, 사진 설명, 저작권 문구, 관련 기사 링크, URL을 지운다.
 * - 목표 음절 수(기본 1,500음절, 약 5분) 근처에서 문단 단위로 자른다.
 */
export interface CleanResult {
  paragraphs: string[];
  /** 지운 줄 (사용자에게 보여 주고 확인받기 위함) */
  removed: string[];
  syllables: number;
  /** 목표 길이를 넘어서 뒷부분을 잘랐는지 */
  truncated: boolean;
}

const DROP_LINE: RegExp[] = [
  /[\w.+-]+@[\w-]+\.[\w.]+/, // 이메일
  /https?:\/\/|www\./i, // URL
  /무단\s*(전재|복제)|재배포\s*금지|저작권자|ⓒ|©|copyright|all rights reserved/i,
  /^\s*(관련\s*기사|관련\s*뉴스|함께\s*보면|추천\s*기사|많이\s*본|이\s*시각\s*주요|기사\s*제보|제보하기|구독하기|좋아요|▶|☞|■\s*제보)/,
  /^\s*(\[?사진\]?|<사진|\(사진|사진\s*=|사진\s*제공|▲|\[그래픽\]|그래픽\s*=|\[영상\]|\[인포그래픽\])/,
  /\/\s*(연합뉴스|뉴시스|뉴스1|news1)\s*$/i, // 사진 설명 꼬리 "…/연합뉴스"
  /^\s*[가-힣]{2,4}\s*(기자|특파원|객원기자|선임기자|논설위원)\s*$/, // 기자 이름만 있는 줄
  /^\s*(기자|글|사진|영상|편집|그래픽)\s*[:=]\s*[가-힣]{2,4}/, // "글=홍길동"
];

/** 줄 안에서 지울 부분 */
const STRIP_INLINE: RegExp[] = [
  /^\s*[\[(【][^\])】]{0,30}=[^\])】]{0,30}[\])】]\s*/, // (서울=연합뉴스) 【서울=뉴시스】
  /^\s*[가-힣]{2,4}\s*(기자|특파원)\s*=\s*/, // "홍길동 기자 = "
  /^\s*\[(앵커|기자|리포트|인터뷰)\]\s*/, // 방송 기사 표시
  /\((사진|그래픽|자료)\s*=[^)]*\)/g, // (사진=○○)
  /\s*[가-힣]{2,4}\s*(기자|특파원)\s*$/, // 끝에 붙은 기자 이름
];

const syllableCount = (s: string) => normalize(s).length;

/** 문장 끝으로 볼 수 있는지 (제목·소제목 같은 짧은 줄 거르기용) */
const looksLikeSentence = (s: string) => /[.!?。"”’)]\s*$|다\s*$/.test(s);

export function cleanArticle(raw: string, target = 1500): CleanResult {
  const removed: string[] = [];
  const kept: string[] = [];
  const lines = raw.replace(/\r\n?/g, '\n').split('\n').map((l) => l.trim()).filter(Boolean);

  for (const line of lines) {
    if (DROP_LINE.some((re) => re.test(line))) {
      removed.push(line);
      continue;
    }
    let l = line;
    for (const re of STRIP_INLINE) l = l.replace(re, '');
    l = l.trim();
    // 문장으로 끝나지 않는 짧은 줄(소제목, 메뉴, 날짜 등)은 지운다
    if (!l || (syllableCount(l) < 15 && !looksLikeSentence(l))) {
      removed.push(line);
      continue;
    }
    kept.push(l);
  }

  // 목표 길이에 맞춰 문단 단위로 자른다 (10% 넘게 초과하면 멈춤, 최소 1문단)
  const paragraphs: string[] = [];
  let total = 0;
  let truncated = false;
  for (const p of kept) {
    const n = syllableCount(p);
    if (paragraphs.length > 0 && total + n > target * 1.1) {
      truncated = true;
      break;
    }
    if (paragraphs.length === 0 && n > target * 1.1) {
      // 첫 문단이 너무 길면 문장 단위로 자른다
      const cut = cutBySentence(p, target);
      paragraphs.push(cut);
      total += syllableCount(cut);
      truncated = true;
      break;
    }
    paragraphs.push(p);
    total += n;
  }
  return { paragraphs, removed, syllables: total, truncated };
}

function cutBySentence(text: string, target: number): string {
  const sentences = text.match(/[^.!?]+[.!?]+["”’)]?\s*|[^.!?]+$/g) ?? [text];
  let out = '';
  for (const s of sentences) {
    if (out && syllableCount(out + s) > target) break;
    out += s;
  }
  return out.trim();
}
