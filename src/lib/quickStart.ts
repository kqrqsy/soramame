/**
 * ホームの「前回と同じで開始」（DESIGN.md §4.1）。
 * 前回の作業のモード・時間・タグを settings の lastStart に保存しておき、押したらすぐ同じ設定で始める（一言メモは空）。
 */
import { GAME_CONFIG } from '../config/gameConfig';
import type { StartOptions, TimerMode } from './session';
import type { Tag } from './tags';

/** 前回の作業の設定 */
export interface LastStart {
  mode: TimerMode;
  /** カウントダウンの時間（分）。計時モードは null */
  minutes: number | null;
  tagId: number | null;
}

/** 作業を始めたときの設定から、保存する形を作る */
export function lastStartFromOptions(options: StartOptions): LastStart {
  return {
    mode: options.mode,
    minutes: options.mode === 'countdown' && options.plannedSec !== null ? Math.round(options.plannedSec / 60) : null,
    tagId: options.tagId,
  };
}

function isValidMinutes(value: unknown): value is number {
  const { minMin, maxMin } = GAME_CONFIG.countdown;
  return typeof value === 'number' && Number.isInteger(value) && value >= minMin && value <= maxMin;
}

/** 保存してあった値を読む。形がおかしければ null（まだ一度も作業していないのと同じ扱い） */
export function parseLastStart(value: unknown): LastStart | null {
  if (typeof value !== 'object' || value === null) return null;
  const { mode, minutes, tagId } = value as Record<string, unknown>;
  if (tagId !== null && typeof tagId !== 'number') return null;
  if (mode === 'stopwatch') return { mode, minutes: null, tagId };
  if (mode === 'countdown' && isValidMinutes(minutes)) return { mode, minutes, tagId };
  return null;
}

/** 前回のタグ。削除されている・見つからないときは null（タグなし） */
function liveTag(tagId: number | null, tags: ReadonlyArray<Tag>): Tag | null {
  if (tagId === null) return null;
  return tags.find((t) => t.id === tagId && t.deletedAt === null) ?? null;
}

/** 前回と同じで始めるときの設定 */
export function quickStartOptions(last: LastStart, tags: ReadonlyArray<Tag>): StartOptions {
  const tag = liveTag(last.tagId, tags);
  return {
    mode: last.mode,
    plannedSec: last.mode === 'countdown' && last.minutes !== null ? last.minutes * 60 : null,
    tagId: tag?.id ?? null,
    tagNameSnapshot: tag?.name ?? null,
    memo: '',
  };
}

/** ボタンの下に出す、前回の設定（例：「計時 ・ 勉強」「カウントダウン 25分 ・ 勉強」） */
export function lastStartLabel(last: LastStart, tags: ReadonlyArray<Tag>): string {
  const mode = last.mode === 'countdown' ? `カウントダウン ${last.minutes}分` : '計時';
  return `${mode} ・ ${liveTag(last.tagId, tags)?.name ?? 'タグなし'}`;
}
