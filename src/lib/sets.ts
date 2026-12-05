/**
 * おそろい（DESIGN-UPDATE-3 §2）の計算。
 * - 「おそろい中」：組のオーラと枠を両方とも装備していて、キャラがそらまめでないとき（枠はそらまめには付かないため）
 * - 「おそろい中」かどうかは保存せず、装備・キャラから毎回計算する
 * 画面から切り離した関数だけを置く。
 */
import { gachaItemById } from '../data/gachaItems';
import { ITEM_SETS, type ItemSet } from '../data/sets';
import { ownsSecret } from './gacha';

/** 見せない名前の代わりに出す文字 */
const HIDDEN = '？？？';

/** オーラ・枠の id → 入っている組 */
const SET_BY_ITEM: ReadonlyMap<string, ItemSet> = new Map(
  ITEM_SETS.flatMap((set) => [
    [set.auraId, set],
    [set.frameId, set],
  ]),
);

/** シークレットの組か（オーラがシークレットなら、枠もシークレット） */
export function isSecretSet(set: ItemSet): boolean {
  return gachaItemById(set.auraId)?.rarity === 'SECRET';
}

/** 通常の組（称号の数「○ / 13組」・おそろいの数の実績に使う） */
export const NORMAL_SETS: ReadonlyArray<ItemSet> = ITEM_SETS.filter((set) => !isSecretSet(set));

/**
 * いま「おそろい中」の組。なければ null。
 * @param characterId いま使っているキャラ（null はそらまめ。そらまめのときは、おそろい中にしない）
 */
export function activeSet(
  auraId: string | null | undefined,
  frameId: string | null | undefined,
  characterId: number | null,
): ItemSet | null {
  if (characterId === null || !auraId || !frameId) return null;
  const set = SET_BY_ITEM.get(auraId);
  return set && set.auraId === auraId && set.frameId === frameId ? set : null;
}

/** 組のオーラと枠の名前（旅だより・図鑑に出す） */
export function setItemNames(set: ItemSet): { aura: string; frame: string } {
  return { aura: gachaItemById(set.auraId)?.name ?? '', frame: gachaItemById(set.frameId)?.name ?? '' };
}

/** そのオーラ・枠が入っている組。どの組にも入っていなければ undefined */
export function setOfItem(itemId: string): ItemSet | undefined {
  return SET_BY_ITEM.get(itemId);
}

/** 組の相手（オーラなら枠、枠ならオーラ）の id。どの組にも入っていなければ undefined */
export function setPartnerId(itemId: string): string | undefined {
  const set = SET_BY_ITEM.get(itemId);
  if (!set) return undefined;
  return set.auraId === itemId ? set.frameId : set.auraId;
}

/**
 * おそろいの案内（「桜と一緒に装備すると『春そろい』」。DESIGN-UPDATE-3 §2.3）。
 * 相手がまだ持っていないシークレットなら、相手の名前は「？？？」。どの組にも入っていなければ null
 */
export function pairHintText(itemId: string, ownedIds: ReadonlySet<string>): string | null {
  const set = SET_BY_ITEM.get(itemId);
  const partnerId = setPartnerId(itemId);
  const partner = partnerId ? gachaItemById(partnerId) : undefined;
  if (!set || !partner) return null;
  const partnerName = partner.rarity === 'SECRET' && !ownedIds.has(partner.id) ? HIDDEN : partner.name;
  return `${partnerName}と一緒に装備すると『${set.name}』`;
}

/** before では片方以下しか持っておらず、after で両方とも持っている組（ガチャ・交換の結果に出す） */
export function setsCompletedBy(before: ReadonlySet<string>, after: ReadonlySet<string>): ItemSet[] {
  const complete = (owned: ReadonlySet<string>, set: ItemSet) => owned.has(set.auraId) && owned.has(set.frameId);
  return ITEM_SETS.filter((set) => complete(after, set) && !complete(before, set));
}

/** 図鑑に出す組。シークレットの組は、シークレット（オーラか枠）を1つ持つまで出さない */
export function visibleSets(ownedIds: ReadonlySet<string>): ItemSet[] {
  const secretOpen = ownsSecret(ownedIds);
  return ITEM_SETS.filter((set) => secretOpen || !isSecretSet(set));
}

/** 図鑑に出す組の名前。シークレットの組は、組の2つのうち1つも持っていなければ「？？？」 */
export function setLabel(set: ItemSet, ownedIds: ReadonlySet<string>): string {
  if (isSecretSet(set) && !ownedIds.has(set.auraId) && !ownedIds.has(set.frameId)) return HIDDEN;
  return set.name;
}
