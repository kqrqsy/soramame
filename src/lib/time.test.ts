import { describe, expect, it } from 'vitest';
import {
  addDays,
  dayKeyOf,
  dayStartOf,
  dayStartOfKey,
  monthDayKeys,
  monthKeyOf,
  addMonths,
  nextDayStartOf,
  splitIntervalsByDay,
  weekDayKeys,
  weekKeyOf,
  weekKeyOfDay,
  weekStartOf,
} from './time';

/** 端末の時刻（ローカル時刻）でタイムスタンプを作る。month は 1〜12 */
function at(year: number, month: number, day: number, hour = 0, minute = 0, second = 0): number {
  return new Date(year, month - 1, day, hour, minute, second).getTime();
}

const MIN = 60 * 1000;
const HOUR = 60 * MIN;

describe('dayStartOf（その時刻が属する日の始まり＝朝4:00）', () => {
  it('4:00ちょうどは、その日の始まり', () => {
    expect(dayStartOf(at(2026, 12, 4, 4, 0))).toBe(at(2026, 12, 4, 4, 0));
  });

  it('昼の時刻は、その日の4:00に属する', () => {
    expect(dayStartOf(at(2026, 12, 4, 13, 30))).toBe(at(2026, 12, 4, 4, 0));
  });

  it('3:59は、前の日に属する', () => {
    expect(dayStartOf(at(2026, 12, 4, 3, 59, 59))).toBe(at(2026, 12, 3, 4, 0));
  });

  it('月初めの0:30は、前の月の最終日に属する', () => {
    expect(dayStartOf(at(2027, 1, 1, 0, 30))).toBe(at(2026, 12, 31, 4, 0));
  });
});

describe('nextDayStartOf（次の日の始まり）', () => {
  it('昼の時刻の次の境界は、翌日の4:00', () => {
    expect(nextDayStartOf(at(2026, 12, 4, 13, 0))).toBe(at(2026, 12, 5, 4, 0));
  });

  it('深夜2:00の次の境界は、同じ日付の4:00', () => {
    expect(nextDayStartOf(at(2026, 12, 5, 2, 0))).toBe(at(2026, 12, 5, 4, 0));
  });

  it('月末をまたいでも正しい', () => {
    expect(nextDayStartOf(at(2026, 2, 28, 12, 0))).toBe(at(2026, 3, 1, 4, 0));
  });
});

describe('dayKeyOf（日を表すキー）', () => {
  it('4:00以降はその日付', () => {
    expect(dayKeyOf(at(2026, 12, 4, 4, 0))).toBe('2026-12-04');
  });

  it('4:00より前は前の日付', () => {
    expect(dayKeyOf(at(2026, 12, 4, 3, 59))).toBe('2026-12-03');
  });

  it('年をまたぐ深夜は前の年の日付', () => {
    expect(dayKeyOf(at(2027, 1, 1, 1, 0))).toBe('2026-12-31');
  });
});

describe('dayStartOfKey（キーから日の始まりを求める）', () => {
  it('キーの日付の4:00を返す', () => {
    expect(dayStartOfKey('2026-12-04')).toBe(at(2026, 12, 4, 4, 0));
  });
});

describe('splitIntervalsByDay（区間を朝4:00で分ける）', () => {
  it('4:00をまたがない区間は、1日分にまとまる', () => {
    const result = splitIntervalsByDay([{ start: at(2026, 12, 4, 10, 0), end: at(2026, 12, 4, 11, 30) }]);
    expect(result).toEqual([{ dayKey: '2026-12-04', ms: 90 * MIN }]);
  });

  it('4:00をまたぐ区間は、4:00で2日に分かれる', () => {
    const result = splitIntervalsByDay([{ start: at(2026, 12, 5, 3, 0), end: at(2026, 12, 5, 5, 30) }]);
    expect(result).toEqual([
      { dayKey: '2026-12-04', ms: 1 * HOUR },
      { dayKey: '2026-12-05', ms: 90 * MIN },
    ]);
  });

  it('4:00ちょうどに終わる区間は、前の日だけに入る', () => {
    const result = splitIntervalsByDay([{ start: at(2026, 12, 5, 3, 0), end: at(2026, 12, 5, 4, 0) }]);
    expect(result).toEqual([{ dayKey: '2026-12-04', ms: 1 * HOUR }]);
  });

  it('4:00ちょうどに始まる区間は、その日だけに入る', () => {
    const result = splitIntervalsByDay([{ start: at(2026, 12, 5, 4, 0), end: at(2026, 12, 5, 5, 0) }]);
    expect(result).toEqual([{ dayKey: '2026-12-05', ms: 1 * HOUR }]);
  });

  it('2回以上の4:00をまたぐ長い区間は、3日以上に分かれる', () => {
    const result = splitIntervalsByDay([{ start: at(2026, 12, 4, 22, 0), end: at(2026, 12, 6, 6, 0) }]);
    expect(result).toEqual([
      { dayKey: '2026-12-04', ms: 6 * HOUR },
      { dayKey: '2026-12-05', ms: 24 * HOUR },
      { dayKey: '2026-12-06', ms: 2 * HOUR },
    ]);
  });

  it('同じ日の複数の区間は、合計される', () => {
    const result = splitIntervalsByDay([
      { start: at(2026, 12, 4, 10, 0), end: at(2026, 12, 4, 10, 30) },
      { start: at(2026, 12, 4, 11, 0), end: at(2026, 12, 4, 11, 20) },
    ]);
    expect(result).toEqual([{ dayKey: '2026-12-04', ms: 50 * MIN }]);
  });

  it('長さが0以下の区間は無視する', () => {
    const t = at(2026, 12, 4, 10, 0);
    expect(splitIntervalsByDay([{ start: t, end: t }])).toEqual([]);
    expect(splitIntervalsByDay([{ start: t, end: t - MIN }])).toEqual([]);
  });

  it('結果は日付の古い順に並ぶ', () => {
    const result = splitIntervalsByDay([
      { start: at(2026, 12, 6, 10, 0), end: at(2026, 12, 6, 11, 0) },
      { start: at(2026, 12, 4, 10, 0), end: at(2026, 12, 4, 11, 0) },
    ]);
    expect(result.map((r) => r.dayKey)).toEqual(['2026-12-04', '2026-12-06']);
  });
});

