/**
 * ガチャ・かけら・交換・季節ピックアップの計算（SPEC §7.2〜§7.4・DESIGN-UPDATE-2 §1）
 * ガチャからは、オーラとアイコン枠が出る。どちらも同じ決め方・同じかけら。
 * ここには保存の処理を入れない（保存は src/db/auraRepo.ts）。
 */
import { GAME_CONFIG } from '../config/gameConfig';
import { RARITIES, type Rarity, type Season } from '../data/auras';
import { GACHA_ITEMS, gachaItemById, type GachaItem, type ItemKind } from '../data/gachaItems';

/** 0以上1未満の数を返す乱数（ふだんは Math.random。テストでは決めた数を返すものに差し替える） */
export type Rng = () => number;

/** 乱数の値（0以上1未満）から、排出率どおりにレア度を決める */
export function pickRarity(r: number): Rarity {
  let sum = 0;
  for (const rarity of RARITIES) {
    sum += GAME_CONFIG.gacha.rates[rarity];
    if (r < sum) return rarity;
  }
  // 排出率の合計が小数の誤差で1にわずかに足りないときは、いちばん最後のレア度にする
  return RARITIES[RARITIES.length - 1]!;
}

/** その季節のピックアップの id（オーラと枠） */
function pickupIds(season: Season): ReadonlyArray<string> {
  return GAME_CONFIG.seasonalPickup[season];
}

/** 季節ピックアップの対象（オーラ → 枠の順。春＝桜・桜の輪 など） */
export function pickupItems(season: Season): GachaItem[] {
  return pickupIds(season)
    .map((id) => gachaItemById(id))
    .filter((item): item is GachaItem => item !== undefined);
}

/** 季節ピックアップの名前を「」でくくって並べた文（例：「雪の結晶」「雪の輪」） */
export function pickupLabel(season: Season): string {
  return pickupItems(season)
    .map((item) => `「${item.name}」`)
    .join('');
}

/** 抽選の重み。季節ピックアップの対象だけ重くする */
function weightOf(item: GachaItem, season: Season | null): number {
  return season !== null && pickupIds(season).includes(item.id) ? GAME_CONFIG.gacha.seasonalPickupWeight : 1;
}

/** レア度ごとの、オーラと枠の数（出る確率の表に出す） */
export function rarityContents(rarity: Rarity): Record<ItemKind, number> {
  const items = GACHA_ITEMS.filter((item) => item.rarity === rarity);
  return { aura: items.filter((i) => i.kind === 'aura').length, frame: items.filter((i) => i.kind === 'frame').length };
}

/** レア度ごとの数の文（例：オーラ30種・枠8種） */
export function rarityContentsText(rarity: Rarity): string {
  const c = rarityContents(rarity);
  return `オーラ${c.aura}種・枠${c.frame}種`;
}

/**
 * 乱数の値（0以上1未満）から、そのレア度のオーラと枠を合わせた中から1つ選ぶ。
 * 同じレア度の中では均等（季節ピックアップを除く）
 */
export function pickItemOfRarity(rarity: Rarity, r: number, season: Season | null): GachaItem {
  const candidates = GACHA_ITEMS.filter((item) => item.rarity === rarity);
  const total = candidates.reduce((sum, item) => sum + weightOf(item, season), 0);
  let target = r * total;
  for (const item of candidates) {
    target -= weightOf(item, season);
    if (target < 0) return item;
  }
  return candidates[candidates.length - 1]!;
}

/** ガチャを1回引く。乱数を2回使う（1回目でレア度、2回目でオーラか枠） */
export function drawGacha(rng: Rng, season: Season | null): GachaItem {
  const rarity = pickRarity(rng());
  return pickItemOfRarity(rarity, rng(), season);
}

/**
 * いる場所（緯度）と日付から季節を決める（SPEC §7.4）
 * - 北半球：3〜5月＝春、6〜8月＝夏、9〜11月＝秋、12〜2月＝冬
 * - 南半球：6か月ずらす
 * - 熱帯（緯度±23.4°以内）：季節なし（ピックアップなし）
 */
