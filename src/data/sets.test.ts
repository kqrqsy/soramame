import { describe, expect, it } from 'vitest';
import { gachaItemById } from './gachaItems';
import { ITEM_SETS } from './sets';

describe('おそろいの組み合わせ（DESIGN-UPDATE-3 §2.1）', () => {
  it('全17組（通常13組・シークレット4組）', () => {
    expect(ITEM_SETS).toHaveLength(17);
    const secret = ITEM_SETS.filter((set) => gachaItemById(set.auraId)?.rarity === 'SECRET');
    expect(secret).toHaveLength(4);
  });

  it('組の名前・オーラ・枠が、指示書の表のとおり', () => {
    const rows = ITEM_SETS.map((set) => [set.name, gachaItemById(set.auraId)?.name, gachaItemById(set.frameId)?.name]);
    expect(rows).toEqual([
      ['春そろい', '桜', '桜の輪'],
      ['夏そろい', '朝顔', '朝顔の輪'],
      ['秋そろい', '紅葉', '紅葉の輪'],
      ['冬そろい', '雪の結晶', '雪の輪'],
      ['切手そろい', '切手', '切手'],
      ['航空便そろい', '紙ひこうき', '航空便'],
      ['雲そろい', '小さな雲', '雲の輪'],
      ['旅人そろい', '矢印', '方位磁石'],
      ['地球そろい', '地球儀', '経緯線'],
      ['星めぐりそろい', '星座', 'めぐる星'],
      ['虹そろい', '虹', '虹の光輪'],
      ['翼そろい', '光の翼', '黄金の翼'],
      ['太陽そろい', '金環日食', '太陽のコロナ'],
      ['お札そろい', 'お札', '結界の札'],
      ['陰陽そろい', '陰陽玉', '陰陽玉の輪'],
      ['弾幕そろい', '弾幕の嵐', '弾幕の輪'],
      ['結界そろい', '結界の光', '注連縄'],
    ]);
  });

  it('オーラはオーラ、枠は枠の id。組の2つは、どちらもシークレットか、どちらも通常', () => {
    for (const set of ITEM_SETS) {
      const aura = gachaItemById(set.auraId);
      const frame = gachaItemById(set.frameId);
      expect(aura?.kind).toBe('aura');
      expect(frame?.kind).toBe('frame');
      expect(aura?.rarity === 'SECRET').toBe(frame?.rarity === 'SECRET');
    }
  });

  it('1つのオーラ・1つの枠は、1つの組にしか入らない。組の id もかぶらない', () => {
    const items = ITEM_SETS.flatMap((set) => [set.auraId, set.frameId]);
    expect(new Set(items).size).toBe(items.length);
    expect(new Set(ITEM_SETS.map((set) => set.id)).size).toBe(ITEM_SETS.length);
  });
});
