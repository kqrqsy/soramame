/**
 * 天気と空の色の計算（SPEC §12）
 * ここでは、天気コードの分類・空の色・天気を取るタイミング・Open-Meteo への問い合わせ方と答えの読み取りを決める。
 * 実際の通信は src/lib/weatherApi.ts。
 */
import { GAME_CONFIG } from '../config/gameConfig';
import type { LatLon } from './geo';

const MIN = 60 * 1000;

/** 天気の6分類（SPEC §12.2） */
export type WeatherCategory = 'clear' | 'cloudy' | 'fog' | 'rain' | 'snow' | 'thunder';

export const WEATHER_LABELS: Record<WeatherCategory, string> = {
  clear: '晴れ',
  cloudy: 'くもり',
  fog: '霧',
  rain: '雨',
  snow: '雪',
  thunder: '雷',
};

/** 空の色（SPEC §12.3）：朝焼け／昼／夕焼け／夜 */
export type SkyPhase = 'dawn' | 'day' | 'dusk' | 'night';

export const SKY_LABELS: Record<SkyPhase, string> = {
  dawn: '朝焼け',
  day: '昼',
  dusk: '夕焼け',
  night: '夜',
};

/** 取得した天気（保存する） */
export interface WeatherSnapshot {
  /** 天気を取った地点（Open-Meteo が返した、近くの格子の位置） */
  latitude: number;
  longitude: number;
  /** 取得した時刻（端末の時刻） */
  fetchedAt: number;
  /** 天気の値の時刻（Open-Meteo の current.time） */
  observedAt: number;
  /** WMO 天気コード */
  weatherCode: number;
  /** 気温（℃） */
  temperatureC: number;
  /** 昼かどうか（Open-Meteo の is_day） */
  isDay: boolean;
  /** その地点の時刻と、世界標準時（UTC）との差（秒）。現地時刻 = 時刻 + この値 */
  utcOffsetSec: number;
  /** 前日・当日・翌日の日の出と日の入りの時刻 */
  sunrises: number[];
  sunsets: number[];
}

/**
 * WMO 天気コードを6分類にまとめる（SPEC §12.2）。
 * Open-Meteo のドキュメントの表（https://open-meteo.com/en/docs）と照らし合わせて確認した。
 * 表にないコードは null（わからない）。
 */
export function weatherCategory(code: number): WeatherCategory | null {
  if (!Number.isInteger(code)) return null;
  if (code === 0 || code === 1) return 'clear';
  if (code === 2 || code === 3) return 'cloudy';
  if (code === 45 || code === 48) return 'fog';
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) return 'rain';
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow';
  if (code >= 95 && code <= 99) return 'thunder';
  return null;
}

/** time にいちばん近い時刻までの差（ミリ秒）。なければ Infinity */
function nearestGap(list: ReadonlyArray<number>, time: number): number {
  let best = Infinity;
  for (const t of list) {
    if (Number.isFinite(t)) best = Math.min(best, Math.abs(time - t));
  }
  return best;
}

/**
 * ある時刻の空の色（SPEC §12.3）。
 * 日の出の前後30分は朝焼け、日の入りの前後30分は夕焼け、それ以外は is_day で昼か夜かを決める。
 * ただし、天気を取った時刻から離れた時刻（アプリを閉じている間に着いた首都など）は、is_day が当てはまらないので、
 * その時刻の前に来たのが日の出か日の入りかで決める。
 */
export function skyPhaseAt(
  time: number,
  snap: Pick<WeatherSnapshot, 'observedAt' | 'isDay' | 'sunrises' | 'sunsets'>,
): SkyPhase {
  const twilight = GAME_CONFIG.sky.twilightMin * MIN;
  const toSunrise = nearestGap(snap.sunrises, time);
  const toSunset = nearestGap(snap.sunsets, time);
  if (toSunrise <= twilight || toSunset <= twilight) return toSunrise <= toSunset ? 'dawn' : 'dusk';

  // 取った時刻と朝焼け・夕焼けの幅より近ければ、その間に日の出・日の入りはないので is_day がそのまま使える
  if (Math.abs(time - snap.observedAt) <= twilight) return snap.isDay ? 'day' : 'night';

  let last: { at: number; day: boolean } | null = null;
  for (const at of snap.sunrises) {
    if (Number.isFinite(at) && at <= time && (!last || at > last.at)) last = { at, day: true };
  }
  for (const at of snap.sunsets) {
    if (Number.isFinite(at) && at <= time && (!last || at > last.at)) last = { at, day: false };
  }
  if (!last) return snap.isDay ? 'day' : 'night';
  return last.day ? 'day' : 'night';
}

