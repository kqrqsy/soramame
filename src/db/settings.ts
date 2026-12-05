/**
 * 各種設定の読み書き（SPEC §19 settings）
 */
import { DEFAULT_MAP_ZOOM, isMapZoomLevel, type MapZoomLevel } from '../lib/mapZoom';
import { parseLastStart, type LastStart } from '../lib/quickStart';
import { DEFAULT_TEXT_SCALE, isTextScale, type TextScale } from '../lib/textScale';
import { db } from './db';

const LAST_COUNTDOWN_MINUTES = 'lastCountdownMinutes';
const MAP_ZOOM_LEVEL = 'mapZoomLevel';
const LAST_START = 'lastStart';
const KEEP_SCREEN_ON = 'keepScreenOn';
const TICKER_SEEN = 'tickerSeen';
const TEXT_SCALE = 'textScale';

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

/** 前回の作業の設定（モード・時間・タグ。DESIGN.md §4.1）。まだ一度も作業していなければ null */
export async function getLastStart(): Promise<LastStart | null> {
  const row = await db.settings.get(LAST_START);
  return parseLastStart(row?.value);
}

/** 前回の作業の設定を保存する（作業を始めるたびに） */
export async function setLastStart(last: LastStart): Promise<void> {
  await db.settings.put({ key: LAST_START, value: last });
}

/** 作業中は画面を消さないか（DESIGN.md §3.4）。最初はオン */
export async function getKeepScreenOn(): Promise<boolean> {
  const row = await db.settings.get(KEEP_SCREEN_ON);
  return typeof row?.value === 'boolean' ? row.value : true;
}

/** 作業中は画面を消さないかを保存する */
export async function setKeepScreenOn(on: boolean): Promise<void> {
  await db.settings.put({ key: KEEP_SCREEN_ON, value: on });
}

/** 文字の大きさ（DESIGN.md §11.3）。まだ選んでいない・保存した値がおかしいときは「ふつう」 */
export async function getTextScale(): Promise<TextScale> {
  const row = await db.settings.get(TEXT_SCALE);
  return isTextScale(row?.value) ? row.value : DEFAULT_TEXT_SCALE;
}

/** 文字の大きさを保存する */
export async function setTextScale(scale: TextScale): Promise<void> {
  await db.settings.put({ key: TEXT_SCALE, value: scale });
}

/**
 * 旅だよりで、もう受け取ったできごとの id（DESIGN.md §6.2）。
 * アプリを開き直したときに、同じできごとを「NEW」でもう一度出さないために、作業ごとに覚えておく。
 * 別の作業（sessionStartAt が違う）のものや、壊れた値なら空
 */
export async function getTickerSeen(sessionStartAt: number): Promise<string[]> {
  const row = await db.settings.get(TICKER_SEEN);
  const value = row?.value as { sessionStartAt?: unknown; ids?: unknown } | undefined;
  if (!value || value.sessionStartAt !== sessionStartAt || !Array.isArray(value.ids)) return [];
  return value.ids.filter((id): id is string => typeof id === 'string');
}

/** 旅だよりで受け取ったできごとの id を保存する（前の作業の分は上書きして消える） */
export async function setTickerSeen(sessionStartAt: number, ids: ReadonlyArray<string>): Promise<void> {
  await db.settings.put({ key: TICKER_SEEN, value: { sessionStartAt, ids: [...ids] } });
}
