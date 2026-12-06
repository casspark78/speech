import { useEffect, useState } from 'preact/hooks';
import { listAttempts } from '../storage/db';
import type { Attempt } from '../types';
import { TrendChart } from './TrendChart';

const fmt = (iso: string) =>
  new Date(iso).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });

const MAX_POINTS = 30;

export function History({ onOpen }: { onOpen: (a: Attempt) => void }) {
  const [attempts, setAttempts] = useState<Attempt[] | null>(null);
  const [filter, setFilter] = useState('all');

  useEffect(() => {
    listAttempts().then(setAttempts).catch(() => setAttempts([]));
  }, []);

  if (attempts === null) return <p class="muted">불러오는 중…</p>;
  if (attempts.length === 0) {
    return (
      <section>
        <h2>연습 기록</h2>
        <p class="muted">아직 기록이 없습니다. 첫 연습을 마치면 여기에서 점수 추이를 볼 수 있습니다.</p>
      </section>
    );
  }

  const scripts = [...new Map(attempts.map((a) => [a.scriptId, a.title])).entries()];
  const shown = filter === 'all' ? attempts : attempts.filter((a) => a.scriptId === filter);
  const chrono = shown.slice(0, MAX_POINTS).reverse();
  const byId = new Map(attempts.map((a) => [a.id, a]));
  const best = Math.max(...shown.map((a) => a.scores.total));

  return (
    <section>
      <h2>연습 기록</h2>
      {scripts.length > 1 && (
        <select value={filter} onChange={(e) => setFilter((e.target as HTMLSelectElement).value)} aria-label="스크립트별로 보기">
          <option value="all">전체 스크립트</option>
          {scripts.map(([id, title]) => <option value={id}>{title}</option>)}
        </select>
      )}
      <h3>
        총점 추이 <small class="muted">최근 {chrono.length}회 · 최고 {best}점</small>
      </h3>
      <TrendChart
        points={chrono.map((a) => ({ id: a.id, date: a.date, total: a.scores.total, grade: a.grade, title: a.title }))}
        onOpen={(id) => { const a = byId.get(id); if (a) onOpen(a); }}
      />
      <p class="muted small">다른 스크립트·기기·거리에서 녹음한 기록끼리는 점수를 직접 비교하기 어렵습니다.</p>

      <table class="history">
        <thead>
          <tr><th>날짜</th><th>스크립트</th><th class="num">딕션</th><th class="num">속도</th><th class="num">발성</th><th class="num">억양</th><th class="num">총점</th></tr>
        </thead>
        <tbody>
          {shown.map((a) => (
            <tr onClick={() => onOpen(a)} tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && onOpen(a)}>
              <td>{fmt(a.date)}</td>
              <td class="h-title">{a.title}{a.range === 'all' ? '' : ` · ${a.range + 1}문단`}</td>
              <td class="num">{a.scores.diction ?? '—'}</td>
              <td class="num">{a.scores.speed}</td>
              <td class="num">{a.scores.voice}</td>
              <td class="num">{a.scores.expression}</td>
              <td class="num"><b>{a.scores.total}</b> {a.grade}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
