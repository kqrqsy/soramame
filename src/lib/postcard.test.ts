import { describe, expect, it } from 'vitest';
import { GAME_CONFIG } from '../config/gameConfig';
import { postcardFromArrival, postcardTiltDeg, postcardWeatherAt } from './postcard';
import type { WeatherSnapshot } from './weather';

const MIN = 60 * 1000;
const HOUR = 60 * MIN;
const T0 = new Date(2026, 11, 4, 0, 0).getTime();

const snow: WeatherSnapshot = {
  latitude: 37.55,
  longitude: 127,
  fetchedAt: T0 + 18 * HOUR,
  observedAt: T0 + 18 * HOUR,
  weatherCode: 73,
  temperatureC: -2.4,
  isDay: false,
  utcOffsetSec: 9 * 3600,
  sunrises: [T0 + 7 * HOUR],
  sunsets: [T0 + 17 * HOUR],
};

describe('ハガキに残す天気（SPEC §14.2）', () => {
  it('天気の分類・気温・時差・着いた時刻の空の色を残す', () => {
    expect(postcardWeatherAt(T0 + 18 * HOUR, snow)).toEqual({
      weatherCode: 73,
      weatherCat: 'snow',
      tempC: -2.4,
      utcOffsetSec: 9 * 3600,
      skyPhase: 'night',
      fetchedAt: T0 + 18 * HOUR,
    });
  });

  it('空の色は、天気を取った時刻ではなく、着いた時刻で決める', () => {
    expect(postcardWeatherAt(T0 + 17 * HOUR + 10 * MIN, snow).skyPhase).toBe('dusk');
    expect(postcardWeatherAt(T0 + 12 * HOUR, snow).skyPhase).toBe('day');
  });
});

describe('作業を終えたときに作るハガキ', () => {
  const arrival = { capitalId: 'kr-seoul', at: T0 + 18 * HOUR, lap: 1 };

  it('作業中に天気を取れていれば、その天気で作る', () => {
    expect(postcardFromArrival(arrival, { status: 'ok', weather: snow }, null, null)).toEqual({
      capitalId: 'kr-seoul',
      at: T0 + 18 * HOUR,
      lap: 1,
      weatherStatus: 'ok',
      weather: postcardWeatherAt(T0 + 18 * HOUR, snow),
      characterId: null,
      frameId: null,
    });
  });

  it('作業中に天気を取れなかったときは「天気不明」のまま', () => {
    expect(postcardFromArrival(arrival, { status: 'failed', weather: null }, null, null)).toMatchObject({
      weatherStatus: 'failed',
      weather: null,
    });
  });

  it('まだ天気を取っていない（閉じている間に着いた・取っている途中だった）ときは、あとで取る印を付ける', () => {
    expect(postcardFromArrival(arrival, undefined, null, null)).toMatchObject({ weatherStatus: 'pending', weather: null });
    expect(postcardFromArrival(arrival, { status: 'loading', weather: null }, null, null)).toMatchObject({
      weatherStatus: 'pending',
      weather: null,
    });
  });

  it('ハガキに描くキャラ（着いたときに飛んでいたキャラ）を残す。null は仮キャラ', () => {
    expect(postcardFromArrival(arrival, undefined, 7, null)).toMatchObject({ characterId: 7 });
    expect(postcardFromArrival(arrival, undefined, null, null)).toMatchObject({ characterId: null });
  });

  it('差出人の印に描く枠（着いたときに装備していた枠）を残す。null は枠なし（DESIGN-UPDATE-3 §4）', () => {
    expect(postcardFromArrival(arrival, undefined, 7, 'frame-compass')).toMatchObject({ characterId: 7, frameId: 'frame-compass' });
    expect(postcardFromArrival(arrival, undefined, 7, null)).toMatchObject({ frameId: null });
  });
});

describe('postcardTiltDeg（ポストカード図鑑で、ハガキを少し傾ける角度。DESIGN.md §5.3）', () => {
  const max = GAME_CONFIG.ui.postcardTiltDeg;

  it('傾きは -3〜3度の中に入る', () => {
    expect(max).toBe(3);
    for (let id = 0; id < 500; id++) {
      const tilt = postcardTiltDeg(id);
      expect(tilt).toBeGreaterThanOrEqual(-max);
      expect(tilt).toBeLessThanOrEqual(max);
    }
  });

  it('同じハガキ（同じid）は、毎回同じ傾き', () => {
    expect(postcardTiltDeg(42)).toBe(postcardTiltDeg(42));
  });

  it('となりのハガキどうしで、傾きがばらける（全部が同じ角度にはならない）', () => {
    const tilts = new Set(Array.from({ length: 12 }, (_, id) => postcardTiltDeg(id + 1)));
    expect(tilts.size).toBeGreaterThan(3);
  });

  it('id がまだないハガキは、傾けない', () => {
    expect(postcardTiltDeg(undefined)).toBe(0);
  });
});
