import { useLiveQuery } from 'dexie-react-hooks';
import { getKeepScreenOn } from '../db/settings';

/** 設定「作業中は画面を消さない」（DESIGN.md §3.4）。読み込み中は undefined */
export function useKeepScreenOn(): boolean | undefined {
  return useLiveQuery(() => getKeepScreenOn(), []);
}
