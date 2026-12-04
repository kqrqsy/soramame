import { describe, expect, it } from 'vitest';
import type { SessionRecord } from './session';
import {
  bestUpdates,
  dailyTotals,
  heatmapLegendLabels,
  heatmapLevel,
  monthlyTotals,
  periodTotalMs,
  personalBests,
  tagTotals,
  weeklyTotals,
  workedDays,
  type StatRecord,
} from './stats';

const MIN = 60 * 1000;
const HOUR = 60 * MIN;

function at(year: number, month: number, day: number, hour = 0, minute = 0): number {
  return new Date(year, month - 1, day, hour, minute).getTime();
}

/** 一時停止なしの記録 */
function record(startAt: number, endAt: number, tagId: number | null = null, tagNameSnapshot: string | null = null): StatRecord {
  return { startAt, endAt, pauses: [], activeSec: Math.floor((endAt - startAt) / 1000), tagId, tagNameSnapshot };
}

describe('dailyTotals（日ごとの合計。朝4:00で分ける）', () => {
  it('同じ日の作業は合計し、4:00をまたぐ作業は両方の日に分ける', () => {
    const records = [
      record(at(2026, 12, 4, 9), at(2026, 12, 4, 10)),
      record(at(2026, 12, 4, 13), at(2026, 12, 4, 13, 30)),
      record(at(2026, 12, 5, 3), at(2026, 12, 5, 5)),
    ];
    const daily = dailyTotals(records);
    expect(daily.get('2026-12-04')).toBe(1.5 * HOUR + HOUR);
    expect(daily.get('2026-12-05')).toBe(HOUR);
  });

  it('一時停止の時間は入れない', () => {
    const r: SessionRecord = {
      ...record(at(2026, 12, 4, 9), at(2026, 12, 4, 11)),
      pauses: [{ startAt: at(2026, 12, 4, 10), endAt: at(2026, 12, 4, 10, 30) }],
      mode: 'stopwatch',
      plannedSec: null,
      memo: '',
    };
    expect(dailyTotals([r]).get('2026-12-04')).toBe(1.5 * HOUR);
  });
});

describe('weeklyTotals・monthlyTotals（週は月曜4:00、月は日のキーで分ける）', () => {
  const daily = new Map([
    ['2026-11-29', 1 * HOUR], // 日曜 → 11/23の週
    ['2026-11-30', 2 * HOUR], // 月曜 → 11/30の週
    ['2026-12-06', 3 * HOUR], // 日曜 → 11/30の週
    ['2026-12-07', 4 * HOUR], // 月曜 → 12/7の週
  ]);

  it('週ごとの合計', () => {
    const weekly = weeklyTotals(daily);
    expect(weekly.get('2026-11-23')).toBe(1 * HOUR);
    expect(weekly.get('2026-11-30')).toBe(5 * HOUR);
    expect(weekly.get('2026-12-07')).toBe(4 * HOUR);
  });

  it('月ごとの合計', () => {
    const monthly = monthlyTotals(daily);
    expect(monthly.get('2026-11')).toBe(3 * HOUR);
    expect(monthly.get('2026-12')).toBe(7 * HOUR);
  });

  it('期間の合計と、作業した日数', () => {
    expect(periodTotalMs(daily, { kind: 'day', key: '2026-11-30' })).toBe(2 * HOUR);
    expect(periodTotalMs(daily, { kind: 'week', key: '2026-11-30' })).toBe(5 * HOUR);
    expect(periodTotalMs(daily, { kind: 'month', key: '2026-12' })).toBe(7 * HOUR);
    expect(periodTotalMs(daily, { kind: 'all' })).toBe(10 * HOUR);
    expect(workedDays(daily, { kind: 'week', key: '2026-11-30' })).toBe(2);
    expect(workedDays(daily, { kind: 'all' })).toBe(4);
  });
});

describe('tagTotals（タグ別の集計）', () => {
  const records = [
    record(at(2026, 12, 4, 9), at(2026, 12, 4, 10), 1, '勉強'),
    record(at(2026, 12, 4, 11), at(2026, 12, 4, 13), 2, '研究'),
    record(at(2026, 12, 4, 14), at(2026, 12, 4, 14, 30), null),
    record(at(2026, 12, 5, 9), at(2026, 12, 5, 12), 1, '勉強（新）'),
  ];

  it('期間の中のタグごとの合計を、多い順に並べる（タグなしも数える）', () => {
    expect(tagTotals(records, { kind: 'day', key: '2026-12-04' })).toEqual([
      { tagId: 2, tagNameSnapshot: '研究', ms: 2 * HOUR },
      { tagId: 1, tagNameSnapshot: '勉強', ms: 1 * HOUR },
      { tagId: null, tagNameSnapshot: null, ms: 0.5 * HOUR },
    ]);
  });

  it('記録したときの名前は、いちばん新しい記録のものを使う', () => {
    expect(tagTotals(records, { kind: 'all' })[0]).toEqual({ tagId: 1, tagNameSnapshot: '勉強（新）', ms: 4 * HOUR });
  });

  it('4:00をまたぐ作業は、期間に入る分だけを数える', () => {
    const r = [record(at(2026, 12, 5, 3), at(2026, 12, 5, 5), 1, '勉強')];
    expect(tagTotals(r, { kind: 'day', key: '2026-12-05' })).toEqual([{ tagId: 1, tagNameSnapshot: '勉強', ms: HOUR }]);
  });
});