export function seasonAt(latitude: number, date: Date): Season | null {
  if (Math.abs(latitude) <= GAME_CONFIG.tropicLatitude) return null;
  const month = date.getMonth(); // 0＝1月 … 11＝12月
  const northMonth = latitude > 0 ? month : (month + 6) % 12;
  if (northMonth >= 2 && northMonth <= 4) return 'spring';
  if (northMonth >= 5 && northMonth <= 7) return 'summer';
  if (northMonth >= 8 && northMonth <= 10) return 'autumn';
  return 'winter';
}

/** 引いた結果 */
export interface DrawOutcome {
  item: GachaItem;
  /** 初めて手に入れたか */
  isNew: boolean;
  /** かぶったときにもらえるかけら（新しいときは0） */
  fragments: number;
}

/** かぶったときにもらえるかけら：レア度ごとの数 × duplicateMultiplier（DESIGN-UPDATE-2 §8） */
export function duplicateFragments(rarity: Rarity, multiplier: number = GAME_CONFIG.fragments.duplicateMultiplier): number {
  return GAME_CONFIG.fragments.onDuplicate[rarity] * multiplier;
}

/** 引いたものが新しいか、かぶったか。かぶったらレア度に応じたかけらになる（オーラも枠も同じ） */
export function resolveDraw(item: GachaItem, ownedIds: ReadonlySet<string>): DrawOutcome {
  const isNew = !ownedIds.has(item.id);
  return { item, isNew, fragments: isNew ? 0 : duplicateFragments(item.rarity) };
}

// ---------------- まとめて引く（DESIGN.md §11.1） ----------------

/** いまの豆で、まとめて引ける回数（1回 cost 粒、最大 multiMax 回）。1回も引けなければ0 */
export function multiPullCount(beans: number): number {
  const { cost, multiMax } = GAME_CONFIG.gacha;
  return Math.max(0, Math.min(multiMax, Math.floor(beans / cost)));
}

/**
 * count 回続けて引く。1回ごとの決め方は drawGacha と同じで、季節ピックアップは count 回とも同じ季節。
 * 同じまとめ引きの中で、前に出たものがもう一度出たら、かぶり（かけら）にする
 */
export function drawGachaBatch(rng: Rng, season: Season | null, count: number, ownedIds: ReadonlySet<string>): DrawOutcome[] {
  const owned = new Set(ownedIds);
  const outcomes: DrawOutcome[] = [];
  for (let i = 0; i < count; i++) {
    const outcome = resolveDraw(drawGacha(rng, season), owned);
    owned.add(outcome.item.id);
    outcomes.push(outcome);
  }
  return outcomes;
}

/** レア度の高さ（低い順に 0, 1, 2…） */
export function rarityRank(rarity: Rarity): number {
  return RARITIES.indexOf(rarity);
}

/**
 * 何も装備していないときに、自動で装備するもの：kind（オーラか枠）の中で、
 * 初めて手に入れたもののうち、いちばんレア度の高いもの（同じなら先に出たもの）。初めてのものがなければ null
 */
export function autoEquipChoice<K extends ItemKind>(
  outcomes: ReadonlyArray<DrawOutcome>,
  kind: K,
): Extract<GachaItem, { kind: K }> | null {
  let best: GachaItem | null = null;
  for (const { item, isNew } of outcomes) {
    if (item.kind !== kind || !isNew) continue;
    if (best === null || rarityRank(item.rarity) > rarityRank(best.rarity)) best = item;
  }
  return best as Extract<GachaItem, { kind: K }> | null;
}

/**
 * 「全部めくる」でめくる順（券の番号）。まだめくっていない券を、レア度の低い順に並べる。
 * 同じレア度なら出た順で、いちばんレア度の高い券が最後になる
 */
