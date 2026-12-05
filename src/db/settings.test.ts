import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from './db';
import { getMapView, setMapView } from './settings';
import { scaleExtent } from '../lib/mapGesture';

beforeEach(async () => {
  await db.delete();
  await db.open();
});

describe('地図の見え方の保存（settings の mapView。DESIGN.md §11.2）', () => {
  it('まだ保存していなければ null（「区間」の大きさで、追いかけて始める）', async () => {
    expect(await getMapView()).toBeNull();
  });

  it('拡大率と「追いかける」かどうかを保存し、読み直せる', async () => {
    await setMapView({ k: 42.5, follow: false });
    expect(await getMapView()).toEqual({ k: 42.5, follow: false });
    await setMapView({ k: 3, follow: true });
    expect(await getMapView()).toEqual({ k: 3, follow: true });
  });

  it('古い mapZoomLevel があっても壊れない（読み込んだら捨てる）', async () => {
    await db.settings.put({ key: 'mapZoomLevel', value: 'close' });
    expect(await getMapView()).toBeNull();
    expect(await db.settings.get('mapZoomLevel')).toBeUndefined();
  });

  it('保存した値がおかしければ null。拡大率は範囲の中にする', async () => {
    await db.settings.put({ key: 'mapView', value: 'segment' });
    expect(await getMapView()).toBeNull();
    await db.settings.put({ key: 'mapView', value: { k: 1e9, follow: true } });
    expect(await getMapView()).toEqual({ k: scaleExtent()[1], follow: true });
  });
});

describe('文字の大きさの保存（DESIGN.md §11.3）', () => {
  it('まだ選んでいなければ「ふつう」。選んだら覚えておく', async () => {
    const { getTextScale, setTextScale } = await import('./settings');
    expect(await getTextScale()).toBe('normal');
    await setTextScale('xlarge');
    expect(await getTextScale()).toBe('xlarge');
  });

  it('保存した値がおかしければ「ふつう」に戻す', async () => {
    const { getTextScale } = await import('./settings');
    await db.settings.put({ key: 'textScale', value: 1.3 });
    expect(await getTextScale()).toBe('normal');
  });
});

describe('前回の作業の設定と、画面を消さない設定（DESIGN.md §4.1・§3.4）', () => {
  it('前回の作業の設定：まだなければ null、保存したら読める', async () => {
    const { getLastStart, setLastStart } = await import('./settings');
    expect(await getLastStart()).toBeNull();
    await setLastStart({ mode: 'countdown', minutes: 25, tagId: 3 });
    expect(await getLastStart()).toEqual({ mode: 'countdown', minutes: 25, tagId: 3 });
  });

  it('作業中は画面を消さない：最初はオン。オフにしたら覚えておく', async () => {
    const { getKeepScreenOn, setKeepScreenOn } = await import('./settings');
    expect(await getKeepScreenOn()).toBe(true);
    await setKeepScreenOn(false);
    expect(await getKeepScreenOn()).toBe(false);
    await setKeepScreenOn(true);
    expect(await getKeepScreenOn()).toBe(true);
  });
});

describe('旅だよりで出し終えたできごと（DESIGN.md §6.2）', () => {
  it('その作業のものだけを返す（ほかの作業のもの・壊れた値は空）', async () => {
    const { getTickerSeen, setTickerSeen } = await import('./settings');
    expect(await getTickerSeen(1000)).toEqual([]);
    await setTickerSeen(1000, ['arr:1000:0', 'cross:1000:0']);
    expect(await getTickerSeen(1000)).toEqual(['arr:1000:0', 'cross:1000:0']);
    expect(await getTickerSeen(2000)).toEqual([]);
  });
});
