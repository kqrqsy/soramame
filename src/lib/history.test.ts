import { describe, expect, it } from 'vitest';
import { distanceKmOfDay, groupByDay, totalMsOfDay } from './history';
import type { SessionRecord } from './session';

const MIN = 60 * 1000;

function at(year: number, month: number, day: number, hour = 0, minute = 0): number {
  return new Date(year, month - 1, day, hour, minute).getTime();
}

function record(id: number, startAt: number, endAt: number): SessionRecord {
  return {
    id,
    startAt,
    endAt,
    mode: 'stopwatch',
    plannedSec: null,
    pauses: [],
    activeSec: Math.floor((endAt - startAt) / 1000),
    tagId: null,
    tagNameSnapshot: null,
    memo: '',
  };
}

const morning = record(1, at(2026, 12, 4, 9, 0), at(2026, 12, 4, 10, 0));
const afternoon = record(2, at(2026, 12, 4, 14, 0), at(2026, 12, 4, 14, 30));
// 12月5日の3:00〜5:00 → 4:00で分かれる（4日に1時間、5日に1時間）
const overnight = record(3, at(2026, 12, 5, 3, 0), at(2026, 12, 5, 5, 0));
const nextDay = record(4, at(2026, 12, 5, 20, 0), at(2026, 12, 5, 20, 45));

describe('groupByDay（履歴を日ごとにまとめる）', () => {
  const groups = groupByDay([morning, afternoon, overnight, nextDay]);

  it('新しい日から順に並ぶ', () => {
    expect(groups.map((g) => g.dayKey)).toEqual(['2026-12-05', '2026-12-04']);
  });

  it('日の中では、新しいセッションから順に並ぶ', () => {
    expect(groups[1]!.entries.map((e) => e.record.id)).toEqual([3, 2, 1]);
  });

  it('4:00をまたいだセッションは両方の日に出て、それぞれの日の分の時間を持つ', () => {
    const day4 = groups[1]!.entries.find((e) => e.record.id === 3)!;
    const day5 = groups[0]!.entries.find((e) => e.record.id === 3)!;
    expect(day4).toMatchObject({ ms: 60 * MIN, split: true });
    expect(day5).toMatchObject({ ms: 60 * MIN, split: true });
  });

  it('4:00をまたがないセッションは split が false', () => {
    expect(groups[1]!.entries.find((e) => e.record.id === 1)!.split).toBe(false);
  });

  it('日の合計は、その日の分だけを足したもの', () => {
    expect(groups[1]!.totalMs).toBe((60 + 30 + 60) * MIN);
    expect(groups[0]!.totalMs).toBe((60 + 45) * MIN);
  });

  it('記録がなければ空', () => {
    expect(groupByDay([])).toEqual([]);
  });
});

describe('totalMsOfDay（ある日の作業時間の合計）', () => {
  it('その日の分だけを合計する（4:00をまたぐ記録はその日の分だけ）', () => {
    expect(totalMsOfDay([morning, afternoon, overnight, nextDay], '2026-12-04')).toBe(150 * MIN);
  });

  it('記録のない日は0', () => {
    expect(totalMsOfDay([morning], '2026-12-10')).toBe(0);
  });
});

describe('distanceKmOfDay（ある日の旅の移動距離）', () => {
  const at = (day: number, hour: number) => new Date(2026, 11, day, hour, 0).getTime();
  const travelRecord = (startAt: number, endAt: number, distanceKm?: number) => ({ startAt, endAt, pauses: [], distanceKm });

  it('その日の記録の距離を合計する', () => {
    const records = [travelRecord(at(4, 9), at(4, 10), 1200), travelRecord(at(4, 13), at(4, 14), 600)];
    expect(distanceKmOfDay(records, '2026-12-04')).toBe(1800);
  });

  it('旅の距離がない記録（フェーズ1の記録）は数えない', () => {
    const records = [travelRecord(at(4, 9), at(4, 10))];
    expect(distanceKmOfDay(records, '2026-12-04')).toBe(0);
  });

  it('朝4:00をまたぐ記録は、それぞれの日の実働時間の割合で分ける', () => {
    const records = [travelRecord(at(5, 3), at(5, 5), 2400)];
    expect(distanceKmOfDay(records, '2026-12-04')).toBe(1200);
    expect(distanceKmOfDay(records, '2026-12-05')).toBe(1200);
  });
});
