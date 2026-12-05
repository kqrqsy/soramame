import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GAME_CONFIG } from '../config/gameConfig';
import { AURAS } from '../data/auras';
import { exchangeCost } from '../lib/gacha';
import { equipAura, exchangeForAura, getEquippedAuraId, loadOwnedAuras, pullGacha, pullGachaMulti } from './auraRepo';
import { db } from './db';
import { loadWallet, saveWallet } from './walletRepo';

const COST = GAME_CONFIG.gacha.cost;
const NOW = new Date(2026, 3, 10, 12).getTime();

/** 決めた順に数を返す、テスト用の乱数 */
function scripted(...values: number[]) {
  let i = 0;
  return () => values[i++]!;
}

/** 乱数 (0.5, 0) で出るオーラ＝Nの1つ目 */
const FIRST_N = AURAS.find((a) => a.rarity === 'N')!;
/** 乱数 (0.6, 0) で出るオーラ＝Rの1つ目 */
const FIRST_R = AURAS.find((a) => a.rarity === 'R')!;
const SECRETS = AURAS.filter((a) => a.rarity === 'SECRET');

beforeEach(async () => {
  await db.delete();
  await db.open();
});

describe('pullGacha（ガチャを引いて保存する。SPEC §7.2・§7.3）', () => {
  it('豆が30粒に足りなければ引けず、何も変わらない', async () => {
    await saveWallet({ beans: COST - 1, fragments: 0 });
    const result = await pullGacha({ season: null, rng: scripted(0.5, 0), now: NOW });
    expect(result).toEqual({ ok: false, reason: 'notEnoughBeans' });
    expect(await loadWallet()).toEqual({ beans: COST - 1, fragments: 0 });
    expect(await loadOwnedAuras()).toEqual([]);
  });

  it('引くと豆が30粒減り、新しいオーラが手に入る', async () => {
    await saveWallet({ beans: COST + 5, fragments: 0 });
    const result = await pullGacha({ season: null, rng: scripted(0.5, 0), now: NOW });
    expect(result.ok && result.outcome).toEqual({ aura: FIRST_N, isNew: true, fragments: 0 });
    expect(await loadWallet()).toEqual({ beans: 5, fragments: 0 });
    expect(await loadOwnedAuras()).toEqual([{ id: FIRST_N.id, obtainedAt: NOW, count: 1 }]);
  });

  it('何も装備していなければ、手に入れたオーラを自動で装備する', async () => {
    await saveWallet({ beans: COST, fragments: 0 });
    const result = await pullGacha({ season: null, rng: scripted(0.5, 0), now: NOW });
    expect(result.ok && result.equipped).toBe(true);
    expect(await getEquippedAuraId()).toBe(FIRST_N.id);
  });

  it('もう装備していれば、装備はそのまま', async () => {
    await saveWallet({ beans: COST * 2, fragments: 0 });
    await pullGacha({ season: null, rng: scripted(0.5, 0), now: NOW });
    const second = await pullGacha({ season: null, rng: scripted(0.6, 0), now: NOW + 1000 });
    expect(second.ok && second.outcome.aura.id).toBe(FIRST_R.id);
    expect(second.ok && second.equipped).toBe(false);
    expect(await getEquippedAuraId()).toBe(FIRST_N.id);
  });

  it('かぶったら、手に入れた回数が増え、かけらがもらえる（初めての時刻はそのまま）', async () => {
    await saveWallet({ beans: COST * 2, fragments: 0 });
    await pullGacha({ season: null, rng: scripted(0.5, 0), now: NOW });
    const second = await pullGacha({ season: null, rng: scripted(0.5, 0), now: NOW + 1000 });
    const onDuplicate = GAME_CONFIG.fragments.onDuplicate.N;
    expect(second.ok && second.outcome).toEqual({ aura: FIRST_N, isNew: false, fragments: onDuplicate });
    expect(await loadWallet()).toEqual({ beans: 0, fragments: onDuplicate });
    expect(await loadOwnedAuras()).toEqual([{ id: FIRST_N.id, obtainedAt: NOW, count: 2 }]);
  });

  it('季節ピックアップの季節を、抽選に使う（春に重み付きの位置を引くと桜）', async () => {
    await saveWallet({ beans: COST, fragments: 0 });
    // Rの中で、桜（1番目）の重みが3倍になるので、真ん中より手前は桜になる
    const result = await pullGacha({ season: 'spring', rng: scripted(0.6, 0.2), now: NOW });
    expect(result.ok && result.outcome.aura.name).toBe('桜');
  });
});

