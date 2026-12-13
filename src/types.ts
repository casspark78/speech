export interface ScriptSource {
  name: string; // 매체 이름
  title?: string; // 원문 제목
  url?: string;
  date?: string; // YYYY-MM-DD
  license?: string;
  note?: string; // 수정 내용 등
}

export interface Script {
  id: string;
  title: string;
  paragraphs: string[];
  source?: ScriptSource;
  /** 사용자가 붙여넣어 저장한 스크립트 */
  custom?: boolean;
  createdAt?: string;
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
  /** 말소리 구간의 입력 크기 중앙값 (dBFS). 채점에는 쓰지 않고 마이크 안내용. 예전 기록에는 없다. */
  levelDb?: number;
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
  /** 기록 당시 스크립트 제목 (스크립트를 지워도 남도록) */
  title: string;
  range: 'all' | number; // 전체 또는 문단 번호
  durationMs: number;
  metrics: Metrics;
  scores: Scores;
  grade: 'S' | 'A' | 'B' | 'C' | 'D';
  problemWords: ProblemWord[];
  /** 채점에 쓴 권장 속도 범위 (피드백을 다시 만들 때 사용) */
  spmMin: number;
  spmMax: number;
  transcript?: string;
  lenientWords?: number;
  agcStillOn?: boolean;
  hasRecording?: boolean;
}
