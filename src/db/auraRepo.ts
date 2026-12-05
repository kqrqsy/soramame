/**
 * ガチャ・交換・装備の保存（SPEC §7・§8・§19 wallet / auras / frames。DESIGN-UPDATE-2）
 * ガチャからはオーラとアイコン枠が出る。オーラは auras、枠は frames の表に入れる。
 * 豆・かけら・持ち物・装備を、1つのトランザクションでまとめて書き換える
 * （途中でアプリが落ちても「豆だけ減ってオーラが入っていない」ということが起きないように）。
 */
import { GAME_CONFIG } from '../config/gameConfig';
import type { Season } from '../data/auras';
import { gachaItemById, type AuraItem, type FrameItem, type GachaItem, type ItemKind } from '../data/gachaItems';
import {
  autoEquipChoice,
  drawGacha,
  drawGachaBatch,
  exchangeBlocker,
  exchangeCost,
  resolveDraw,
  type DrawOutcome,
  type ExchangeBlocker,
  type Rng,
} from '../lib/gacha';
import { db, type OwnedAuraRow, type OwnedFrameRow } from './db';
import { loadWallet, saveWallet, type Wallet } from './walletRepo';

/** 装備中のものの ID を保存する、settings のキー（オーラ・枠で1つずつ） */
const EQUIPPED_KEYS: Record<ItemKind, string> = {
  aura: 'equippedAuraId',
  frame: 'equippedFrameId',
};

/** 書き換える表（豆・持ち物・装備） */
const GACHA_TABLES = () => [db.wallet, db.auras, db.frames, db.settings];

function tableOf(kind: ItemKind) {
  return kind === 'aura' ? db.auras : db.frames;
}

/** 持っているオーラ（手に入れた順） */
export async function loadOwnedAuras(): Promise<OwnedAuraRow[]> {
  const rows = await db.auras.toArray();
  return rows.sort((a, b) => a.obtainedAt - b.obtainedAt);
}

/** 持っているアイコン枠（手に入れた順） */
export async function loadOwnedFrames(): Promise<OwnedFrameRow[]> {
  const rows = await db.frames.toArray();
  return rows.sort((a, b) => a.obtainedAt - b.obtainedAt);
}

async function getEquippedId(kind: ItemKind): Promise<string | null> {
  const row = await db.settings.get(EQUIPPED_KEYS[kind]);
  return typeof row?.value === 'string' ? row.value : null;
}

async function setEquippedId(kind: ItemKind, id: string | null): Promise<void> {
  await db.settings.put({ key: EQUIPPED_KEYS[kind], value: id });
}

/** 装備中のオーラのID。何も装備していなければ null */
export function getEquippedAuraId(): Promise<string | null> {
  return getEquippedId('aura');
}

/** 装備中のアイコン枠のID。何も装備していなければ null */
export function getEquippedFrameId(): Promise<string | null> {
  return getEquippedId('frame');
}

/** 装備を変える。null で外す。持っていないもの・種類のちがうものなら変えずに false を返す */
async function equip(kind: ItemKind, id: string | null): Promise<boolean> {
  return db.transaction('rw', [db.auras, db.frames, db.settings], async () => {
    if (id !== null && (gachaItemById(id)?.kind !== kind || !(await tableOf(kind).get(id)))) return false;
    await setEquippedId(kind, id);
    return true;
  });
}

/** オーラの装備を変える。null で外す。持っていないオーラなら変えずに false を返す */
export function equipAura(id: string | null): Promise<boolean> {
  return equip('aura', id);
}

/** アイコン枠の装備を変える。null で外す。持っていない枠なら変えずに false を返す（DESIGN-UPDATE-2 §4.1） */
export function equipFrame(id: string | null): Promise<boolean> {
  return equip('frame', id);
}

/** 手に入れたものを持ち物に入れる。かぶったら回数を増やす */
async function addToOwned(item: GachaItem, now: number): Promise<void> {
  const table = tableOf(item.kind);
  const owned = await table.get(item.id);
  if (owned) {
    await table.put({ ...owned, count: owned.count + 1 });
  } else {
    await table.put({ id: item.id, obtainedAt: now, count: 1 });
  }
}

/** その種類のものを何も装備していなければ、それを装備する。装備したら true */
async function equipIfEmpty(item: GachaItem): Promise<boolean> {
  // 装備中のIDがあっても、一覧から消えたものなら「空いている」とみなす
  const equippedId = await getEquippedId(item.kind);
  if (equippedId !== null && gachaItemById(equippedId)?.kind === item.kind) return false;
  await setEquippedId(item.kind, item.id);
  return true;
}

