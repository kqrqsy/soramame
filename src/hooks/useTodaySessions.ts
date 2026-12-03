import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db';
import type { SessionRecord } from '../lib/session';
import { dayKeyOf, dayStartOfKey } from '../lib/time';

/**
 * 今日（朝4:00から）にかかる記録。前の日から4:00をまたいで続いていた記録も含む。
 * 読み込み中は undefined。
 */
export function useTodaySessions(now: number): SessionRecord[] | undefined {
  const dayStart = dayStartOfKey(dayKeyOf(now));
  // 今日の4:00より後に終わった記録だけを読む
  return useLiveQuery(() => db.sessions.where('endAt').above(dayStart).toArray(), [dayStart]);
}