describe('addDays（日のキーを何日か進める・戻す）', () => {
  it('1日進める', () => {
    expect(addDays('2026-12-04', 1)).toBe('2026-12-05');
  });

  it('月末・年末をまたいで進める', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  });

  it('1日戻す（月の初めから前の月の末へ）', () => {
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });

  it('うるう年の2月29日も数える', () => {
    expect(addDays('2028-03-01', -1)).toBe('2028-02-29');
  });

  it('0なら同じ日', () => {
    expect(addDays('2026-12-04', 0)).toBe('2026-12-04');
  });
});

describe('週の区切り（月曜4:00。SPEC §6）', () => {
  it('金曜の昼は、その週の月曜4:00に属する', () => {
    expect(weekStartOf(at(2026, 12, 4, 13, 0))).toBe(at(2026, 11, 30, 4, 0));
    expect(weekKeyOf(at(2026, 12, 4, 13, 0))).toBe('2026-11-30');
  });

  it('月曜4:00ちょうどから新しい週', () => {
    expect(weekKeyOf(at(2026, 12, 7, 4, 0))).toBe('2026-12-07');
  });

  it('月曜3:59は、まだ前の週（日曜の続き）', () => {
    expect(weekKeyOf(at(2026, 12, 7, 3, 59, 59))).toBe('2026-11-30');
  });

  it('日曜の深夜は、その週に属する', () => {
    expect(weekKeyOf(at(2026, 12, 6, 23, 30))).toBe('2026-11-30');
  });

  it('年をまたぐ週（12/28の月曜〜1/3）', () => {
    expect(weekKeyOf(at(2027, 1, 3, 20, 0))).toBe('2026-12-28');
    expect(weekKeyOf(at(2027, 1, 4, 3, 0))).toBe('2026-12-28');
  });

  it('日のキーから、その日が属する週のキー', () => {
    expect(weekKeyOfDay('2026-12-04')).toBe('2026-11-30');
    expect(weekKeyOfDay('2026-11-30')).toBe('2026-11-30');
    expect(weekKeyOfDay('2026-12-06')).toBe('2026-11-30');
    expect(weekKeyOfDay('2026-12-07')).toBe('2026-12-07');
  });

  it('週の7日分のキー（月曜から日曜）', () => {
    expect(weekDayKeys('2026-12-28')).toEqual([
      '2026-12-28',
      '2026-12-29',
      '2026-12-30',
      '2026-12-31',
      '2027-01-01',
      '2027-01-02',
      '2027-01-03',
    ]);
  });
});

describe('月の区切り（日のキーの年・月。月初めの0:00〜3:59は前の月）', () => {
  it('日のキーから月のキー', () => {
    expect(monthKeyOf('2026-12-04')).toBe('2026-12');
  });

  it('1月1日の3:00は、前の年の12月31日に属するので12月', () => {
    expect(monthKeyOf(dayKeyOf(at(2027, 1, 1, 3, 0)))).toBe('2026-12');
  });
});

describe('月の日付（カレンダー）', () => {
  it('その月の日のキーを1日から月末まで', () => {
    const days = monthDayKeys('2026-02');
    expect(days).toHaveLength(28);
    expect(days[0]).toBe('2026-02-01');
    expect(days[27]).toBe('2026-02-28');
    expect(monthDayKeys('2028-02')).toHaveLength(29);
    expect(monthDayKeys('2026-12')).toHaveLength(31);
  });

  it('月を進める・戻す（年をまたいでも）', () => {
    expect(addMonths('2026-12', 1)).toBe('2027-01');
    expect(addMonths('2026-01', -1)).toBe('2025-12');
    expect(addMonths('2026-05', 0)).toBe('2026-05');
  });
});
