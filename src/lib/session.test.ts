import { describe, expect, it } from 'vitest';
import {
  activeIntervals,
  activeMsAt,
  activeMsByDay,
  countdownFinishAt,
  createActiveSession,
  finishSession,
  isPaused,
  pauseSession,
  remainingMsAt,
  resumeSession,
  currentPauseMs,
  currentPauseStartAt,
  shouldRecord,
  timeAtActiveMs,
  type ActiveSession,
} from './session';

const SEC = 1000;
const MIN = 60 * SEC;
const HOUR = 60 * MIN;

function at(year: number, month: number, day: number, hour = 0, minute = 0, second = 0): number {
  return new Date(year, month - 1, day, hour, minute, second).getTime();
}

const T0 = at(2026, 12, 4, 10, 0);

function stopwatch(overrides: Partial<ActiveSession> = {}): ActiveSession {
  return {
    ...createActiveSession({ mode: 'stopwatch', plannedSec: null, tagId: null, tagNameSnapshot: null, memo: '' }, T0),
    ...overrides,
  };
}

function countdown(plannedMin: number, overrides: Partial<ActiveSession> = {}): ActiveSession {
  return {
    ...createActiveSession(
      { mode: 'countdown', plannedSec: plannedMin * 60, tagId: null, tagNameSnapshot: null, memo: '' },
      T0,
    ),
    ...overrides,
  };
}

describe('createActiveSession（セッションの開始）', () => {
  it('開始時刻と入力内容を持ち、一時停止はまだない', () => {
    const s = createActiveSession(
      { mode: 'countdown', plannedSec: 1500, tagId: 3, tagNameSnapshot: '勉強', memo: '英単語' },
      T0,
    );
    expect(s).toEqual({
      startAt: T0,
      mode: 'countdown',
      plannedSec: 1500,
      pauses: [],
      tagId: 3,
      tagNameSnapshot: '勉強',
      memo: '英単語',
    });
  });
});

describe('activeMsAt（実働時間の計算）', () => {
  it('一時停止がなければ、開始からの経過時間そのもの', () => {
    expect(activeMsAt(stopwatch(), T0 + 25 * MIN)).toBe(25 * MIN);
  });

  it('終わった一時停止の時間は差し引く', () => {
    const s = stopwatch({ pauses: [{ startAt: T0 + 10 * MIN, endAt: T0 + 15 * MIN }] });
    expect(activeMsAt(s, T0 + 30 * MIN)).toBe(25 * MIN);
  });

  it('複数の一時停止をすべて差し引く', () => {
    const s = stopwatch({
      pauses: [
        { startAt: T0 + 10 * MIN, endAt: T0 + 15 * MIN },
        { startAt: T0 + 20 * MIN, endAt: T0 + 22 * MIN },
      ],
    });
    expect(activeMsAt(s, T0 + 30 * MIN)).toBe(23 * MIN);
  });

  it('一時停止中は時間が増えない', () => {
    const s = stopwatch({ pauses: [{ startAt: T0 + 10 * MIN, endAt: null }] });
    expect(activeMsAt(s, T0 + 10 * MIN)).toBe(10 * MIN);
    expect(activeMsAt(s, T0 + 50 * MIN)).toBe(10 * MIN);
  });

  it('アプリを閉じていた間も、戻ったときに正しい時間になる（加算ではなく差で計算）', () => {
    const s = stopwatch();
    expect(activeMsAt(s, T0 + 3 * HOUR + 7 * SEC)).toBe(3 * HOUR + 7 * SEC);
  });

  it('端末の時刻が開始より前に戻っても、マイナスにはならない', () => {
    expect(activeMsAt(stopwatch(), T0 - 5 * MIN)).toBe(0);
  });
});

describe('pauseSession / resumeSession（一時停止と再開）', () => {
  it('一時停止すると、終わりのない一時停止が追加される', () => {
    const s = pauseSession(stopwatch(), T0 + 10 * MIN);
    expect(s.pauses).toEqual([{ startAt: T0 + 10 * MIN, endAt: null }]);
    expect(isPaused(s)).toBe(true);
  });

  it('再開すると、一時停止に終わりの時刻が入る', () => {
    const paused = pauseSession(stopwatch(), T0 + 10 * MIN);
    const resumed = resumeSession(paused, T0 + 12 * MIN);
    expect(resumed.pauses).toEqual([{ startAt: T0 + 10 * MIN, endAt: T0 + 12 * MIN }]);
    expect(isPaused(resumed)).toBe(false);
  });

  it('一時停止中にもう一度一時停止しても、何も変わらない', () => {
    const paused = pauseSession(stopwatch(), T0 + 10 * MIN);
    expect(pauseSession(paused, T0 + 11 * MIN)).toBe(paused);
  });

  it('動いているときに再開しても、何も変わらない', () => {
    const s = stopwatch();
    expect(resumeSession(s, T0 + 5 * MIN)).toBe(s);
  });

  it('カウントダウンでも一時停止でき、残り時間が減らない', () => {
    const paused = pauseSession(countdown(25), T0 + 10 * MIN);
    expect(remainingMsAt(paused, T0 + 10 * MIN)).toBe(15 * MIN);
    expect(remainingMsAt(paused, T0 + 40 * MIN)).toBe(15 * MIN);
  });
});

