/**
 * 履歴一覧のための集計（日ごと＝朝4:00区切り）
 */
import { activeMsByDay, type SessionRecord } from './session';

/** ある日の中の、1件のセッション */
export interface DayEntry {
  record: SessionRecord;
  /** この日の分の実働時間（ミリ秒） */
  ms: number;
  /** 朝4:00をまたいで、ほかの日にも分かれているか */
  split: boolean;
}

/** 1日分のまとまり */
export interface DayGroup {
  dayKey: string;
  /** この日の実働時間の合計（ミリ秒） */
  totalMs: number;
  /** 新しいセッションから順 */
  entries: DayEntry[];
}

/**
 * セッションを日ごとにまとめる（新しい日から順）。
 * 4:00をまたいだセッションは両方の日に入り、それぞれの日の分の時間を持つ。
 */
export function groupByDay(records: ReadonlyArray<SessionRecord>): DayGroup[] {
  const groups = new Map<string, DayGroup>();

  for (const record of records) {
    const parts = activeMsByDay(record);
    for (const { dayKey, ms } of parts) {
      let group = groups.get(dayKey);
      if (!group) {
        group = { dayKey, totalMs: 0, entries: [] };
        groups.set(dayKey, group);
      }
      group.totalMs += ms;
      group.entries.push({ record, ms, split: parts.length > 1 });
    }
  }

  const result = [...groups.values()].sort((a, b) => (a.dayKey < b.dayKey ? 1 : a.dayKey > b.dayKey ? -1 : 0));
  for (const group of result) {
    group.entries.sort((a, b) => b.record.startAt - a.record.startAt);
  }
  return result;
}

/** ある日の実働時間の合計（ミリ秒） */
export function totalMsOfDay(records: ReadonlyArray<Pick<SessionRecord, 'startAt' | 'endAt' | 'pauses'>>, dayKey: string): number {
  let total = 0;
  for (const record of records) {
    for (const part of activeMsByDay(record)) {
      if (part.dayKey === dayKey) total += part.ms;
    }
  }
  return total;
}
