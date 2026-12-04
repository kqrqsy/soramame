import { describe, expect, it } from 'vitest';
import { dailyActivity, isLoginDay, liveLoginStatus, loginDayKeys, loginStreaks, type LoginRecord } from './login';

const MIN = 60 * 1000;

function at(year: number, month: number, day: number, hour = 0, minute = 0): number {
  return new Date(year, month - 1, day, hour, minute).getTime();
}

function record(startAt: number, endAt: number, arrivalTimes: number[] = []): LoginRecord {
  return {
    startAt,
    endAt,
    pauses: [],
    arrivals: arrivalTimes.map((t) => ({ capitalId: 'kr-seoul', at: t, lap: 1 })),
  };
}

describe('isLoginDay（その日がログイン日か。SPEC §6）', () => {
  it('首都に1回以上着いた日はログイン', () => {
    expect(isLoginDay({ activeMs: 5 * MIN, arrivals: 1 })).toBe(true);
  });

  it('実働時間の合計が30分以上の日はログイン', () => {
    expect(isLoginDay({ activeMs: 30 * MIN, arrivals: 0 })).toBe(true);
  });

  it('30分未満で、着いていない日はログインではない', () => {
    expect(isLoginDay({ activeMs: 30 * MIN - 1000, arrivals: 0 })).toBe(false);
  });
});

describe('dailyActivity / loginDayKeys（日ごとの集計）', () => {
  it('1日に何回かに分けた作業は、合計して判定する', () => {
    const records = [record(at(2026, 12, 4, 9), at(2026, 12, 4, 9, 20)), record(at(2026, 12, 4, 14), at(2026, 12, 4, 14, 15))];
    expect(dailyActivity(records).get('2026-12-04')).toEqual({ activeMs: 35 * MIN, arrivals: 0 });
    expect([...loginDayKeys(records)]).toEqual(['2026-12-04']);
  });

  it('朝4:00をまたいだ作業は、日ごとに分けて判定する', () => {
    // 3:40〜4:20 の40分 → 前の日に20分、その日に20分。どちらも30分に届かない
    const records = [record(at(2026, 12, 5, 3, 40), at(2026, 12, 5, 4, 20))];
    expect(dailyActivity(records).get('2026-12-04')).toEqual({ activeMs: 20 * MIN, arrivals: 0 });
    expect(dailyActivity(records).get('2026-12-05')).toEqual({ activeMs: 20 * MIN, arrivals: 0 });
    expect(loginDayKeys(records).size).toBe(0);
  });

  it('到着は、着いた時刻の日に数える', () => {
    const records = [record(at(2026, 12, 5, 3, 50), at(2026, 12, 5, 4, 10), [at(2026, 12, 5, 4, 5)])];
    expect([...loginDayKeys(records)]).toEqual(['2026-12-05']);
  });

  it('到着の記録がない記録（フェーズ1の記録）も、作業時間で判定する', () => {
    const old = { startAt: at(2026, 12, 1, 10), endAt: at(2026, 12, 1, 11), pauses: [] };
    expect([...loginDayKeys([old])]).toEqual(['2026-12-01']);
  });
});

describe('loginStreaks（連続ログイン日数と最長記録）', () => {
  const today = '2026-12-04';

  it('ログインした日がなければ0', () => {
    expect(loginStreaks(new Set(), today)).toEqual({ current: 0, longest: 0, todayDone: false });
  });

  it('今日まで3日続けていれば3', () => {
    const days = new Set(['2026-12-02', '2026-12-03', '2026-12-04']);
    expect(loginStreaks(days, today)).toEqual({ current: 3, longest: 3, todayDone: true });
  });

  it('今日はまだでも、昨日まで続いていれば途切れていない（今日が終わるまで）', () => {
    const days = new Set(['2026-12-02', '2026-12-03']);
    expect(loginStreaks(days, today)).toEqual({ current: 2, longest: 2, todayDone: false });
  });

  it('一昨日で止まっていたら、連続は0', () => {
    const days = new Set(['2026-12-01', '2026-12-02']);
    expect(loginStreaks(days, today)).toEqual({ current: 0, longest: 2, todayDone: false });
  });

  it('最長記録は、過去の連続も含めた最大', () => {
    const days = new Set(['2026-11-01', '2026-11-02', '2026-11-03', '2026-11-04', '2026-12-03', '2026-12-04']);
    expect(loginStreaks(days, today)).toEqual({ current: 2, longest: 4, todayDone: true });
  });

  it('月・年をまたいでも続く', () => {
    const days = new Set(['2026-12-30', '2026-12-31', '2027-01-01']);
    expect(loginStreaks(days, '2027-01-01')).toEqual({ current: 3, longest: 3, todayDone: true });
  });
});

describe('liveLoginStatus（作業中の連続ログイン。旅だより DESIGN.md §6.3）', () => {
  it('今日まだで、いまの作業を足しても30分に届かなければ、あと何分かを出す（切り上げ）', () => {
    const streaks = { current: 3, longest: 5, todayDone: false };
    expect(liveLoginStatus(streaks, 17.5 * MIN, 0)).toEqual({ todayDone: false, streak: 3, remainingMin: 13 });
  });

  it('いまの作業で30分に届いたら、今日の分を足した連続日数にする', () => {
    const streaks = { current: 3, longest: 5, todayDone: false };
    expect(liveLoginStatus(streaks, 30 * MIN, 0)).toEqual({ todayDone: true, streak: 4, remainingMin: 0 });
  });

  it('いまの作業で首都に着いたら、30分未満でもログイン', () => {
    const streaks = { current: 0, longest: 2, todayDone: false };
    expect(liveLoginStatus(streaks, 5 * MIN, 1)).toEqual({ todayDone: true, streak: 1, remainingMin: 0 });
  });

  it('今日もうログイン済みなら、連続日数はそのまま', () => {
    const streaks = { current: 4, longest: 5, todayDone: true };
    expect(liveLoginStatus(streaks, 0, 0)).toEqual({ todayDone: true, streak: 4, remainingMin: 0 });
  });
});
