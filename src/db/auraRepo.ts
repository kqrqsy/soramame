/**
 * ガチャ・交換・装備の保存（SPEC §7・§8・§19 wallet / auras）
 * 豆・かけら・持っているオーラ・装備を、1つのトランザクションでまとめて書き換える
 * （途中でアプリが落ちても「豆だけ減ってオーラが入っていない」ということが起きないように）。
 */
import { GAME_CONFIG } from '../config/gameConfig';
import { auraById, type Aura, type Season } from '../data/auras';
import { drawGacha, exchangeBlocker, exchangeCost, resolveDraw, type DrawOutcome, type ExchangeBlocker, type Rng } from '../lib/gacha';
import { db, type OwnedAuraRow } from './db';
import { loadWallet, saveWallet, type Wallet } from './walletRepo';

/** 装備中のオーラのIDを保存する、settings のキー */
const EQUIPPED_AURA_KEY = 'equippedAuraId';

/** 持っているオーラ（手に入れた順） */
export async function loadOwnedAuras(): Promise<OwnedAuraRow[]> {
  const rows = await db.auras.toArray();
  return rows.sort((a, b) => a.obtainedAt - b.obtainedAt);
}

/** 装備中のオーラのID。何も装備していなければ null */
export async function getEquippedAuraId(): Promise<string | null> {
  const row = await db.settings.get(EQUIPPED_AURA_KEY);
  return typeof row?.value === 'string' ? row.value : null;
}

async function setEquippedAuraId(id: string | null): Promise<void> {
  await db.settings.put({ key: EQUIPPED_AURA_KEY, value: id });
}

/** 装備を変える。null で外す。持っていないオーラなら変えずに false を返す */
export async function equipAura(id: string | null): Promise<boolean> {
  return db.transaction('rw', [db.auras, db.settings], async () => {
    if (id !== null && !(await db.auras.get(id))) return false;
    await setEquippedAuraId(id);
    return true;
  });
}

/**
 * 手に入れたオーラを持ち物に入れる。かぶったら回数を増やす。
 * 何も装備していなければ、そのオーラを装備する。装備したら true
 */
async function addToCollection(aura: Aura, now: number): Promise<boolean> {
  const owned = await db.auras.get(aura.id);
  if (owned) {
    await db.auras.put({ ...owned, count: owned.count + 1 });
  } else {
    await db.auras.put({ id: aura.id, obtainedAt: now, count: 1 });
  }

  // 装備中のIDがあっても、一覧から消えたオーラなら「空いている」とみなす
  const equippedId = await getEquippedAuraId();
  if (equippedId !== null && auraById(equippedId)) return false;
  await setEquippedAuraId(aura.id);
  return true;
}

async function ownedIdSet(): Promise<Set<string>> {
  return new Set(await db.auras.toCollection().primaryKeys());
}

export type GachaResult =
  | { ok: true; outcome: DrawOutcome; equipped: boolean; wallet: Wallet }
  | { ok: false; reason: 'notEnoughBeans' };

/**
 * ガチャを1回引く（豆30粒）
 * @param season 現在地の季節（季節ピックアップに使う。熱帯なら null）
 */
export async function pullGacha(options: { season: Season | null; rng?: Rng; now?: number }): Promise<GachaResult> {
  const { season, rng = Math.random, now = Date.now() } = options;
  return db.transaction('rw', [db.wallet, db.auras, db.settings], async () => {
    const wallet = await loadWallet();
    if (wallet.beans < GAME_CONFIG.gacha.cost) return { ok: false, reason: 'notEnoughBeans' } as const;

    const outcome = resolveDraw(drawGacha(rng, season), await ownedIdSet());
    const equipped = await addToCollection(outcome.aura, now);
    const next = { beans: wallet.beans - GAME_CONFIG.gacha.cost, fragments: wallet.fragments + outcome.fragments };
    await saveWallet(next);
    return { ok: true, outcome, equipped, wallet: next } as const;
  });
}

export type ExchangeResult = { ok: true; aura: Aura; equipped: boolean } | { ok: false; reason: ExchangeBlocker | 'unknown' };

/** かけらで、まだ持っていないオーラと交換する */
export async function exchangeForAura(auraId: string, now = Date.now()): Promise<ExchangeResult> {
  const aura = auraById(auraId);
  if (!aura) return { ok: false, reason: 'unknown' };

  return db.transaction('rw', [db.wallet, db.auras, db.settings], async () => {
    const wallet = await loadWallet();
    const blocker = exchangeBlocker(aura, await ownedIdSet(), wallet.fragments);
    if (blocker) return { ok: false, reason: blocker } as const;

    const equipped = await addToCollection(aura, now);
    await saveWallet({ beans: wallet.beans, fragments: wallet.fragments - exchangeCost(aura) });
    return { ok: true, aura, equipped } as const;
  });
}
