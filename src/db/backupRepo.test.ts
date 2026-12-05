import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { BACKUP_APP, BACKUP_FORMAT, parseBackup } from '../lib/backup';
import { exportBackup, importBackup } from './backupRepo';
import { ACTIVE_SESSION_KEY, db, TRAVEL_KEY, WALLET_KEY } from './db';

beforeEach(async () => {
  await db.delete();
  await db.open();
});

function image(bytes: number[]): Blob {
  return new Blob([new Uint8Array(bytes)], { type: 'image/png' });
}

/** 確かめ用のデータを入れる */
async function seed() {
  await db.sessions.add({
    startAt: 1000,
    endAt: 61_000,
    mode: 'stopwatch',
    plannedSec: null,
    pauses: [],
    activeSec: 60,
    tagId: 1,
    tagNameSnapshot: '勉強',
    memo: 'バックアップの確認',
    distanceKm: 20,
    arrivals: [],
    routeId: 'world-1',
  });
  await db.travel.put({ key: TRAVEL_KEY, routeId: 'world-1', lap: 1, fromIndex: 3, progressKm: 12.5, totalKm: 9000, lapStartIndex: 0 });
  await db.wallet.put({ key: WALLET_KEY, beans: 123, fragments: 45 });
  await db.auras.put({ id: 'stardust', obtainedAt: 500, count: 2 });
  await db.settings.put({ key: 'equippedAuraId', value: 'stardust' });
  await db.frames.put({ id: 'frame-cloud', obtainedAt: 600, count: 1 });
  await db.settings.put({ key: 'equippedFrameId', value: 'frame-cloud' });
  await db.characters.add({
    name: 'ひとり目',
    images: { flying: image([1, 2, 3]), resting: null, arrival: image([9, 8]), icon: null },
    registeredAt: 100,
    unlockedAt: 100,
    unlockCost: 0,
  });
}

describe('バックアップの書き出し（SPEC §19）', () => {
  it('このアプリの印・データベースの版・書き出した時刻と、表ごとの中身が入る', async () => {
    await seed();
    const file = await exportBackup(5000);
    expect(file).toMatchObject({ app: BACKUP_APP, format: BACKUP_FORMAT, dbVersion: db.verno, exportedAt: 5000 });
    expect(file.tables.sessions).toHaveLength(1);
    expect(file.tables.wallet).toEqual([{ key: WALLET_KEY, beans: 123, fragments: 45 }]);
    // 見本のタグ（3つ）も入る
    expect(file.tables.tags).toHaveLength(3);
    // キャラの画像は文字になっていて、JSON にできる
    expect(() => JSON.stringify(file)).not.toThrow();
    expect(JSON.stringify(file.tables.characters)).not.toContain('{}');
  });

  it('持っているアイコン枠（frames）と、装備中の枠も入る（DESIGN-UPDATE-2 §7）', async () => {
    await seed();
    const file = await exportBackup(5000);
    expect(file.tables.frames).toEqual([{ id: 'frame-cloud', obtainedAt: 600, count: 1 }]);
    expect(file.tables.settings).toContainEqual({ key: 'equippedFrameId', value: 'frame-cloud' });
  });

  it('作業中の状態（activeSession）は書き出さない', async () => {
    const file = await exportBackup(5000);
    expect(file.tables).not.toHaveProperty('activeSession');
  });
});

