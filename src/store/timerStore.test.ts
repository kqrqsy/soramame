import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '../db/db';
import { getLastCountdownMinutes } from '../db/settings';
import { loadTravelState } from '../db/travelRepo';
import { loadWallet } from '../db/walletRepo';
import { recordArrivals } from '../db/weatherRepo';
import { ROUTE } from '../data/world';
import { postcardWeatherAt } from '../lib/postcard';
import type { StartOptions } from '../lib/session';
import { activeMsForDistanceKm } from '../lib/travel';
import type { WeatherSnapshot } from '../lib/weather';
import { useTimerStore } from './timerStore';

const SEC = 1000;
const MIN = 60 * SEC;
const T0 = new Date(2026, 11, 4, 10, 0).getTime();

const stopwatchOptions: StartOptions = {
  mode: 'stopwatch',
  plannedSec: null,
  tagId: 1,
  tagNameSnapshot: '勉強',
  memo: '英単語',
};

const countdownOptions = (minutes: number): StartOptions => ({
  mode: 'countdown',
  plannedSec: minutes * 60,
  tagId: null,
  tagNameSnapshot: null,
  memo: '',
});

const store = () => useTimerStore.getState();

/** アプリを閉じて開き直したことにする（画面の状態だけ消して、保存したデータから読み直す） */
async function restartApp(now: number) {
  useTimerStore.setState({ loaded: false, active: null, result: null });
  await store().load(now);
}

beforeEach(async () => {
  await db.delete();
  await db.open();
  useTimerStore.setState({ loaded: false, active: null, result: null });
  await store().load(T0);
});

describe('初めて使うとき', () => {
  it('見本のタグ「勉強」「研究」「読書」が用意される', async () => {
    const tags = await db.tags.orderBy('order').toArray();
    expect(tags.map((t) => t.name)).toEqual(['勉強', '研究', '読書']);
  });

  it('カウントダウンのプリセット25分・50分が用意される', async () => {
    const presets = await db.countdownPresets.orderBy('order').toArray();
    expect(presets.map((p) => p.minutes)).toEqual([25, 50]);
  });
});

describe('実行中のセッションの保存と復元', () => {
  it('開始したセッションは、アプリを開き直しても復元される', async () => {
    await store().start(stopwatchOptions, T0);
    await restartApp(T0 + 30 * MIN);
    expect(store().active).toEqual({ ...stopwatchOptions, startAt: T0, pauses: [] });
  });

  it('一時停止・再開も保存され、復元される', async () => {
    await store().start(stopwatchOptions, T0);
    await store().pause(T0 + 10 * MIN);
    await restartApp(T0 + 20 * MIN);
    expect(store().active?.pauses).toEqual([{ startAt: T0 + 10 * MIN, endAt: null }]);

    await store().resume(T0 + 25 * MIN);
    await restartApp(T0 + 26 * MIN);
    expect(store().active?.pauses).toEqual([{ startAt: T0 + 10 * MIN, endAt: T0 + 25 * MIN }]);
  });

  it('実行中にもう一度開始しても、最初のセッションのまま', async () => {
    await store().start(stopwatchOptions, T0);
    await store().start(countdownOptions(25), T0 + 5 * MIN);
    expect(store().active?.startAt).toBe(T0);
    expect(store().active?.mode).toBe('stopwatch');
  });
});

