/**
 * ログイン判定と連続ログイン日数（SPEC §6）。
 * 「ログイン日」は、その日（朝4:00〜翌朝4:00）に次のどちらかを満たした日：
 *   - 首都に1回以上着いた
 *   - 実働時間の合計が30分以上
 * 連続日数は、今日がまだログイン日でなくても、今日が終わるまでは途切れない（昨日までの連続を表示する）。
 */
import { GAME_CONFIG } from '../config/gameConfig';
import { activeMsByDay, type SessionRecord } from './session';
import { addDays, dayKeyOf } from './time';

/** ログイン判定に使う、記録の項目 */
export type LoginRecord = Pick<SessionRecord, 'startAt' | 'endAt' | 'pauses' | 'arrivals'>;

/** 1日の活動 */
export interface DayActivity {
  /** 実働時間の合計（ミリ秒） */
  activeMs: number;
  /** 首都に着いた回数 */
  arrivals: number;
}

/** その日がログイン日か */
export function isLoginDay(activity: DayActivity): boolean {
  return activity.arrivals >= 1 || activity.activeMs >= GAME_CONFIG.loginMinActiveMin * 60 * 1000;
}

/** 記録から、日ごとの活動を集計する（朝4:00をまたぐ記録は日ごとに分ける） */
export function dailyActivity(records: ReadonlyArray<LoginRecord>): Map<string, DayActivity> {
  const days = new Map<string, DayActivity>();
  const dayOf = (key: string) => {
    let day = days.get(key);
    if (!day) {
      day = { activeMs: 0, arrivals: 0 };
      days.set(key, day);
    }
    return day;
  };

  for (const record of records) {
    for (const { dayKey, ms } of activeMsByDay(record)) dayOf(dayKey).activeMs += ms;
    for (const arrival of record.arrivals ?? []) dayOf(dayKeyOf(arrival.at)).arrivals += 1;
  }
  return days;
}

/** ログイン日のキー（例：'2026-12-04'）の一覧 */
export function loginDayKeys(records: ReadonlyArray<LoginRecord>): Set<string> {
  const keys = new Set<string>();
  for (const [dayKey, activity] of dailyActivity(records)) {
    if (isLoginDay(activity)) keys.add(dayKey);
  }
  return keys;
}

export interface LoginStreaks {
  /** いまの連続ログイン日数 */
  current: number;
  /** 最長記録 */
  longest: number;
  /** 今日はもうログイン日になったか */
  todayDone: boolean;
}

/** 連続ログイン日数と最長記録 */
export function loginStreaks(loginDays: ReadonlySet<string>, todayKey: string): LoginStreaks {
  const todayDone = loginDays.has(todayKey);

  // いまの連続：今日（まだなら昨日）からさかのぼって数える
  let current = 0;
  let cursor = todayDone ? todayKey : addDays(todayKey, -1);
  while (loginDays.has(cursor)) {
    current += 1;
    cursor = addDays(cursor, -1);
  }

  // 最長記録：日付順に並べて、連続している長さの最大を求める
  let longest = 0;
  let run = 0;
  let previous: string | null = null;
  for (const key of [...loginDays].sort()) {
    run = previous !== null && addDays(previous, 1) === key ? run + 1 : 1;
    longest = Math.max(longest, run);
    previous = key;
  }

  return { current, longest, todayDone };
}

/** 作業中のログインの様子（旅だより DESIGN.md §6.3） */
export interface LiveLoginStatus {
  /** 今日はログイン日になったか（いまの作業の分も含める） */
  todayDone: boolean;
  /** 連続ログイン日数（今日ログインになったら、今日の分も数える） */
  streak: number;
  /** ログインまで、あと何分の作業か（切り上げ。ログイン済みなら0） */
  remainingMin: number;
}

/**
 * 保存してある記録の連続日数（streaks）に、いまの作業の分を足したログインの様子。
 * todayActiveMs は今日の実働時間（いまの作業を含む）、todayArrivals はいまの作業で今日着いた首都の数
 */
export function liveLoginStatus(streaks: LoginStreaks, todayActiveMs: number, todayArrivals: number): LiveLoginStatus {
  if (streaks.todayDone) return { todayDone: true, streak: streaks.current, remainingMin: 0 };
  const done = isLoginDay({ activeMs: todayActiveMs, arrivals: todayArrivals });
  if (done) return { todayDone: true, streak: streaks.current + 1, remainingMin: 0 };
  const needMs = GAME_CONFIG.loginMinActiveMin * 60 * 1000 - todayActiveMs;
  return { todayDone: false, streak: streaks.current, remainingMin: Math.max(1, Math.ceil(needMs / 60000)) };
}
