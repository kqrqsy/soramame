/**
 * 日付の境界（朝4:00）の処理をまとめたファイル。
 * 「1日」は朝4:00〜翌朝4:00（端末の時刻）。境界の計算は、必ずこのファイルの関数を使うこと。
 * （週の境界＝月曜4:00 は、使うフェーズになったらここに追加する）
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
