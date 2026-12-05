import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { souvenirFor } from '../data/souvenirData';
import type { LatLon } from '../lib/geo';
import type { WeatherFetcher } from '../lib/weatherApi';
import type { WeatherSnapshot } from '../lib/weather';
import { equipFrame } from './auraRepo';
import { registerCharacter, setCurrentCharacterId } from './characterRepo';
import { db } from './db';
import {
  fillPendingPostcards,
  loadLastWeather,
  markArrivalsShown,
  recordArrivals,
  refreshWeatherAt,
} from './weatherRepo';

const MIN = 60 * 1000;
const HOUR = 60 * MIN;
const T0 = new Date(2026, 11, 4, 9, 0).getTime();

function snap(point: LatLon, over: Partial<WeatherSnapshot> = {}): WeatherSnapshot {
  return {
    latitude: point.lat,
    longitude: point.lon,
    fetchedAt: T0,
    observedAt: T0,
    weatherCode: 61,
    temperatureC: 8,
    isDay: true,
    utcOffsetSec: 9 * 3600,
    sunrises: [T0 - 2 * HOUR],
    sunsets: [T0 + 8 * HOUR],
    ...over,
  };
}

/** 呼ばれた回数と場所を覚える、にせものの天気の取得 */
function fakeFetcher(fail = false) {
  const calls: LatLon[][] = [];
  const fetcher: WeatherFetcher = async (points) => {
    calls.push([...points]);
    return points.map((p) => (fail ? null : snap(p)));
  };
  return { fetcher, calls };
}

beforeEach(async () => {
  await db.delete();
  await db.open();
});

describe('いまいる場所の天気（作業開始時・15分ごと）', () => {
  it('取れたら「最後に取った天気」として保存する', async () => {
    const { fetcher, calls } = fakeFetcher();
    expect(await loadLastWeather()).toBeNull();
    expect(await refreshWeatherAt({ lat: 35, lon: 139 }, fetcher)).toBe(true);
    expect(calls).toEqual([[{ lat: 35, lon: 139 }]]);
    expect(await loadLastWeather()).toMatchObject({ latitude: 35, longitude: 139, weatherCode: 61 });
  });

  it('取れなかったら、前に取った天気をそのまま残す（SPEC §12.1）', async () => {
    await refreshWeatherAt({ lat: 35, lon: 139 }, fakeFetcher().fetcher);
    expect(await refreshWeatherAt({ lat: 1, lon: 2 }, fakeFetcher(true).fetcher)).toBe(false);
    expect(await loadLastWeather()).toMatchObject({ latitude: 35 });
  });
});

