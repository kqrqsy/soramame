import { describe, expect, it } from 'vitest';
import { forecastUrl, parseForecast, shouldFetchWeather, skyPhaseAt, weatherCategory, type WeatherSnapshot } from './weather';

const MIN = 60 * 1000;
const HOUR = 60 * MIN;
/** 2026年12月4日 0:00（日本時間） */
const T0 = new Date(2026, 11, 4, 0, 0).getTime();

describe('天気コードの分類（SPEC §12.2・Open-Meteo の WMO コード表で確認）', () => {
  const cases: Array<[number[], string]> = [
    [[0, 1], 'clear'],
    [[2, 3], 'cloudy'],
    [[45, 48], 'fog'],
    [[51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82], 'rain'],
    [[71, 73, 75, 77, 85, 86], 'snow'],
    [[95, 96, 97, 99], 'thunder'],
  ];
  for (const [codes, category] of cases) {
    it(`${codes.join('・')} は ${category}`, () => {
      for (const code of codes) expect(weatherCategory(code)).toBe(category);
    });
  }

  it('表にないコードは「わからない」（null）', () => {
    for (const code of [4, 44, 50, 68, 70, 78, 79, 83, 84, 87, 94, 100, -1, 1.5, Number.NaN]) {
      expect(weatherCategory(code)).toBeNull();
    }
  });
});

/** 日の出 6:30、日の入り 17:00 の日が3日続く場所の天気 */
function snapshot(over: Partial<WeatherSnapshot> = {}): WeatherSnapshot {
  const days = [-1, 0, 1].map((d) => T0 + d * 24 * HOUR);
  return {
    latitude: 35.68,
    longitude: 139.69,
    fetchedAt: T0 + 12 * HOUR,
    observedAt: T0 + 12 * HOUR,
    weatherCode: 0,
    temperatureC: 10,
    isDay: true,
    utcOffsetSec: 9 * 3600,
    sunrises: days.map((d) => d + 6 * HOUR + 30 * MIN),
    sunsets: days.map((d) => d + 17 * HOUR),
    ...over,
  };
}

describe('空の色（SPEC §12.3）', () => {
  it('日の出の前後30分は朝焼け', () => {
    const snap = snapshot({ observedAt: T0 + 6 * HOUR, isDay: false });
    expect(skyPhaseAt(T0 + 6 * HOUR, snap)).toBe('dawn');
    expect(skyPhaseAt(T0 + 7 * HOUR, snap)).toBe('dawn');
  });

  it('日の入りの前後30分は夕焼け', () => {
    const snap = snapshot({ observedAt: T0 + 17 * HOUR, isDay: true });
    expect(skyPhaseAt(T0 + 16 * HOUR + 30 * MIN, snap)).toBe('dusk');
    expect(skyPhaseAt(T0 + 17 * HOUR + 30 * MIN, snap)).toBe('dusk');
  });

  it('それ以外は is_day で昼か夜かを決める', () => {
    expect(skyPhaseAt(T0 + 12 * HOUR, snapshot({ isDay: true }))).toBe('day');
    expect(skyPhaseAt(T0 + 12 * HOUR, snapshot({ isDay: false }))).toBe('night');
  });

  it('取得した時刻から離れた時刻は、日の出・日の入りのどちらの後かで決める（閉じている間の到着など）', () => {
    // 昼に取得した天気で、夜中の時刻を判定する
    const snap = snapshot({ observedAt: T0 + 12 * HOUR, isDay: true });
    expect(skyPhaseAt(T0 + 22 * HOUR, snap)).toBe('night');
    expect(skyPhaseAt(T0 + 3 * HOUR, snap)).toBe('night');
    expect(skyPhaseAt(T0 + 10 * HOUR, snapshot({ observedAt: T0 + 22 * HOUR, isDay: false }))).toBe('day');
  });

  it('日の出・日の入りがわからない（白夜・極夜など）ときは is_day を使う', () => {
    const snap = snapshot({ sunrises: [], sunsets: [Number.NaN], isDay: false, observedAt: T0 });
    expect(skyPhaseAt(T0 + 12 * HOUR, snap)).toBe('night');
  });

  it('日の出と日の入りが両方近いときは、近いほうにする', () => {
    const snap = snapshot({ sunrises: [T0 + 10 * HOUR], sunsets: [T0 + 10 * HOUR + 40 * MIN] });
    expect(skyPhaseAt(T0 + 10 * HOUR + 10 * MIN, snap)).toBe('dawn');
    expect(skyPhaseAt(T0 + 10 * HOUR + 30 * MIN, snap)).toBe('dusk');
  });
});