describe('personalBests（自己ベスト。SPEC §16.3）', () => {
  it('記録がなければ、どれもない', () => {
    expect(personalBests([])).toEqual({ longestSession: null, bestDay: null, bestWeek: null });
  });

  it('最長の1回の作業・いちばん多かった日・いちばん多かった週', () => {
    const records = [
      record(at(2026, 11, 30, 9), at(2026, 11, 30, 12)), // 3時間（月曜）
      record(at(2026, 12, 1, 9), at(2026, 12, 1, 11)), // 2時間
      record(at(2026, 12, 1, 13), at(2026, 12, 1, 15, 30)), // 2時間30分 → 12/1は4時間30分
      record(at(2026, 12, 7, 9), at(2026, 12, 7, 13)), // 4時間（次の週）
    ];
    const bests = personalBests(records);
    expect(bests.longestSession).toEqual({ ms: 4 * HOUR, startAt: at(2026, 12, 7, 9) });
    expect(bests.bestDay).toEqual({ key: '2026-12-01', ms: 4.5 * HOUR });
    expect(bests.bestWeek).toEqual({ key: '2026-11-30', ms: 7.5 * HOUR });
  });

  it('4:00をまたぐ作業も、1回の作業としては切らずに数える', () => {
    const bests = personalBests([record(at(2026, 12, 5, 2), at(2026, 12, 5, 6))]);
    expect(bests.longestSession?.ms).toBe(4 * HOUR);
    expect(bests.bestDay?.ms).toBe(2 * HOUR);
  });
});

describe('bestUpdates（作業を終えたときの「自己ベスト更新」）', () => {
  const before = personalBests([record(at(2026, 12, 1, 9), at(2026, 12, 1, 11))]);

  it('前の記録より長くなったものだけを返す', () => {
    const after = personalBests([
      record(at(2026, 12, 1, 9), at(2026, 12, 1, 11)),
      record(at(2026, 12, 2, 9), at(2026, 12, 2, 12)),
    ]);
    expect(bestUpdates(before, after)).toEqual([
      { kind: 'session', ms: 3 * HOUR, previousMs: 2 * HOUR },
      { kind: 'day', ms: 3 * HOUR, previousMs: 2 * HOUR },
      { kind: 'week', ms: 5 * HOUR, previousMs: 2 * HOUR },
    ]);
  });

  it('同じ長さなら更新ではない', () => {
    const after = personalBests([
      record(at(2026, 12, 1, 9), at(2026, 12, 1, 11)),
      record(at(2026, 12, 8, 9), at(2026, 12, 8, 11)),
    ]);
    expect(bestUpdates(before, after)).toEqual([]);
  });

  it('初めての記録では「更新」と出さない', () => {
    expect(bestUpdates(personalBests([]), before)).toEqual([]);
  });
});

describe('heatmapLevel（カレンダーの色の段階。境目は gameConfig の heatmapHours＝1・2・3・5時間）', () => {
  it('0分は0、1時間未満は1、5時間以上は5', () => {
    expect(heatmapLevel(0)).toBe(0);
    expect(heatmapLevel(1)).toBe(1);
    expect(heatmapLevel(HOUR - 1)).toBe(1);
    expect(heatmapLevel(HOUR)).toBe(2);
    expect(heatmapLevel(2 * HOUR)).toBe(3);
    expect(heatmapLevel(3 * HOUR)).toBe(4);
    expect(heatmapLevel(5 * HOUR - 1)).toBe(4);
    expect(heatmapLevel(5 * HOUR)).toBe(5);
    expect(heatmapLevel(12 * HOUR)).toBe(5);
  });
});

describe('heatmapLegendLabels（カレンダーの色の段階の説明）', () => {
  it('境目が1・2・3・5時間なら、6段階', () => {
    expect(heatmapLegendLabels()).toEqual(['なし', '1時間未満', '1〜2時間', '2〜3時間', '3〜5時間', '5時間以上']);
  });
});
