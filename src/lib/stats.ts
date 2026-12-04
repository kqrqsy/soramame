/**
 * 記録の集計（SPEC §15・§16.3）：日・週・月・累計の作業時間、タグ別の集計、自己ベスト。
 * 日は朝4:00、週は月曜4:00で区切る（区切りの計算は time.ts）。
 * 4:00をまたぐ作業は、日ごとに分けて数える（SPEC §4.4）。
 */
import { GAME_CONFIG } from '../config/gameConfig';
import { activeMsByDay, type SessionRecord } from './session';
import { monthKeyOf, weekKeyOfDay } from './time';

/** 集計に使う、記録の項目 */
export type StatRecord = Pick<SessionRecord, 'startAt' | 'endAt' | 'pauses' | 'activeSec' | 'tagId' | 'tagNameSnapshot'>;

/** 集計する期間。key は、日：'2026-12-04'、週：その週の月曜日の日のキー、月：'2026-12' */
export type StatPeriod =
  | { kind: 'day'; key: string }
  | { kind: 'week'; key: string }
  | { kind: 'month'; key: string }
  | { kind: 'all' };

/** その日（日のキー）が期間に入るか */
export function periodContains(period: StatPeriod, dayKey: string): boolean {
  switch (period.kind) {
    case 'day':
      return dayKey === period.key;
    case 'week':
      return weekKeyOfDay(dayKey) === period.key;
    case 'month':
      return monthKeyOf(dayKey) === period.key;
    case 'all':
      return true;
  }
}

/** 日ごとの実働時間の合計（ミリ秒）。キーは日のキー */
export function dailyTotals(records: ReadonlyArray<Pick<SessionRecord, 'startAt' | 'endAt' | 'pauses'>>): Map<string, number> {
  const totals = new Map<string, number>();
  for (const record of records) {
    for (const { dayKey, ms } of activeMsByDay(record)) {
      totals.set(dayKey, (totals.get(dayKey) ?? 0) + ms);
    }
  }
  return totals;
}

/** 日ごとの合計を、keyOf で決めたまとまりごとに足す */
function groupTotals(daily: ReadonlyMap<string, number>, keyOf: (dayKey: string) => string): Map<string, number> {
  const totals = new Map<string, number>();
  for (const [dayKey, ms] of daily) {
    const key = keyOf(dayKey);
    totals.set(key, (totals.get(key) ?? 0) + ms);
  }
  return totals;
}

/** 週ごとの合計（ミリ秒）。キーはその週の月曜日の日のキー */
export function weeklyTotals(daily: ReadonlyMap<string, number>): Map<string, number> {
  return groupTotals(daily, weekKeyOfDay);
}

/** 月ごとの合計（ミリ秒）。キーは '2026-12' の形 */
export function monthlyTotals(daily: ReadonlyMap<string, number>): Map<string, number> {
  return groupTotals(daily, monthKeyOf);
}

/** 期間の実働時間の合計（ミリ秒） */
export function periodTotalMs(daily: ReadonlyMap<string, number>, period: StatPeriod): number {
  let total = 0;
  for (const [dayKey, ms] of daily) {
    if (periodContains(period, dayKey)) total += ms;
  }
  return total;
}

/** 期間の中で作業した日数 */
export function workedDays(daily: ReadonlyMap<string, number>, period: StatPeriod): number {
  let count = 0;
  for (const [dayKey, ms] of daily) {
    if (ms > 0 && periodContains(period, dayKey)) count += 1;
  }
  return count;
}

/** タグ1つ分の合計 */
export interface TagTotal {
  /** タグのID。タグなしは null */
  tagId: number | null;
  /** いちばん新しい記録の、記録したときのタグ名（削除したタグの表示に使う） */
  tagNameSnapshot: string | null;
  ms: number;
}