describe('作業中に首都に着いたとき（首都到着時）', () => {
  const seoul = { index: 0, capitalId: 'kr-seoul', lap: 1, at: T0 + 30 * MIN };
  const beijing = { index: 1, capitalId: 'cn-beijing', lap: 1, at: T0 + 90 * MIN };

  it('着いた首都を覚え、その首都の天気をまとめて1回で取る', async () => {
    const { fetcher, calls } = fakeFetcher();
    await recordArrivals(T0, [seoul, beijing], fetcher);
    expect(calls).toHaveLength(1);
    expect(calls[0]).toHaveLength(2);
    const rows = await db.pendingArrivals.orderBy('key').toArray();
    expect(rows.map((r) => [r.index, r.capitalId, r.status, r.shown])).toEqual([
      [0, 'kr-seoul', 'ok', false],
      [1, 'cn-beijing', 'ok', false],
    ]);
    expect(rows[0]!.key).toBe(`${T0}:0`);
  });

  it('最後に着いた首都の天気を、いまの天気にする', async () => {
    const { fetcher } = fakeFetcher();
    await recordArrivals(T0, [seoul, beijing], fetcher);
    const last = await loadLastWeather();
    const rows = await db.pendingArrivals.orderBy('key').toArray();
    expect(last).toEqual(rows[1]!.weather);
  });

  it('同じ到着を2回渡しても、天気は1回しか取らない', async () => {
    const { fetcher, calls } = fakeFetcher();
    await recordArrivals(T0, [seoul], fetcher);
    await recordArrivals(T0, [seoul, beijing], fetcher);
    expect(calls).toHaveLength(2);
    expect(calls[1]).toHaveLength(1);
    expect(await db.pendingArrivals.count()).toBe(2);
  });

  it('天気を取れなかったときは「取れなかった」と覚える（アプリは止めない）', async () => {
    await recordArrivals(T0, [seoul], fakeFetcher(true).fetcher);
    const row = await db.pendingArrivals.get(`${T0}:0`);
    expect(row).toMatchObject({ status: 'failed', weather: null });
    expect(await loadLastWeather()).toBeNull();
  });

  it('着いた首都を覚えるときに、その国のおみやげを引いておく（SPEC §10）', async () => {
    await recordArrivals(T0, [seoul, beijing], fakeFetcher().fetcher, () => 0.6); // ★2
    const rows = await db.pendingArrivals.orderBy('key').toArray();
    // 確認できていない（verified: false の）おみやげは「準備中」（souvenirId が null）になる
    expect(rows[0]!.souvenir).toEqual({ star: 2, souvenirId: souvenirFor('KR', 2)?.id ?? null });
    expect(rows[1]!.souvenir).toEqual({ star: 2, souvenirId: souvenirFor('CN', 2)?.id ?? null });
  });

  it('同じ到着を2回渡しても、おみやげは引き直さない', async () => {
    await recordArrivals(T0, [seoul], fakeFetcher().fetcher, () => 0.1);
    await recordArrivals(T0, [seoul], fakeFetcher().fetcher, () => 0.95);
    expect((await db.pendingArrivals.get(`${T0}:0`))?.souvenir?.star).toBe(1);
  });

  it('着いた首都を覚えるときに、そのとき使っているキャラを覚える（ハガキに描く。SPEC §14.2）', async () => {
    await recordArrivals(T0, [seoul], fakeFetcher().fetcher);
    expect((await db.pendingArrivals.get(`${T0}:0`))?.characterId).toBeNull();

    const flying = new Blob(['flying'], { type: 'image/png' });
    const registered = await registerCharacter({ name: 'まめ', images: { flying, resting: null, arrival: null, icon: null } }, T0);
    if (!registered.ok) throw new Error('登録できなかった');
    await recordArrivals(T0, [beijing], fakeFetcher().fetcher);
    expect((await db.pendingArrivals.get(`${T0}:1`))?.characterId).toBe(registered.id);

    // あとでキャラを切り替えても、覚えたキャラは変わらない
    await setCurrentCharacterId(null);
    await recordArrivals(T0, [seoul, beijing], fakeFetcher().fetcher);
    expect((await db.pendingArrivals.get(`${T0}:1`))?.characterId).toBe(registered.id);
  });

  it('着いた首都を覚えるときに、そのとき装備している枠を覚える（差出人の印に描く。DESIGN-UPDATE-3 §4.2）', async () => {
    await recordArrivals(T0, [seoul], fakeFetcher().fetcher);
    expect((await db.pendingArrivals.get(`${T0}:0`))?.frameId).toBeNull();

    await db.frames.put({ id: 'frame-compass', obtainedAt: T0, count: 1 });
    await equipFrame('frame-compass');
    await recordArrivals(T0, [beijing], fakeFetcher().fetcher);
    expect((await db.pendingArrivals.get(`${T0}:1`))?.frameId).toBe('frame-compass');

    // あとで枠を外しても、覚えた枠は変わらない
    await equipFrame(null);
    await recordArrivals(T0, [seoul, beijing], fakeFetcher().fetcher);
    expect((await db.pendingArrivals.get(`${T0}:1`))?.frameId).toBe('frame-compass');
  });

  it('ハガキを出し終えた印を付けられる', async () => {
    await recordArrivals(T0, [seoul, beijing], fakeFetcher().fetcher);
    await markArrivalsShown([`${T0}:0`]);
    const rows = await db.pendingArrivals.orderBy('key').toArray();
    expect(rows.map((r) => r.shown)).toEqual([true, false]);
  });
});

describe('作業を終えたあとに、天気のないハガキの天気を取る（処理した時点の天気。SPEC §14.2）', () => {
  it('まだ取っていないハガキだけ、まとめて取る', async () => {
    await db.postcards.bulkAdd([
      { capitalId: 'kr-seoul', at: T0, lap: 1, weatherStatus: 'pending', weather: null },
      { capitalId: 'cn-beijing', at: T0 + HOUR, lap: 1, weatherStatus: 'failed', weather: null },
    ]);
    const { fetcher, calls } = fakeFetcher();
    await fillPendingPostcards(fetcher);
    expect(calls).toHaveLength(1);
    expect(calls[0]).toHaveLength(1);
    const cards = await db.postcards.orderBy('at').toArray();
    expect(cards[0]).toMatchObject({ weatherStatus: 'ok', weather: { weatherCat: 'rain', tempC: 8 } });
    expect(cards[1]).toMatchObject({ weatherStatus: 'failed', weather: null });
  });

  it('取れなかったら「天気不明」にして、何度も取り直さない', async () => {
    await db.postcards.add({ capitalId: 'kr-seoul', at: T0, lap: 1, weatherStatus: 'pending', weather: null });
    await fillPendingPostcards(fakeFetcher(true).fetcher);
    expect((await db.postcards.toArray())[0]).toMatchObject({ weatherStatus: 'failed', weather: null });
    const again = fakeFetcher();
    await fillPendingPostcards(again.fetcher);
    expect(again.calls).toHaveLength(0);
  });

  it('首都のデータが見つからないハガキは、問い合わせずに「天気不明」にする', async () => {
    await db.postcards.add({ capitalId: 'xx-unknown', at: T0, lap: 1, weatherStatus: 'pending', weather: null });
    const { fetcher, calls } = fakeFetcher();
    await fillPendingPostcards(fetcher);
    expect(calls).toHaveLength(0);
    expect((await db.postcards.toArray())[0]).toMatchObject({ weatherStatus: 'failed' });
  });
});
