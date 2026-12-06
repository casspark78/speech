import { AlignLab } from './AlignLab';
import { UpdatePrompt } from '../pwa/UpdatePrompt';

export function App() {
  return (
    <>
      <header>
        <h1>한국어 발표 코치</h1>
      </header>
      <main>
        <AlignLab />
      </main>
      <UpdatePrompt />
    </>
  );
}
