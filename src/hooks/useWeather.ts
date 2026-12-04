import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect } from 'react';
import { loadLastWeather, refreshWeatherAt } from '../db/weatherRepo';
import type { LatLon } from '../lib/geo';
import { shouldFetchWeather, type WeatherSnapshot } from '../lib/weather';

/** 最後に取った天気。読み込み中は undefined、まだ一度も取っていなければ null */
export function useLastWeather(): WeatherSnapshot | null | undefined {
  return useLiveQuery(() => loadLastWeather(), []);
}

/**
 * 最後に天気を取ろうとした時刻（取れなかったときも含む）。
 * 画面を切り替えても残るよう、ここに置く（アプリを開き直すと消えるが、そのときは1回取り直すだけ）。
 */
let lastTriedAt: number | null = null;

/** いま天気を取っている途中か（同時に2回取らないため） */
let fetching = false;

/**
 * 作業中、いまいる場所の天気を取る（作業開始時・15分ごと。SPEC §12.1）。
 * 休憩中は場所が変わらないので取らない。再開したときに15分たっていれば取る。
 * 首都に着いたときの天気は、useArrivalPostcards で取る。
 */
export function useWeatherUpdater({
  now,
  sessionStartAt,
  point,
  paused,
  last,
}: {
  now: number;
  sessionStartAt: number;
  /** いまいる場所。わからなければ undefined */
  point: LatLon | undefined;
  paused: boolean;
  /** 最後に取った天気（useLastWeather の値） */
  last: WeatherSnapshot | null | undefined;
}) {
  useEffect(() => {
    if (paused || !point || last === undefined || fetching) return;
    if (!shouldFetchWeather({ now, sessionStartAt, lastFetchedAt: last?.fetchedAt ?? null, lastTriedAt })) return;
    lastTriedAt = now;
    fetching = true;
    refreshWeatherAt(point)
      .catch((error: unknown) => console.error(error))
      .finally(() => {
        fetching = false;
      });
  }, [now, sessionStartAt, point, paused, last]);
}