describe('exchangeForAura（かけらで交換する。SPEC §7.3）', () => {
  it('かけらが減り、オーラが手に入る。空いていれば装備する', async () => {
    const cost = exchangeCost(FIRST_R);
    await saveWallet({ beans: 7, fragments: cost + 2 });
    const result = await exchangeForAura(FIRST_R.id, NOW);
    expect(result).toEqual({ ok: true, aura: FIRST_R, equipped: true });
    expect(await loadWallet()).toEqual({ beans: 7, fragments: 2 });
    expect(await loadOwnedAuras()).toEqual([{ id: FIRST_R.id, obtainedAt: NOW, count: 1 }]);
    expect(await getEquippedAuraId()).toBe(FIRST_R.id);
  });

  it('かけらが足りなければ交換できず、何も変わらない', async () => {
    await saveWallet({ beans: 0, fragments: exchangeCost(FIRST_R) - 1 });
    expect(await exchangeForAura(FIRST_R.id, NOW)).toEqual({ ok: false, reason: 'notEnough' });
    expect(await loadOwnedAuras()).toEqual([]);
  });

  it('もう持っているオーラは交換できない', async () => {
    await saveWallet({ beans: COST, fragments: 999 });
    await pullGacha({ season: null, rng: scripted(0.5, 0), now: NOW });
    expect(await exchangeForAura(FIRST_N.id, NOW)).toEqual({ ok: false, reason: 'owned' });
    expect((await loadWallet()).fragments).toBe(999);
  });

  it('シークレットは、1つも持っていない間は交換できない。1つ持てば交換できる', async () => {
    await saveWallet({ beans: COST, fragments: 999 });
    expect(await exchangeForAura(SECRETS[1]!.id, NOW)).toEqual({ ok: false, reason: 'hidden' });

    await pullGacha({ season: null, rng: scripted(0.995, 0), now: NOW }); // シークレットの1つ目が出る
    const result = await exchangeForAura(SECRETS[1]!.id, NOW);
    expect(result.ok).toBe(true);
    expect((await loadWallet()).fragments).toBe(999 - GAME_CONFIG.fragments.exchangeCost.SECRET);
  });

  it('一覧にないIDは交換できない', async () => {
    await saveWallet({ beans: 0, fragments: 999 });
    expect(await exchangeForAura('no-such-aura', NOW)).toEqual({ ok: false, reason: 'unknown' });
  });
});

describe('equipAura（装備を変える・外す）', () => {
  it('持っているオーラに付け替えられ、外すこともできる', async () => {
    await saveWallet({ beans: COST * 2, fragments: 0 });
    await pullGacha({ season: null, rng: scripted(0.5, 0), now: NOW });
    await pullGacha({ season: null, rng: scripted(0.6, 0), now: NOW });

    expect(await equipAura(FIRST_R.id)).toBe(true);
    expect(await getEquippedAuraId()).toBe(FIRST_R.id);

    expect(await equipAura(null)).toBe(true);
    expect(await getEquippedAuraId()).toBeNull();
  });

  it('持っていないオーラは装備できない', async () => {
    expect(await equipAura(FIRST_R.id)).toBe(false);
    expect(await getEquippedAuraId()).toBeNull();
  });

  it('外したあとに新しく手に入れると、空いているので自動で装備する', async () => {
    await saveWallet({ beans: COST * 2, fragments: 0 });
    await pullGacha({ season: null, rng: scripted(0.5, 0), now: NOW });
    await equipAura(null);
    await pullGacha({ season: null, rng: scripted(0.6, 0), now: NOW });
    expect(await getEquippedAuraId()).toBe(FIRST_R.id);
  });
});

