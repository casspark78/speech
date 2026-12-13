import { encodeWav, playbackGainDb } from './level';

export interface NormalizedPlayback {
  blob: Blob;
  gainDb: number;
}

/** 재생용 표본 빈도 (5분 녹음이 약 14MB, 다시 듣기 용도로 충분) */
const PLAYBACK_RATE = 24_000;

/**
 * 녹음을 해독해 음량을 보정한 WAV로 만든다. 저장된 원본은 바꾸지 않는다.
 * 키울 필요가 없거나(+1dB 미만) 해독에 실패하면 null을 돌려준다 → 원본을 그대로 재생.
 */
export async function normalizeForPlayback(blob: Blob): Promise<NormalizedPlayback | null> {
  const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const OfflineCtx = window.OfflineAudioContext ?? (window as unknown as { webkitOfflineAudioContext: typeof OfflineAudioContext }).webkitOfflineAudioContext;
  if (!Ctx || !OfflineCtx) return null;
  const ctx = new Ctx();
  try {
    const decoded = await ctx.decodeAudioData(await blob.arrayBuffer());
    const gainDb = playbackGainDb(decoded.getChannelData(0));
    if (gainDb < 1) return null;
    const length = Math.ceil(decoded.duration * PLAYBACK_RATE);
    const off = new OfflineCtx(1, length, PLAYBACK_RATE);
    const src = off.createBufferSource();
    src.buffer = decoded;
    const gain = off.createGain();
    gain.gain.value = 10 ** (gainDb / 20);
    src.connect(gain).connect(off.destination);
    src.start();
    const rendered = await off.startRendering();
    return { blob: new Blob([encodeWav(rendered.getChannelData(0), PLAYBACK_RATE)], { type: 'audio/wav' }), gainDb };
  } catch {
    return null;
  } finally {
    void ctx.close().catch(() => undefined);
  }
}
