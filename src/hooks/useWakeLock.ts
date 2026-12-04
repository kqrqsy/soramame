import { useEffect } from 'react';

/**
 * 作業中・休憩中に、画面が消えないようにする（Screen Wake Lock。DESIGN.md §3.4）。
 * アプリが裏に回ると自動で外れるので、戻ってきたときにもう一度お願いする。
 * 使えない端末・断られたときは、何もしない（アプリは止めない）。
 */
export function useWakeLock(enabled: boolean): void {
  useEffect(() => {
    if (!enabled || !('wakeLock' in navigator)) return;
    let sentinel: WakeLockSentinel | null = null;
    let requesting = false;
    let stopped = false;

    async function request() {
      if (stopped || requesting || sentinel || document.visibilityState !== 'visible') return;
      requesting = true;
      try {
        const lock = await navigator.wakeLock.request('screen');
        if (stopped) {
          await lock.release();
          return;
        }
        sentinel = lock;
        lock.addEventListener('release', () => {
          if (sentinel === lock) sentinel = null;
        });
      } catch {
        // 使えない・断られた（電池の節約中など）ときは、そのままにする
      } finally {
        requesting = false;
      }
    }

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') void request();
    };
    void request();
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      stopped = true;
      document.removeEventListener('visibilitychange', onVisibilityChange);
      const lock = sentinel;
      sentinel = null;
      lock?.release().catch(() => undefined);
    };
  }, [enabled]);
}
