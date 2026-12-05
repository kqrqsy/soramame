import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo } from 'react';
import { ACHIEVEMENT_CONTEXT } from '../data/achievementContext';
import { db } from '../db/db';
import { EQUIPPED_TITLE_KEY } from '../db/recordRepo';
import { achievementDefs, evaluateAchievements, type AchievementDef, type AchievementStatus } from '../lib/achievements';
import type { PostcardRecord } from '../lib/postcard';
import type { SessionRecord } from '../lib/session';
import { dailyTotals } from '../lib/stats';
import { useOwnedAuras, useOwnedFrames } from './useAuras';

/** すべての記録（記録が変わると自動で読み直す）。読み込み中は undefined */
export function useAllSessions(): SessionRecord[] | undefined {
  return useLiveQuery(() => db.sessions.toArray(), []);
}

/** すべてのハガキ。読み込み中は undefined */
export function useAllPostcards(): PostcardRecord[] | undefined {
  return useLiveQuery(() => db.postcards.toArray(), []);
}

/** 日ごとの作業時間の合計（ミリ秒）。読み込み中は undefined */
export function useDailyTotals(sessions: SessionRecord[] | undefined): Map<string, number> | undefined {
  return useMemo(() => (sessions ? dailyTotals(sessions) : undefined), [sessions]);
}

export interface AchievementsView {
  defs: AchievementDef[];
  status: Map<string, AchievementStatus>;
}

/**
 * 実績の一覧と状態（記録とハガキと持ち物から計算する。SPEC §17・DESIGN-UPDATE-3 §3）。読み込み中は undefined
 */
export function useAchievements(): AchievementsView | undefined {
  const sessions = useAllSessions();
  const postcards = useAllPostcards();
  const auras = useOwnedAuras();
  const frames = useOwnedFrames();
  return useMemo(() => {
    if (!sessions || !postcards || !auras || !frames) return undefined;
    return {
      defs: achievementDefs(ACHIEVEMENT_CONTEXT),
      status: evaluateAchievements(sessions, postcards, ACHIEVEMENT_CONTEXT, [...auras, ...frames]),
    };
  }, [sessions, postcards, auras, frames]);
}

/** 選んでいる称号のID（読み込み中は undefined、選んでいなければ null） */
export function useEquippedTitleId(): string | null | undefined {
  return useLiveQuery(async () => {
    const row = await db.settings.get(EQUIPPED_TITLE_KEY);
    return typeof row?.value === 'string' ? row.value : null;
  }, []);
}

/**
 * ホームに出す称号（SPEC §17）。達成している実績の称号だけを出す。
 * 選んでいない・まだ読み込み中のときは null
 */
export function useEquippedTitle(): string | null {
  const id = useEquippedTitleId();
  const achievements = useAchievements();
  if (!id || !achievements) return null;
  if (achievements.status.get(id)?.achievedAt == null) return null;
  return achievements.defs.find((d) => d.id === id)?.title ?? null;
}
