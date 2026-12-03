/**
 * ガチャ・かけら・交換・季節ピックアップの計算（SPEC §7.2〜§7.4）
 * ここには保存の処理を入れない（保存は src/db/auraRepo.ts）。
 */
import { GAME_CONFIG } from '../config/gameConfig';
import { AURAS, RARITIES, type Aura, type Rarity, type Season } from '../data/auras';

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

/** 季節ピックアップの対象のオーラ（春＝桜・夏＝蛍・秋＝紅葉・冬＝雪の結晶） */
export function pickupAura(season: Season): Aura | undefined {
  return AURAS.find((aura) => aura.season === season);
}

/** 抽選の重み。季節ピックアップの対象だけ重くする */
function weightOf(aura: Aura, season: Season | null): number {
  return season !== null && aura.season === season ? GAME_CONFIG.gacha.seasonalPickupWeight : 1;
}

/** 乱数の値（0以上1未満）から、そのレア度のオーラを1つ選ぶ。同じレア度の中では均等（季節ピックアップを除く） */
export function pickAuraOfRarity(rarity: Rarity, r: number, season: Season | null): Aura {
  const candidates = AURAS.filter((aura) => aura.rarity === rarity);
  const total = candidates.reduce((sum, aura) => sum + weightOf(aura, season), 0);
  let target = r * total;
  for (const aura of candidates) {
    target -= weightOf(aura, season);
    if (target < 0) return aura;
  }
  return candidates[candidates.length - 1]!;
}

/** ガチャを1回引く。乱数を2回使う（1回目でレア度、2回目でオーラ） */
export function drawGacha(rng: Rng, season: Season | null): Aura {
  const rarity = pickRarity(rng());
  return pickAuraOfRarity(rarity, rng(), season);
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
  aura: Aura;
  /** 初めて手に入れたか */
  isNew: boolean;
  /** かぶったときにもらえるかけら（新しいときは0） */
  fragments: number;
}

/** 引いたオーラが新しいか、かぶったか。かぶったらレア度に応じたかけらになる */
export function resolveDraw(aura: Aura, ownedIds: ReadonlySet<string>): DrawOutcome {
  const isNew = !ownedIds.has(aura.id);
  return { aura, isNew, fragments: isNew ? 0 : GAME_CONFIG.fragments.onDuplicate[aura.rarity] };
}

/** 交換に必要なかけら */
export function exchangeCost(aura: Aura): number {
  return GAME_CONFIG.fragments.exchangeCost[aura.rarity];
}

/** シークレットを1つでも持っているか（持っていれば、シークレット欄と交換が現れる） */
export function ownsSecret(ownedIds: ReadonlySet<string>): boolean {
  return AURAS.some((aura) => aura.rarity === 'SECRET' && ownedIds.has(aura.id));
}

/** 交換の一覧に出すオーラ：まだ持っていないもの。シークレットは1つ持ってから */
export function exchangeTargets(ownedIds: ReadonlySet<string>): Aura[] {
  const secretOpen = ownsSecret(ownedIds);
  return AURAS.filter((aura) => !ownedIds.has(aura.id) && (aura.rarity !== 'SECRET' || secretOpen));
}

/**
 * 交換できない理由。交換できるなら null
 * - owned：もう持っている
 * - hidden：シークレットをまだ1つも持っていない（交換の一覧に出ない）
 * - notEnough：かけらが足りない
 */
export type ExchangeBlocker = 'owned' | 'hidden' | 'notEnough';

export function exchangeBlocker(aura: Aura, ownedIds: ReadonlySet<string>, fragments: number): ExchangeBlocker | null {
  if (ownedIds.has(aura.id)) return 'owned';
  if (aura.rarity === 'SECRET' && !ownsSecret(ownedIds)) return 'hidden';
  if (fragments < exchangeCost(aura)) return 'notEnough';
  return null;
}
