import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '../db/db';
import { getLastCountdownMinutes } from '../db/settings';
import type { StartOptions } from '../lib/session';
import { useTimerStore } from './timerStore';

const SEC = 1000;
const MIN = 60 * SEC;
const T0 = new Date(2026, 11, 4, 10, 0).getTime();

const stopwatchOptions: StartOptions = {
  mode: 'stopwatch',
  plannedSec: null,
  tagId: 1,
  tagNameSnapshot: '勉強',
  memo: '英単語',
};

const countdownOptions = (minutes: number): StartOptions => ({
  mode: 'countdown',
  plannedSec: minutes * 60,
  tagId: null,
  tagNameSnapshot: null,
  memo: '',
});

const store = () => useTimerStore.getState();

/** アプリを閉じて開き直したことにする（画面の状態だけ消して、保存したデータから読み直す） */
async function restartApp(now: number) {
  useTimerStore.setState({ loaded: false, active: null, result: null });
  await store().load(now);
}

beforeEach(async () => {
  await db.delete();
  await db.open();
  useTimerStore.setState({ loaded: false, active: null, result: null });
  await store().load(T0);
});

describe('初めて使うとき', () => {
  it('見本のタグ「勉強」「研究」「読書」が用意される', async () => {
    const tags = await db.tags.orderBy('order').toArray();
    expect(tags.map((t) => t.name)).toEqual(['勉強', '研究', '読書']);
  });

  it('カウントダウンのプリセット25分・50分が用意される', async () => {
    const presets = await db.countdownPresets.orderBy('order').toArray();
    expect(presets.map((p) => p.minutes)).toEqual([25, 50]);
  });
});

describe('実行中のセッションの保存と復元', () => {
  it('開始したセッションは、アプリを開き直しても復元される', async () => {
    await store().start(stopwatchOptions, T0);
    await restartApp(T0 + 30 * MIN);
    expect(store().active).toEqual({ ...stopwatchOptions, startAt: T0, pauses: [] });
  });

  it('一時停止・再開も保存され、復元される', async () => {
    await store().start(stopwatchOptions, T0);
    await store().pause(T0 + 10 * MIN);
    await restartApp(T0 + 20 * MIN);
    expect(store().active?.pauses).toEqual([{ startAt: T0 + 10 * MIN, endAt: null }]);

    await store().resume(T0 + 25 * MIN);
    await restartApp(T0 + 26 * MIN);
    expect(store().active?.pauses).toEqual([{ startAt: T0 + 10 * MIN, endAt: T0 + 25 * MIN }]);
  });

  it('実行中にもう一度開始しても、最初のセッションのまま', async () => {
    await store().start(stopwatchOptions, T0);
    await store().start(countdownOptions(25), T0 + 5 * MIN);
    expect(store().active?.startAt).toBe(T0);
    expect(store().active?.mode).toBe('stopwatch');
  });
});

describe('セッションの終了と記録', () => {
  it('1分以上なら記録され、実行中のセッションは消える', async () => {
    await store().start(stopwatchOptions, T0);
    await store().pause(T0 + 10 * MIN);
    await store().resume(T0 + 15 * MIN);
    await store().finish(T0 + 40 * MIN);

    const sessions = await db.sessions.toArray();
    expect(sessions).toHaveLength(1);
    expect(sessions[0]).toMatchObject({
      startAt: T0,
      endAt: T0 + 40 * MIN,
      mode: 'stopwatch',
      activeSec: 35 * 60,
      tagId: 1,
      tagNameSnapshot: '勉強',
      memo: '英単語',
    });
    expect(await db.activeSession.count()).toBe(0);
    expect(store().active).toBeNull();
    expect(store().result).toMatchObject({ recorded: true, activeSec: 35 * 60, countdownCompleted: false });
  });

  it('ほかのタブですでに終わっていたら、記録せず、結果も出さない', async () => {
    await store().start(stopwatchOptions, T0);
    // 別のタブで終了された（保存データから実行中のセッションが消えた）ことにする
    await db.activeSession.clear();
    await store().finish(T0 + 30 * MIN);

    expect(await db.sessions.count()).toBe(0);
    expect(store().active).toBeNull();
    expect(store().result).toBeNull();
  });

  it('1分未満なら記録しない', async () => {
    await store().start(stopwatchOptions, T0);
    await store().finish(T0 + 59 * SEC);

    expect(await db.sessions.count()).toBe(0);
    expect(await db.activeSession.count()).toBe(0);
    expect(store().result).toMatchObject({ recorded: false, activeSec: 59 });
  });
});

describe('カウントダウンの終了', () => {
  it('開始するとき、使った時間を「前回の時間」として保存する', async () => {
    await store().start(countdownOptions(40), T0);
    expect(await getLastCountdownMinutes()).toBe(40);
  });

  it('0になる前は終わらない', async () => {
    await store().start(countdownOptions(25), T0);
    await store().checkCountdown(T0 + 25 * MIN - 1);
    expect(store().active).not.toBeNull();
  });

  it('開いているときに0になったら、0になった時刻で記録して終わる', async () => {
    await store().start(countdownOptions(25), T0);
    await store().checkCountdown(T0 + 25 * MIN + 300);

    const sessions = await db.sessions.toArray();
    expect(sessions[0]).toMatchObject({ endAt: T0 + 25 * MIN, activeSec: 25 * 60, plannedSec: 25 * 60 });
    expect(store().active).toBeNull();
    expect(store().result).toMatchObject({
      recorded: true,
      countdownCompleted: true,
      finishedWhileAway: false,
      endAt: T0 + 25 * MIN,
    });
  });

  it('一時停止した分だけ、終わる時刻が遅くなる', async () => {
    await store().start(countdownOptions(25), T0);
    await store().pause(T0 + 5 * MIN);
    await store().checkCountdown(T0 + 60 * MIN);
    expect(store().active).not.toBeNull();

    await store().resume(T0 + 65 * MIN);
    await store().checkCountdown(T0 + 85 * MIN);
    expect(store().result).toMatchObject({ endAt: T0 + 85 * MIN, activeSec: 25 * 60 });
  });

  it('閉じている間に0になっていたら、開いたときに「終了時刻」までの分だけ記録する', async () => {
    await store().start(countdownOptions(25), T0);
    await restartApp(T0 + 3 * 60 * MIN);

    const sessions = await db.sessions.toArray();
    expect(sessions[0]).toMatchObject({ endAt: T0 + 25 * MIN, activeSec: 25 * 60 });
    expect(store().active).toBeNull();
    expect(store().result).toMatchObject({
      countdownCompleted: true,
      finishedWhileAway: true,
      endAt: T0 + 25 * MIN,
    });
  });

  it('同時に2回終了しようとしても、記録は1件だけ', async () => {
    await store().start(countdownOptions(25), T0);
    await Promise.all([store().checkCountdown(T0 + 25 * MIN), store().finish(T0 + 25 * MIN)]);
    expect(await db.sessions.count()).toBe(1);
  });
});
