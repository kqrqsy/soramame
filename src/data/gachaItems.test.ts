import { describe, expect, it } from 'vitest';
import { GAME_CONFIG } from '../config/gameConfig';
import { AURAS, RARITIES, type Rarity } from './auras';
import { FRAMES } from './frames';
import { GACHA_ITEMS, gachaItemById, itemsOf, type ItemKind } from './gachaItems';

/** DESIGN-UPDATE-2 より前からあるオーラの ID（持っているオーラが消えないよう、変えてはいけない） */
const OLD_AURA_IDS = [
  'light-grains', 'fluff', 'soap-bubbles', 'little-clouds', 'coffee-steam', 'confetti', 'young-leaves', 'raindrops',
  'feathers', 'splashes', 'stardust', 'powder-snow', 'foam', 'breeze', 'ripples', 'cherry-blossoms', 'autumn-leaves',
  'snowflakes', 'fireflies', 'coffee-beans', 'sunflowers', 'music-notes', 'ginkgo', 'butterflies', 'plum-blossoms',
  'four-leaf-clovers', 'goldfish', 'shooting-stars', 'rainbow', 'fireworks', 'aurora', 'gold-dust', 'lightning',
  'diamond-dust', 'lanterns', 'milky-way', 'rainbow-petals', 'night-sakura-storm', 'magic-circle', 'meteor-shower',
  'rice-bullets', 'ofuda', 'yin-yang-orbs', 'hitodama', 'star-danmaku', 'scarlet-mist', 'barrier-light', 'danmaku-storm',
];

/** 前からあるオーラの名前（ID と同じ順） */
const OLD_AURA_NAMES = [
  '光の粒', '綿毛', 'シャボン玉', '小さな雲', 'コーヒーの湯気', '紙吹雪', '若葉', '雨粒', '羽根', '水しぶき', '星くず', '粉雪',
  '泡', 'そよ風', '波紋', '桜', '紅葉', '雪の結晶', '蛍', 'コーヒー豆', 'ひまわり', '音符', '銀杏', '蝶', '梅', '四つ葉', '金魚',
  '流れ星', '虹', '花火', 'オーロラ', '金粉', '稲妻', 'ダイヤモンドダスト', '灯籠', '天の川', '七色の花びら', '夜桜吹雪',
  '光の魔法陣', '流星群', '米粒弾', 'お札', '陰陽玉', '人魂', '星弾の弾幕', '紅い霧', '結界の光', '弾幕の嵐',
];

function count(kind: ItemKind, rarity: Rarity): number {
  return itemsOf(kind, rarity).length;
}

describe('ガチャの中身の数（DESIGN-UPDATE-2 §1.1）', () => {
  it('オーラは N 30・R 24・SR 16・SSR 10・シークレット 12', () => {
    expect(RARITIES.map((r) => count('aura', r))).toEqual([30, 24, 16, 10, 12]);
    expect(AURAS).toHaveLength(92);
  });

  it('アイコン枠は N 8・R 8・SR 5・SSR 3・シークレット 4', () => {
    expect(RARITIES.map((r) => count('frame', r))).toEqual([8, 8, 5, 3, 4]);
    expect(FRAMES).toHaveLength(28);
  });

  it('合わせて N 38・R 32・SR 21・SSR 13・シークレット 16 の 120種', () => {
    expect(RARITIES.map((r) => GACHA_ITEMS.filter((item) => item.rarity === r).length)).toEqual([38, 32, 21, 13, 16]);
    expect(GACHA_ITEMS).toHaveLength(120);
  });
});

describe('ID と名前', () => {
  it('前からある40種・8種のオーラの ID と名前は、そのまま残っている', () => {
    OLD_AURA_IDS.forEach((id, i) => {
      const item = gachaItemById(id);
      expect(item?.kind, id).toBe('aura');
      expect(item?.name, id).toBe(OLD_AURA_NAMES[i]);
    });
  });

  it('ID は全体で重ならない。枠の ID は frame- で始まり、オーラの ID は frame- で始まらない', () => {
    expect(new Set(GACHA_ITEMS.map((item) => item.id)).size).toBe(GACHA_ITEMS.length);
    for (const frame of FRAMES) expect(frame.id.startsWith('frame-'), frame.id).toBe(true);
    for (const aura of AURAS) expect(aura.id.startsWith('frame-'), aura.id).toBe(false);
  });

  it('名前は、オーラの中・枠の中でそれぞれ重ならない（「切手」はオーラと枠の両方にある）', () => {
    expect(new Set(AURAS.map((a) => a.name)).size).toBe(AURAS.length);
    expect(new Set(FRAMES.map((f) => f.name)).size).toBe(FRAMES.length);
    expect(itemsOf('aura').some((a) => a.name === '切手')).toBe(true);
    expect(itemsOf('frame').some((f) => f.name === '切手')).toBe(true);
  });

  it('gachaItemById：オーラも枠も ID で探せる。ないものは undefined', () => {
    expect(gachaItemById('cherry-blossoms')?.name).toBe('桜');
    expect(gachaItemById('frame-sakura')?.kind).toBe('frame');
    expect(gachaItemById('no-such-item')).toBeUndefined();
  });
});

describe('季節ピックアップの対象（DESIGN-UPDATE-2 §5）', () => {
  it('gameConfig の id が、すべてガチャの中にある', () => {
    for (const ids of Object.values(GAME_CONFIG.seasonalPickup)) {
      for (const id of ids) expect(gachaItemById(id), id).toBeDefined();
    }
  });
});

describe('アイコン枠の描き方（DESIGN-UPDATE-2 §4.2）', () => {
  it('動く枠は、1周 minRotationSec 秒以上', () => {
    for (const frame of FRAMES) {
      const motions = [frame.style.ringMotion, ...(frame.style.ornaments ?? []).map((o) => o.motion)];
      for (const motion of motions) {
        if (motion) expect(motion.periodSec, frame.name).toBeGreaterThanOrEqual(GAME_CONFIG.frame.minRotationSec);
      }
    }
  });

  it('「動く」枠は 時計の文字盤・めぐる星・虹の光輪・太陽のコロナ・陰陽玉の輪・弾幕の輪 の6つ', () => {
    const animated = FRAMES.filter(
      (f) => f.style.ringMotion !== undefined || (f.style.ornaments ?? []).some((o) => o.motion !== undefined),
    );
    expect(animated.map((f) => f.name).sort()).toEqual(
      ['時計の文字盤', 'めぐる星', '虹の光輪', '太陽のコロナ', '陰陽玉の輪', '弾幕の輪'].sort(),
    );
  });

  it('輪の太さは、半径20〜28の中におさまる', () => {
    const { ringInner, ringOuter } = GAME_CONFIG.frame;
    for (const frame of FRAMES) expect(frame.style.width, frame.name).toBeLessThanOrEqual(ringOuter - ringInner);
  });
});
