/**
 * 到着ポストカード（SPEC §14.2）
 * 画像そのものではなく「首都・日時・天気・空の色・気温」を保存し、表示するときに描き直す。
 * 描くのは src/components/PostcardArt.tsx。
 */
import { GAME_CONFIG } from '../config/gameConfig';
import type { SessionArrival } from './session';
import { skyPhaseAt, weatherCategory, type SkyPhase, type WeatherCategory, type WeatherSnapshot } from './weather';

/** ハガキに残す天気 */
export interface PostcardWeather {
  /** WMO 天気コード */
  weatherCode: number;
  /** 6分類。表にないコードなら null */
  weatherCat: WeatherCategory | null;
  /** 気温（℃） */
  tempC: number;
  /** 現地の時差（秒）。現地時刻 = 着いた時刻 + この値 */
  utcOffsetSec: number;
  /** 着いた時刻の空の色 */
  skyPhase: SkyPhase;
  /** 天気を取った時刻 */
  fetchedAt: number;
}

/**
 * 天気を取れたか
 * - ok：取れた
 * - pending：まだ取っていない（作業を終えたあとに取る）
 * - failed：取れなかった（「天気不明」と出す）
 */
export type PostcardWeatherStatus = 'ok' | 'pending' | 'failed';

/** 保存するハガキ（SPEC §19 postcards） */
export interface PostcardRecord {
  id?: number;
  capitalId: string;
  /** 着いた時刻 */
  at: number;
  /** 何周目の途中で着いたか */
  lap: number;
  weatherStatus: PostcardWeatherStatus;
  weather: PostcardWeather | null;
  /**
   * ハガキに描くキャラ（着いたときに飛んでいたキャラ。フェーズ8。SPEC §9.3）。
   * null は仮キャラ。フェーズ8より前のハガキにはない（仮キャラとして描く）。キャラを削除したときも仮キャラで描く
   */
  characterId?: number | null;
  /**
   * 差出人の印に描く枠（着いたときに装備していた枠の id。DESIGN-UPDATE-3 §4）。
   * null は枠なし。DESIGN-UPDATE-3 より前のハガキにはない（差出人の印を出さない）
   */
  frameId?: string | null;
}

/** 作業中に取った、着いた首都の天気の状態 */
export interface ArrivalWeather {
  /** loading：取っている途中、ok：取れた、failed：取れなかった */
  status: 'loading' | 'ok' | 'failed';
  weather: WeatherSnapshot | null;
}

/** ハガキに残す天気。空の色は、天気を取った時刻ではなく、着いた時刻で決める */
export function postcardWeatherAt(at: number, snap: WeatherSnapshot): PostcardWeather {
  return {
    weatherCode: snap.weatherCode,
    weatherCat: weatherCategory(snap.weatherCode),
    tempC: snap.temperatureC,
    utcOffsetSec: snap.utcOffsetSec,
    skyPhase: skyPhaseAt(at, snap),
    fetchedAt: snap.fetchedAt,
  };
}

/**
 * 作業を終えたときに、着いた首都1つ分のハガキを作る。pending は作業中に取った天気（なければ undefined）。
 * characterId・frameId は、ハガキに描くキャラと、差出人の印に描く枠（null はそらまめ・枠なし）
 */
export function postcardFromArrival(
  arrival: SessionArrival,
  pending: ArrivalWeather | undefined,
  characterId: number | null,
  frameId: string | null,
): PostcardRecord {
  const base = { capitalId: arrival.capitalId, at: arrival.at, lap: arrival.lap, characterId, frameId };
  if (pending?.status === 'ok' && pending.weather) {
    return { ...base, weatherStatus: 'ok', weather: postcardWeatherAt(arrival.at, pending.weather) };
  }
  if (pending?.status === 'failed') return { ...base, weatherStatus: 'failed', weather: null };
  return { ...base, weatherStatus: 'pending', weather: null };
}

/**
 * ポストカード図鑑で、ハガキを少し傾ける角度（度。DESIGN.md §5.3）。
 * ハガキのidから決めるので、毎回同じ傾き。-3〜3度（gameConfig の ui.postcardTiltDeg）を0.5度きざみで。
 * id がまだないときは傾けない
 */
export function postcardTiltDeg(id: number | undefined): number {
  if (id === undefined) return 0;
  const max = GAME_CONFIG.ui.postcardTiltDeg;
  const steps = max * 4 + 1; // 0.5度きざみの数（-3, -2.5, …, 3 の13とおり）
  // となりのidでも角度がばらけるように、かけ算でまぜる
  const mixed = Math.imul(Math.trunc(id) ^ 0x5bd1e995, 0x9e3779b1) >>> 0;
  return (mixed % steps) / 2 - max;
}
