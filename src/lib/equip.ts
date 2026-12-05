/**
 * 装備（オーラ・アイコン枠）の見せ方の決まり（DESIGN-UPDATE-2 §4.1）
 */
import { frameById, type Frame } from '../data/frames';

/**
 * 地図・ホーム・ハガキに描く枠。
 * オリジナルの仮キャラ「そらまめ」（キャラの番号が null）には、枠を装備していても付けない
 */
export function visibleFrame(frameId: string | null, characterId: number | null): Frame | null {
  if (characterId === null || frameId === null) return null;
  return frameById(frameId) ?? null;
}