describe('セッションの終了と記録', () => {
  it('1分以上なら記録され、実行中のセッションは消える', async () => {
    await store().start(stopwatchOptions, T0);
    await store().pause(T0 + 10 * MIN);
    await store().resume(T0 + 15 * MIN);
    await store().finish(T0 + 40 * MIN);

    const sessions = await db.sessions.toArray();
    expect(sessions).toHaveLength(1);
    expect(sessions[0]).toMatchObject({
      startAt: T0,
      endAt: T0 + 40 * MIN,
      mode: 'stopwatch',
      activeSec: 35 * 60,
      tagId: 1,
      tagNameSnapshot: '勉強',
      memo: '英単語',
    });
    expect(await db.activeSession.count()).toBe(0);
    expect(store().active).toBeNull();
    expect(store().result).toMatchObject({ recorded: true, activeSec: 35 * 60, countdownCompleted: false });
  });

  it('ほかのタブですでに終わっていたら、記録せず、結果も出さない', async () => {
    await store().start(stopwatchOptions, T0);
    // 別のタブで終了された（保存データから実行中のセッションが消えた）ことにする
    await db.activeSession.clear();
    await store().finish(T0 + 30 * MIN);

    expect(await db.sessions.count()).toBe(0);
    expect(store().active).toBeNull();
    expect(store().result).toBeNull();
  });

  it('1分未満なら記録しない', async () => {
    await store().start(stopwatchOptions, T0);
    await store().finish(T0 + 59 * SEC);

    expect(await db.sessions.count()).toBe(0);
    expect(await db.activeSession.count()).toBe(0);
    expect(store().result).toMatchObject({ recorded: false, activeSec: 59 });
  });
});

describe('カウントダウンの終了', () => {
  it('開始するとき、使った時間を「前回の時間」として保存する', async () => {
    await store().start(countdownOptions(40), T0);
    expect(await getLastCountdownMinutes()).toBe(40);
  });

  it('0になる前は終わらない', async () => {
    await store().start(countdownOptions(25), T0);
    await store().checkCountdown(T0 + 25 * MIN - 1);
    expect(store().active).not.toBeNull();
  });

  it('開いているときに0になったら、0になった時刻で記録して終わる', async () => {
    await store().start(countdownOptions(25), T0);
    await store().checkCountdown(T0 + 25 * MIN + 300);

    const sessions = await db.sessions.toArray();
    expect(sessions[0]).toMatchObject({ endAt: T0 + 25 * MIN, activeSec: 25 * 60, plannedSec: 25 * 60 });
    expect(store().active).toBeNull();
    expect(store().result).toMatchObject({
      recorded: true,
      countdownCompleted: true,
      finishedWhileAway: false,
      endAt: T0 + 25 * MIN,
    });
  });

  it('一時停止した分だけ、終わる時刻が遅くなる', async () => {
    await store().start(countdownOptions(25), T0);
    await store().pause(T0 + 5 * MIN);
    await store().checkCountdown(T0 + 60 * MIN);
    expect(store().active).not.toBeNull();

    await store().resume(T0 + 65 * MIN);
    await store().checkCountdown(T0 + 85 * MIN);
    expect(store().result).toMatchObject({ endAt: T0 + 85 * MIN, activeSec: 25 * 60 });
  });

  it('閉じている間に0になっていたら、開いたときに「終了時刻」までの分だけ記録する', async () => {
    await store().start(countdownOptions(25), T0);
    await restartApp(T0 + 3 * 60 * MIN);

    const sessions = await db.sessions.toArray();
    expect(sessions[0]).toMatchObject({ endAt: T0 + 25 * MIN, activeSec: 25 * 60 });
    expect(store().active).toBeNull();
    expect(store().result).toMatchObject({
      countdownCompleted: true,
      finishedWhileAway: true,
      endAt: T0 + 25 * MIN,
    });
  });

  it('同時に2回終了しようとしても、記録は1件だけ', async () => {
    await store().start(countdownOptions(25), T0);
    await Promise.all([store().checkCountdown(T0 + 25 * MIN), store().finish(T0 + 25 * MIN)]);
    expect(await db.sessions.count()).toBe(1);
  });
});