describe('pullGachaMulti（まとめて引いて保存する。DESIGN.md §11.1）', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  const FIRST_SR = AURAS.find((a) => a.rarity === 'SR')!;

  it('N回分の豆が減り、まとめ引きの中のかぶりはかけらになる', async () => {
    await saveWallet({ beans: COST * 3 + 7, fragments: 2 });
    const result = await pullGachaMulti({ count: 3, season: null, rng: scripted(0.5, 0, 0.6, 0, 0.5, 0), now: NOW });
    expect(result.ok && result.outcomes.map((o) => [o.aura.id, o.isNew, o.fragments])).toEqual([
      [FIRST_N.id, true, 0],
      [FIRST_R.id, true, 0],
      [FIRST_N.id, false, GAME_CONFIG.fragments.onDuplicate.N],
    ]);
    expect(await loadWallet()).toEqual({ beans: 7, fragments: 2 + GAME_CONFIG.fragments.onDuplicate.N });
    // 手に入れた順が引いた順になるよう、1回ごとに1ミリ秒ずらす
    expect(await loadOwnedAuras()).toEqual([
      { id: FIRST_N.id, obtainedAt: NOW, count: 2 },
      { id: FIRST_R.id, obtainedAt: NOW + 1, count: 1 },
    ]);
  });

  it('豆が N回分に足りなければ引けず、何も変わらない', async () => {
    await saveWallet({ beans: COST * 3 - 1, fragments: 0 });
    const result = await pullGachaMulti({ count: 3, season: null, rng: scripted(0.5, 0, 0.5, 0, 0.5, 0), now: NOW });
    expect(result).toEqual({ ok: false, reason: 'notEnoughBeans' });
    expect(await loadWallet()).toEqual({ beans: COST * 3 - 1, fragments: 0 });
    expect(await loadOwnedAuras()).toEqual([]);
  });

  it('何も装備していなければ、初めて手に入れた中でいちばんレア度の高いものを装備する', async () => {
    await saveWallet({ beans: COST * 3, fragments: 0 });
    // N → SR → R の順に出る
    const result = await pullGachaMulti({ count: 3, season: null, rng: scripted(0.5, 0, 0.9, 0, 0.6, 0), now: NOW });
    expect(result.ok && result.equipped?.id).toBe(FIRST_SR.id);
    expect(await getEquippedAuraId()).toBe(FIRST_SR.id);
  });

  it('もう装備していれば、装備はそのまま（equipped は null）', async () => {
    await saveWallet({ beans: COST * 3, fragments: 0 });
    await pullGacha({ season: null, rng: scripted(0.5, 0), now: NOW });
    const result = await pullGachaMulti({ count: 2, season: null, rng: scripted(0.9, 0, 0.6, 0), now: NOW + 1000 });
    expect(result.ok && result.equipped).toBeNull();
    expect(await getEquippedAuraId()).toBe(FIRST_N.id);
  });

  it('途中で保存に失敗したら、豆もオーラもかけらも装備も変わらない', async () => {
    await saveWallet({ beans: COST * 3, fragments: 5 });
    const realPut = db.auras.put.bind(db.auras);
    let calls = 0;
    // 2つ目のオーラを保存するところで失敗させる
    const failingPut = (...args: Parameters<typeof realPut>) => {
      calls += 1;
      if (calls === 2) return Promise.reject(new Error('保存に失敗'));
      return realPut(...args);
    };
    vi.spyOn(db.auras, 'put').mockImplementation(failingPut as unknown as typeof realPut);
    await expect(
      pullGachaMulti({ count: 3, season: null, rng: scripted(0.5, 0, 0.6, 0, 0.9, 0), now: NOW }),
    ).rejects.toThrow('保存に失敗');
    vi.restoreAllMocks();
    expect(await loadWallet()).toEqual({ beans: COST * 3, fragments: 5 });
    expect(await loadOwnedAuras()).toEqual([]);
    expect(await getEquippedAuraId()).toBeNull();
  });
});
