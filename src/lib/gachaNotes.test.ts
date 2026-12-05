import { describe, expect, it } from 'vitest';
import { itemsOf } from '../data/gachaItems';
import { gachaNotes } from './gachaNotes';

describe('ガチャ・交換の結果に足す文（DESIGN-UPDATE-3 §2.3・§3.2）', () => {
  it('新しく組の2つがそろったら「おそろいがそろいました」', () => {
    expect(gachaNotes(new Set(['cherry-blossoms']), new Set(['cherry-blossoms', 'frame-sakura']))).toEqual([
      'おそろいがそろいました：春そろい（両方を装備すると称号）',
    ]);
  });

  it('コレクションの実績を新しく達成したら「実績達成！」', () => {
    const allN = itemsOf('aura', 'N').map((item) => item.id);
    expect(gachaNotes(new Set(allN.slice(1)), new Set(allN))).toEqual(['実績達成！ 称号『Nの収集家』が選べます']);
  });

  it('おそろいが先、実績があと。何も変わらなければ空', () => {
    const allN = itemsOf('aura', 'N').map((item) => item.id);
    const before = new Set(allN.filter((id) => id !== 'stamps'));
    const after = new Set([...allN, 'frame-stamp']);
    expect(gachaNotes(before, after)).toEqual([
      'おそろいがそろいました：切手そろい（両方を装備すると称号）',
      '実績達成！ 称号『Nの収集家』が選べます',
    ]);
    expect(gachaNotes(after, after)).toEqual([]);
  });
});