/** 期間の中のタグ別の合計（多い順。タグなしも1つのまとまりとして数える） */
export function tagTotals(records: ReadonlyArray<StatRecord>, period: StatPeriod): TagTotal[] {
  const totals = new Map<number | null, TagTotal & { latestStartAt: number }>();
  for (const record of records) {
    const ms = activeMsByDay(record)
      .filter((part) => periodContains(period, part.dayKey))
      .reduce((sum, part) => sum + part.ms, 0);
    if (ms <= 0) continue;
    const total = totals.get(record.tagId);
    if (!total) {
      totals.set(record.tagId, {
        tagId: record.tagId,
        tagNameSnapshot: record.tagNameSnapshot,
        ms,
        latestStartAt: record.startAt,
      });
      continue;
    }
    total.ms += ms;
    if (record.startAt > total.latestStartAt) {
      total.latestStartAt = record.startAt;
      total.tagNameSnapshot = record.tagNameSnapshot;
    }
  }
  return [...totals.values()]
    .sort((a, b) => b.ms - a.ms)
    .map(({ tagId, tagNameSnapshot, ms }) => ({ tagId, tagNameSnapshot, ms }));
}

/** 自己ベスト（SPEC §16.3） */
export interface PersonalBests {
  /** 最長の連続作業時間（1回の作業。4:00をまたいでも切らない） */
  longestSession: { ms: number; startAt: number } | null;
  /** 作業時間がいちばん多かった日 */
  bestDay: { key: string; ms: number } | null;
  /** 作業時間がいちばん多かった週 */
  bestWeek: { key: string; ms: number } | null;
}

/** いちばん多いもの（同じなら古いほう） */
function maxEntry(totals: ReadonlyMap<string, number>): { key: string; ms: number } | null {
  let best: { key: string; ms: number } | null = null;
  for (const key of [...totals.keys()].sort()) {
    const ms = totals.get(key) ?? 0;
    if (ms > 0 && (!best || ms > best.ms)) best = { key, ms };
  }
  return best;
}

/** 記録から自己ベストを求める */
export function personalBests(records: ReadonlyArray<Pick<SessionRecord, 'startAt' | 'endAt' | 'pauses' | 'activeSec'>>): PersonalBests {
  let longestSession: PersonalBests['longestSession'] = null;
  for (const record of records) {
    const ms = record.activeSec * 1000;
    if (ms > 0 && (!longestSession || ms > longestSession.ms)) longestSession = { ms, startAt: record.startAt };
  }
  const daily = dailyTotals(records);
  return { longestSession, bestDay: maxEntry(daily), bestWeek: maxEntry(weeklyTotals(daily)) };
}

/** 自己ベストの更新 */
export interface BestUpdate {
  kind: 'session' | 'day' | 'week';
  ms: number;
  previousMs: number;
}

/**
 * 作業を終えたときに、自己ベストを更新したか（前の値より長くなったものだけ）。
 * 初めての記録のときは、比べる相手がないので「更新」としない。
 */
export function bestUpdates(before: PersonalBests, after: PersonalBests): BestUpdate[] {
  const pairs: Array<[BestUpdate['kind'], { ms: number } | null, { ms: number } | null]> = [
    ['session', before.longestSession, after.longestSession],
    ['day', before.bestDay, after.bestDay],
    ['week', before.bestWeek, after.bestWeek],
  ];
  return pairs.flatMap(([kind, prev, next]) =>
    prev && next && next.ms > prev.ms ? [{ kind, ms: next.ms, previousMs: prev.ms }] : [],
  );
}

/**
 * カレンダー（ヒートマップ）の色の段階。0：作業なし、1〜：境目（gameConfig の heatmapHours）をこえるごとに1つ上がる。
 * 境目が 1・2・3・5時間なら、1：1時間未満、2：1〜2時間、3：2〜3時間、4：3〜5時間、5：5時間以上
 */
export function heatmapLevel(ms: number): number {
  if (ms <= 0) return 0;
  return 1 + GAME_CONFIG.heatmapHours.filter((h) => ms >= h * 60 * 60 * 1000).length;
}

/** カレンダーの色の段階の説明（凡例。heatmapLevel の 0〜5 の順）。境目は gameConfig の heatmapHours */
export function heatmapLegendLabels(): string[] {
  const hours = GAME_CONFIG.heatmapHours;
  return [
    'なし',
    `${hours[0]}時間未満`,
    ...hours.slice(0, -1).map((h, i) => `${h}〜${hours[i + 1]}時間`),
    `${hours[hours.length - 1]}時間以上`,
  ];
}
