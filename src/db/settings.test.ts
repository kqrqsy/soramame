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
