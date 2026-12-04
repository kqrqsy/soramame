import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  deleteCharacter,
  getCurrentCharacterId,
  loadUnlockCount,
  registerCharacter,
  setCurrentCharacterId,
  unlockCharacter,
  updateCharacter,
} from './characterRepo';
import { db } from './db';
import { loadWallet, saveWallet } from './walletRepo';

/** 確かめ用の画像（中身は何でもよい） */
function image(label: string): Blob {
  return new Blob([label], { type: 'image/png' });
}

function input(name: string) {
  return { name, images: { flying: image(`${name}-flying`), resting: null, arrival: null, icon: null } };
}

beforeEach(async () => {
  await db.delete();
  await db.open();
});

describe('キャラの登録と解放（SPEC §9.4）', () => {
  it('はじめは仮キャラ（null）を使っている', async () => {
    expect(await getCurrentCharacterId()).toBeNull();
    expect(await loadUnlockCount()).toBe(0);
  });

  it('最初に登録した1人は無料で解放され、使うキャラになる', async () => {
    const result = await registerCharacter(input('ひとり目'), 100);
    expect(result).toEqual({ ok: true, id: expect.any(Number), unlocked: true });
    if (!result.ok) return;
    const row = await db.characters.get(result.id);
    expect(row).toMatchObject({ name: 'ひとり目', registeredAt: 100, unlockedAt: 100, unlockCost: 0 });
    expect(await getCurrentCharacterId()).toBe(result.id);
    expect(await loadUnlockCount()).toBe(1);
  });

  it('2人目からは、まだ解放されていない状態で登録される', async () => {
    await registerCharacter(input('ひとり目'), 100);
    const second = await registerCharacter(input('ふたり目'), 200);
    expect(second).toEqual({ ok: true, id: expect.any(Number), unlocked: false });
    if (!second.ok) return;
    expect(await db.characters.get(second.id)).toMatchObject({ unlockedAt: null, unlockCost: null });
  });

  it('豆が足りないと解放できない（豆は減らない）', async () => {
    await registerCharacter(input('ひとり目'), 100);
    const second = await registerCharacter(input('ふたり目'), 200);
    if (!second.ok) throw new Error('登録できなかった');
    await saveWallet({ beans: 299, fragments: 0 });
    expect(await unlockCharacter(second.id, 300)).toEqual({ ok: false, reason: 'notEnoughBeans' });
    expect((await loadWallet()).beans).toBe(299);
    expect(await db.characters.get(second.id)).toMatchObject({ unlockedAt: null });
  });

  it('2人目は300粒、3人目は400粒で解放でき、解放したキャラを使う', async () => {
    const first = await registerCharacter(input('ひとり目'), 100);
    const second = await registerCharacter(input('ふたり目'), 200);
    const third = await registerCharacter(input('さんにん目'), 300);
    if (!first.ok || !second.ok || !third.ok) throw new Error('登録できなかった');
    await saveWallet({ beans: 1000, fragments: 5 });

    expect(await unlockCharacter(third.id, 400)).toEqual({ ok: true, cost: 300 });
    expect(await loadWallet()).toEqual({ beans: 700, fragments: 5 });
    expect(await db.characters.get(third.id)).toMatchObject({ unlockedAt: 400, unlockCost: 300 });
    expect(await getCurrentCharacterId()).toBe(third.id);

    expect(await unlockCharacter(second.id, 500)).toEqual({ ok: true, cost: 400 });
    expect((await loadWallet()).beans).toBe(300);
    expect(await loadUnlockCount()).toBe(3);
  });

  it('解放済みのキャラは、もう一度は解放できない', async () => {
    const first = await registerCharacter(input('ひとり目'), 100);
    if (!first.ok) throw new Error('登録できなかった');
    expect(await unlockCharacter(first.id, 200)).toEqual({ ok: false, reason: 'alreadyUnlocked' });
    expect(await unlockCharacter(999, 200)).toEqual({ ok: false, reason: 'notFound' });
  });

  it('キャラを削除しても、解放の費用は下がらない（これまでに解放した人数で決める）', async () => {
    const first = await registerCharacter(input('ひとり目'), 100);
    if (!first.ok) throw new Error('登録できなかった');
    await deleteCharacter(first.id);
    // 最初の1人を消して登録し直しても、無料にはならない
    const again = await registerCharacter(input('ふたり目'), 200);
    expect(again).toMatchObject({ ok: true, unlocked: false });
    if (!again.ok) return;
    await saveWallet({ beans: 300, fragments: 0 });
    expect(await unlockCharacter(again.id, 300)).toEqual({ ok: true, cost: 300 });
  });

  it('名前が空、長すぎる、飛行中の画像がないときは登録できない', async () => {
    expect(await registerCharacter(input('   '), 100)).toEqual({ ok: false, reason: 'empty' });
    expect(await registerCharacter(input('あ'.repeat(21)), 100)).toEqual({ ok: false, reason: 'tooLong' });
    const noImage = { name: 'まめ', images: { flying: null, resting: null, arrival: null, icon: null } };
    expect(await registerCharacter(noImage, 100)).toEqual({ ok: false, reason: 'noFlyingImage' });
    expect(await db.characters.count()).toBe(0);
    expect(await loadUnlockCount()).toBe(0);
  });

  it('名前は前後の空白を取って保存する', async () => {
    const result = await registerCharacter(input('  まめ  '), 100);
    if (!result.ok) throw new Error('登録できなかった');
    expect((await db.characters.get(result.id))?.name).toBe('まめ');
  });
});

