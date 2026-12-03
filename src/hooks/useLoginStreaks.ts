import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo } from 'react';
import { db } from '../db/db';
import { loginDayKeys, loginStreaks, type LoginStreaks } from '../lib/login';
import { dayKeyOf } from '../lib/time';

/** 連続ログイン日数と最長記録（記録が変わると自動で計算し直す）。読み込み中は undefined */
export function useLoginStreaks(now: number): LoginStreaks | undefined {
  const records = useLiveQuery(() => db.sessions.toArray(), []);
  const todayKey = dayKeyOf(now);
  return useMemo(
    () => (records ? loginStreaks(loginDayKeys(records), todayKey) : undefined),
    [records, todayKey],
  );
}
