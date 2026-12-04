/**
 * 各種設定の読み書き（SPEC §19 settings）
 */
import { DEFAULT_MAP_ZOOM, isMapZoomLevel, type MapZoomLevel } from '../lib/mapZoom';
import { db } from './db';

const LAST_COUNTDOWN_MINUTES = 'lastCountdownMinutes';
const MAP_ZOOM_LEVEL = 'mapZoomLevel';

/** 前回使ったカウントダウンの時間（分）。まだなければ undefined */
export async function getLastCountdownMinutes(): Promise<number | undefined> {
  const row = await db.settings.get(LAST_COUNTDOWN_MINUTES);
  return typeof row?.value === 'number' ? row.value : undefined;
}

/** 前回使ったカウントダウンの時間（分）を保存する */
export async function setLastCountdownMinutes(minutes: number): Promise<void> {
  await db.settings.put({ key: LAST_COUNTDOWN_MINUTES, value: minutes });
}

/** 作業中の地図の段階（SPEC §13.2）。まだ選んでいない・保存した値がおかしいときは「区間」 */
export async function getMapZoomLevel(): Promise<MapZoomLevel> {
  const row = await db.settings.get(MAP_ZOOM_LEVEL);
  return isMapZoomLevel(row?.value) ? row.value : DEFAULT_MAP_ZOOM;
}

/** 作業中の地図の段階を保存する（次に作業するときも使う） */
export async function setMapZoomLevel(level: MapZoomLevel): Promise<void> {
  await db.settings.put({ key: MAP_ZOOM_LEVEL, value: level });
}
