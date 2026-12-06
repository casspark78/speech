import type { Metrics, ProblemWord } from '../types';
import type { ScoreItem, ScoreItemKey, ScoreResult, ScoreSettings } from './score';
import { DEFAULT_SCORE_SETTINGS } from './score';

export interface FeedbackCard {
  key: ScoreItemKey;
  title: string;
  /** 진단 (수치 포함) */
  diagnosis: string;
  why: string;
  drills: string[];
  lost: number;
}

export interface Strength {
  key: ScoreItemKey;
  title: string;
  detail: string;
}

export interface Feedback {
  cards: FeedbackCard[];
  strengths: Strength[];
  notes: string[];
}

export interface FeedbackInput {
  metrics: Metrics;
  result: ScoreResult;
  problemWords?: ProblemWord[];
  settings?: ScoreSettings;
}

const MAX_CARDS = 4;
/** 이 비율 이상 잃은 항목만 개선 카드로 보여 준다 */
const MIN_LOST_RATIO = 0.15;
/** 이 비율 이상 얻은 항목은 강점으로 표시한다 */
const STRENGTH_RATIO = 0.9;

const pct = (x: number) => `${Math.round(x * 100)}%`;
const n0 = (x: number) => Math.round(x).toString();
const n1 = (x: number) => (Math.round(x * 10) / 10).toString();

type Rule = (m: Metrics, s: ScoreSettings, words: ProblemWord[]) => Omit<FeedbackCard, 'key' | 'lost'>;

const RULES: Record<ScoreItemKey, Rule> = {
  diction: (m, _s, words) => {
    const list = words.slice(0, 5).map((w) => `'${w.original}'→'${w.heard || '(안 들림)'}'`).join(', ');
    return {
      title: '딕션',
      diagnosis: `인식 정확도 ${pct(m.accuracy ?? 0)}` + (list ? `. 점검할 단어: ${list}` : ''),
      why: '받침과 모음이 뭉개지면 청중이 단어를 되짚어 듣느라 내용을 놓칩니다.',
      drills: [
        '문제 단어를 천천히 과장해서 3번, 보통 속도로 3번 읽기',
        '볼펜을 가로로 물고 1분 읽은 뒤, 빼고 다시 읽기',
        '모음은 입 모양을 크게, 받침은 끝까지 소리 내기',
      ],
    };
  },
  speedRange: (m, s) =>
    m.spm > s.spmMax
      ? {
          title: '속도가 빠릅니다',
          diagnosis: `분당 ${n0(m.spm)}음절 (권장 ${s.spmMin}~${s.spmMax})`,
          why: '빠르면 청중이 핵심을 소화할 시간이 없고, 긴장한 인상을 줍니다.',
          drills: [
            '스크립트 문장 끝마다 "/" 표시하고 한 박자 쉬기',
            '핵심어 앞에서 반 박자 멈추기',
            `타이머를 켜고 1분 동안 ${s.spmMax}음절 이하로 읽기`,
          ],
        }
      : {
          title: '속도가 느리거나 끊깁니다',
          diagnosis: `분당 ${n0(m.spm)}음절 (권장 ${s.spmMin}~${s.spmMax})`,
          why: '너무 느리거나 자주 끊기면 지루하고 준비가 덜 된 인상을 줍니다.',
          drills: [
            '어절 2~4개를 의미 덩어리로 묶어 한 호흡에 읽기',
            '발표 전에 스크립트를 미리 3번 소리 내 읽기',
          ],
        },
  consistency: (m) => ({
    title: '속도 편차가 큽니다',
    diagnosis: `30초 구간별 속도 변동계수 ${n1((m.cv ?? 0) * 100)}%`,
    why: '구간마다 속도가 달라지면 청중이 리듬을 따라가기 어렵습니다.',
    drills: [
      '스크립트에 숨 쉴 지점을 미리 표시하기',
      '녹음을 다시 듣고 긴장해서 빨라지는 구간 찾기',
    ],
  }),
  snr: (m) => ({
    title: '소리가 작습니다',
    diagnosis: `배경 소음 대비 목소리 크기 ${n0(m.snr)}dB (30dB 이상 권장)`,
    why: '소리가 작으면 자신감이 없어 보이고 뒷줄까지 전달되지 않습니다.',
    drills: [
      "복식호흡: 4초 들이쉬고 8초 동안 '스—' 내쉬기 5회",
      '맨 뒷줄 청중을 바라본다고 생각하고 말하기',
    ],
  }),
  stability: (m) => ({
    title: '목소리 크기가 들쭉날쭉합니다',
    diagnosis: `발화 덩어리별 크기 표준편차 ${n1(m.dbStd)}dB (3dB 이하 권장)`,
    why: '크기가 일정하지 않으면 일부 문장이 묻히고 듣는 사람이 피곤해집니다.',
    drills: [
      '문장 첫 단어를 같은 높이·크기로 시작하기',
      "복식호흡: 4초 들이쉬고 8초 동안 '스—' 내쉬기 5회",
    ],
  }),
  endDrop: (m) => ({
    title: '문장 끝이 흐려집니다',
    diagnosis: `긴 문장 중 ${pct(m.endDropRate ?? 0)}에서 끝부분이 6dB 넘게 작아짐`,
    why: '한국어는 서술어가 문장 끝에 와서, 끝이 흐리면 결론이 들리지 않습니다.',
    drills: [
      "어미('~습니다')까지 같은 힘으로 밀어내기",
      '스크립트의 문장 마지막 단어에 밑줄 치고 읽기',
    ],
  }),
  pitch: (m) =>
    (m.pitchStSd ?? 0) < 2.5
      ? {
          title: '억양이 단조롭습니다',
          diagnosis: `음높이 변화 ${n1(m.pitchStSd ?? 0)}반음 (2.5~6반음 권장)`,
          why: '높낮이 변화가 없으면 강조점이 드러나지 않고 졸린 발표가 됩니다.',
          drills: [
            '핵심어에 동그라미 치고 한 톤 높여 천천히 말하기',
            '질문 문장은 끝을 올려 읽기',
          ],
        }
      : {
          title: '억양 변화가 지나칩니다',
          diagnosis: `음높이 변화 ${n1(m.pitchStSd ?? 0)}반음 (2.5~6반음 권장)`,
          why: '높낮이가 너무 크면 과장되거나 불안정하게 들립니다.',
          drills: ['핵심어만 한 톤 높이고 나머지는 편한 높이로 유지하기'],
        },
  pause: (m) =>
    m.pauseRatio < 0.12
      ? {
          title: '쉼이 부족합니다',
          diagnosis: `말하는 시간 중 쉼 비율 ${pct(m.pauseRatio)} (12~35% 권장)`,
          why: '쉼 없이 이어 말하면 문장 경계가 사라지고 청중이 숨 돌릴 틈이 없습니다.',
          drills: ['문장 끝마다 "/" 표시하고 한 박자 쉬기', '핵심어 앞에서 반 박자 멈추기'],
        }
      : {
          title: '쉼이 너무 많습니다',
          diagnosis: `말하는 시간 중 쉼 비율 ${pct(m.pauseRatio)} (12~35% 권장)`,
          why: '자주 멈추면 흐름이 끊기고 준비가 덜 된 인상을 줍니다.',
          drills: ['어절 2~4개를 의미 덩어리로 묶어 한 호흡에 읽기', '다음 문장을 눈으로 미리 읽어 두기'],
        },
  longPause: (m) => ({
    title: '긴 멈춤이 있습니다',
    diagnosis: `2.5초 이상 멈춘 곳 ${m.longPauses}회`,
    why: '긴 침묵은 내용을 잊은 것처럼 보여 청중의 집중이 끊깁니다.',
    drills: ['읽는 동안 다음 문장을 눈으로 미리 읽어 두기(eye-span 연습)', '막힌 구간을 따로 3번 소리 내 읽기'],
  }),
};