describe('remainingMsAt（カウントダウンの残り時間）', () => {
  it('設定時間から実働時間を引いた値', () => {
    expect(remainingMsAt(countdown(25), T0 + 10 * MIN)).toBe(15 * MIN);
  });

  it('時間を過ぎても0より小さくならない', () => {
    expect(remainingMsAt(countdown(25), T0 + 30 * MIN)).toBe(0);
  });

  it('計時モードでは null', () => {
    expect(remainingMsAt(stopwatch(), T0 + 10 * MIN)).toBeNull();
  });
});

describe('countdownFinishAt（カウントダウンが0になる時刻）', () => {
  it('一時停止がなければ、開始時刻＋設定時間', () => {
    expect(countdownFinishAt(countdown(25))).toBe(T0 + 25 * MIN);
  });

  it('一時停止した分だけ後ろにずれる', () => {
    const s = countdown(25, { pauses: [{ startAt: T0 + 5 * MIN, endAt: T0 + 12 * MIN }] });
    expect(countdownFinishAt(s)).toBe(T0 + 32 * MIN);
  });

  it('一時停止中は決まらないので null', () => {
    const s = countdown(25, { pauses: [{ startAt: T0 + 5 * MIN, endAt: null }] });
    expect(countdownFinishAt(s)).toBeNull();
  });

  it('計時モードでは null', () => {
    expect(countdownFinishAt(stopwatch())).toBeNull();
  });
});

describe('finishSession（セッションの終了）', () => {
  it('終了時刻と実働時間（秒）を持つ記録になる', () => {
    const s = stopwatch({ pauses: [{ startAt: T0 + 10 * MIN, endAt: T0 + 15 * MIN }], memo: 'レポート' });
    const record = finishSession(s, T0 + 40 * MIN + 30 * SEC);
    expect(record).toEqual({
      startAt: T0,
      endAt: T0 + 40 * MIN + 30 * SEC,
      mode: 'stopwatch',
      plannedSec: null,
      pauses: [{ startAt: T0 + 10 * MIN, endAt: T0 + 15 * MIN }],
      activeSec: 35 * 60 + 30,
      tagId: null,
      tagNameSnapshot: null,
      memo: 'レポート',
    });
  });

  it('一時停止中に終了したら、その一時停止は終了時刻で閉じる', () => {
    const s = stopwatch({ pauses: [{ startAt: T0 + 20 * MIN, endAt: null }] });
    const record = finishSession(s, T0 + 30 * MIN);
    expect(record.pauses).toEqual([{ startAt: T0 + 20 * MIN, endAt: T0 + 30 * MIN }]);
    expect(record.activeSec).toBe(20 * 60);
  });

  it('実働時間の秒未満は切り捨てる', () => {
    const record = finishSession(stopwatch(), T0 + 61 * SEC + 999);
    expect(record.activeSec).toBe(61);
  });
});

describe('shouldRecord（1分未満は記録しない）', () => {
  it('59秒は記録しない', () => {
    expect(shouldRecord(59)).toBe(false);
  });

  it('60秒ちょうどは記録する', () => {
    expect(shouldRecord(60)).toBe(true);
  });
});

describe('activeIntervals（実際に作業していた区間）', () => {
  it('一時停止の部分を取り除いた区間の一覧になる', () => {
    const record = finishSession(
      stopwatch({
        pauses: [
          { startAt: T0 + 10 * MIN, endAt: T0 + 15 * MIN },
          { startAt: T0 + 20 * MIN, endAt: T0 + 22 * MIN },
        ],
      }),
      T0 + 30 * MIN,
    );
    expect(activeIntervals(record)).toEqual([
      { start: T0, end: T0 + 10 * MIN },
      { start: T0 + 15 * MIN, end: T0 + 20 * MIN },
      { start: T0 + 22 * MIN, end: T0 + 30 * MIN },
    ]);
  });

  it('開始直後の一時停止や、終了直前の一時停止でも、長さ0の区間は作らない', () => {
    const record = finishSession(
      stopwatch({
        pauses: [
          { startAt: T0, endAt: T0 + 5 * MIN },
          { startAt: T0 + 20 * MIN, endAt: null },
        ],
      }),
      T0 + 30 * MIN,
    );
    expect(activeIntervals(record)).toEqual([{ start: T0 + 5 * MIN, end: T0 + 20 * MIN }]);
  });
});

