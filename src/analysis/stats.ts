export function mean(xs: number[]): number {
  if (xs.length === 0) return 0;
  let s = 0;
  for (const x of xs) s += x;
  return s / xs.length;
}

/** 모표준편차 */
export function std(xs: number[]): number {
  if (xs.length < 2) return 0;
  const m = mean(xs);
  let s = 0;
  for (const x of xs) s += (x - m) ** 2;
  return Math.sqrt(s / xs.length);
}

/** 선형 보간 백분위수, p는 0~100 */
export function percentile(xs: number[], p: number): number {
  if (xs.length === 0) return 0;
  const a = [...xs].sort((x, y) => x - y);
  const r = (p / 100) * (a.length - 1);
  const lo = Math.floor(r);
  const hi = Math.ceil(r);
  return a[lo] + (a[hi] - a[lo]) * (r - lo);
}

export function median(xs: number[]): number {
  return percentile(xs, 50);
}

/** x가 good 이상(또는 이하)이면 1, bad면 0, 사이는 선형. good < bad인 경우도 처리한다. */
export function ramp(x: number, bad: number, good: number): number {
  if (good === bad) return x >= good ? 1 : 0;
  const t = (x - bad) / (good - bad);
  return Math.min(1, Math.max(0, t));
}
