import { totalMsOfDay } from '../lib/history';
import { finishSession, type ActiveSession } from '../lib/session';
import { dayKeyOf } from '../lib/time';
import { useTodaySessions } from './useTodaySessions';

/**
 * 今日（朝4:00から）の作業時間の合計（ミリ秒）。
 * 実行中のセッションがあれば、その分も含める。読み込み中は undefined。
 */
export function useTodayTotalMs(now: number, active: ActiveSession | null): number | undefined {
  const records = useTodaySessions(now);
  if (!records) return undefined;
  const all = active ? [...records, finishSession(active, now)] : records;
  return totalMsOfDay(all, dayKeyOf(now));
}
