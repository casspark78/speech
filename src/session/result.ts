import { score, type ScoreResult } from '../analysis/score';
import { buildFeedback, type Feedback } from '../analysis/feedback';
import type { Attempt } from '../types';
import type { PracticeResult } from './practice';

export interface ResultView {
  attempt: Attempt;
  result: ScoreResult;
  feedback: Feedback;
  blob: Blob | null;
}

export interface AttemptMeta {
  scriptId: string;
  title: string;
  range: 'all' | number;
  spmMin: number;
  spmMax: number;
}

const newId = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`;

export function attemptFromPractice(r: PracticeResult, meta: AttemptMeta): Attempt {
  return {
    id: newId(),
    date: new Date().toISOString(),
    scriptId: meta.scriptId,
    title: meta.title,
    range: meta.range,
    durationMs: Math.round(r.capture.durationMs),
    metrics: r.metrics,
    scores: r.result.scores,
    grade: r.result.grade,
    problemWords: r.alignment?.problemWords ?? [],
    spmMin: meta.spmMin,
    spmMax: meta.spmMax,
    transcript: r.transcript || undefined,
    lenientWords: r.alignment?.lenientWords,
    agcStillOn: r.agcStillOn,
    hasRecording: r.capture.blob !== null,
  };
}

/** 저장된 기록에서 결과 화면을 다시 만든다 (피드백은 지표로 다시 계산) */
export function viewFromAttempt(attempt: Attempt, blob: Blob | null): ResultView {
  const settings = { spmMin: attempt.spmMin, spmMax: attempt.spmMax };
  const result = score(attempt.metrics, settings);
  const feedback = buildFeedback({ metrics: attempt.metrics, result, problemWords: attempt.problemWords, settings });
  return { attempt, result, feedback, blob };
}
