/**
 * おみやげの抽選と、持ち物への入れ方（SPEC §10・§18.3）
 * - 首都に着くたびに1つ、完全ランダムで引く：★1 50%／★2 30%／★3 20%
 * - かぶったら豆10粒
 * - 引いた★のおみやげが、まだない（出典を確認できていない）国では「準備中」にして、豆10粒
 * ここには保存の処理を入れない（保存は作業を終えたときに src/store/timerStore.ts で行う）。
 */
import { GAME_CONFIG } from '../config/gameConfig';
import type { Rng } from './gacha';

/** おみやげの★（1〜3） */
export type SouvenirStar = 1 | 2 | 3;

export const SOUVENIR_STARS: ReadonlyArray<SouvenirStar> = [1, 2, 3];

/** 1回の抽選の結果。souvenirId が null のときは「準備中」 */
export interface SouvenirDraw {
  star: SouvenirStar;
  souvenirId: string | null;
}

/**
 * 抽選の結果の種類
 * - new：初めて手に入れた
 * - duplicate：もう持っていた（かぶり。豆10粒）
 * - notReady：準備中（豆10粒）
 */
export type SouvenirKind = 'new' | 'duplicate' | 'notReady';

/** 着いた首都で手に入れたおみやげ（記録の「着いた首都」に残す） */
export interface ArrivalSouvenir extends SouvenirDraw {
  kind: SouvenirKind;
}

/** 持っているおみやげ（SPEC §19 souvenirs） */
export interface OwnedSouvenirRow {
  /** おみやげのID（src/data/souvenirs.json） */
  id: string;
  /** 手に入れた回数（かぶりも含む） */
  count: number;
  /** 初めて手に入れた時刻（着いた時刻） */
  firstAt: number;
  /** 初めて手に入れた首都 */
  firstCapitalId: string;
}

/** 国と★から、アプリに出してよい（確認済みの）おみやげを探す関数。なければ undefined */
export type SouvenirLookup = (countryCode: string, star: SouvenirStar) => { id: string } | undefined;

/** 乱数の値（0以上1未満）から、決めた割合どおりに★を決める */
export function pickStar(r: number): SouvenirStar {
  let sum = 0;
  for (const star of SOUVENIR_STARS) {
    sum += GAME_CONFIG.souvenirRates[star];
    if (r < sum) return star;
  }
  // 割合の合計が小数の誤差で1にわずかに足りないときは、いちばん上の★にする
  return SOUVENIR_STARS[SOUVENIR_STARS.length - 1]!;
}

/** 着いた国のおみやげを1つ引く。国がわからないときや、その★のおみやげがないときは「準備中」 */
export function drawSouvenir(countryCode: string | undefined, rng: Rng, lookup: SouvenirLookup): SouvenirDraw {
  const star = pickStar(rng());
  const found = countryCode ? lookup(countryCode, star) : undefined;
  return { star, souvenirId: found?.id ?? null };
}

/** 引いた順に、新しいか・かぶりか・準備中かを決める（同じ作業の中で2回目に引いたものは、かぶり） */
export function souvenirKinds(draws: ReadonlyArray<SouvenirDraw>, ownedIds: ReadonlySet<string>): SouvenirKind[] {
  const seen = new Set(ownedIds);
  return draws.map((draw) => {
    if (draw.souvenirId === null) return 'notReady';
    if (seen.has(draw.souvenirId)) return 'duplicate';
    seen.add(draw.souvenirId);
    return 'new';
  });
}

/** 結果の種類ごとの豆 */
export function beansForSouvenirKind(kind: SouvenirKind): number {
  if (kind === 'duplicate') return GAME_CONFIG.beans.onDuplicateSouvenir;
  if (kind === 'notReady') return GAME_CONFIG.beans.onSouvenirNotReady;
  return 0;
}

/** 作業中に着いた首都と、そこで引いたおみやげ */
export interface SouvenirGain {
  capitalId: string;
  /** 着いた時刻 */
  at: number;
  draw: SouvenirDraw;
}

export interface SettledSouvenirs {
  /** 書きかえる持ち物（新しく手に入れたもの・回数が増えたもの） */
  rows: OwnedSouvenirRow[];
  /** 着いた順の、結果の種類 */
  kinds: SouvenirKind[];
  /** もらえる豆（かぶり・準備中の分） */
  beans: number;
}

/**
 * 作業を終えたときに、引いたおみやげを持ち物に入れる。
 * owned には、引いたおみやげのうち、すでに持っているものを渡す（ほかのものが入っていてもよい）。
 */
export function settleSouvenirs(gains: ReadonlyArray<SouvenirGain>, owned: ReadonlyArray<OwnedSouvenirRow>): SettledSouvenirs {
  const kinds = souvenirKinds(
    gains.map((g) => g.draw),
    new Set(owned.map((row) => row.id)),
  );
  const changed = new Map<string, OwnedSouvenirRow>();
  const ownedById = new Map(owned.map((row) => [row.id, row]));
  let beans = 0;
  gains.forEach((gain, i) => {
    beans += beansForSouvenirKind(kinds[i]!);
    const id = gain.draw.souvenirId;
    if (id === null) return;
    const before = changed.get(id) ?? ownedById.get(id);
    changed.set(
      id,
      before
        ? { ...before, count: before.count + 1 }
        : { id, count: 1, firstAt: gain.at, firstCapitalId: gain.capitalId },
    );
  });
  return { rows: [...changed.values()], kinds, beans };
}
