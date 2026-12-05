/**
 * 作業セッションの計算（SPEC §4.2）。
 * 時間は「タイムスタンプの差」で毎回計算する。1秒ごとに足していく方式は使わない。
 *   実働時間 = (現在時刻 − 開始時刻) − 一時停止時間の合計
 */
import { GAME_CONFIG } from '../config/gameConfig';
import type { ArrivalSouvenir } from './souvenir';
import { splitIntervalsByDay, type DayAmount, type Interval } from './time';

/** 計時モード（stopwatch）またはカウントダウンモード（countdown） */
export type TimerMode = 'stopwatch' | 'countdown';

/** 一時停止。endAt が null のときは一時停止中 */
export interface Pause {
  startAt: number;
  endAt: number | null;
}

/** 終わった一時停止 */
export interface ClosedPause {
  startAt: number;
  endAt: number;
}

/** 作業を始めるときに選ぶ内容 */
export interface StartOptions {
  mode: TimerMode;
  /** カウントダウンの設定時間（秒）。計時モードでは null */
  plannedSec: number | null;
  tagId: number | null;
  /** 記録した時点のタグ名（タグを消しても記録に名前を残すため） */
  tagNameSnapshot: string | null;
  /** 開始時の一言メモ */
  memo: string;
}

/** 実行中のセッション（アプリが落ちても復元できるよう、変化のたびに保存する） */
export interface ActiveSession extends StartOptions {
  startAt: number;
  pauses: Pause[];
}

/** セッション中に着いた首都 */
export interface SessionArrival {
  capitalId: string;
  /** 着いた時刻 */
  at: number;
  /** 何周目の途中で着いたか */
  lap: number;
  /** その首都で手に入れたおみやげ（フェーズ6から。それより前の記録にはない） */
  souvenir?: ArrivalSouvenir;
}

/** 保存されたセッションの記録（SPEC §19 sessions） */
export interface SessionRecord extends StartOptions {
  id?: number;
  startAt: number;
  endAt: number;
  pauses: ClosedPause[];
  /** 実働時間（秒、切り捨て） */
  activeSec: number;
  /** 旅で進んだ距離（km）。旅を始める前（フェーズ1）の記録にはない */
  distanceKm?: number;
  /** 着いた首都（着いた順）。旅を始める前（フェーズ1）の記録にはない */
  arrivals?: SessionArrival[];
  /** 旅を進めたルートのID（フェーズ9から）。これより前の記録にはなく、アジアのルート（asia-1）で進んだ */
  routeId?: string;
  /** 作業を終えたときの装備（DESIGN-UPDATE-3 §2.4。おそろいの実績に使う）。これより前の記録にはない */
  equipSnapshot?: EquipSnapshot;
}

/** 作業を終えたときの装備（DESIGN-UPDATE-3 §2.4） */
export interface EquipSnapshot {
  /** 装備していたオーラ。なければ null */
  auraId: string | null;
  /** 装備していたアイコン枠。なければ null */
  frameId: string | null;
  /** 使っていたキャラ。null はそらまめ */
  characterId: number | null;
}

/** セッションを始める */
export function createActiveSession(options: StartOptions, now: number): ActiveSession {
  return { ...options, startAt: now, pauses: [] };
}

/** 一時停止中かどうか */
export function isPaused(session: ActiveSession): boolean {
  const last = session.pauses[session.pauses.length - 1];
  return last !== undefined && last.endAt === null;
}

/** ある時刻までの一時停止時間の合計（ミリ秒）。一時停止中のものは、その時刻までを数える */
function pausedMsUntil(pauses: ReadonlyArray<Pause>, until: number): number {
  let total = 0;
  for (const p of pauses) {
    const end = Math.min(p.endAt ?? until, until);
    total += Math.max(0, end - p.startAt);
  }
  return total;
}

/** ある時刻での実働時間（ミリ秒） */
export function activeMsAt(session: ActiveSession, now: number): number {
  return Math.max(0, now - session.startAt - pausedMsUntil(session.pauses, now));
}

/** 一時停止する（すでに一時停止中なら何もしない） */
export function pauseSession(session: ActiveSession, now: number): ActiveSession {
  if (isPaused(session)) return session;
  return { ...session, pauses: [...session.pauses, { startAt: now, endAt: null }] };
}

