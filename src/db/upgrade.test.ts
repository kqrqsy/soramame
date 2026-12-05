import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { describe, expect, it } from 'vitest';
import { SoramameDB, WALLET_KEY } from './db';

describe('データベースの版上げ（フェーズ1 → 最新）', () => {
  it('フェーズ1で保存した記録・タグは残り、旅・財布・オーラ・ハガキ・おみやげ・週のリザルト・キャラの表が増える', async () => {
    // フェーズ1のときの形（version 1）で、記録とタグを保存しておく
    const old = new Dexie('soramame');
    old.version(1).stores({
      sessions: '++id, startAt, endAt',
      tags: '++id, order',
      countdownPresets: '++id, order',
      activeSession: 'key',
      settings: 'key',
    });
    await old.open();
    await old.table('tags').add({ name: '勉強', color: '#4a9fd8', order: 0, deletedAt: null });
    await old.table('sessions').add({ startAt: 1, endAt: 2, pauses: [], activeSec: 3600, mode: 'stopwatch' });
    old.close();

    // 新しいアプリで開く
    const db = new SoramameDB();
    await db.open();
    expect(db.verno).toBe(8);
    expect(await db.sessions.count()).toBe(1);
    expect((await db.tags.toArray()).map((t) => t.name)).toEqual(['勉強']);
    expect(await db.travel.count()).toBe(0);
    expect(await db.wallet.count()).toBe(0);
    expect(await db.auras.count()).toBe(0);
    expect(await db.postcards.count()).toBe(0);
    expect(await db.pendingArrivals.count()).toBe(0);
    expect(await db.souvenirs.count()).toBe(0);
    expect(await db.weekResults.count()).toBe(0);
    expect(await db.characters.count()).toBe(0);
    expect(await db.frames.count()).toBe(0);
    db.close();
    await Dexie.delete('soramame');
  });
});

describe('データベースの版上げ（版7 → 版8。DESIGN-UPDATE-2 §7）', () => {
  it('版7のオーラ・豆・かけら・装備・記録・ハガキ・キャラは残り、アイコン枠の表（frames）が空で増える', async () => {
    // 版7のときの形で、いろいろ保存しておく
    const old = new Dexie('soramame');
    old.version(7).stores({
      sessions: '++id, startAt, endAt',
      tags: '++id, order',
      countdownPresets: '++id, order',
      activeSession: 'key',
      settings: 'key',
      travel: 'key',
      wallet: 'key',
      auras: 'id',
      postcards: '++id, at, capitalId, weatherStatus',
      pendingArrivals: 'key, sessionStartAt',
      souvenirs: 'id',
      weekResults: 'weekKey',
      characters: '++id, registeredAt',
    });
    await old.open();
    await old.table('wallet').put({ key: WALLET_KEY, beans: 1234, fragments: 56 });
    await old.table('auras').bulkPut([
      { id: 'cherry-blossoms', obtainedAt: 10, count: 2 },
      { id: 'ofuda', obtainedAt: 20, count: 1 },
    ]);
    await old.table('settings').put({ key: 'equippedAuraId', value: 'ofuda' });
    await old.table('sessions').add({ startAt: 1, endAt: 2, pauses: [], activeSec: 3600, mode: 'stopwatch' });
    await old.table('postcards').add({ capitalId: 'jp', at: 5, lap: 0, weatherStatus: 'ok', weather: null, characterId: 1 });
    await old.table('characters').add({ name: 'テスト', registeredAt: 3 });
    old.close();

    const db = new SoramameDB();
    await db.open();
    expect(db.verno).toBe(8);
    expect(await db.wallet.get(WALLET_KEY)).toEqual({ key: WALLET_KEY, beans: 1234, fragments: 56 });
    expect((await db.auras.toArray()).map((a) => [a.id, a.count])).toEqual([
      ['cherry-blossoms', 2],
      ['ofuda', 1],
    ]);
    expect((await db.settings.get('equippedAuraId'))?.value).toBe('ofuda');
    expect(await db.sessions.count()).toBe(1);
    expect(await db.postcards.count()).toBe(1);
    expect(await db.characters.count()).toBe(1);
    expect(await db.frames.count()).toBe(0);
    expect(await db.settings.get('equippedFrameId')).toBeUndefined();
    db.close();
    await Dexie.delete('soramame');
  });
});