describe('バックアップの読み込み（いまのデータを置きかえる）', () => {
  it('書き出したファイルを読み込むと、同じデータに戻る（キャラの画像も）', async () => {
    await seed();
    const file = JSON.parse(JSON.stringify(await exportBackup(5000)));

    // 書き出したあとに、データが変わったとする
    await db.wallet.put({ key: WALLET_KEY, beans: 0, fragments: 0 });
    await db.sessions.clear();
    await db.characters.clear();
    await db.auras.put({ id: 'confetti', obtainedAt: 900, count: 1 });

    expect(await importBackup(file)).toEqual({ ok: true });
    expect(await db.wallet.get(WALLET_KEY)).toEqual({ key: WALLET_KEY, beans: 123, fragments: 45 });
    expect((await db.sessions.toArray()).map((s) => s.memo)).toEqual(['バックアップの確認']);
    expect((await db.auras.toArray()).map((a) => a.id)).toEqual(['stardust']);
    expect(await db.travel.get(TRAVEL_KEY)).toMatchObject({ fromIndex: 3, progressKm: 12.5, totalKm: 9000 });

    const [character] = await db.characters.toArray();
    expect(character?.name).toBe('ひとり目');
    expect(character?.images.resting).toBeNull();
    expect(new Uint8Array(await character!.images.flying.arrayBuffer())).toEqual(new Uint8Array([1, 2, 3]));
    expect(new Uint8Array(await character!.images.arrival!.arrayBuffer())).toEqual(new Uint8Array([9, 8]));
  });

  it('番号（id）はそのまま戻るので、記録とタグ・ハガキとキャラのつながりが切れない', async () => {
    await seed();
    const before = await db.characters.toArray();
    const file = JSON.parse(JSON.stringify(await exportBackup(5000)));
    await db.characters.clear();
    await db.characters.add({ ...before[0]!, id: undefined, name: 'べつの人' });
    await importBackup(file);
    expect((await db.characters.toArray()).map((c) => [c.id, c.name])).toEqual([[before[0]!.id, 'ひとり目']]);
  });

  it('ファイルにない表は、空になる（前の版のアプリで書き出したファイルのため）', async () => {
    await seed();
    const file = JSON.parse(JSON.stringify(await exportBackup(5000)));
    delete file.tables.characters;
    await importBackup(file);
    expect(await db.characters.count()).toBe(0);
    expect(await db.sessions.count()).toBe(1);
  });

  it('書き出したファイルを読み込むと、持っている枠と装備中の枠も戻る', async () => {
    await seed();
    const file = JSON.parse(JSON.stringify(await exportBackup(5000)));
    await db.frames.clear();
    await db.settings.put({ key: 'equippedFrameId', value: null });
    await importBackup(file);
    expect(await db.frames.toArray()).toEqual([{ id: 'frame-cloud', obtainedAt: 600, count: 1 }]);
    expect((await db.settings.get('equippedFrameId'))?.value).toBe('frame-cloud');
  });

  it('版7のアプリで書き出したファイル（frames がない）も読み込める。枠は0のまま、オーラは戻る', async () => {
    await seed();
    const file = JSON.parse(JSON.stringify(await exportBackup(5000)));
    file.dbVersion = 7;
    delete file.tables.frames;
    file.tables.settings = file.tables.settings.filter((row: { key: string }) => row.key !== 'equippedFrameId');
    expect(parseBackup(JSON.stringify(file), db.verno).ok).toBe(true);
    expect(await importBackup(file)).toEqual({ ok: true });
    expect(await db.frames.count()).toBe(0);
    expect((await db.auras.toArray()).map((a) => a.id)).toEqual(['stardust']);
    expect(await db.settings.get('equippedFrameId')).toBeUndefined();
  });

  it('作業中は読み込まない（作業中の状態が消えないように）', async () => {
    await seed();
    const file = JSON.parse(JSON.stringify(await exportBackup(5000)));
    await db.wallet.put({ key: WALLET_KEY, beans: 1, fragments: 1 });
    await db.activeSession.put({
      key: ACTIVE_SESSION_KEY,
      startAt: 1,
      mode: 'stopwatch',
      plannedSec: null,
      pauses: [],
      tagId: null,
      tagNameSnapshot: null,
      memo: '',
    });
    expect(await importBackup(file)).toEqual({ ok: false, error: 'working' });
    expect(await db.wallet.get(WALLET_KEY)).toMatchObject({ beans: 1 });
  });

  it('途中で失敗したら、何も変えない（いまのデータは残る）', async () => {
    await seed();
    const file = JSON.parse(JSON.stringify(await exportBackup(5000)));
    // キー（key）のない行は保存できない
    file.tables.wallet = [{ beans: 999 }];
    await expect(importBackup(file)).rejects.toThrow();
    expect(await db.wallet.get(WALLET_KEY)).toMatchObject({ beans: 123 });
    expect(await db.sessions.count()).toBe(1);
  });
});
