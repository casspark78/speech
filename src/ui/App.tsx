import { useState } from 'preact/hooks';
import { UpdatePrompt } from '../pwa/UpdatePrompt';
import { attemptFromPractice, viewFromAttempt, type ResultView } from '../session/result';
import type { PracticeResult } from '../session/practice';
import { deleteAttempt, getRecording, requestPersistentStorage, saveAttempt } from '../storage/db';
import type { Attempt } from '../types';
import { AlignLab } from './AlignLab';
import { History } from './History';
import { Recorder } from './Recorder';
import { Results } from './Results';
import { Setup, type StartRequest } from './Setup';

type View =
  | { name: 'setup' }
  | { name: 'record'; req: StartRequest; key: number }
  | { name: 'result'; view: ResultView; req?: StartRequest; saveError?: string }
  | { name: 'history' }
  | { name: 'lab' };

export function App() {
  const [view, setView] = useState<View>({ name: 'setup' });
  const home = () => setView({ name: 'setup' });
  const history = () => setView({ name: 'history' });
  const recording = view.name === 'record';

  const finished = async (req: StartRequest, r: PracticeResult) => {
    const attempt = attemptFromPractice(r, {
      scriptId: req.script.id,
      title: req.title,
      range: req.range,
      spmMin: req.settings.spmMin,
      spmMax: req.settings.spmMax,
    });
    const v = viewFromAttempt(attempt, r.capture.blob);
    let saveError: string | undefined;
    try {
      await saveAttempt(attempt, r.capture.blob ? { blob: r.capture.blob, mimeType: r.capture.mimeType } : undefined);
      void requestPersistentStorage();
    } catch (err) {
      saveError = `기록을 저장하지 못했습니다 (${(err as Error)?.message ?? err}). 저장 공간이 부족한지 확인해 주세요.`;
    }
    setView({ name: 'result', view: v, req, saveError });
  };

  const openAttempt = async (a: Attempt) => {
    const rec = a.hasRecording ? await getRecording(a.id).catch(() => undefined) : undefined;
    setView({ name: 'result', view: viewFromAttempt(a, rec?.blob ?? null) });
  };

  return (
    <>
      <header>
        <h1 onClick={recording ? undefined : home}>한국어 발표 코치</h1>
        {!recording && (
          <nav>
            <button class={`ghost light ${view.name === 'setup' ? 'on' : ''}`} onClick={home}>연습</button>
            <button class={`ghost light ${view.name === 'history' ? 'on' : ''}`} onClick={history}>기록</button>
          </nav>
        )}
      </header>
      <main>
        {view.name === 'setup' && (
          <>
            <Setup onStart={(req) => setView({ name: 'record', req, key: Date.now() })} />
            <p class="center"><button class="ghost small muted" onClick={() => setView({ name: 'lab' })}>정렬 실험실</button></p>
          </>
        )}
        {view.name === 'record' && (
          <Recorder key={view.key} req={view.req} onDone={(r) => void finished(view.req, r)} onCancel={home} />
        )}
        {view.name === 'result' && (
          <>
            {view.saveError && <p class="error">{view.saveError}</p>}
            <Results
              v={view.view}
              actions={{
                onAgain: view.req ? () => setView({ name: 'record', req: view.req!, key: Date.now() }) : undefined,
                onHome: view.req ? home : history,
                onDelete: view.req
                  ? undefined
                  : async () => {
                      if (!confirm('이 기록을 지울까요?')) return;
                      await deleteAttempt(view.view.attempt.id);
                      history();
                    },
              }}
            />
          </>
        )}
        {view.name === 'history' && <History onOpen={(a) => void openAttempt(a)} />}
        {view.name === 'lab' && <AlignLab />}
      </main>
      <UpdatePrompt />
    </>
  );
}