/**
 * 手に入れたものを持ち物に入れる。かぶったら回数を増やす。
 * その種類のものを何も装備していなければ、それを装備する。装備したら true
 */
async function addToCollection(item: GachaItem, now: number): Promise<boolean> {
  await addToOwned(item, now);
  return equipIfEmpty(item);
}

/** 持っているもの（オーラと枠）の ID */
export async function loadOwnedItemIds(): Promise<Set<string>> {
  return ownedIdSet();
}

async function ownedIdSet(): Promise<Set<string>> {
  const [auras, frames] = await Promise.all([db.auras.toCollection().primaryKeys(), db.frames.toCollection().primaryKeys()]);
  return new Set([...auras, ...frames]);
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
  return db.transaction('rw', GACHA_TABLES(), async () => {
    const wallet = await loadWallet();
    if (wallet.beans < GAME_CONFIG.gacha.cost) return { ok: false, reason: 'notEnoughBeans' } as const;

    const outcome = resolveDraw(drawGacha(rng, season), await ownedIdSet());
    const equipped = await addToCollection(outcome.item, now);
    const next = { beans: wallet.beans - GAME_CONFIG.gacha.cost, fragments: wallet.fragments + outcome.fragments };
    await saveWallet(next);
    return { ok: true, outcome, equipped, wallet: next } as const;
  });
}

export type MultiGachaResult =
  | { ok: true; outcomes: DrawOutcome[]; equippedAura: AuraItem | null; equippedFrame: FrameItem | null; wallet: Wallet }
  | { ok: false; reason: 'notEnoughBeans' };

/**
 * ガチャをまとめて count 回引く（DESIGN.md §11.1）。値段と確率は1回ずつと同じ（1回30粒）。
 * 豆を減らす・持ち物を足す・かけらを足す・自動で装備するのを、1つのトランザクションでまとめて保存する
 * （途中で失敗したら、何も変わらない）。
 * オーラ・枠それぞれ、何も装備していなければ、初めて手に入れた中でいちばんレア度の高いものを装備する
 * （equippedAura・equippedFrame。装備しなければ null。DESIGN-UPDATE-2 §4.1）
 * @param season 押した瞬間の現在地の季節（count 回とも同じ。熱帯なら null）
 */
export async function pullGachaMulti(options: {
  count: number;
  season: Season | null;
  rng?: Rng;
  now?: number;
}): Promise<MultiGachaResult> {
  const { count, season, rng = Math.random, now = Date.now() } = options;
  return db.transaction('rw', GACHA_TABLES(), async () => {
    const wallet = await loadWallet();
    const total = GAME_CONFIG.gacha.cost * count;
    if (count < 1 || wallet.beans < total) return { ok: false, reason: 'notEnoughBeans' } as const;

    const outcomes = drawGachaBatch(rng, season, count, await ownedIdSet());
    // 手に入れた順（一覧の並び）が引いた順になるよう、1回ごとに 1ミリ秒ずつずらして記録する
    for (const [index, outcome] of outcomes.entries()) await addToOwned(outcome.item, now + index);
    const auraChoice = autoEquipChoice(outcomes, 'aura');
    const frameChoice = autoEquipChoice(outcomes, 'frame');
    const equippedAura = auraChoice && (await equipIfEmpty(auraChoice)) ? auraChoice : null;
    const equippedFrame = frameChoice && (await equipIfEmpty(frameChoice)) ? frameChoice : null;
    const fragments = outcomes.reduce((sum, o) => sum + o.fragments, 0);
    const next = { beans: wallet.beans - total, fragments: wallet.fragments + fragments };
    await saveWallet(next);
    return { ok: true, outcomes, equippedAura, equippedFrame, wallet: next } as const;
  });
}

export type ExchangeResult = { ok: true; item: GachaItem; equipped: boolean } | { ok: false; reason: ExchangeBlocker | 'unknown' };

/** かけらで、まだ持っていないオーラ・枠と交換する */
export async function exchangeForItem(itemId: string, now = Date.now()): Promise<ExchangeResult> {
  const item = gachaItemById(itemId);
  if (!item) return { ok: false, reason: 'unknown' };

  return db.transaction('rw', GACHA_TABLES(), async () => {
    const wallet = await loadWallet();
    const blocker = exchangeBlocker(item, await ownedIdSet(), wallet.fragments);
    if (blocker) return { ok: false, reason: blocker } as const;

    const equipped = await addToCollection(item, now);
    await saveWallet({ beans: wallet.beans, fragments: wallet.fragments - exchangeCost(item) });
    return { ok: true, item, equipped } as const;
  });
}
