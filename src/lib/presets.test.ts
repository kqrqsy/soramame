import { describe, expect, it } from 'vitest';
import { initialCountdownMinutes, parseMinutes, validateNewPreset, type CountdownPreset } from './presets';

const presets: CountdownPreset[] = [
  { id: 1, minutes: 50, order: 1 },
  { id: 2, minutes: 25, order: 0 },
];

describe('parseMinutes（入力された分数の読み取り）', () => {
  it('1〜480の整数を読み取る', () => {
    expect(parseMinutes('1')).toEqual({ ok: true, minutes: 1 });
    expect(parseMinutes('480')).toEqual({ ok: true, minutes: 480 });
  });

  it('全角数字や前後の空白も読み取る', () => {
    expect(parseMinutes(' ２５ ')).toEqual({ ok: true, minutes: 25 });
  });

  it('空はだめ', () => {
    expect(parseMinutes('')).toEqual({ ok: false, error: 'empty' });
  });

  it('整数でないものはだめ', () => {
    expect(parseMinutes('1.5')).toEqual({ ok: false, error: 'notInteger' });
    expect(parseMinutes('abc')).toEqual({ ok: false, error: 'notInteger' });
    expect(parseMinutes('-5')).toEqual({ ok: false, error: 'notInteger' });
  });

  it('範囲外はだめ', () => {
    expect(parseMinutes('0')).toEqual({ ok: false, error: 'outOfRange' });
    expect(parseMinutes('481')).toEqual({ ok: false, error: 'outOfRange' });
  });
});

describe('validateNewPreset（プリセットの追加チェック）', () => {
  it('まだない時間なら追加できる', () => {
    expect(validateNewPreset(90, presets)).toBeNull();
  });

  it('同じ時間のプリセットは追加できない', () => {
    expect(validateNewPreset(25, presets)).toBe('duplicate');
  });
});

describe('initialCountdownMinutes（作業開始画面の初期値）', () => {
  it('前回使った時間があれば、それを使う', () => {
    expect(initialCountdownMinutes(40, presets)).toBe(40);
  });

  it('前回の時間がなければ、並び順で最初のプリセット', () => {
    expect(initialCountdownMinutes(undefined, presets)).toBe(25);
  });

  it('前回の時間が範囲外なら使わない', () => {
    expect(initialCountdownMinutes(999, presets)).toBe(25);
  });

  it('プリセットもなければ、初期プリセットの最初の値', () => {
    expect(initialCountdownMinutes(undefined, [])).toBe(25);
  });
});