/**
 * いま天気を取るかどうか（SPEC §12.1：作業開始時・15分ごと。首都到着時は別に取る）。
 * 取れなかった（通信できない）ときも、15分は試し直さない（必要以上に呼び出さないため）。
 */
export function shouldFetchWeather(input: {
  now: number;
  /** いまの作業を始めた時刻 */
  sessionStartAt: number;
  /** 最後に天気を取れた時刻。なければ null */
  lastFetchedAt: number | null;
  /** 最後に取ろうとした時刻（取れなかったときも含む）。なければ null */
  lastTriedAt: number | null;
}): boolean {
  const { now, sessionStartAt, lastFetchedAt, lastTriedAt } = input;
  const interval = GAME_CONFIG.weather.refreshMin * MIN;
  if (lastTriedAt !== null && lastTriedAt >= sessionStartAt && now - lastTriedAt < interval) return false;
  if (lastFetchedAt === null || lastFetchedAt < sessionStartAt) return true;
  return now - lastFetchedAt >= interval;
}

/** Open-Meteo の天気予報の問い合わせ先 */
const FORECAST_ENDPOINT = 'https://api.open-meteo.com/v1/forecast';

/** 座標の桁数（小数第3位＝約100m。それより細かくしても、天気の格子は変わらない） */
const COORD_DIGITS = 3;

function coord(value: number): string {
  return String(Number(value.toFixed(COORD_DIGITS)));
}

/**
 * Open-Meteo に問い合わせる URL（SPEC §12.1）。何か所かあるときは、カンマで区切って1回で問い合わせる。
 * 時刻は unixtime（1970年からの秒）で受け取り、現地時刻は utc_offset_seconds で求める。
 * 日の出・日の入りは、日付の変わり目の前後でも判定できるよう、前日〜翌日の3日分を受け取る。
 */
export function forecastUrl(points: ReadonlyArray<LatLon>): string {
  const params = new URLSearchParams({
    latitude: points.map((p) => coord(p.lat)).join(','),
    longitude: points.map((p) => coord(p.lon)).join(','),
    current: 'weather_code,temperature_2m,is_day',
    daily: 'sunrise,sunset',
    timezone: points.map(() => 'auto').join(','),
    timeformat: 'unixtime',
    past_days: '1',
    forecast_days: '2',
  });
  return `${FORECAST_ENDPOINT}?${params.toString()}`;
}

const isNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

function readTimes(v: unknown): number[] {
  if (!Array.isArray(v)) return [];
  return v.filter(isNumber).map((sec) => sec * 1000);
}

/** 1か所分の答えを読み取る。おかしな答えなら null */
function parseOne(raw: unknown, fetchedAt: number): WeatherSnapshot | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const r = raw as Record<string, unknown>;
  const current = r.current as Record<string, unknown> | undefined;
  if (typeof current !== 'object' || current === null) return null;
  const { time, weather_code, temperature_2m, is_day } = current;
  if (!isNumber(time) || !isNumber(weather_code) || !isNumber(temperature_2m) || !isNumber(is_day)) return null;
  if (!isNumber(r.utc_offset_seconds) || !isNumber(r.latitude) || !isNumber(r.longitude)) return null;
  const daily = (typeof r.daily === 'object' && r.daily !== null ? r.daily : {}) as Record<string, unknown>;
  return {
    latitude: r.latitude,
    longitude: r.longitude,
    fetchedAt,
    observedAt: time * 1000,
    weatherCode: weather_code,
    temperatureC: temperature_2m,
    isDay: is_day === 1,
    utcOffsetSec: r.utc_offset_seconds,
    sunrises: readTimes(daily.sunrise),
    sunsets: readTimes(daily.sunset),
  };
}

/**
 * Open-Meteo の答えを読み取る。問い合わせた場所の数（count）だけ、順番に返す。
 * 読み取れなかった場所は null（エラーの答えのときは、すべて null）。
 */
export function parseForecast(json: unknown, count: number, fetchedAt: number): Array<WeatherSnapshot | null> {
  const list = Array.isArray(json) ? json : [json];
  if (list.length !== count) return Array.from({ length: count }, () => null);
  return list.map((raw) => parseOne(raw, fetchedAt));
}
