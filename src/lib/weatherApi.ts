/**
 * Open-Meteo から天気を取る（SPEC §12.1）。使う外部の通信は、これだけ。
 * 通信できない・時間切れ・おかしな答えのときは null を返し、エラーでアプリを止めない。
 */
import { GAME_CONFIG } from '../config/gameConfig';
import type { LatLon } from './geo';
import { forecastUrl, parseForecast, type WeatherSnapshot } from './weather';

/** 何か所かの天気を、まとめて1回で取る。場所ごとに、取れた天気か null を、同じ順番で返す */
export type WeatherFetcher = (points: ReadonlyArray<LatLon>) => Promise<Array<WeatherSnapshot | null>>;

export const fetchWeather: WeatherFetcher = async (points) => {
  const none = points.map(() => null);
  if (points.length === 0) return [];
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), GAME_CONFIG.weather.timeoutSec * 1000);
  try {
    const response = await fetch(forecastUrl(points), { signal: controller.signal, cache: 'no-store' });
    if (!response.ok) return none;
    return parseForecast(await response.json(), points.length, Date.now());
  } catch {
    return none;
  } finally {
    clearTimeout(timer);
  }
};
