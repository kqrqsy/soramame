import { describe, expect, it } from 'vitest';
import { formatBytes, formatClock, formatDateTime, formatDayDate, formatDayLabel, formatDuration, formatKm, formatLocalDate, formatLocalTime, formatMonthLabel, formatPercent, formatShortDay, formatTime, formatTimeJa, formatWeekRange } from './format';

const SEC = 1000;
const MIN = 60 * SEC;
const HOUR = 60 * MIN;

describe('formatClock（タイマーの表示）', () => {
  it('1時間未満は 分:秒', () => {
    expect(formatClock(0)).toBe('00:00');
    expect(formatClock(5 * MIN + 7 * SEC)).toBe('05:07');
  });

  it('1時間以上は 時:分:秒', () => {
    expect(formatClock(2 * HOUR + 3 * MIN + 4 * SEC)).toBe('2:03:04');
  });

  it('ふつうは秒未満を切り捨てる', () => {
    expect(formatClock(59 * SEC + 999)).toBe('00:59');
  });

  it('残り時間の表示では秒未満を切り上げる（0になる瞬間まで 00:01 と出す）', () => {
    expect(formatClock(25 * MIN, 'ceil')).toBe('25:00');
    expect(formatClock(1, 'ceil')).toBe('00:01');
  });
});

describe('formatDuration（作業時間の表示）', () => {
  it('1時間未満は「○分」', () => {
    expect(formatDuration(45 * MIN + 59 * SEC)).toBe('45分');
  });

  it('1時間以上は「○時間○分」', () => {
    expect(formatDuration(3 * HOUR + 5 * MIN)).toBe('3時間5分');
  });

  it('0は「0分」', () => {
    expect(formatDuration(0)).toBe('0分');
  });
});

describe('formatTime / formatTimeJa（時刻の表示）', () => {
  const t = new Date(2026, 11, 4, 9, 5).getTime();

  it('時:分', () => {
    expect(formatTime(t)).toBe('9:05');
  });

  it('○時○分', () => {
    expect(formatTimeJa(t)).toBe('9時5分');
  });
});

describe('formatDayLabel（日付の見出し）', () => {
  it('月・日・曜日', () => {
    expect(formatDayLabel('2026-12-04')).toBe('12月4日（金）');
  });
});

describe('formatDayDate（入手日・初到着日の表示。日付の区切りは朝4:00）', () => {
  it('年/月/日', () => {
    expect(formatDayDate(new Date(2026, 11, 4, 10, 0).getTime())).toBe('2026/12/4');
  });

  it('朝4:00より前は、前の日として出す（SPEC §6）', () => {
    expect(formatDayDate(new Date(2026, 11, 5, 3, 59).getTime())).toBe('2026/12/4');
    expect(formatDayDate(new Date(2026, 11, 5, 4, 0).getTime())).toBe('2026/12/5');
  });
});

describe('formatKm（距離の表示）', () => {
  it('四捨五入して、3けたごとにカンマを入れる', () => {
    expect(formatKm(1158.4)).toBe('1,158km');
    expect(formatKm(30447)).toBe('30,447km');
    expect(formatKm(999.6)).toBe('1,000km');
  });

  it('0km', () => {
    expect(formatKm(0)).toBe('0km');
  });

  it('「あと○km」では切り上げにして、着くまで0kmと出さない', () => {
    expect(formatKm(0.4, 'ceil')).toBe('1km');
  });
});

describe('現地時刻の表示（天気の utc_offset_seconds を使う。SPEC §12.1）', () => {
  // 2026年12月4日 3:05（世界標準時）
  const utc = Date.UTC(2026, 11, 4, 3, 5);

  it('時差を足した時刻を出す（端末の時刻の設定に左右されない）', () => {
    expect(formatLocalTime(utc, 9 * 3600)).toBe('12:05');
    expect(formatLocalTime(utc, 5.5 * 3600)).toBe('8:35');
    expect(formatLocalTime(utc, -5 * 3600)).toBe('22:05');
  });

  it('日付も時差を足して出す（日付が変わる場合も）', () => {
    expect(formatLocalDate(utc, 9 * 3600)).toBe('2026年12月4日');
    expect(formatLocalDate(utc, -5 * 3600)).toBe('2026年12月3日');
  });
});

describe('記録の画面の見出し', () => {
  it('週の範囲（月曜〜日曜）', () => {
    expect(formatWeekRange('2026-11-30')).toBe('11月30日〜12月6日');
    expect(formatWeekRange('2026-12-28')).toBe('12月28日〜1月3日');
  });

  it('月の見出し', () => {
    expect(formatMonthLabel('2026-12')).toBe('2026年12月');
  });

  it('短い日付（月/日）', () => {
    expect(formatShortDay('2026-12-04')).toBe('12/4');
  });
});

describe('formatDateTime（バックアップを書き出した日時。端末の時計のまま）', () => {
  it('年/月/日 時:分', () => {
    expect(formatDateTime(new Date(2026, 11, 4, 9, 5).getTime())).toBe('2026/12/4 9:05');
  });

  it('朝4:00より前でも、その日の日付（日付の区切りは使わない）', () => {
    expect(formatDateTime(new Date(2026, 11, 5, 2, 30).getTime())).toBe('2026/12/5 2:30');
  });
});

describe('formatBytes（ファイルの大きさ）', () => {
  it('1MB 未満は KB（切り上げ）', () => {
    expect(formatBytes(0)).toBe('1KB');
    expect(formatBytes(1500)).toBe('2KB');
    expect(formatBytes(1024 * 1023)).toBe('1023KB');
  });

  it('1MB 以上は MB（小数1けた）', () => {
    expect(formatBytes(1024 * 1024)).toBe('1.0MB');
    expect(formatBytes(1024 * 1024 * 2.46)).toBe('2.5MB');
  });
});

describe('formatPercent（確率の表示）', () => {
  it('小数の確率を、%で出す', () => {
    expect(formatPercent(0.59)).toBe('59%');
    expect(formatPercent(0.01)).toBe('1%');
    expect(formatPercent(1)).toBe('100%');
  });

  it('小数第1位まで出す（それより細かいところは四捨五入）', () => {
    expect(formatPercent(0.025)).toBe('2.5%');
    expect(formatPercent(1 / 3)).toBe('33.3%');
  });
});
