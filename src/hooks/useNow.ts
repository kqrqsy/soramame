import { useEffect, useState } from 'react';

/**
 * 画面の表示を新しくするための「現在時刻」。
 * intervalMs ごとに画面を描き直すだけで、時間を足していくことはしない。
 * （時間はいつも「現在時刻 − 開始時刻」のような、タイムスタンプの差で計算する）
 * アプリが裏から戻ってきたときも、すぐに描き直す。
 */
export function useNow(intervalMs: number): number {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const update = () => setNow(Date.now());
    const timer = window.setInterval(update, intervalMs);
    document.addEventListener('visibilitychange', update);
    window.addEventListener('focus', update);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', update);
      window.removeEventListener('focus', update);
    };
  }, [intervalMs]);

  return now;
}
