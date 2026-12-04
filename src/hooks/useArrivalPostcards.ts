import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useRef } from 'react';
import { db, type PendingArrivalRow } from '../db/db';
import { arrivalKey, markArrivalsShown, recordArrivals, type NewArrival } from '../db/weatherRepo';
import { finishSession, timeAtActiveMs, type ActiveSession } from '../lib/session';
import { activeMsForDistanceKm, type LiveTravel } from '../lib/travel';

export interface ArrivalPostcards {
  /** いま出すハガキ（作業中に着いた首都）。なければ undefined */
  current: PendingArrivalRow | undefined;
  /** まだ出していないハガキの数（いま出しているものも含む） */
  remaining: number;
  /** いまのハガキを閉じる */
  close: () => void;
  /** まだ出していないハガキを、すべて閉じる */
  closeAll: () => void;
}

/**
 * 作業中に首都に着いたら、その首都の天気を取り、ハガキを出す（SPEC §14.2・§12.1 首都到着時）。
 * アプリを閉じている間に着いていた首都も、開いたときに天気を取って、着いた順に出す。
 * 出し終えたかどうかは保存するので、開き直しても同じハガキは出ない。
 */
export function useArrivalPostcards(session: ActiveSession, live: LiveTravel | undefined, now: number): ArrivalPostcards {
  const rows = useLiveQuery(
    () => db.pendingArrivals.where('sessionStartAt').equals(session.startAt).sortBy('index'),
    [session.startAt],
  );
  // 保存が終わる前に、同じ到着をもう一度渡さないための印
  const requested = useRef(new Set<string>());

  const arrivals = live?.arrivals;
  useEffect(() => {
    if (!rows || !arrivals || arrivals.length === 0) return;
    const known = new Set(rows.map((r) => r.key));
    // 着いた時刻は、作業を終えたときの記録と同じ求め方（実働時間がその距離になった時刻。休憩は飛ばす）
    const record = finishSession(session, now);
    const fresh: NewArrival[] = arrivals.flatMap((arrival, index) => {
      const key = arrivalKey(session.startAt, index);
      if (known.has(key) || requested.current.has(key)) return [];
      return [
        {
          index,
          capitalId: arrival.capitalId,
          lap: arrival.lap,
          at: timeAtActiveMs(record, activeMsForDistanceKm(arrival.kmIntoAdvance)),
        },
      ];
    });
    if (fresh.length === 0) return;
    for (const f of fresh) requested.current.add(arrivalKey(session.startAt, f.index));
    recordArrivals(session.startAt, fresh).catch((error: unknown) => console.error(error));
  }, [rows, arrivals, session, now]);

  const queue = (rows ?? []).filter((r) => !r.shown);
  const current = queue[0];
  return {
    current,
    remaining: queue.length,
    close: () => {
      if (current) markArrivalsShown([current.key]).catch((error: unknown) => console.error(error));
    },
    closeAll: () => {
      markArrivalsShown(queue.map((r) => r.key)).catch((error: unknown) => console.error(error));
    },
  };
}
