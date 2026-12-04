import { useMemo } from 'react';
import { finishSession, type ActiveSession } from '../lib/session';
import { dailyTotals, weeklyTotals } from '../lib/stats';
import { weekKeyOf } from '../lib/time';
import { useAllSessions } from './useRecords';

/**
 * 今週（月曜4:00から）の作業時間の合計（ミリ秒）。作業中なら、いまの作業の分も足す。読み込み中は undefined。
 * now はこまめに変えると計算が重くなるので、呼ぶ側で1分ごとなどにまとめて渡す
 */
export function useWeekTotalMs(now: number, active: ActiveSession | null): number | undefined {
  const sessions = useAllSessions();
  return useMemo(() => {
    if (!sessions) return undefined;
    const all = active ? [...sessions, finishSession(active, now)] : sessions;
    return weeklyTotals(dailyTotals(all)).get(weekKeyOf(now)) ?? 0;
  }, [sessions, active, now]);
}
