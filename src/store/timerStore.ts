/**
 * タイマーの状態（実行中のセッション）を管理する。
 * 開始・一時停止・再開・終了のたびに、必ずデータベースへ保存する。
 * そのため、アプリが強制終了されても、開き直したときに続きから復元できる（SPEC §4.2）。
 * セッションを終えたときに、実働時間の分だけ旅を進め、着いた首都を記録し、豆を渡す（SPEC §5.3・§5.5・§7.1）。
 * 着いた首都のハガキも、このときに作る（作業中に取った天気を使う。SPEC §14.2）。
 * 着いた首都で引いたおみやげも、このときに持ち物に入れる（作業中に引いていればそれを使う。SPEC §10）。
 * 新しく達成した実績と、更新した自己ベストも、このときに求めて結果に出す（SPEC §16.3・§17）。
 */
import { create } from 'zustand';
import { GAME_CONFIG } from '../config/gameConfig';
import { getEquippedAuraId, getEquippedFrameId } from '../db/auraRepo';
import { getCurrentCharacterId } from '../db/characterRepo';
import { ACTIVE_SESSION_KEY, db } from '../db/db';
import { setLastCountdownMinutes, setLastStart } from '../db/settings';
import { drawArrivalSouvenir } from '../db/souvenirRepo';
import { loadTravelState, saveTravelState } from '../db/travelRepo';
import { loadWallet, saveWallet } from '../db/walletRepo';
import { ACHIEVEMENT_CONTEXT } from '../data/achievementContext';
import { ROUTE } from '../data/world';
import { evaluateAchievements, newlyAchieved } from '../lib/achievements';
import { sessionBeans, type SessionBeans } from '../lib/beans';
import { postcardFromArrival } from '../lib/postcard';
import { lastStartFromOptions } from '../lib/quickStart';
import { settleSouvenirs, type OwnedSouvenirRow, type SouvenirGain } from '../lib/souvenir';
import { stampsFromSessions, visitNumber } from '../lib/stamps';
import { bestUpdates, personalBests, type BestUpdate } from '../lib/stats';
import {
  countdownFinishAt,
  createActiveSession,
  finishSession,
  pauseSession,
  resumeSession,
  shouldRecord,
  timeAtActiveMs,
  type ActiveSession,
  type SessionArrival,
  type SessionRecord,
  type StartOptions,
  type TimerMode,
} from '../lib/session';
import { activeMsForDistanceKm, advanceTravel, distanceKmForActiveSec } from '../lib/travel';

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
  /** 旅で進んだ距離（km）。記録しなかったときは0 */
  distanceKm: number;
  /** 着いた首都（着いた順）。手に入れたおみやげも入っている */
  arrivals: SessionArrival[];
  /** それぞれの到着が、その首都への何回目の訪問か（arrivals と同じ順。スタンプ帳） */
  visits: number[];
  /** 周回を終えた周の番号 */
  completedLaps: number[];
  /** もらった豆 */
  beans: SessionBeans;
  /** この作業で新しく達成した実績のID（実績の一覧の順） */
  achievements: string[];
  /** この作業で更新した自己ベスト */
  bestUpdates: BestUpdate[];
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
      const finished = finishSession(session, endAt);
      const recorded = shouldRecord(finished.activeSec);

      const tables = [
        db.sessions,
        db.activeSession,
        db.travel,
        db.wallet,
        db.postcards,
        db.pendingArrivals,
        db.souvenirs,
        db.settings,
        db.characters,
      ];
      const outcome = await db.transaction('rw', tables, async () => {
        const current = await db.activeSession.get(ACTIVE_SESSION_KEY);
        // ほかの画面（別のタブなど）ですでに終わっていたら、何もしない
        if (!current || current.startAt !== session.startAt) return null;

        let record: SessionRecord = finished;
        let completedLaps: number[] = [];
        let visits: number[] = [];
        let beans: SessionBeans = { distance: 0, arrival: 0, souvenir: 0, total: 0 };
        let achievements: string[] = [];
        let updates: BestUpdate[] = [];
        // 1分未満のセッションは記録しないので、旅も進めず、豆も渡さない
        if (recorded) {
          const distanceKm = distanceKmForActiveSec(finished.activeSec);
          const before = await loadTravelState();
          const advanced = advanceTravel(before, ROUTE, distanceKm);
          const reached = advanced.arrivals.map((a) => ({
            capitalId: a.capitalId,
            at: timeAtActiveMs(finished, activeMsForDistanceKm(a.kmIntoAdvance)),
            lap: a.lap,
          }));
          // 作業中に着いた瞬間に覚えていた到着（天気・おみやげ）。着いた順と首都が同じものを使う
          const pending = await db.pendingArrivals.where('sessionStartAt').equals(session.startAt).toArray();
          const pendingOf = reached.map((arrival, index) =>
            pending.find((r) => r.index === index && r.capitalId === arrival.capitalId),
          );

          // おみやげ：着いた瞬間に引いていれば、それを使う。引いていなければ（閉じている間に着いたなど）、ここで引く
          const gains: SouvenirGain[] = reached.map((arrival, i) => ({
            capitalId: arrival.capitalId,
            at: arrival.at,
            draw: pendingOf[i]?.souvenir ?? drawArrivalSouvenir(arrival.capitalId),
          }));
          const drawnIds = [...new Set(gains.flatMap((g) => (g.draw.souvenirId ? [g.draw.souvenirId] : [])))];
          const owned = (await db.souvenirs.bulkGet(drawnIds)).filter((row): row is OwnedSouvenirRow => row !== undefined);
          const settled = settleSouvenirs(gains, owned);
          if (settled.rows.length > 0) await db.souvenirs.bulkPut(settled.rows);
          const arrivals: SessionArrival[] = reached.map((arrival, i) => ({
            ...arrival,
            souvenir: { ...gains[i]!.draw, kind: settled.kinds[i]! },
          }));

          // この記録を入れる前の記録とハガキ（スタンプ・実績・自己ベストを、前と比べるのに使う）
          const previousSessions = await db.sessions.toArray();
          const previousPostcards = await db.postcards.toArray();

          // スタンプ帳：それぞれの到着が何回目の訪問か（この記録を入れる前の記録から数える）
          const stamps = stampsFromSessions(previousSessions);
          visits = arrivals.map((arrival, i) => {
            const earlier = arrivals.slice(0, i).filter((a) => a.capitalId === arrival.capitalId).length;
            return visitNumber(stamps, arrival.capitalId, earlier);
          });

          // 作業を終えたときの装備（おそろいの実績に使う。DESIGN-UPDATE-3 §2.4）
          const currentCharacterId = await getCurrentCharacterId();
          const currentFrameId = await getEquippedFrameId();
          const equipSnapshot = { auraId: await getEquippedAuraId(), frameId: currentFrameId, characterId: currentCharacterId };
          record = { ...finished, distanceKm, arrivals, routeId: advanced.state.routeId, equipSnapshot };
          completedLaps = advanced.completedLaps;
          await db.sessions.add(record);
          await saveTravelState(advanced.state);

          beans = sessionBeans({
            prevTotalKm: before.totalKm,
            newTotalKm: advanced.state.totalKm,
            arrivals: arrivals.length,
            souvenir: settled.beans,
          });
          const wallet = await loadWallet();
          await saveWallet({ ...wallet, beans: wallet.beans + beans.total });

          // 着いた首都のハガキ。作業中に着いた瞬間に取った天気があれば、それを使う。
          // キャラと枠は、着いた瞬間に覚えたもの（覚えていなければ、いま使っているキャラ・装備している枠）
          const postcards = arrivals.map((arrival, index) => {
            const pendingRow = pendingOf[index];
            const characterId = pendingRow?.characterId !== undefined ? pendingRow.characterId : currentCharacterId;
            const frameId = pendingRow?.frameId !== undefined ? pendingRow.frameId : currentFrameId;
            return postcardFromArrival(arrival, pendingRow, characterId, frameId);
          });
          if (postcards.length > 0) await db.postcards.bulkAdd(postcards);

          // 実績と自己ベスト：この記録を入れる前と後で比べる
          achievements = newlyAchieved(
            evaluateAchievements(previousSessions, previousPostcards, ACHIEVEMENT_CONTEXT),
            evaluateAchievements([...previousSessions, record], [...previousPostcards, ...postcards], ACHIEVEMENT_CONTEXT),
          );
          updates = bestUpdates(personalBests(previousSessions), personalBests([...previousSessions, record]));
        }
        // 作業中に覚えていた到着は、ハガキにしたので（記録しないときは不要なので）消す
        await db.pendingArrivals.clear();
        await db.activeSession.delete(ACTIVE_SESSION_KEY);
        return { record, completedLaps, visits, beans, achievements, updates };
      });

      if (!outcome) {
        // ここでは記録していないので、結果は出さずに画面だけ戻す
        set({ active: null });
        return;
      }

      set({
        active: null,
        result: {
          recorded,
          activeSec: finished.activeSec,
          endAt,
          mode: session.mode,
          countdownCompleted,
          finishedWhileAway,
          distanceKm: outcome.record.distanceKm ?? 0,
          arrivals: outcome.record.arrivals ?? [],
          completedLaps: outcome.completedLaps,
          visits: outcome.visits,
          beans: outcome.beans,
          achievements: outcome.achievements,
          bestUpdates: outcome.updates,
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
      // ホームの「前回と同じで開始」で使う（DESIGN.md §4.1）
      await setLastStart(lastStartFromOptions(options));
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
