/**
 * カウントダウンの時間とプリセット（SPEC §4.1）
 * - 時間は分単位で 1〜480分
 * - よく使う時間はプリセットとして保存・並べ替え・削除できる
 * - 前回使った時間を初期値にする
 */
import { GAME_CONFIG } from '../config/gameConfig';

export interface CountdownPreset {
  id?: number;
  minutes: number;
  order: number;
}

const { minMin, maxMin, defaultPresetsMin } = GAME_CONFIG.countdown;

export type MinutesError = 'empty' | 'notInteger' | 'outOfRange';

export const MINUTES_ERROR_MESSAGES: Record<MinutesError | 'duplicate', string> = {
  empty: '時間（分）を入力してください',
  notInteger: '時間は整数（分）で入力してください',
  outOfRange: `時間は${minMin}〜${maxMin}分の間で入力してください`,
  duplicate: '同じ時間のプリセットがすでにあります',
};

export type ParseMinutesResult = { ok: true; minutes: number } | { ok: false; error: MinutesError };

/** 入力された文字から分数を読み取る（全角数字も読める） */
export function parseMinutes(input: string): ParseMinutesResult {
  const text = input.normalize('NFKC').trim();
  if (text === '') return { ok: false, error: 'empty' };
  if (!/^\d+$/.test(text)) return { ok: false, error: 'notInteger' };
  const minutes = Number(text);
  if (minutes < minMin || minutes > maxMin) return { ok: false, error: 'outOfRange' };
  return { ok: true, minutes };
}

/** プリセットを追加できるかどうか。問題なければ null */
export function validateNewPreset(minutes: number, presets: ReadonlyArray<CountdownPreset>): 'duplicate' | null {
  return presets.some((p) => p.minutes === minutes) ? 'duplicate' : null;
}

/** 並び順どおりのプリセット */
export function sortedPresets(presets: ReadonlyArray<CountdownPreset>): CountdownPreset[] {
  return [...presets].sort((a, b) => a.order - b.order);
}

/** 作業開始画面で最初に表示する時間（前回使った時間 → 最初のプリセット → 初期プリセット） */
export function initialCountdownMinutes(
  lastUsedMinutes: number | undefined,
  presets: ReadonlyArray<CountdownPreset>,
): number {
  if (
    lastUsedMinutes !== undefined &&
    Number.isInteger(lastUsedMinutes) &&
    lastUsedMinutes >= minMin &&
    lastUsedMinutes <= maxMin
  ) {
    return lastUsedMinutes;
  }
  const first = sortedPresets(presets)[0];
  return first?.minutes ?? defaultPresetsMin[0];
}
