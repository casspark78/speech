import { useEffect, useMemo, useState } from 'preact/hooks';
import { PracticeSession, type LiveState, type PracticeResult } from '../session/practice';
import { DEFAULT_SCORE_SETTINGS } from '../analysis/score';
import { ScreenWakeLock } from '../pwa/wakeLock';
import { Prompter } from './Prompter';
import { LiveBar } from './LiveBar';
import type { StartRequest } from './Setup';

export function Recorder({ req, onDone, onCancel }: {
  req: StartRequest;
  onDone: (r: PracticeResult) => void;
  onCancel: () => void;
}) {
  const session = useMemo(() => new PracticeSession({ text: req.text, useAsr: req.useAsr }), [req]);
  const [s, setS] = useState<LiveState | null>(null);

  useEffect(() => {
    const unsub = session.subscribe(setS);
    const lock = new ScreenWakeLock();
    void lock.enable();
    void session.start();
    return () => {
      unsub();
      void lock.disable();
      // 화면을 벗어나면 녹음을 멈춘다 (정상 종료·분석 중이면 그대로 둔다)
      if (session.phase === 'starting' || session.phase === 'recording') void session.cancel();
    };
  }, [session]);

  if (!s) return null;
  if (s.phase === 'error') {
    return (
      <section>
        <p class="error">{s.error}</p>
        <button onClick={onCancel}>돌아가기</button>
      </section>
    );
  }

  return (
    <section class="recorder">
      <p class="muted small">{req.title}</p>
      <Prompter text={req.text} tokens={session.tokens} pos={s.pos} />
      {s.phase === 'analyzing' && <p class="muted">분석 중…</p>}
      <LiveBar s={s} settings={DEFAULT_SCORE_SETTINGS} onStop={async () => onDone(await session.finish())} />
    </section>
  );
}
