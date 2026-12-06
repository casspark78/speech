import { useEffect } from 'preact/hooks';
import { useRegisterSW } from 'virtual:pwa-register/preact';

/** 새 버전이 준비되면 새로고침 안내를, 처음 캐시가 끝나면 오프라인 사용 가능 안내를 띄운다. */
export function UpdatePrompt() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    offlineReady: [offlineReady, setOfflineReady],
    updateServiceWorker,
  } = useRegisterSW();

  // '오프라인 사용 가능' 안내는 잠깐만 보여 준다
  useEffect(() => {
    if (!offlineReady) return;
    const t = window.setTimeout(() => setOfflineReady(false), 4000);
    return () => clearTimeout(t);
  }, [offlineReady]);

  if (!needRefresh && !offlineReady) return null;
  const close = () => {
    setNeedRefresh(false);
    setOfflineReady(false);
  };
  return (
    <div class="toast" role="status">
      <span>{needRefresh ? '새 버전이 있습니다.' : '오프라인에서도 쓸 수 있습니다.'}</span>
      {needRefresh && <button onClick={() => updateServiceWorker(true)}>새로고침</button>}
      <button class="ghost" onClick={close}>닫기</button>
    </div>
  );
}
