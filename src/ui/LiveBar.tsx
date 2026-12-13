import type { LiveState } from '../session/practice';
import type { ScoreSettings } from '../analysis/score';

const mmss = (ms: number) => {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

const ASR_LABEL: Record<LiveState['asr'], string> = {
  off: '음성 인식 꺼짐',
  listening: '음성 인식 중',
  unsupported: '음성 인식 미지원',
  denied: '음성 인식 권한 없음',
  offline: '오프라인: 딕션 제외',
  error: '음성 인식 오류',
};

/** 화면 아래 실시간 표시: 경과 시간, 볼륨 미터, 현재 속도, 정지 버튼 */
export function LiveBar({ s, settings, onStop }: { s: LiveState; settings: ScoreSettings; onStop: () => void }) {
  // 배경 소음 대비 크기 (기기마다 마이크 입력 크기가 달라 dBFS를 그대로 쓰지 않는다)
  const level = s.level * 100;
  const spm = s.liveSpm;
  const spmClass = spm === null ? '' : spm > settings.spmMax ? 'fast' : spm < settings.spmMin ? 'slow' : 'good';
  return (
    <div class="livebar">
      <div class="lb-time" aria-label="경과 시간">{mmss(s.elapsedMs)}</div>
      <div class="lb-meter" role="meter" aria-label="볼륨" aria-valuenow={Math.round(level)} aria-valuemin={0} aria-valuemax={100}>
        <div class="lb-fill" style={{ width: `${level}%` }} />
      </div>
      <div class={`lb-spm ${spmClass}`} aria-label="현재 속도">
        {spm === null ? '—' : Math.round(spm)}
        <small>음절/분</small>
      </div>
      <button class="stop" onClick={onStop} disabled={s.phase !== 'recording'} aria-label="정지">■</button>
      <div class={`lb-asr ${s.asr}`}>{ASR_LABEL[s.asr]}</div>
    </div>
  );
}
