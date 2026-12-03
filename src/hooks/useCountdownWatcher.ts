import { useEffect } from 'react';
import { countdownFinishAt, type ActiveSession } from '../lib/session';
import { useTimerStore } from '../store/timerStore';

/** 1秒ごとの見回り（裏から戻ったときや、タイマーの遅れに備える） */
const CHECK_INTERVAL_MS = 1000;

/**
 * カウントダウンが0になったら終了させる見張り役。
 * どの画面を開いていても動くよう、App で使う。
 * 0になるかどうかの判定は、いつも保存した時刻から計算する（ここで時間を数えることはしない）。
 */
export function useCountdownWatcher(active: ActiveSession | null): void {
  const finishAt = active ? countdownFinishAt(active) : null;

  useEffect(() => {
    if (finishAt === null) return;

    const check = () => {
      void useTimerStore.getState().checkCountdown();
    };
    // 0になる予定の時刻ちょうどに確認する
    const timeout = window.setTimeout(check, Math.max(0, finishAt - Date.now()));
    const interval = window.setInterval(check, CHECK_INTERVAL_MS);
    document.addEventListener('visibilitychange', check);

    return () => {
      window.clearTimeout(timeout);
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', check);
    };
  }, [finishAt]);
}
