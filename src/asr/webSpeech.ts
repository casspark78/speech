import { FinalAccumulator } from './merge';
import type { Recognizer, RecognizerError, TranscriptUpdate } from './types';

/* Web Speech API 최소 타입 (lib.dom에 없는 브라우저가 있어 직접 정의) */
interface SRAlternative { transcript: string }
interface SRResult { readonly isFinal: boolean; readonly length: number; [i: number]: SRAlternative }
interface SRResultList { readonly length: number; [i: number]: SRResult }
interface SREvent extends Event { readonly resultIndex: number; readonly results: SRResultList }
interface SRErrorEvent extends Event { readonly error: string; readonly message?: string }
interface SR extends EventTarget {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((e: SREvent) => void) | null;
  onerror: ((e: SRErrorEvent) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}
type SRCtor = new () => SR;

function getCtor(): SRCtor | null {
  const w = window as unknown as { SpeechRecognition?: SRCtor; webkitSpeechRecognition?: SRCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function isWebSpeechSupported(): boolean {
  return typeof window !== 'undefined' && getCtor() !== null;
}

/**
 * Web Speech API 래퍼.
 * - lang=ko-KR, continuous, interimResults
 * - 인식이 중간에 끊기면 onend에서 자동으로 다시 시작한다.
 * - 확정 결과는 FinalAccumulator로 중복을 걸러 낸다(Android Chrome).
 */
export class WebSpeechRecognizer implements Recognizer {
  onUpdate: ((u: TranscriptUpdate) => void) | null = null;
  onError: ((e: RecognizerError, detail?: string) => void) | null = null;

  private sr: SR | null = null;
  private acc = new FinalAccumulator();
  private interim = '';
  private running = false;
  private fatal = false;
  private restarts = 0;
  private lastStart = 0;
  private endResolve: (() => void) | null = null;

  start(): void {
    const Ctor = getCtor();
    if (!Ctor) {
      this.onError?.('unsupported');
      return;
    }
    this.acc.reset();
    this.interim = '';
    this.running = true;
    this.fatal = false;
    this.restarts = 0;
    this.spawn(Ctor);
  }

  private spawn(Ctor: SRCtor): void {
    const sr = new Ctor();
    sr.lang = 'ko-KR';
    sr.continuous = true;
    sr.interimResults = true;
    sr.maxAlternatives = 1;
    // 이 세션 안에서 이미 반영한 확정 결과 인덱스
    let finalizedUpTo = 0;

    sr.onresult = (e) => {
      let interim = '';
      for (let i = finalizedUpTo; i < e.results.length; i++) {
        const r = e.results[i];
        const text = r[0]?.transcript ?? '';
        if (r.isFinal && i === finalizedUpTo) {
          this.acc.add(text);
          finalizedUpTo = i + 1;
        } else if (!r.isFinal) {
          interim += text;
        }
      }
      this.interim = interim;
      this.emit();
    };

    sr.onerror = (e) => {
      switch (e.error) {
        case 'no-speech':
        case 'aborted':
          return; // onend에서 다시 시작
        case 'not-allowed':
        case 'service-not-allowed':
          this.fatal = true;
          this.onError?.('not-allowed', e.error);
          return;
        case 'network':
          this.fatal = true;
          this.onError?.('network', e.error);
          return;
        default:
          this.onError?.('other', e.error);
      }
    };

    sr.onend = () => {
      // 끊긴 순간의 임시 결과는 확정으로 간주한다(재시작하면 사라지므로)
      if (this.interim) {
        this.acc.add(this.interim);
        this.interim = '';
        this.emit();
      }
      if (this.running && !this.fatal) {
        // 너무 빠르게 반복해서 끊기면 잠깐 쉬었다가 다시 시작
        const quick = performance.now() - this.lastStart < 1000;
        this.restarts++;
        window.setTimeout(() => this.running && this.spawn(Ctor), quick ? 300 : 0);
      } else {
        this.sr = null;
        this.endResolve?.();
        this.endResolve = null;
      }
    };

    this.sr = sr;
    this.lastStart = performance.now();
    try {
      sr.start();
    } catch (err) {
      this.onError?.('other', String(err));
    }
  }

  private emit(): void {
    this.onUpdate?.({ finalText: this.acc.text, interimText: this.interim });
  }

  stop(): Promise<TranscriptUpdate> {
    this.running = false;
    const done = () => ({ finalText: this.acc.text, interimText: '' });
    if (!this.sr) return Promise.resolve(done());
    return new Promise((resolve) => {
      // 마지막 확정 결과를 최대 1.5초 기다린다
      const timer = window.setTimeout(() => {
        this.sr?.abort();
        if (this.interim) this.acc.add(this.interim);
        this.interim = '';
        resolve(done());
      }, 1500);
      this.endResolve = () => {
        clearTimeout(timer);
        resolve(done());
      };
      this.sr!.stop();
    });
  }
}
