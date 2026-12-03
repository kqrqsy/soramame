/**
 * 豆の獲得（SPEC §7.1）
 * - 50km進むごとに1粒：累計の距離が 50km・100km・150km… を越えるたびに1粒（端数は次の作業に持ち越す）
 * - 首都に着くたびに5粒
 * - おみやげがかぶったら10粒（フェーズ6で使う）
 */
import { GAME_CONFIG } from '../config/gameConfig';

/** 小数の計算誤差で、ちょうど50kmの倍数を取りこぼさないための幅 */
const EPSILON = 1e-9;

/** 何回目の「50km」まで進んだか */
function stepsReached(totalKm: number): number {
  return Math.floor(totalKm / GAME_CONFIG.beans.perKm + EPSILON);
}

/** 累計の距離が prevTotalKm から newTotalKm になったときにもらえる豆 */
export function beansForDistance(prevTotalKm: number, newTotalKm: number): number {
  return Math.max(0, stepsReached(newTotalKm) - stepsReached(prevTotalKm));
}

/** 首都に着いた回数の分の豆 */
export function beansForArrivals(count: number): number {
  return count * GAME_CONFIG.beans.onArrival;
}

/** おみやげがかぶった回数の分の豆 */
export function beansForSouvenirDuplicates(count: number): number {
  return count * GAME_CONFIG.beans.onDuplicateSouvenir;
}

export interface SessionBeans {
  /** 移動の分 */
  distance: number;
  /** 到着の分 */
  arrival: number;
  total: number;
}

/** 1回の作業でもらえる豆 */
export function sessionBeans(input: { prevTotalKm: number; newTotalKm: number; arrivals: number }): SessionBeans {
  const distance = beansForDistance(input.prevTotalKm, input.newTotalKm);
  const arrival = beansForArrivals(input.arrivals);
  return { distance, arrival, total: distance + arrival };
}
