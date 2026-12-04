import { useLiveQuery } from 'dexie-react-hooks';
import { loadTravelState, travelRestartPending } from '../db/travelRepo';
import type { TravelState } from '../lib/travel';

/** 旅の進み具合（保存が変わると自動で読み直す）。読み込み中は undefined */
export function useTravelState(): TravelState | undefined {
  return useLiveQuery(() => loadTravelState(), []);
}

/** 全世界のルートに変わってから、まだ1回も作業を終えていないか（ホームにお知らせを出すため。SPEC §5.2） */
export function useTravelRestartPending(): boolean {
  return useLiveQuery(() => travelRestartPending(), []) ?? false;
}
