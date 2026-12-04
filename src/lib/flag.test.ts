import { describe, expect, it } from 'vitest';
import { flagEmoji } from './flag';

describe('flagEmoji（国コードから国旗の絵文字を作る。SPEC §14.1）', () => {
  it('国コード（2文字）を、国旗の絵文字にする', () => {
    expect(flagEmoji('JP')).toBe('🇯🇵');
    expect(flagEmoji('KR')).toBe('🇰🇷');
    expect(flagEmoji('XK')).toBe('🇽🇰');
  });

  it('小文字でもよい', () => {
    expect(flagEmoji('fr')).toBe('🇫🇷');
  });

  it('2文字の英字でなければ、空の文字', () => {
    expect(flagEmoji('')).toBe('');
    expect(flagEmoji('JPN')).toBe('');
    expect(flagEmoji('1A')).toBe('');
  });
});
