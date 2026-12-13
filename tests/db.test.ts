import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  MAX_RECORDINGS, _resetForTests, deleteAttempt, deleteScript, getRecording, listAttempts, listScripts, saveAttempt, saveScript,
} from '../src/storage/db';
import type { Attempt } from '../src/types';

const attempt = (i: number): Attempt => ({
  id: `a${i}`, date: new Date(2026, 0, 1, 0, i).toISOString(), scriptId: 's', title: 't', range: 'all', durationMs: 1000,
  metrics: { spm: 300, articulationRate: 350, cv: null, accuracy: 0.9, snr: 30, dbStd: 2, endDropRate: null, pitchStSd: 3, pauseRatio: 0.2, longPauses: 0 },
  scores: { diction: 20, speed: 25, voice: 25, expression: 15, total: 85 }, grade: 'A', problemWords: [], spmMin: 280, spmMax: 340, hasRecording: true,
});

beforeEach(async () => {
  await _resetForTests();
  indexedDB.deleteDatabase('speech-coach');
});

describe('기록 저장소', () => {
  it('최신순으로 돌려준다', async () => {
    await saveAttempt(attempt(1));
    await saveAttempt(attempt(3));
    await saveAttempt(attempt(2));
    expect((await listAttempts()).map((a) => a.id)).toEqual(['a3', 'a2', 'a1']);
  });

  it(`녹음은 최근 ${MAX_RECORDINGS}개만 남기고 기록은 유지한다`, async () => {
    for (let i = 0; i < MAX_RECORDINGS + 3; i++) {
      await saveAttempt(attempt(i), { blob: new Blob(['x']), mimeType: 'audio/webm' });
    }
    const list = await listAttempts();
    expect(list).toHaveLength(MAX_RECORDINGS + 3);
    expect(await getRecording('a0')).toBeUndefined();
    expect(list.find((a) => a.id === 'a0')!.hasRecording).toBe(false);
    expect(await getRecording(`a${MAX_RECORDINGS + 2}`)).toBeDefined();
  });

  it('기록과 녹음을 함께 지운다', async () => {
    await saveAttempt(attempt(1), { blob: new Blob(['x']), mimeType: 'audio/webm' });
    await deleteAttempt('a1');
    expect(await listAttempts()).toEqual([]);
    expect(await getRecording('a1')).toBeUndefined();
  });
});

describe('스크립트 저장소', () => {
  it('저장·목록·삭제', async () => {
    await saveScript({ id: 'x', title: '내 기사', paragraphs: ['문단'], custom: true, createdAt: '2026-01-01' });
    await saveScript({ id: 'y', title: '새 기사', paragraphs: ['문단'], custom: true, createdAt: '2026-02-01' });
    expect((await listScripts()).map((s) => s.id)).toEqual(['y', 'x']);
    await deleteScript('y');
    expect((await listScripts()).map((s) => s.id)).toEqual(['x']);
  });
});
