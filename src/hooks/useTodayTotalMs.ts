import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db';
import { totalMsOfDay } from '../lib/history';
import { finishSession, type ActiveSession } from '../lib/session';
import { dayKeyOf, dayStartOfKey } from '../lib/time';

/**
 * 今日（朝4:00から）の作業時間の合計（ミリ秒）。
 * 実行中のセッションがあれば、その分も含める。読み込み中は undefined。
 */
export function useTodayTotalMs(now: number, active: ActiveSession | null): number | undefined {
  const dayKey = dayKeyOf(now);
  const dayStart = dayStartOfKey(dayKey);

  // 今日の4:00より後に終わった記録だけを読む（前の日から続いていた記録も含まれる）
  const records = useLiveQuery(() => db.sessions.where('endAt').above(dayStart).toArray(), [dayStart]);
  if (!records) return undefined;

  const all = active ? [...records, finishSession(active, now)] : records;
  return totalMsOfDay(all, dayKey);
}
