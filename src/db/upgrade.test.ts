import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { describe, expect, it } from 'vitest';
import { SoramameDB } from './db';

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
    expect(db.verno).toBe(7);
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
    db.close();
    await Dexie.delete('soramame');
  });
});