describe('activeMsByDay（朝4:00をまたぐセッションの分割）', () => {
  it('4:00をまたがないセッションは、その日にすべて入る', () => {
    const record = finishSession(stopwatch(), T0 + 90 * MIN);
    expect(activeMsByDay(record)).toEqual([{ dayKey: '2026-12-04', ms: 90 * MIN }]);
  });

  it('4:00をまたぐセッションは、4:00で分けてそれぞれの日に計上する', () => {
    const start = at(2026, 12, 5, 2, 30);
    const s = createActiveSession(
      { mode: 'stopwatch', plannedSec: null, tagId: null, tagNameSnapshot: null, memo: '' },
      start,
    );
    const record = finishSession(s, at(2026, 12, 5, 5, 0));
    expect(activeMsByDay(record)).toEqual([
      { dayKey: '2026-12-04', ms: 90 * MIN },
      { dayKey: '2026-12-05', ms: 60 * MIN },
    ]);
  });

  it('4:00をまたいだ一時停止の時間は、どちらの日にも入らない', () => {
    const start = at(2026, 12, 5, 3, 0);
    const s = {
      ...createActiveSession(
        { mode: 'stopwatch', plannedSec: null, tagId: null, tagNameSnapshot: null, memo: '' },
        start,
      ),
      pauses: [{ startAt: at(2026, 12, 5, 3, 40), endAt: at(2026, 12, 5, 4, 10) }],
    };
    const record = finishSession(s, at(2026, 12, 5, 4, 30));
    expect(activeMsByDay(record)).toEqual([
      { dayKey: '2026-12-04', ms: 40 * MIN },
      { dayKey: '2026-12-05', ms: 20 * MIN },
    ]);
    // 分けた合計は、セッション全体の実働時間と同じ
    expect(record.activeSec).toBe(60 * 60);
  });

  it('4:00をまたぐ区間がすべて一時停止なら、前の日だけに入る', () => {
    const start = at(2026, 12, 5, 3, 0);
    const s = {
      ...createActiveSession(
        { mode: 'stopwatch', plannedSec: null, tagId: null, tagNameSnapshot: null, memo: '' },
        start,
      ),
      pauses: [{ startAt: at(2026, 12, 5, 3, 30), endAt: null }],
    };
    const record = finishSession(s, at(2026, 12, 5, 4, 30));
    expect(activeMsByDay(record)).toEqual([{ dayKey: '2026-12-04', ms: 30 * MIN }]);
  });
});

describe('timeAtActiveMs（実働時間が指定の長さになった時刻。到着時刻に使う）', () => {
  const record = finishSession(
    stopwatch({ pauses: [{ startAt: T0 + 10 * MIN, endAt: T0 + 15 * MIN }] }),
    T0 + 30 * MIN,
  );

  it('一時停止の前なら、開始時刻＋実働時間', () => {
    expect(timeAtActiveMs(record, 4 * MIN)).toBe(T0 + 4 * MIN);
  });

  it('一時停止の後なら、一時停止の時間だけ遅くなる', () => {
    expect(timeAtActiveMs(record, 12 * MIN)).toBe(T0 + 17 * MIN);
  });

  it('一時停止が始まった瞬間にちょうど達したら、その時刻', () => {
    expect(timeAtActiveMs(record, 10 * MIN)).toBe(T0 + 10 * MIN);
  });

  it('実働時間の合計をこえたら、終了時刻', () => {
    expect(timeAtActiveMs(record, 99 * MIN)).toBe(T0 + 30 * MIN);
  });
});

describe('currentPauseMs（いまの休憩の長さ）', () => {
  it('休憩中なら、休憩を始めてからの時間', () => {
    const s = stopwatch({ pauses: [{ startAt: T0 + 10 * MIN, endAt: null }] });
    expect(currentPauseMs(s, T0 + 25 * MIN)).toBe(15 * MIN);
  });

  it('休憩中でなければ0（前に休憩した分は数えない）', () => {
    const s = stopwatch({ pauses: [{ startAt: T0 + 10 * MIN, endAt: T0 + 12 * MIN }] });
    expect(currentPauseMs(s, T0 + 25 * MIN)).toBe(0);
  });
});

describe('currentPauseStartAt（いまの休憩を始めた時刻。休憩のハガキの消印。DESIGN.md §11.4）', () => {
  it('休憩中なら、いまの休憩を始めた時刻', () => {
    const s = stopwatch({
      pauses: [
        { startAt: T0 + 5 * MIN, endAt: T0 + 6 * MIN },
        { startAt: T0 + 10 * MIN, endAt: null },
      ],
    });
    expect(currentPauseStartAt(s)).toBe(T0 + 10 * MIN);
  });

  it('休憩中でなければ null', () => {
    expect(currentPauseStartAt(stopwatch())).toBeNull();
    expect(currentPauseStartAt(stopwatch({ pauses: [{ startAt: T0 + 10 * MIN, endAt: T0 + 12 * MIN }] }))).toBeNull();
  });
});