describe('キャラの切り替え・変更・削除', () => {
  it('解放したキャラと仮キャラ（null）に切り替えられる。まだ解放していないキャラにはできない', async () => {
    const first = await registerCharacter(input('ひとり目'), 100);
    const second = await registerCharacter(input('ふたり目'), 200);
    if (!first.ok || !second.ok) throw new Error('登録できなかった');

    expect(await setCurrentCharacterId(null)).toBe(true);
    expect(await getCurrentCharacterId()).toBeNull();
    expect(await setCurrentCharacterId(second.id)).toBe(false);
    expect(await getCurrentCharacterId()).toBeNull();
    expect(await setCurrentCharacterId(first.id)).toBe(true);
    expect(await getCurrentCharacterId()).toBe(first.id);
    expect(await setCurrentCharacterId(999)).toBe(false);
  });

  it('名前と画像を変えられる（飛行中以外の画像は外せる。飛行中の画像は外せない）', async () => {
    const result = await registerCharacter(
      { name: 'まめ', images: { flying: image('a'), resting: image('b'), arrival: null, icon: null } },
      100,
    );
    if (!result.ok) throw new Error('登録できなかった');
    const icon = image('icon');
    const flying = image('new-flying');
    expect(
      await updateCharacter(result.id, { name: 'そら', images: { flying, resting: null, arrival: null, icon } }),
    ).toEqual({ ok: true });
    const row = await db.characters.get(result.id);
    expect(row?.name).toBe('そら');
    expect(row?.images.resting).toBeNull();
    expect(await row?.images.icon?.text()).toBe('icon');
    expect(await row?.images.flying.text()).toBe('new-flying');
    // 解放の状態は変わらない
    expect(row).toMatchObject({ registeredAt: 100, unlockedAt: 100, unlockCost: 0 });

    expect(
      await updateCharacter(result.id, { name: 'そら', images: { flying: null, resting: null, arrival: null, icon: null } }),
    ).toEqual({ ok: false, reason: 'noFlyingImage' });
    expect(await updateCharacter(result.id, { name: '', images: { flying, resting: null, arrival: null, icon: null } })).toEqual({
      ok: false,
      reason: 'empty',
    });
    expect(await updateCharacter(999, { name: 'x', images: { flying, resting: null, arrival: null, icon: null } })).toEqual({
      ok: false,
      reason: 'notFound',
    });
  });

  it('使っているキャラを削除すると、仮キャラに戻る', async () => {
    const first = await registerCharacter(input('ひとり目'), 100);
    if (!first.ok) throw new Error('登録できなかった');
    expect(await getCurrentCharacterId()).toBe(first.id);
    await deleteCharacter(first.id);
    expect(await db.characters.count()).toBe(0);
    expect(await getCurrentCharacterId()).toBeNull();
  });

  it('使っていないキャラを削除しても、使っているキャラは変わらない', async () => {
    const first = await registerCharacter(input('ひとり目'), 100);
    const second = await registerCharacter(input('ふたり目'), 200);
    if (!first.ok || !second.ok) throw new Error('登録できなかった');
    await deleteCharacter(second.id);
    expect(await getCurrentCharacterId()).toBe(first.id);
  });

  it('保存してあるキャラが見つからなければ、仮キャラ（null）として扱う', async () => {
    await db.settings.put({ key: 'currentCharacterId', value: 42 });
    expect(await getCurrentCharacterId()).toBeNull();
  });
});
