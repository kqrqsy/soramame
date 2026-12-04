import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo } from 'react';
import { db } from '../db/db';
import { weekResultOf, weekResultToShow, type WeekResult } from '../lib/rank';
import { dailyTotals, weeklyTotals } from '../lib/stats';
import { useNow } from './useNow';
import { useAllSessions } from './useRecords';

/** 月曜4:00をすぎたことに気づくための、描き直しの間隔 */
const REFRESH_MS = 60 * 1000;

/**
 * 月曜朝のリザルトに出す内容（SPEC §16.2）。出さないときは null。
 * enabled が false の間（作業中・作業終了の結果を出している間）は出さない。
 * 作業中に月曜4:00をまたいだときは、作業を終えて記録してから、先週の分を出す。
 */
export function useWeekResultToShow(enabled: boolean): WeekResult | null {
  const now = useNow(REFRESH_MS);
  const sessions = useAllSessions();
  const shown = useLiveQuery(() => db.weekResults.toCollection().primaryKeys(), []);
  return useMemo(() => {
    if (!enabled || !sessions || !shown) return null;
    const first = sessions.reduce<number | null>((min, s) => (min === null || s.startAt < min ? s.startAt : min), null);
    const weekKey = weekResultToShow(now, first, new Set(shown));
    if (!weekKey) return null;
    return weekResultOf(weekKey, weeklyTotals(dailyTotals(sessions)));
  }, [enabled, sessions, shown, now]);
}
