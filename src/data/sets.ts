/**
 * おそろいの組み合わせ（DESIGN-UPDATE-3 §2.1）。
 * 同じモチーフのオーラと枠を両方とも装備すると「おそろい中」になり、作業を終えると組の名前が称号になる。
 * オーラ・枠は id で指定する（src/data/auras.ts・src/data/frames.ts）。
 * 1つのオーラ・1つの枠は、1つの組にしか入らない。シークレットの組は、オーラも枠もシークレット。
 * 組の名前（＝称号）は【提案】。本人があとで変えることがある。
 */

export interface ItemSet {
  /** 組の見分け（実績の id は set-○○） */
  id: string;
  /** 組の名前（＝称号。例：春そろい） */
  name: string;
  auraId: string;
  frameId: string;
}

/** 全17組（通常13組・シークレット4組）。図鑑・実績はこの順に並べる */
export const ITEM_SETS: ReadonlyArray<ItemSet> = [
  { id: 'spring', name: '春そろい', auraId: 'cherry-blossoms', frameId: 'frame-sakura' },
  { id: 'summer', name: '夏そろい', auraId: 'morning-glories', frameId: 'frame-morning-glory' },
  { id: 'autumn', name: '秋そろい', auraId: 'autumn-leaves', frameId: 'frame-maple' },
  { id: 'winter', name: '冬そろい', auraId: 'snowflakes', frameId: 'frame-snow' },
  { id: 'stamp', name: '切手そろい', auraId: 'stamps', frameId: 'frame-stamp' },
  { id: 'airmail', name: '航空便そろい', auraId: 'paper-planes', frameId: 'frame-airmail' },
  { id: 'cloud', name: '雲そろい', auraId: 'little-clouds', frameId: 'frame-cloud' },
  { id: 'traveler', name: '旅人そろい', auraId: 'arrows', frameId: 'frame-compass' },
  { id: 'globe', name: '地球そろい', auraId: 'globes', frameId: 'frame-graticule' },
  { id: 'stars', name: '星めぐりそろい', auraId: 'constellations', frameId: 'frame-orbit-stars' },
  { id: 'rainbow', name: '虹そろい', auraId: 'rainbow', frameId: 'frame-rainbow-halo' },
  { id: 'wings', name: '翼そろい', auraId: 'light-wings', frameId: 'frame-golden-wings' },
  { id: 'sun', name: '太陽そろい', auraId: 'annular-eclipse', frameId: 'frame-corona' },
  // シークレット（幻想郷シリーズ）
  { id: 'ofuda', name: 'お札そろい', auraId: 'ofuda', frameId: 'frame-barrier-ofuda' },
  { id: 'yin-yang', name: '陰陽そろい', auraId: 'yin-yang-orbs', frameId: 'frame-yin-yang' },
  { id: 'danmaku', name: '弾幕そろい', auraId: 'danmaku-storm', frameId: 'frame-danmaku' },
  { id: 'barrier', name: '結界そろい', auraId: 'barrier-light', frameId: 'frame-shimenawa' },
];
