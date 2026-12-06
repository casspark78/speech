import { useEffect, useRef, useState } from 'preact/hooks';

export interface TrendPoint {
  id: string;
  date: string; // ISO
  total: number;
  grade: string;
  title: string;
}

const M = { top: 16, right: 24, bottom: 24, left: 30 };
const H = 200;
const GRADE_LINES = [
  { y: 90, label: 'S' },
  { y: 80, label: 'A' },
  { y: 70, label: 'B' },
  { y: 60, label: 'C' },
];
const shortDate = (iso: string) => {
  const d = new Date(iso);
  return `${d.getMonth() + 1}/${d.getDate()}`;
};

/**
 * 총점 추이 (회차순, 단일 계열이라 범례 없이 제목이 계열 이름).
 * 등급 경계를 옅은 격자로, 마지막 값만 직접 표시, 마우스·터치·키보드로 회차별 툴팁.
 */
export function TrendChart({ points, onOpen }: { points: TrendPoint[]; onOpen?: (id: string) => void }) {
  const wrap = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(360);
  const [active, setActive] = useState<number | null>(null);

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.max(240, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  if (points.length === 0) return null;
  const n = points.length;
  const iw = width - M.left - M.right;
  const ih = H - M.top - M.bottom;
  const x = (i: number) => M.left + (n === 1 ? iw / 2 : (i / (n - 1)) * iw);
  // 선 그래프라 0에서 시작할 필요가 없다: 최저 점수보다 조금 아래(10점 단위, 최대 50)부터
  const lo = Math.max(0, Math.min(50, Math.floor((Math.min(...points.map((p) => p.total)) - 5) / 10) * 10));
  const y = (v: number) => M.top + (1 - (v - lo) / (100 - lo)) * ih;
  const gridLines = GRADE_LINES.filter((g) => g.y > lo);
  const path = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.total).toFixed(1)}`).join('');

  const nearest = (clientX: number) => {
    const rect = wrap.current!.getBoundingClientRect();
    const px = clientX - rect.left;
    if (n === 1) return 0;
    return Math.max(0, Math.min(n - 1, Math.round(((px - M.left) / iw) * (n - 1))));
  };

  const last = points[n - 1];
  const act = active === null ? null : points[active];
  const tipLeft = active === null ? 0 : Math.min(Math.max(x(active), 70), width - 70);

  return (
    <div class="trend" ref={wrap}>
      <svg
        width={width}
        height={H}
        role="img"
        aria-label={`총점 추이, ${n}회. 최근 ${last.total}점 ${last.grade}등급`}
        tabIndex={0}
        onPointerMove={(e) => setActive(nearest(e.clientX))}
        onPointerDown={(e) => setActive(nearest(e.clientX))}
        onPointerLeave={(e) => { if (e.pointerType === 'mouse') setActive(null); }}
        onClick={() => { if (active !== null && onOpen) onOpen(points[active].id); }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowLeft') setActive((a) => Math.max(0, (a ?? n) - 1));
          else if (e.key === 'ArrowRight') setActive((a) => Math.min(n - 1, (a ?? -1) + 1));
          else if (e.key === 'Enter' && active !== null && onOpen) onOpen(points[active].id);
          else if (e.key === 'Escape') setActive(null);
          else return;
          e.preventDefault();
        }}
        onBlur={() => setActive(null)}
      >
        {/* 등급 경계 격자 */}
        {gridLines.map((g) => (
          <g class="tc-grid">
            <line x1={M.left} x2={width - M.right} y1={y(g.y)} y2={y(g.y)} />
            <text x={M.left - 6} y={y(g.y)} dy="0.32em" text-anchor="end">{g.y}</text>
            <text x={width - M.right + 6} y={y(g.y === 90 ? 95 : g.y + 5)} dy="0.32em" class="tc-grade">{g.label}</text>
          </g>
        ))}
        <line class="tc-base" x1={M.left} x2={width - M.right} y1={y(lo)} y2={y(lo)} />
        <text class="tc-axis" x={M.left - 6} y={y(lo)} dy="0.32em" text-anchor="end">{lo}</text>
        {lo < 60 && <text class="tc-axis tc-grade" x={width - M.right + 6} y={y((lo + 60) / 2)} dy="0.32em">D</text>}
        {/* x축: 처음과 마지막 날짜 */}
        <text class="tc-axis" x={x(0)} y={H - 6} text-anchor={n === 1 ? 'middle' : 'start'}>{shortDate(points[0].date)}</text>
        {n > 1 && <text class="tc-axis" x={x(n - 1)} y={H - 6} text-anchor="end">{shortDate(last.date)}</text>}

        {active !== null && <line class="tc-cross" x1={x(active)} x2={x(active)} y1={M.top} y2={y(lo)} />}
        {n > 1 && <path class="tc-line" d={path} />}
        {points.map((p, i) => (
          <circle class={`tc-dot ${i === active ? 'on' : ''}`} cx={x(i)} cy={y(p.total)} r={i === active ? 6 : 4} />
        ))}
        {/* 마지막 값만 직접 표시 */}
        {active === null && (
          <text class="tc-label" x={x(n - 1)} y={y(last.total) - 12} text-anchor={n === 1 ? 'middle' : 'end'}>{last.total}점</text>
        )}
      </svg>
      {act && (
        <div class="tc-tip" style={{ left: `${tipLeft}px`, top: `${Math.max(0, y(act.total) - 72)}px` }} role="status">
          <b>{act.total}점 · {act.grade}</b>
          <span>{new Date(act.date).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</span>
          <span class="tc-tip-title">{act.title}</span>
        </div>
      )}
    </div>
  );
}
