import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { ROUTE } from '../data/world';
import { db, TRAVEL_KEY } from './db';
import { loadTravelState } from './travelRepo';

beforeEach(async () => {
  await db.delete();
  await db.open();
});

describe('旅の進み具合（SPEC §5.2・§19 travel）', () => {
  it('まだ保存していなければ、いまのルートの東京・0km から', async () => {
    expect(await loadTravelState()).toEqual({
      routeId: ROUTE.id,
      lap: 1,
      fromIndex: 0,
      progressKm: 0,
      totalKm: 0,
      lapStartIndex: 0,
    });
  });

  it('いまのルートの進み具合は、そのまま読む', async () => {
    const saved = { routeId: ROUTE.id, lap: 2, fromIndex: 5, progressKm: 120, totalKm: 9000, lapStartIndex: 0 };
    await db.travel.put({ ...saved, key: TRAVEL_KEY });
    expect(await loadTravelState()).toEqual(saved);
  });

  it('前のルート（アジアのルート）の進み具合なら、全世界のルートの東京・0km・1周目からやり直す。これまでの合計の距離は残す（豆の数え方に使うため）', async () => {
    await db.travel.put({ key: TRAVEL_KEY, routeId: 'asia-1', lap: 2, fromIndex: 7, progressKm: 300, totalKm: 40000, lapStartIndex: 0 });
    expect(await loadTravelState()).toEqual({
      routeId: ROUTE.id,
      lap: 1,
      fromIndex: 0,
      progressKm: 0,
      totalKm: 40000,
      lapStartIndex: 0,
    });
  });
});
