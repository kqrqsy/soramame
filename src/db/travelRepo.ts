/**
 * 旅の進み具合の読み書き（SPEC §19 travel）
 */
import { ROUTE } from '../data/world';
import { initialTravelState, type TravelState } from '../lib/travel';
import { db, TRAVEL_KEY } from './db';

/**
 * 保存してある旅の進み具合。まだ保存していなければ、東京・0km から。
 * 前のルート（フェーズ8までのアジアのルート）の進み具合なら、いまのルートの東京・0km・1周目からやり直す（SPEC §5.2。本人の決定）。
 * これまでに進んだ距離の合計（totalKm）は残す。「50kmごとに1粒」を累計の距離で数えているため（SPEC §7.1）
 */
export async function loadTravelState(): Promise<TravelState> {
  const row = await db.travel.get(TRAVEL_KEY);
  if (!row) return initialTravelState(ROUTE);
  const { key: _key, ...state } = row;
  if (state.routeId !== ROUTE.id) return { ...initialTravelState(ROUTE), totalKm: state.totalKm };
  return state;
}

/** 前のルートの進み具合が残っているか（全世界のルートに変わってから、まだ1回も作業を終えていない） */
export async function travelRestartPending(): Promise<boolean> {
  const row = await db.travel.get(TRAVEL_KEY);
  return row !== undefined && row.routeId !== ROUTE.id;
}

export async function saveTravelState(state: TravelState): Promise<void> {
  await db.travel.put({ ...state, key: TRAVEL_KEY });
}