describe('旅の移動（SPEC §5.3・§5.5）', () => {
  /** 東京→ソウルの距離 */
  const firstKm = ROUTE.segments[0]!.km;

  it('初めて使うときは、東京で0km', async () => {
    expect(await loadTravelState()).toEqual({
      routeId: ROUTE.id,
      lap: 1,
      fromIndex: 0,
      progressKm: 0,
      totalKm: 0,
      lapStartIndex: 0,
    });
  });

  it('1時間作業すると1200km進み、着いた首都と時刻が記録に残る', async () => {
    await store().start(stopwatchOptions, T0);
    await store().finish(T0 + 60 * MIN);

    const arrival = { capitalId: 'kr-seoul', at: T0 + activeMsForDistanceKm(firstKm), lap: 1 };
    const [record] = await db.sessions.toArray();
    expect(record).toMatchObject({ distanceKm: 1200, arrivals: [arrival] });
    expect(await loadTravelState()).toMatchObject({ fromIndex: 1, totalKm: 1200 });
    expect((await loadTravelState()).progressKm).toBeCloseTo(1200 - firstKm, 6);
    expect(store().result).toMatchObject({ distanceKm: 1200, arrivals: [arrival], completedLaps: [] });
  });

  it('一時停止をはさむと、着いた時刻はその分だけ遅くなる', async () => {
    await store().start(stopwatchOptions, T0);
    await store().pause(T0 + 10 * MIN);
    await store().resume(T0 + 40 * MIN);
    await store().finish(T0 + 90 * MIN);

    const [record] = await db.sessions.toArray();
    expect(record!.arrivals![0]!.at).toBe(T0 + 30 * MIN + activeMsForDistanceKm(firstKm));
  });

  it('前回の続きから進む', async () => {
    await store().start(stopwatchOptions, T0);
    await store().finish(T0 + 30 * MIN);
    expect(await loadTravelState()).toMatchObject({ fromIndex: 0, progressKm: 600, totalKm: 600 });

    await store().start(stopwatchOptions, T0 + 2 * 60 * MIN);
    await store().finish(T0 + 2 * 60 * MIN + 30 * MIN);
    expect(await loadTravelState()).toMatchObject({ fromIndex: 1, totalKm: 1200 });
    const sessions = await db.sessions.orderBy('startAt').toArray();
    expect(sessions[0]!.arrivals).toEqual([]);
    expect(sessions[1]!.arrivals!.map((a) => a.capitalId)).toEqual(['kr-seoul']);
  });

  it('閉じている間に複数の首都を通過していたら、開いたときに通った順にすべて到着する', async () => {
    await store().start(countdownOptions(480), T0);
    await restartApp(T0 + 10 * 60 * MIN);

    const distanceKm = 480 * 20;
    // ルートの距離を先頭から足していき、480分（9600km）で着ける首都を求める
    const expected: string[] = [];
    let sum = 0;
    for (const segment of ROUTE.segments) {
      sum += segment.km;
      if (sum > distanceKm) break;
      expected.push(segment.to);
    }
    expect(expected.length).toBeGreaterThan(1);

    const [record] = await db.sessions.toArray();
    expect(record!.distanceKm).toBe(distanceKm);
    expect(record!.arrivals!.map((a) => a.capitalId)).toEqual(expected);
    const times = record!.arrivals!.map((a) => a.at);
    expect([...times].sort((a, b) => a - b)).toEqual(times);
    expect(times.every((t) => t > T0 && t <= T0 + 480 * MIN)).toBe(true);
    expect(store().result?.arrivals.map((a) => a.capitalId)).toEqual(expected);
  });

  it('1分未満のセッションでは進まない', async () => {
    await store().start(stopwatchOptions, T0);
    await store().finish(T0 + 59 * SEC);
    expect((await loadTravelState()).totalKm).toBe(0);
  });

  it('ほかのタブですでに終わっていたら、進まない', async () => {
    await store().start(stopwatchOptions, T0);
    await db.activeSession.clear();
    await store().finish(T0 + 60 * MIN);
    expect((await loadTravelState()).totalKm).toBe(0);
  });
});

