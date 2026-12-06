/**
 * 음성 인식 인터페이스. MVP는 Web Speech API, V2에서는 서버 STT로 바꿀 수 있게 분리한다.
 */
export interface TranscriptUpdate {
  /** 지금까지 확정된 텍스트 (중복 제거 후) */
  finalText: string;
  /** 아직 확정되지 않은 텍스트 */
  interimText: string;
}

export type RecognizerError =
  | 'unsupported' // 브라우저가 지원하지 않음
  | 'not-allowed' // 권한 거부
  | 'network' // 오프라인 등 서버 연결 실패
  | 'other';

export interface Recognizer {
  start(): void;
  /** 멈추고 마지막 확정 결과를 기다린다 */
  stop(): Promise<TranscriptUpdate>;
  onUpdate: ((u: TranscriptUpdate) => void) | null;
  onError: ((e: RecognizerError, detail?: string) => void) | null;
}
