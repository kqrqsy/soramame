/**
 * 週間段位と、月曜朝のリザルト（SPEC §16.1・§16.2）。
 * 段位は、その週（月曜4:00〜翌週の月曜4:00）の作業時間で決める。境目の時間は gameConfig.ts の weeklyRankHours。
 */
import { GAME_CONFIG } from '../config/gameConfig';
import { addDays, dayStartOfKey, weekKeyOf } from './time';

const HOUR_MS = 60 * 60 * 1000;

export type RankId = 'bronze' | 'silver' | 'gold' | 'platinum' | 'diamond';

/** 段位の一覧（下から順）。minHours はその段位になる週の作業時間（この時間ちょうどから） */
export const RANKS: ReadonlyArray<{ id: RankId; label: string; minHours: number }> = [
  { id: 'bronze', label: 'ブロンズ', minHours: 0 },
  { id: 'silver', label: 'シルバー', minHours: GAME_CONFIG.weeklyRankHours.silver },
  { id: 'gold', label: 'ゴールド', minHours: GAME_CONFIG.weeklyRankHours.gold },
  { id: 'platinum', label: 'プラチナ', minHours: GAME_CONFIG.weeklyRankHours.platinum },
  { id: 'diamond', label: 'ダイヤ', minHours: GAME_CONFIG.weeklyRankHours.diamond },
];

/** 段位の表示名 */
export function rankLabel(id: RankId): string {
  return RANKS.find((r) => r.id === id)?.label ?? '';
}

/** 段位の順番（ブロンズが0） */
export function rankIndex(id: RankId): number {
  return RANKS.findIndex((r) => r.id === id);
}

/** 週の作業時間（ミリ秒）から段位を決める */
export function rankOf(weekMs: number): RankId {
  let rank: RankId = 'bronze';
  for (const r of RANKS) {
    if (weekMs >= r.minHours * HOUR_MS) rank = r.id;
  }
  return rank;
}

/** 次の段位と、そこまであと何ミリ秒か。ダイヤなら null */
export function nextRankInfo(weekMs: number): { next: RankId; remainingMs: number } | null {
  const next = RANKS[rankIndex(rankOf(weekMs)) + 1];
  if (!next) return null;
  return { next: next.id, remainingMs: next.minHours * HOUR_MS - weekMs };
}

/** 今週の段位と、次の段位まであと何時間か（切り上げ。ホームと旅だよりに出す。DESIGN.md §4.1・§6.3） */
export interface WeekRankStatus {
  rank: RankId;
  label: string;
  /** 次の段位。ダイヤなら null */
  next: { label: string; hours: number } | null;
}

export function weekRankStatus(weekMs: number): WeekRankStatus {
  const rank = rankOf(weekMs);
  const info = nextRankInfo(weekMs);
  return {
    rank,
    label: rankLabel(rank),
    next: info ? { label: rankLabel(info.next), hours: Math.ceil(info.remainingMs / HOUR_MS) } : null,
  };
}

/** 月曜朝のリザルトに出す内容 */
export interface WeekResult {
  /** どの週か（その週の月曜日の日のキー） */
  weekKey: string;
  /** その週の作業時間（ミリ秒） */
  ms: number;
  rank: RankId;
  /** その前の週 */
  previous: { ms: number; rank: RankId };
  /** それより前の週の中で、いちばん多かった週。なければ null */
  bestBefore: { key: string; ms: number } | null;
  /** それまでの自己ベストをこえたか（前の週がない、または全部0時間のときは false） */
  isNewBest: boolean;
}

/** ある週のリザルト。weekly は週ごとの合計（stats.ts の weeklyTotals） */
export function weekResultOf(weekKey: string, weekly: ReadonlyMap<string, number>): WeekResult {
  const ms = weekly.get(weekKey) ?? 0;
  const previousMs = weekly.get(addDays(weekKey, -7)) ?? 0;

  let bestBefore: WeekResult['bestBefore'] = null;
  for (const key of [...weekly.keys()].sort()) {
    if (key >= weekKey) continue;
    const value = weekly.get(key) ?? 0;
    if (value > 0 && (!bestBefore || value > bestBefore.ms)) bestBefore = { key, ms: value };
  }

  return {
    weekKey,
    ms,
    rank: rankOf(ms),
    previous: { ms: previousMs, rank: rankOf(previousMs) },
    bestBefore,
    isNewBest: bestBefore !== null && ms > bestBefore.ms,
  };
}

/**
 * 月曜朝のリザルトを出すなら、その週のキー。出さないなら null。
 * - 出すのは、いまの週の1つ前の週（何週も開かなかったときも、いちばん新しい週の分だけ）
 * - 一度出した週は、もう出さない（shownWeekKeys）
 * - いまの週より前の記録がない（使い始めたばかり）ときは出さない
 * firstRecordStartAt は、いちばん古い記録の開始時刻（記録がなければ null）
 */
export function weekResultToShow(
  now: number,
  firstRecordStartAt: number | null,
  shownWeekKeys: ReadonlySet<string>,
): string | null {
  const thisWeek = weekKeyOf(now);
  const lastWeek = addDays(thisWeek, -7);
  if (shownWeekKeys.has(lastWeek)) return null;
  if (firstRecordStartAt === null || firstRecordStartAt >= dayStartOfKey(thisWeek)) return null;
  return lastWeek;
}
