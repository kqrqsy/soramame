import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from './db';
import { getMapZoomLevel, setMapZoomLevel } from './settings';

beforeEach(async () => {
  await db.delete();
  await db.open();
});

describe('地図の段階の保存（SPEC §13.2）', () => {
  it('まだ選んでいなければ「区間」', async () => {
    expect(await getMapZoomLevel()).toBe('segment');
  });

  it('選んだ段階を覚えておく', async () => {
    await setMapZoomLevel('close');
    expect(await getMapZoomLevel()).toBe('close');
    await setMapZoomLevel('world');
    expect(await getMapZoomLevel()).toBe('world');
  });

  it('保存した値が段階でなければ（古い値・壊れた値）、「区間」に戻す', async () => {
    await db.settings.put({ key: 'mapZoomLevel', value: 'zoom-9' });
    expect(await getMapZoomLevel()).toBe('segment');
    await db.settings.put({ key: 'mapZoomLevel', value: 3 });
    expect(await getMapZoomLevel()).toBe('segment');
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
