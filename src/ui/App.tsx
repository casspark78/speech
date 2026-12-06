import { useState } from 'preact/hooks';
import { UpdatePrompt } from '../pwa/UpdatePrompt';
import type { PracticeResult } from '../session/practice';
import { AlignLab } from './AlignLab';
import { Recorder } from './Recorder';
import { Setup, type StartRequest } from './Setup';
import { Summary } from './Summary';

type View =
  | { name: 'setup' }
  | { name: 'record'; req: StartRequest; key: number }
  | { name: 'summary'; req: StartRequest; result: PracticeResult }
  | { name: 'lab' };

export function App() {
  const [view, setView] = useState<View>({ name: 'setup' });
  const home = () => setView({ name: 'setup' });

  return (
    <>
      <header>
        <h1 onClick={home}>한국어 발표 코치</h1>
        {view.name === 'setup' && <button class="ghost light" onClick={() => setView({ name: 'lab' })}>정렬 실험실</button>}
        {view.name === 'lab' && <button class="ghost light" onClick={home}>닫기</button>}
      </header>
      <main>
        {view.name === 'setup' && <Setup onStart={(req) => setView({ name: 'record', req, key: Date.now() })} />}
        {view.name === 'record' && (
          <Recorder
            key={view.key}
            req={view.req}
            onDone={(result) => setView({ name: 'summary', req: view.req, result })}
            onCancel={home}
          />
        )}
        {view.name === 'summary' && (
          <Summary r={view.result} onAgain={() => setView({ name: 'record', req: view.req, key: Date.now() })} onHome={home} />
        )}
        {view.name === 'lab' && <AlignLab />}
      </main>
      <UpdatePrompt />
    </>
  );
}