/** 再開する（一時停止中でなければ何もしない） */
export function resumeSession(session: ActiveSession, now: number): ActiveSession {
  if (!isPaused(session)) return session;
  const pauses = session.pauses.map((p) => (p.endAt === null ? { ...p, endAt: now } : p));
  return { ...session, pauses };
}

/** カウントダウンの残り時間（ミリ秒）。計時モードでは null */
export function remainingMsAt(session: ActiveSession, now: number): number | null {
  if (session.mode !== 'countdown' || session.plannedSec === null) return null;
  return Math.max(0, session.plannedSec * 1000 - activeMsAt(session, now));
}

/**
 * カウントダウンが0になる時刻。
 * 計時モードのときと、一時停止中（いつ0になるか決まらない）のときは null
 */
export function countdownFinishAt(session: ActiveSession): number | null {
  if (session.mode !== 'countdown' || session.plannedSec === null) return null;
  if (isPaused(session)) return null;
  return session.startAt + session.plannedSec * 1000 + pausedMsUntil(session.pauses, Infinity);
}

/** セッションを終えて、保存する記録を作る */
export function finishSession(session: ActiveSession, endAt: number): SessionRecord {
  const pauses: ClosedPause[] = session.pauses.map((p) => ({
    startAt: p.startAt,
    endAt: p.endAt ?? endAt,
  }));
  return {
    startAt: session.startAt,
    endAt,
    mode: session.mode,
    plannedSec: session.plannedSec,
    pauses,
    activeSec: Math.floor(activeMsAt(session, endAt) / 1000),
    tagId: session.tagId,
    tagNameSnapshot: session.tagNameSnapshot,
    memo: session.memo,
  };
}

/** 記録するかどうか（1分未満のセッションは記録しない。SPEC §4.4） */
export function shouldRecord(activeSec: number): boolean {
  return activeSec >= GAME_CONFIG.minSessionSec;
}

/** 実際に作業していた区間の一覧（一時停止の部分を取り除いたもの） */
export function activeIntervals(record: Pick<SessionRecord, 'startAt' | 'endAt' | 'pauses'>): Interval[] {
  const pauses = [...record.pauses].sort((a, b) => a.startAt - b.startAt);
  const result: Interval[] = [];
  let cursor = record.startAt;
  for (const p of pauses) {
    const pauseStart = Math.min(Math.max(p.startAt, cursor), record.endAt);
    if (pauseStart > cursor) result.push({ start: cursor, end: pauseStart });
    cursor = Math.max(cursor, Math.min(p.endAt, record.endAt));
  }
  if (record.endAt > cursor) result.push({ start: cursor, end: record.endAt });
  return result;
}

/**
 * 実働時間を「日」（朝4:00区切り）ごとに分ける（SPEC §4.4）。
 * 記録は1件のまま保存し、集計や表示のときにこの関数で分ける。
 */
export function activeMsByDay(record: Pick<SessionRecord, 'startAt' | 'endAt' | 'pauses'>): DayAmount[] {
  return splitIntervalsByDay(activeIntervals(record));
}

/**
 * 実働時間が activeMs になった時刻（一時停止の時間は飛ばして数える）。
 * 首都に着いた時刻を求めるのに使う。実働時間の合計をこえるときは終了時刻を返す。
 */
export function timeAtActiveMs(record: Pick<SessionRecord, 'startAt' | 'endAt' | 'pauses'>, activeMs: number): number {
  let left = Math.max(0, activeMs);
  for (const interval of activeIntervals(record)) {
    const length = interval.end - interval.start;
    if (left <= length) return interval.start + left;
    left -= length;
  }
  return record.endAt;
}

/** いまの休憩を始めた時刻（休憩中でなければ null。休憩のハガキの消印に使う。DESIGN.md §11.4） */
export function currentPauseStartAt(session: ActiveSession): number | null {
  const last = session.pauses[session.pauses.length - 1];
  return last && last.endAt === null ? last.startAt : null;
}

/** いまの休憩（一時停止）の長さ（ミリ秒）。休憩中でなければ0 */
export function currentPauseMs(session: ActiveSession, now: number): number {
  const last = session.pauses[session.pauses.length - 1];
  if (!last || last.endAt !== null) return 0;
  return Math.max(0, now - last.startAt);
}
