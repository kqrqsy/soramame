import { describe, expect, it } from 'vitest';
import { characterImage, characterNameError, fitWithin, imageMaxPxFor, normalizeCharacterName, unlockCost } from './character';

describe('キャラ解放の費用（SPEC §9.4）', () => {
  it('最初の1人は無料、2人目は300粒、そこから100粒ずつ上がる', () => {
    expect(unlockCost(0)).toBe(0);
    expect(unlockCost(1)).toBe(300);
    expect(unlockCost(2)).toBe(400);
    expect(unlockCost(9)).toBe(1100);
  });

  it('2〜10人目をすべて解放すると合計6,300粒', () => {
    let total = 0;
    for (let n = 1; n <= 9; n += 1) total += unlockCost(n);
    expect(total).toBe(6300);
  });
});

describe('キャラの画像（足りない画像は飛行中の画像で代わりに出す）', () => {
  const images = { flying: 'F', resting: 'R', arrival: null, icon: null };

  it('登録してある画像はそのまま使う', () => {
    expect(characterImage(images, 'flying')).toBe('F');
    expect(characterImage(images, 'resting')).toBe('R');
  });

  it('登録していない画像は、飛行中の画像を使う', () => {
    expect(characterImage(images, 'arrival')).toBe('F');
    expect(characterImage(images, 'icon')).toBe('F');
  });
});

describe('キャラ名', () => {
  it('前後の空白を取る', () => {
    expect(normalizeCharacterName('  まめ  ')).toBe('まめ');
  });

  it('空なら empty、長すぎれば tooLong', () => {
    expect(characterNameError('')).toBe('empty');
    expect(characterNameError('   ')).toBe('empty');
    expect(characterNameError('あ'.repeat(20))).toBeNull();
    expect(characterNameError('あ'.repeat(21))).toBe('tooLong');
  });
});

describe('画像を小さくするときの大きさ', () => {
  it('長いほうの辺を上限に合わせ、縦横の比は変えない', () => {
    expect(fitWithin(1024, 512, 512)).toEqual({ width: 512, height: 256 });
    expect(fitWithin(513, 2000, 512)).toEqual({ width: 131, height: 512 });
  });

  it('上限より小さい画像は大きくしない', () => {
    expect(fitWithin(300, 400, 512)).toEqual({ width: 300, height: 400 });
  });

  it('とても細長い画像でも、辺は1px以上にする', () => {
    expect(fitWithin(4000, 2, 512)).toEqual({ width: 512, height: 1 });
  });
});

describe('画像を保存するときの大きさの上限（SPEC §9.3・§13.4）', () => {
  it('「休憩中」は部屋いっぱいに横長で出すので1024px、ほかは512px', () => {
    expect(imageMaxPxFor('resting')).toBe(1024);
    expect(imageMaxPxFor('flying')).toBe(512);
    expect(imageMaxPxFor('arrival')).toBe(512);
    expect(imageMaxPxFor('icon')).toBe(512);
  });

  it('横長（3:2）の休憩中の画像は、1024×683 に縮める', () => {
    expect(fitWithin(3000, 2000, imageMaxPxFor('resting'))).toEqual({ width: 1024, height: 683 });
  });
});
