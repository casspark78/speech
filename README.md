# 한국어 발표 코치 (PWA)

발표 스크립트를 소리 내어 읽으면 발성·속도·딕션·억양을 채점하고 개선 방법을 알려 주는 설치형 웹앱입니다.
서버 없이 브라우저만으로 동작합니다(Vite + Preact + TypeScript + vite-plugin-pwa).

## 실행

```bash
npm install
npm run dev      # 개발 서버
npm test         # 단위 테스트 (Vitest)
npm run build    # 타입 검사 + 프로덕션 빌드 (dist/, 서비스 워커 포함)
npm run preview  # 빌드 결과 확인 (서비스 워커는 이 모드에서 동작)
```

마이크와 서비스 워커는 HTTPS(또는 localhost)에서만 동작합니다.
음성 인식이 없거나(미지원·오프라인·끔) 연결이 끊기면 딕션을 빼고 65점 만점을 100점으로 환산하며,
텔레프롬프터는 권장 속도 중간값으로 진행 위치를 안내합니다.
하위 경로에 배포할 때는 `BASE_PATH=/speech/ npm run build`처럼 지정합니다.

## 구조

| 경로 | 내용 |
|---|---|
| `src/text/normalize.ts` | 정규화(`%`→퍼센트, 한글·숫자·영문만), 어절↔음절 대응 |
| `src/text/align.ts` | 음절 단위 semi-global 편집거리 정렬, readEnd·정확도·문제 단어 |
| `src/text/track.ts` | 텔레프롬프터 실시간 위치 추적 (끝 8/5/3음절, −30~+250 범위) |
| `src/analysis/metrics.ts` | 프레임 → 유성 구간·쉼, 속도, SNR, 안정성, 끝 흐림, 피치 변화 |
| `src/analysis/score.ts` | 100점 채점표, 딕션 제외 시 65점 → 100점 환산, 등급 |
| `src/analysis/feedback.ts` | 규칙 기반 피드백 (최대 4개 + 강점 + 주의 문구) |
| `src/audio/pitch.ts` | 자기상관(NSDF) F0 추정(70~400Hz, 85% 첫 피크), RMS→dBFS |
| `src/audio/capture.ts` | 마이크(autoGainControl 끔), 50ms 프레임 수집, MediaRecorder(webm/mp4 자동 선택) |
| `src/asr/` | 인식 인터페이스, Web Speech 래퍼(자동 재시작), Android 중복 결과 병합 |
| `src/session/practice.ts` | 녹음·인식·위치 추적·분석을 묶는 연습 세션 |
| `src/pwa/` | 새 버전 / 오프라인 준비 안내, 화면 꺼짐 방지(Wake Lock) |
| `src/ui/` | Setup, Prompter, LiveBar, Recorder, Summary, 정렬 실험실 |

튜닝 대상 상수는 `METRIC_DEFAULTS`(metrics.ts)와 `SCORE_RULES`(score.ts)에 모여 있습니다.

## 진행 상황

1. ✅ 텍스트 정렬·지표·채점·피드백 순수 함수 + 단위 테스트, PWA 골격
2. ✅ 녹음, 피치 추정, Web Speech 인식, 실시간 미터, 텔레프롬프터, Wake Lock, 간단한 결과 요약
3. ⬜ 결과 화면 다듬기, 기록(IndexedDB)과 점수 추이, 기본 스크립트, 속도 범위 설정
4. ⬜ 실제 음성으로 임계값 튜닝
5. ⬜ V2: 서버 STT와 LLM 코칭
