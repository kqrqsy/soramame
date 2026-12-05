import { describe, expect, it } from 'vitest';
import { TEXT_SCALES, TEXT_SCALE_LABELS, isTextScale, rootFontSize } from './textScale';

describe('文字の大きさ（DESIGN.md §11.3）', () => {
  it('ふつう・大きい・とても大きい の3つ', () => {
    expect(TEXT_SCALES).toEqual(['normal', 'large', 'xlarge']);
    expect(TEXT_SCALES.map((scale) => TEXT_SCALE_LABELS[scale])).toEqual(['ふつう', '大きい', 'とても大きい']);
  });

  it('画面全体の文字の大きさは 100%・115%・130%', () => {
    expect(rootFontSize('normal')).toBe('100%');
    expect(rootFontSize('large')).toBe('115%');
    expect(rootFontSize('xlarge')).toBe('130%');
  });

  it('知らない値は文字の大きさではない', () => {
    expect(isTextScale('large')).toBe(true);
    expect(isTextScale('huge')).toBe(false);
    expect(isTextScale(1.15)).toBe(false);
    expect(isTextScale(undefined)).toBe(false);
  });
});
