/**
 * 日付の境界（朝4:00）と週の境界（月曜4:00）の処理をまとめたファイル。
 * 「1日」は朝4:00〜翌朝4:00、「1週」は月曜4:00〜翌週の月曜4:00（端末の時刻）。
 * 「1か月」は、日のキーの年・月で決める（月初めの0:00〜3:59は前の月の最終日に属する）。
 * 境界の計算は、必ずこのファイルの関数を使うこと。
 */
import { GAME_CONFIG } from '../config/gameConfig';

const BOUNDARY_HOUR = GAME_CONFIG.dayBoundaryHour;

/** 時間の区間（ミリ秒のタイムスタンプ。start は含み、end は含まない） */
export interface Interval {
  start: number;
  end: number;
}

/** 日ごとの合計時間 */
export interface DayAmount {
  /** 日を表すキー（例：'2026-12-04'） */
  dayKey: string;
  /** その日の分の時間（ミリ秒） */
  ms: number;
}

/** 年・月（1〜12）・日の4:00のタイムスタンプ。月末を超えた日付も自動で繰り上がる */
function boundaryOf(year: number, month: number, day: number): number {
  return new Date(year, month - 1, day, BOUNDARY_HOUR, 0, 0, 0).getTime();
}

/** その時刻が属する「日」の始まり（朝4:00）のタイムスタンプ */
export function dayStartOf(ts: number): number {
  const d = new Date(ts);
  const sameDateBoundary = boundaryOf(d.getFullYear(), d.getMonth() + 1, d.getDate());
  if (ts >= sameDateBoundary) {
    return sameDateBoundary;
  }
  // 0:00〜3:59 は、前の日に属する
  return boundaryOf(d.getFullYear(), d.getMonth() + 1, d.getDate() - 1);
}

/** その時刻のあとに来る、次の「日」の始まり（朝4:00）のタイムスタンプ */
export function nextDayStartOf(ts: number): number {
  const start = new Date(dayStartOf(ts));
  return boundaryOf(start.getFullYear(), start.getMonth() + 1, start.getDate() + 1);
}

/** その時刻が属する「日」のキー（例：'2026-12-04'）。4:00より前は前の日付になる */
export function dayKeyOf(ts: number): string {
  const start = new Date(dayStartOf(ts));
  const y = start.getFullYear();
  const m = String(start.getMonth() + 1).padStart(2, '0');
  const d = String(start.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** キー（例：'2026-12-04'）の日の始まり（その日付の4:00）のタイムスタンプ */
export function dayStartOfKey(dayKey: string): number {
  const [y, m, d] = dayKey.split('-').map(Number);
  return boundaryOf(y ?? 0, m ?? 1, d ?? 1);
}

/**
 * 区間を朝4:00で区切り、日ごとの合計時間を求める。
 * 例：3:00〜5:30 → 前の日に1時間、その日に1時間30分
 * 結果は日付の古い順に並ぶ。
 */
export function splitIntervalsByDay(intervals: ReadonlyArray<Interval>): DayAmount[] {
  const totals = new Map<string, number>();

  for (const { start, end } of intervals) {
    let cursor = start;
    while (cursor < end) {
      const pieceEnd = Math.min(end, nextDayStartOf(cursor));
      const key = dayKeyOf(cursor);
      totals.set(key, (totals.get(key) ?? 0) + (pieceEnd - cursor));
      cursor = pieceEnd;
    }
  }

  return [...totals.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([dayKey, ms]) => ({ dayKey, ms }));
}

/**
 * 日のキー（例：'2026-12-04'）を n 日進めたキー（n がマイナスなら戻す）。
 * 時刻を使わず、カレンダーの日付だけで計算する（夏時間などの影響を受けないよう UTC で数える）。
 */
export function addDays(dayKey: string, n: number): string {
  const [y, m, d] = dayKey.split('-').map(Number);
  const date = new Date(Date.UTC(y ?? 0, (m ?? 1) - 1, (d ?? 1) + n));
  const yy = date.getUTCFullYear();
  const mm = String(date.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(date.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

/** 日のキー（例：'2026-12-04'）の曜日（0：日曜〜6：土曜）。カレンダーの日付だけで決める */
export function weekdayOfKey(dayKey: string): number {
  const [y, m, d] = dayKey.split('-').map(Number);
  return new Date(Date.UTC(y ?? 0, (m ?? 1) - 1, d ?? 1)).getUTCDay();
}

/** 日のキーから、その日が属する週のキー（その週の月曜日の日のキー。例：'2026-11-30'） */
export function weekKeyOfDay(dayKey: string): string {
  // 月曜は0日、火曜は1日…日曜は6日さかのぼる
  return addDays(dayKey, -((weekdayOfKey(dayKey) + 6) % 7));
}

/** その時刻が属する週のキー（月曜4:00〜翌週の月曜4:00。例：'2026-11-30'） */
export function weekKeyOf(ts: number): string {
  return weekKeyOfDay(dayKeyOf(ts));
}

/** その時刻が属する週の始まり（月曜4:00）のタイムスタンプ */
export function weekStartOf(ts: number): number {
  return dayStartOfKey(weekKeyOf(ts));
}

/** 週のキーから、その週の7日分の日のキー（月曜から日曜） */
export function weekDayKeys(weekKey: string): string[] {
  return Array.from({ length: 7 }, (_, i) => addDays(weekKey, i));
}

/** 日のキーから、その日が属する月のキー（例：'2026-12'） */
export function monthKeyOf(dayKey: string): string {
  return dayKey.slice(0, 7);
}

/** 月のキー（例：'2026-12'）の、1日から月末までの日のキー */
export function monthDayKeys(monthKey: string): string[] {
  const [y, m] = monthKey.split('-').map(Number);
  const days = new Date(Date.UTC(y ?? 0, m ?? 1, 0)).getUTCDate();
  return Array.from({ length: days }, (_, i) => `${monthKey}-${String(i + 1).padStart(2, '0')}`);
}

/** 月のキーを n か月進めたキー（n がマイナスなら戻す） */
export function addMonths(monthKey: string, n: number): string {
  const [y, m] = monthKey.split('-').map(Number);
  const date = new Date(Date.UTC(y ?? 0, (m ?? 1) - 1 + n, 1));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
}
