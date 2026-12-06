export interface Script {
  id: string;
  title: string;
  paragraphs: string[];
}

/** 오디오 프레임 (50ms마다 하나). f0가 없으면 null(무성·검출 실패). */
export interface Frame {
  t: number; // ms, 녹음 시작 기준
  db: number; // dBFS
  f0: number | null; // Hz
}

/** 실시간 추적으로 얻은 (시각, 스크립트 내 읽은 음절 위치) 표본 */
export interface ProgressSample {
  t: number; // ms
  pos: number; // 읽은 음절 수
}

export interface Metrics {
  spm: number; // 음절/분, 쉼 포함
  articulationRate: number; // 음절/분, 쉼 제외
  cv: number | null; // 30초 구간 SPM의 변동계수, 구간이 2개 미만이면 null
  accuracy: number | null; // 음성 인식이 없으면 null
  snr: number; // dB
  dbStd: number; // dB
  endDropRate: number | null; // 대상 덩어리가 없으면 null
  pitchStSd: number | null; // 반음, 피치 표본이 부족하면 null
  pauseRatio: number;
  longPauses: number;
}

export interface Scores {
  diction: number | null;
  speed: number;
  voice: number;
  expression: number;
  total: number;
}

export interface ProblemWord {
  original: string;
  heard: string;
}

export interface Attempt {
  id: string;
  date: string; // ISO
  scriptId: string;
  range: 'all' | number; // 전체 또는 문단 번호
  durationMs: number;
  metrics: Metrics;
  scores: Scores;
  problemWords: ProblemWord[];
}