describe('天気を取るタイミング（作業開始時・15分ごと。SPEC §12.1）', () => {
  const start = T0 + 9 * HOUR;

  it('この作業でまだ取っていなければ取る（作業開始時）', () => {
    expect(shouldFetchWeather({ now: start, sessionStartAt: start, lastFetchedAt: null, lastTriedAt: null })).toBe(true);
    expect(
      shouldFetchWeather({ now: start + 1000, sessionStartAt: start, lastFetchedAt: start - 5 * MIN, lastTriedAt: start - 5 * MIN }),
    ).toBe(true);
  });

  it('取ってから15分たつまでは取らない。15分たったら取る', () => {
    const fetched = start + MIN;
    const base = { sessionStartAt: start, lastFetchedAt: fetched, lastTriedAt: fetched };
    expect(shouldFetchWeather({ ...base, now: fetched + 14 * MIN })).toBe(false);
    expect(shouldFetchWeather({ ...base, now: fetched + 15 * MIN })).toBe(true);
  });

  it('取れなかった（通信できない）ときも、15分は試し直さない', () => {
    const tried = start + MIN;
    const base = { sessionStartAt: start, lastFetchedAt: null, lastTriedAt: tried };
    expect(shouldFetchWeather({ ...base, now: tried + 5 * MIN })).toBe(false);
    expect(shouldFetchWeather({ ...base, now: tried + 15 * MIN })).toBe(true);
  });

  it('前の作業で試したことは、新しい作業の開始を止めない', () => {
    expect(
      shouldFetchWeather({ now: start, sessionStartAt: start, lastFetchedAt: null, lastTriedAt: start - MIN }),
    ).toBe(true);
  });
});

describe('Open-Meteo への問い合わせ', () => {
  it('取る項目・時刻の形式・場所が URL に入る', () => {
    const url = new URL(forecastUrl([{ lat: 37.56661, lon: 126.97839 }]));
    expect(url.origin + url.pathname).toBe('https://api.open-meteo.com/v1/forecast');
    expect(url.searchParams.get('latitude')).toBe('37.567');
    expect(url.searchParams.get('longitude')).toBe('126.978');
    expect(url.searchParams.get('current')).toBe('weather_code,temperature_2m,is_day');
    expect(url.searchParams.get('daily')).toBe('sunrise,sunset');
    expect(url.searchParams.get('timezone')).toBe('auto');
    expect(url.searchParams.get('timeformat')).toBe('unixtime');
  });

  it('何か所かまとめて問い合わせるときは、カンマで区切る', () => {
    const url = new URL(
      forecastUrl([
        { lat: 1, lon: 2 },
        { lat: -3.5, lon: -4.25 },
      ]),
    );
    expect(url.searchParams.get('latitude')).toBe('1,-3.5');
    expect(url.searchParams.get('longitude')).toBe('2,-4.25');
    expect(url.searchParams.get('timezone')).toBe('auto,auto');
  });
});

describe('Open-Meteo の答えの読み取り', () => {
  const seoul = {
    latitude: 37.55,
    longitude: 127,
    utc_offset_seconds: 32400,
    timezone: 'Asia/Seoul',
    current: { time: 1796360400, interval: 900, weather_code: 3, temperature_2m: 4.2, is_day: 1 },
    daily: { time: [1, 2, 3], sunrise: [1796340000, 1796426400, null], sunset: [1796376000, 1796462400, 1796548800] },
  };

  it('1か所の答えを読み取る（時刻はミリ秒にする）', () => {
    expect(parseForecast(seoul, 1, 5000)).toEqual([
      {
        latitude: 37.55,
        longitude: 127,
        fetchedAt: 5000,
        observedAt: 1796360400000,
        weatherCode: 3,
        temperatureC: 4.2,
        isDay: true,
        utcOffsetSec: 32400,
        sunrises: [1796340000000, 1796426400000],
        sunsets: [1796376000000, 1796462400000, 1796548800000],
      },
    ]);
  });

  it('何か所かの答え（配列）を、問い合わせた順に読み取る', () => {
    const night = { ...seoul, current: { ...seoul.current, is_day: 0 } };
    const result = parseForecast([seoul, night], 2, 0);
    expect(result.map((r) => r?.isDay)).toEqual([true, false]);
  });

  it('おかしな答え・エラーの答えは null にする（アプリを止めない）', () => {
    expect(parseForecast({ error: true, reason: 'x' }, 1, 0)).toEqual([null]);
    expect(parseForecast({ error: true, reason: 'x' }, 2, 0)).toEqual([null, null]);
    expect(parseForecast(null, 1, 0)).toEqual([null]);
    expect(parseForecast({ ...seoul, current: { ...seoul.current, weather_code: 'x' } }, 1, 0)).toEqual([null]);
    expect(parseForecast([seoul], 2, 0)).toEqual([null, null]);
  });

  it('日の出・日の入りがなくても、ほかの値は読み取る', () => {
    const { daily: _daily, ...noDaily } = seoul;
    expect(parseForecast(noDaily, 1, 0)[0]).toMatchObject({ sunrises: [], sunsets: [], weatherCode: 3 });
  });
});
