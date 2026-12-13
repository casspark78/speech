import { useEffect, useState } from 'preact/hooks';
import { normalizeForPlayback } from '../audio/playback';

/** 녹음 다시 듣기: 입력이 작게 잡힌 녹음은 음량을 보정해 재생한다 (저장된 원본은 그대로) */
export function NormalizedAudio({ blob }: { blob: Blob }) {
  const [state, setState] = useState<{ url: string; gainDb: number } | null>(null);

  useEffect(() => {
    let url: string | null = null;
    let alive = true;
    void normalizeForPlayback(blob).then((n) => {
      if (!alive) return;
      url = URL.createObjectURL(n?.blob ?? blob);
      setState({ url, gainDb: n?.gainDb ?? 0 });
    });
    return () => {
      alive = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [blob]);

  if (!state) return <p class="muted small">재생 준비 중…</p>;
  return (
    <>
      <audio controls src={state.url} />
      {state.gainDb >= 1 && <p class="muted small">녹음이 작게 잡혀 재생 음량을 {Math.round(state.gainDb)}dB 키웠습니다.</p>}
    </>
  );
}
