import { useLiveQuery } from 'dexie-react-hooks';
import { loadTravelState } from '../db/travelRepo';
import type { TravelState } from '../lib/travel';

/** 旅の進み具合（保存が変わると自動で読み直す）。読み込み中は undefined */
export function useTravelState(): TravelState | undefined {
  return useLiveQuery(() => loadTravelState(), []);
}
