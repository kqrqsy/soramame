/**
 * 旅の移動と到着判定（SPEC §5.3・§5.5）。
 * 実働時間から進んだ距離を求め、ルートに沿って進める。
 * 進めるのはセッションを終えたとき。アプリを閉じている間に複数の首都を通過していても、
 * 進んだ距離をまとめて渡せば、通った首都をすべて順番に返す。
 */
import { GAME_CONFIG } from '../config/gameConfig';
import type { RouteFile } from '../data/types';

/** 「区間を進み切った」とみなす誤差の幅（km）。小数の計算誤差で到着を取りこぼさないため（1mm） */
export const ARRIVAL_EPSILON_KM = 1e-6;

/** 旅の進み具合（SPEC §19 travel。保存する） */
export interface TravelState {
  /** どのルートの進み具合か（ルートを作り直したときに区別するため） */
  routeId: string;
  /** 何周目か（1から） */
  lap: number;
  /** 最後に出発した首都の位置（route.stops の番号） */
  fromIndex: number;
  /** その首都から、いまの区間を進んだ距離（km） */
  progressKm: number;
  /** これまでに進んだ距離の合計（km） */
  totalKm: number;
  /** この周を始めた首都の位置。ここへ戻ると1周 */
  lapStartIndex: number;
}

/** 首都への到着 */
export interface Arrival {
  /** 到着した首都の位置（route.stops の番号） */
  stopIndex: number;
  capitalId: string;
  /** 何周目の途中で着いたか */
  lap: number;
  /** 今回進んだ距離のうち、何km進んだところで着いたか（到着時刻を求めるのに使う） */
  kmIntoAdvance: number;
}

export interface AdvanceResult {
  state: TravelState;
  /** 到着した首都（通った順） */
  arrivals: Arrival[];
  /** 今回、周回を終えた周の番号 */
  completedLaps: number[];
}

/** 実働時間（秒）から、進む距離（km）を求める（分速20km。SPEC §5.3） */
export function distanceKmForActiveSec(activeSec: number): number {
  return (activeSec / 60) * GAME_CONFIG.speedKmPerMin;
}

/** km 進むのにかかる実働時間（ミリ秒）。到着した時刻を求めるのに使う */
export function activeMsForDistanceKm(km: number): number {
  return (km / GAME_CONFIG.speedKmPerMin) * 60 * 1000;
}

/** 旅の始まり（ルートの先頭＝東京から、1周目） */
export function initialTravelState(route: RouteFile): TravelState {
  return { routeId: route.id, lap: 1, fromIndex: 0, progressKm: 0, totalKm: 0, lapStartIndex: 0 };
}

/** km だけ進める。途中で着いた首都を、通った順にすべて返す */
export function advanceTravel(state: TravelState, route: RouteFile, km: number): AdvanceResult {
  // 進まないとき、ルートの長さが0のとき（無限に到着し続けないように）は何もしない
  if (!(km > 0) || route.stops.length < 2 || !(route.totalKm > ARRIVAL_EPSILON_KM)) {
    return { state, arrivals: [], completedLaps: [] };
  }

  const count = route.stops.length;
  let { lap, fromIndex, progressKm } = state;
  let remaining = km;
  let used = 0;
  const arrivals: Arrival[] = [];
  const completedLaps: number[] = [];

  for (;;) {
    const toGo = route.segments[fromIndex]!.km - progressKm;
    if (remaining < toGo - ARRIVAL_EPSILON_KM) {
      progressKm += remaining;
      break;
    }
    // 区間を進み切った → 次の首都に到着
    used += toGo;
    remaining -= toGo;
    fromIndex = (fromIndex + 1) % count;
    progressKm = 0;
    arrivals.push({ stopIndex: fromIndex, capitalId: route.stops[fromIndex]!, lap, kmIntoAdvance: used });
    if (fromIndex === state.lapStartIndex) {
      completedLaps.push(lap);
      lap += 1;
    }
  }
  if (progressKm < ARRIVAL_EPSILON_KM) progressKm = 0;

  return {
    state: { ...state, lap, fromIndex, progressKm, totalKm: state.totalKm + km },
    arrivals,
    completedLaps,
  };
}

/** いまいる区間 */
export interface TravelPosition {
  /** 区間の番号（route.segments の番号） */
  segmentIndex: number;
  /** 最後に出発した首都 */
  fromId: string;
  /** 次に着く首都 */
  toId: string;
  segmentKm: number;
  progressKm: number;
  /** 次の首都まであと何km */
  remainingKm: number;
  /** 区間のどこまで進んだか（0〜1） */
  fraction: number;
}

/** いまどの区間のどこにいるか */
export function travelPosition(state: TravelState, route: RouteFile): TravelPosition {
  const segmentKm = route.segments[state.fromIndex]!.km;
  return {
    segmentIndex: state.fromIndex,
    fromId: route.stops[state.fromIndex]!,
    toId: route.stops[(state.fromIndex + 1) % route.stops.length]!,
    segmentKm,
    progressKm: state.progressKm,
    remainingKm: Math.max(0, segmentKm - state.progressKm),
    fraction: segmentKm > 0 ? Math.min(1, state.progressKm / segmentKm) : 0,
  };
}

/** 作業中の旅の様子（画面に出すだけで、保存はしない） */
export interface LiveTravel {
  /** いまの状態（保存してある状態から、このセッションの分だけ進めたもの） */
  state: TravelState;
  position: TravelPosition;
  /** このセッションで進んだ距離（km） */
  sessionKm: number;
  /** このセッション中に着いた首都 */
  arrivals: Arrival[];
}

/**
 * 作業中の旅の様子。保存してある状態から、このセッションの実働時間の分だけ進める。
 * 距離は、終了したときの記録と同じく「実働時間を秒で切り捨てたもの」から求める
 * （画面では着いたのに、記録では着いていない、というずれを防ぐため）。
 */
export function liveTravel(saved: TravelState, route: RouteFile, activeMs: number): LiveTravel {
  const sessionKm = distanceKmForActiveSec(Math.floor(activeMs / 1000));
  const { state, arrivals } = advanceTravel(saved, route, sessionKm);
  return { state, position: travelPosition(state, route), sessionKm, arrivals };
}

/** 次の首都まで、作業あと何分か（切り上げ） */
export function minutesToArrival(remainingKm: number): number {
  return Math.max(0, Math.ceil(activeMsForDistanceKm(remainingKm) / 60000 - 1e-9));
}

/** このまま作業を続けたときの、到着予想時刻 */
export function arrivalEtaAt(now: number, remainingKm: number): number {
  return now + activeMsForDistanceKm(remainingKm);
}
