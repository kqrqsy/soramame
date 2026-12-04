import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { getMapZoomLevel, setMapZoomLevel } from '../db/settings';
import { DEFAULT_MAP_ZOOM, type MapZoomLevel } from '../lib/mapZoom';

/**
 * 作業中の地図の段階（SPEC §13.2）と、それを変える関数。
 * 段階は保存するので、次に作業するときも同じ段階で始まる。読み込み中は「区間」。
 * 押したらすぐ地図を変え、保存はその裏で行う（保存に失敗しても、地図はそのまま使える）
 */
export function useMapZoom(): [MapZoomLevel, (level: MapZoomLevel) => void] {
  const saved = useLiveQuery(() => getMapZoomLevel(), []);
  const [chosen, setChosen] = useState<MapZoomLevel | null>(null);

  const change = (next: MapZoomLevel) => {
    setChosen(next);
    setMapZoomLevel(next).catch((error: unknown) => console.error(error));
  };
  return [chosen ?? saved ?? DEFAULT_MAP_ZOOM, change];
}
