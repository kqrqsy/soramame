/**
 * 各種設定の読み書き（SPEC §19 settings）
 */
import { db } from './db';

const LAST_COUNTDOWN_MINUTES = 'lastCountdownMinutes';

/** 前回使ったカウントダウンの時間（分）。まだなければ undefined */
export async function getLastCountdownMinutes(): Promise<number | undefined> {
  const row = await db.settings.get(LAST_COUNTDOWN_MINUTES);
  return typeof row?.value === 'number' ? row.value : undefined;
}

/** 前回使ったカウントダウンの時間（分）を保存する */
export async function setLastCountdownMinutes(minutes: number): Promise<void> {
  await db.settings.put({ key: LAST_COUNTDOWN_MINUTES, value: minutes });
}