export function revealAllOrder(outcomes: ReadonlyArray<DrawOutcome>, revealed: ReadonlySet<number>): number[] {
  return outcomes
    .map((outcome, index) => ({ index, rank: rarityRank(outcome.item.rarity) }))
    .filter(({ index }) => !revealed.has(index))
    .sort((a, b) => a.rank - b.rank || a.index - b.index)
    .map(({ index }) => index);
}

/** まとめ引きの結果のまとめ：NEW の数・かぶりの数・かぶりでもらったかけらの合計 */
export function batchSummary(outcomes: ReadonlyArray<DrawOutcome>): { newCount: number; duplicateCount: number; fragments: number } {
  const newCount = outcomes.filter((o) => o.isNew).length;
  const fragments = outcomes.reduce((sum, o) => sum + o.fragments, 0);
  return { newCount, duplicateCount: outcomes.length - newCount, fragments };
}

/** 交換に必要なかけら（オーラも枠も、レア度ごとに同じ） */
export function exchangeCost(item: Pick<GachaItem, 'rarity'>): number {
  return GAME_CONFIG.fragments.exchangeCost[item.rarity];
}

/**
 * シークレットを1つでも持っているか。kind を付けると、その種類（オーラか枠）のシークレットだけで調べる。
 * - 種類ごと：図鑑のシークレット欄・交換の一覧（DESIGN-UPDATE-2 §6.4。いままでのオーラのルールを、オーラ・枠それぞれに）
 * - 種類なし：出る確率の表・おそろい・コレクションの実績
 */
export function ownsSecret(ownedIds: ReadonlySet<string>, kind?: ItemKind): boolean {
  return GACHA_ITEMS.some((item) => item.rarity === 'SECRET' && (kind === undefined || item.kind === kind) && ownedIds.has(item.id));
}

/** 交換の一覧に出すもの（kind の種類だけ）：まだ持っていないもの。シークレットは、その種類のシークレットを1つ持ってから */
export function exchangeTargets(ownedIds: ReadonlySet<string>, kind: ItemKind): GachaItem[] {
  const secretOpen = ownsSecret(ownedIds, kind);
  return GACHA_ITEMS.filter(
    (item) => item.kind === kind && !ownedIds.has(item.id) && (item.rarity !== 'SECRET' || secretOpen),
  );
}

/**
 * 交換できない理由。交換できるなら null
 * - owned：もう持っている
 * - hidden：その種類のシークレットをまだ1つも持っていない（交換の一覧に出ない）
 * - notEnough：かけらが足りない
 */
export type ExchangeBlocker = 'owned' | 'hidden' | 'notEnough';

export function exchangeBlocker(item: GachaItem, ownedIds: ReadonlySet<string>, fragments: number): ExchangeBlocker | null {
  if (ownedIds.has(item.id)) return 'owned';
  if (item.rarity === 'SECRET' && !ownsSecret(ownedIds, item.kind)) return 'hidden';
  if (fragments < exchangeCost(item)) return 'notEnough';
  return null;
}

/** まとめ引きのボタンの文：10回（最大）は「10連（300粒）」、それより少ないときは「まとめて N回（N×30粒）」 */
export function multiPullLabel(count: number): string {
  const { cost, multiMax } = GAME_CONFIG.gacha;
  const price = `${(cost * count).toLocaleString()}粒`;
  return count >= multiMax ? `${multiMax}連（${price}）` : `まとめて ${count}回（${price}）`;
}

/** まとめて引く前に確かめる文 */
export function multiPullConfirmText(count: number): string {
  return `豆${(GAME_CONFIG.gacha.cost * count).toLocaleString()}粒で ${count}回引きます`;
}

/** 結果のまとめの文：「NEW ○個 ・ かぶり ○個（かけら＋○）」（かけらがなければ、かっこは出さない） */
export function batchSummaryText(summary: { newCount: number; duplicateCount: number; fragments: number }): string {
  const fragments = summary.fragments > 0 ? `（かけら＋${summary.fragments.toLocaleString()}）` : '';
  return `NEW ${summary.newCount}個 ・ かぶり ${summary.duplicateCount}個${fragments}`;
}
