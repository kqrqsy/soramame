import { describe, expect, it } from 'vitest';
import { moveItem, nextOrder } from './order';

const items = [
  { id: 10, order: 0 },
  { id: 20, order: 1 },
  { id: 30, order: 2 },
];

describe('moveItem（並べ替え）', () => {
  it('上へ動かすと、ひとつ前と入れ替わる', () => {
    expect(moveItem(items, 20, -1)).toEqual([
      { id: 20, order: 0 },
      { id: 10, order: 1 },
      { id: 30, order: 2 },
    ]);
  });

  it('下へ動かすと、ひとつ後ろと入れ替わる', () => {
    expect(moveItem(items, 20, 1)).toEqual([
      { id: 10, order: 0 },
      { id: 30, order: 1 },
      { id: 20, order: 2 },
    ]);
  });

  it('いちばん上をさらに上へは動かせない（変更なし）', () => {
    expect(moveItem(items, 10, -1)).toBeNull();
  });

  it('いちばん下をさらに下へは動かせない（変更なし）', () => {
    expect(moveItem(items, 30, 1)).toBeNull();
  });

  it('order の値が飛び飛びでも、並び順どおりに 0, 1, 2… に振り直す', () => {
    const gappy = [
      { id: 1, order: 5 },
      { id: 2, order: 9 },
      { id: 3, order: 7 },
    ];
    expect(moveItem(gappy, 2, -1)).toEqual([
      { id: 1, order: 0 },
      { id: 2, order: 1 },
      { id: 3, order: 2 },
    ]);
  });
});

describe('nextOrder（末尾に追加するときの順番）', () => {
  it('いちばん大きい order の次', () => {
    expect(nextOrder([{ order: 0 }, { order: 4 }, { order: 2 }])).toBe(5);
  });

  it('ひとつもなければ 0', () => {
    expect(nextOrder([])).toBe(0);
  });
});