describe('豆の獲得（SPEC §7.1）', () => {
  it('作業を終えると、移動の分（50kmごとに1粒）と到着の分（5粒）の豆がもらえる', async () => {
    await store().start(stopwatchOptions, T0);
    await store().finish(T0 + 60 * MIN); // 1200km 進んで、ソウルに着く

    const expected = { distance: 1200 / 50, arrival: 5, total: 1200 / 50 + 5 };
    expect(await loadWallet()).toEqual({ beans: expected.total, fragments: 0 });
    expect(store().result?.beans).toEqual(expected);
  });

  it('続けて作業すると、豆は足されていく', async () => {
    await store().start(stopwatchOptions, T0);
    await store().finish(T0 + 10 * MIN); // 200km
    await store().start(stopwatchOptions, T0 + 60 * MIN);
    await store().finish(T0 + 70 * MIN); // 400km
    expect((await loadWallet()).beans).toBe(8);
  });

  it('豆を数え始める前に進んでいた距離の端数は、持ち越す', async () => {
    await db.travel.put({ key: 'current', routeId: ROUTE.id, lap: 1, fromIndex: 0, progressKm: 1000, totalKm: 1040, lapStartIndex: 0 });
    await store().start(stopwatchOptions, T0);
    await store().finish(T0 + 3 * MIN); // 60km 進んで 1100km → 1050km と 1100km を越える
    expect((await loadWallet()).beans).toBe(2);
  });

  it('1分未満のセッションでは、豆はもらえない', async () => {
    await store().start(stopwatchOptions, T0);
    await store().finish(T0 + 59 * SEC);
    expect((await loadWallet()).beans).toBe(0);
  });
});

describe('到着ポストカード（SPEC §14.2）', () => {
  const firstKm = ROUTE.segments[0]!.km;
  const seoulAt = T0 + activeMsForDistanceKm(firstKm);
  const rain: WeatherSnapshot = {
    latitude: 37.57,
    longitude: 126.98,
    fetchedAt: seoulAt,
    observedAt: seoulAt,
    weatherCode: 63,
    temperatureC: 6.5,
    isDay: true,
    utcOffsetSec: 9 * 3600,
    sunrises: [],
    sunsets: [],
  };

  it('作業中に取った天気で、着いた首都のハガキを作る。作業中に覚えていた到着は消す', async () => {
    await store().start(stopwatchOptions, T0);
    await recordArrivals(T0, [{ index: 0, capitalId: 'kr-seoul', lap: 1, at: seoulAt }], async () => [rain]);
    await store().finish(T0 + 60 * MIN);

    const cards = await db.postcards.toArray();
    expect(cards).toEqual([
      {
        id: cards[0]!.id,
        capitalId: 'kr-seoul',
        at: seoulAt,
        lap: 1,
        weatherStatus: 'ok',
        weather: postcardWeatherAt(seoulAt, rain),
      },
    ]);
    expect(await db.pendingArrivals.count()).toBe(0);
  });

  it('作業中に天気を取っていない到着（閉じている間に着いたなど）は、あとで天気を取る印を付ける', async () => {
    await store().start(stopwatchOptions, T0);
    await store().finish(T0 + 60 * MIN);
    expect(await db.postcards.toArray()).toMatchObject([{ capitalId: 'kr-seoul', weatherStatus: 'pending', weather: null }]);
  });

  it('1分未満で記録しない作業では、ハガキを作らず、覚えていた到着も消す', async () => {
    // 前の作業で、ソウルの手前1kmまで来ていたことにする
    await db.travel.put({ key: 'current', routeId: ROUTE.id, lap: 1, fromIndex: 0, progressKm: firstKm - 1, totalKm: firstKm - 1, lapStartIndex: 0 });
    await store().start(stopwatchOptions, T0);
    await recordArrivals(T0, [{ index: 0, capitalId: 'kr-seoul', lap: 1, at: T0 + 3 * SEC }], async () => [rain]);
    await store().finish(T0 + 30 * SEC);
    expect(await db.postcards.count()).toBe(0);
    expect(await db.pendingArrivals.count()).toBe(0);
  });
});
