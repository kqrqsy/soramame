/**
 * 記録の画面まわりの保存（フェーズ7）
 * - 出し終えた月曜朝のリザルト（SPEC §16.2・§19 weekResults）
 * - 選んでいる称号（SPEC §17。settings の equippedTitleId）
 */
import type { WeekResult } from '../lib/rank';
import { db } from './db';

/** 選んでいる称号（実績のID）を保存する、settings のキー */
export const EQUIPPED_TITLE_KEY = 'equippedTitleId';

/** リザルトを出し終えた週のキー */
export async function loadShownWeekKeys(): Promise<Set<string>> {
  return new Set(await db.weekResults.toCollection().primaryKeys());
}

/** リザルトを出し終えたことを覚える（同じ週は二度出さない） */
export async function markWeekResultShown(result: WeekResult, now: number): Promise<void> {
  await db.weekResults.put({ weekKey: result.weekKey, ms: result.ms, rank: result.rank, shownAt: now });
}

/** 選んでいる称号（実績のID）。選んでいなければ null */
export async function getEquippedTitleId(): Promise<string | null> {
  const row = await db.settings.get(EQUIPPED_TITLE_KEY);
  return typeof row?.value === 'string' ? row.value : null;
}

/** 称号を選ぶ。null で外す（達成した実績かどうかは、画面の側で確かめる） */
export async function setEquippedTitleId(id: string | null): Promise<void> {
  await db.settings.put({ key: EQUIPPED_TITLE_KEY, value: id });
}
