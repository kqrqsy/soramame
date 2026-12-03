/**
 * 旅の進み具合の読み書き（SPEC §19 travel）
 */
import { ROUTE } from '../data/world';
import { initialTravelState, type TravelState } from '../lib/travel';
import { db, TRAVEL_KEY } from './db';

/**
 * 保存してある旅の進み具合。まだ保存していなければ、東京・0km から。
 * （ルートを作り直したときの引き継ぎ方は、フェーズ9で決める）
 */
export async function loadTravelState(): Promise<TravelState> {
  const row = await db.travel.get(TRAVEL_KEY);
  if (!row) return initialTravelState(ROUTE);
  const { key: _key, ...state } = row;
  return state;
}

export async function saveTravelState(state: TravelState): Promise<void> {
  await db.travel.put({ ...state, key: TRAVEL_KEY });
}
