/**
 * 設定「文字の大きさ」（DESIGN.md §11.3）。
 * 画面の文字の大きさ（tokens.css の --fs-*）は rem で書いてあるので、html の文字の大きさを変えると全体が大きくなる
 */
import { GAME_CONFIG } from '../config/gameConfig';

export type TextScale = 'normal' | 'large' | 'xlarge';

/** 設定の画面に並べる順 */
export const TEXT_SCALES: ReadonlyArray<TextScale> = ['normal', 'large', 'xlarge'];

export const TEXT_SCALE_LABELS: Record<TextScale, string> = {
  normal: 'ふつう',
  large: '大きい',
  xlarge: 'とても大きい',
};

export const DEFAULT_TEXT_SCALE: TextScale = 'normal';

export function isTextScale(value: unknown): value is TextScale {
  return typeof value === 'string' && (TEXT_SCALES as ReadonlyArray<string>).includes(value);
}

/** html の文字の大きさ（例：大きい → '115%'） */
export function rootFontSize(scale: TextScale): string {
  return `${Math.round(GAME_CONFIG.textScale[scale] * 100)}%`;
}
