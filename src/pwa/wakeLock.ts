/** 녹음하는 동안 화면이 꺼지지 않게 한다. 지원하지 않으면 아무것도 하지 않는다. */
export class ScreenWakeLock {
  private sentinel: WakeLockSentinel | null = null;
  private wanted = false;

  private onVisible = () => {
    if (this.wanted && document.visibilityState === 'visible') void this.acquire();
  };

  async enable(): Promise<void> {
    this.wanted = true;
    document.addEventListener('visibilitychange', this.onVisible);
    await this.acquire();
  }

  private async acquire(): Promise<void> {
    if (!('wakeLock' in navigator)) return;
    try {
      this.sentinel = await navigator.wakeLock.request('screen');
    } catch {
      // 배터리 절약 모드 등으로 거부될 수 있다
    }
  }

  async disable(): Promise<void> {
    this.wanted = false;
    document.removeEventListener('visibilitychange', this.onVisible);
    await this.sentinel?.release().catch(() => undefined);
    this.sentinel = null;
  }
}
