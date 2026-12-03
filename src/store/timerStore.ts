/**
 * タイマーの状態（実行中のセッション）を管理する。
 * 開始・一時停止・再開・終了のたびに、必ずデータベースへ保存する。
 * そのため、アプリが強制終了されても、開き直したときに続きから復元できる（SPEC §4.2）。
 */
import { create } from 'zustand';
import { GAME_CONFIG } from '../config/gameConfig';
import { ACTIVE_SESSION_KEY, db } from '../db/db';
import { setLastCountdownMinutes } from '../db/settings';
import {
  countdownFinishAt,
  createActiveSession,
  finishSession,
  pauseSession,
  resumeSession,
  shouldRecord,
  type ActiveSession,
  type StartOptions,
  type TimerMode,
} from '../lib/session';

/** セッションを終えたときの結果（結果の画面に出す） */
export interface FinishResult {
  /** 記録したかどうか（1分未満は記録しない） */
  recorded: boolean;
  activeSec: number;
  endAt: number;
  mode: TimerMode;
  /** カウントダウンが0になって終わったか */
  countdownCompleted: boolean;
  /** アプリを閉じている間に0になっていたか（「○時○分に終了しました」と出す） */
  finishedWhileAway: boolean;
}

interface TimerState {
  /** 保存したデータを読み込み終わったか */
  loaded: boolean;
  /** 実行中のセッション。なければ null */
  active: ActiveSession | null;
  /** 直前に終えたセッションの結果。結果の画面を閉じると null */
  result: FinishResult | null;

  /** 保存したデータから、実行中のセッションを復元する */
  load: (now?: number) => Promise<void>;
  start: (options: StartOptions, now?: number) => Promise<void>;
  pause: (now?: number) => Promise<void>;
  resume: (now?: number) => Promise<void>;
  /** 終了ボタンを押したとき */
  finish: (now?: number) => Promise<void>;
  /** カウントダウンが0になっていたら終了する */
  checkCountdown: (now?: number) => Promise<void>;
  dismissResult: () => void;
}

/** 終了処理の途中かどうか（同時に2回終了して、記録が2件できるのを防ぐ） */
let finishing: Promise<void> | null = null;

function toRow(session: ActiveSession) {
  return { ...session, key: ACTIVE_SESSION_KEY } as const;
}

export const useTimerStore = create<TimerState>()((set, get) => {
  /** 実行中のセッションを、変えたあとの内容で保存してから画面に反映する */
  async function saveActive(next: ActiveSession) {
    await db.activeSession.put(toRow(next));
    set({ active: next });
  }

  /** セッションを終えて記録する（記録と、実行中データの削除を、まとめて1回で行う） */
  function endSession(endAt: number, countdownCompleted: boolean, finishedWhileAway: boolean): Promise<void> {
    if (finishing) return finishing;

    const session = get().active;
    if (!session) return Promise.resolve();

    finishing = (async () => {
      const record = finishSession(session, endAt);
      const recorded = shouldRecord(record.activeSec);

      const ended = await db.transaction('rw', db.sessions, db.activeSession, async () => {
        const current = await db.activeSession.get(ACTIVE_SESSION_KEY);
        // ほかの画面（別のタブなど）ですでに終わっていたら、何もしない
        if (!current || current.startAt !== session.startAt) return false;
        if (recorded) await db.sessions.add(record);
        await db.activeSession.delete(ACTIVE_SESSION_KEY);
        return true;
      });

      if (!ended) {
        // ここでは記録していないので、結果は出さずに画面だけ戻す
        set({ active: null });
        return;
      }

      set({
        active: null,
        result: {
          recorded,
          activeSec: record.activeSec,
          endAt,
          mode: session.mode,
          countdownCompleted,
          finishedWhileAway,
        },
      });
    })().finally(() => {
      finishing = null;
    });
    return finishing;
  }

  return {
    loaded: false,
    active: null,
    result: null,

    async load(now = Date.now()) {
      const row = await db.activeSession.get(ACTIVE_SESSION_KEY);
      let active: ActiveSession | null = null;
      if (row) {
        const { key: _key, ...session } = row;
        active = session;
      }
      set({ active, loaded: true });
      // 閉じている間にカウントダウンが0になっていたら、ここで終了する
      await get().checkCountdown(now);
    },

    async start(options, now = Date.now()) {
      if (get().active) return;
      const session = createActiveSession(options, now);
      await db.activeSession.put(toRow(session));
      if (options.mode === 'countdown' && options.plannedSec !== null) {
        await setLastCountdownMinutes(Math.round(options.plannedSec / 60));
      }
      set({ active: session, result: null });
    },

    async pause(now = Date.now()) {
      const session = get().active;
      if (!session) return;
      await saveActive(pauseSession(session, now));
    },

    async resume(now = Date.now()) {
      const session = get().active;
      if (!session) return;
      await saveActive(resumeSession(session, now));
    },

    async finish(now = Date.now()) {
      if (!get().active) return;
      await endSession(now, false, false);
    },

    async checkCountdown(now = Date.now()) {
      const session = get().active;
      if (!session) return;
      const finishAt = countdownFinishAt(session);
      if (finishAt === null || now < finishAt) return;

      // 0になってから気づくまでの時間が長ければ「閉じている間に終わっていた」とみなす
      const lateMs = now - finishAt;
      const whileAway = lateMs > GAME_CONFIG.countdown.onTimeToleranceSec * 1000;
      await endSession(finishAt, true, whileAway);
    },

    dismissResult() {
      set({ result: null });
    },
  };
});