const STRENGTH_TITLES: Record<ScoreItemKey, (m: Metrics) => string> = {
  diction: (m) => `딕션이 또렷합니다 (정확도 ${pct(m.accuracy ?? 0)})`,
  speedRange: (m) => `속도가 적절합니다 (분당 ${n0(m.spm)}음절)`,
  consistency: () => '속도가 일정합니다',
  snr: (m) => `목소리가 충분히 큽니다 (${n0(m.snr)}dB)`,
  stability: () => '목소리 크기가 안정적입니다',
  endDrop: () => '문장 끝까지 힘 있게 말합니다',
  pitch: () => '억양에 높낮이가 살아 있습니다',
  pause: () => '쉼을 적절히 둡니다',
  longPause: () => '흐름이 끊기지 않습니다',
};

/** 규칙 기반 피드백: 잃은 점수가 큰 순서로 최대 4개 + 강점 + 주의 문구 */
export function buildFeedback(input: FeedbackInput): Feedback {
  const { metrics: m, result } = input;
  const settings = input.settings ?? DEFAULT_SCORE_SETTINGS;
  const words = input.problemWords ?? [];

  const lostOf = (i: ScoreItem) => i.max - i.got;
  const cards = result.items
    .filter((i) => lostOf(i) / i.max >= MIN_LOST_RATIO)
    .sort((a, b) => lostOf(b) - lostOf(a))
    .slice(0, MAX_CARDS)
    .map((i) => ({ key: i.key, lost: Math.round(lostOf(i) * 10) / 10, ...RULES[i.key](m, settings, words) }));

  // 측정하지 못해 감점하지 않은 항목은 강점으로 보지 않는다
  const unmeasured = new Set<ScoreItemKey>();
  if (m.cv === null) unmeasured.add('consistency');
  if (m.endDropRate === null) unmeasured.add('endDrop');
  if (m.pitchStSd === null) unmeasured.add('pitch');

  const strengths = result.items
    .filter((i) => i.got / i.max >= STRENGTH_RATIO && !unmeasured.has(i.key))
    .map((i) => ({ key: i.key, title: STRENGTH_TITLES[i.key](m), detail: `${Math.round(i.got * 10) / 10}/${i.max}점` }));

  const notes = [
    '음성 인식이 틀린 것이 꼭 발음이 틀린 것은 아닙니다. 점검 단어는 참고용으로 보세요.',
    '같은 기기, 같은 거리(약 30cm)에서 녹음한 기록끼리 비교해야 의미가 있습니다.',
  ];
  if (result.dictionExcluded) {
    notes.unshift('음성 인식을 쓸 수 없어 딕션을 빼고 65점 만점을 100점으로 환산했습니다. 속도는 연습 범위를 모두 읽었다고 보고 계산했습니다.');
  }
  return { cards, strengths, notes };
}
