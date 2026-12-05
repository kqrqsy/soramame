/**
 * アイコン枠の一覧（DESIGN-UPDATE-2 §4）。
 * 作業中の地図の上を動くキャラの丸いアイコンのまわりに付ける枠。絵は src/components/FrameArt.tsx が、
 * ここに書いた「輪の形・色・太さ・飾り・動き」から SVG で描く（画像ファイルは使わない）。
 * 枠を増やすときは、この一覧に足すだけでよい（新しい形がいるときだけ FrameArt.tsx に描き方を足す）。
 * ID は保存に使うので、一度決めたら変えない。オーラと重ならないよう、必ず frame- で始める。
 *
 * シークレット「幻想郷シリーズ」は、東方Projectの共通のモチーフ（注連縄・お札・陰陽玉・弾幕）だけを使う。
 * 特定のキャラクターの持ち物・見た目は描かない。
 */
import type { Rarity } from './auras';

/**
 * 輪の形（半径20から外へ、width の太さで描く）
 * - line：細い輪 / double：細い線2本 / dashed：短い線の点線 / dotted：点の輪
 * - wood：木目のある輪 / twist：ねじれた縄 / band：太い輪（ふちに細い線）
 * - perforated：外側がギザギザ（切手） / stripes：しま模様（航空便） / cloud：もこもこの雲
 * - window：飛行機の窓（角の丸い四角） / graticule：経線・緯線の模様 / rainbow：虹色
 */
export type FrameRingKind =
  | 'line'
  | 'double'
  | 'dashed'
  | 'dotted'
  | 'wood'
  | 'twist'
  | 'band'
  | 'perforated'
  | 'stripes'
  | 'cloud'
  | 'window'
  | 'graticule'
  | 'rainbow';

/**
 * 輪に付ける飾り
 * - stitch：輪の上の点線のステッチ / cancelLines：右に消印の波線
 * - sakura・morningGlory・maple・snowflake：輪の上の花・葉・雪（count 個）
 * - compass：外側の目盛りと N・E・S・W / clockTicks：12個の目盛り / clockHand：輪の上を回る針
 * - stars：輪のまわりの小さな星 / wings：左右の翼 / rays：外へ広がる光のとげ
 * - shide：紙垂（ジグザグの白い紙） / ofuda：お札 / yinYang：小さな陰陽玉 / bullets：小さな弾
 */
export type FrameOrnamentKind =
  | 'stitch'
  | 'cancelLines'
  | 'sakura'
  | 'morningGlory'
  | 'maple'
  | 'snowflake'
  | 'compass'
  | 'clockTicks'
  | 'clockHand'
  | 'stars'
  | 'wings'
  | 'rays'
  | 'shide'
  | 'ofuda'
  | 'yinYang'
  | 'bullets';

/** 動き（rotate：まわる / pulse：脈打つ）。periodSec は1周（1回）の秒数。gameConfig.frame.minRotationSec 以上 */
export interface FrameMotion {
  kind: 'rotate' | 'pulse';
  periodSec: number;
}

export interface FrameOrnament {
  kind: FrameOrnamentKind;
  /** いくつ並べるか（花・星・お札など） */
  count?: number;
  /** 飾りの色。省略すると輪の色 */
  colors?: ReadonlyArray<string>;
  motion?: FrameMotion;
}

export interface FrameStyle {
  ring: FrameRingKind;
  /** 輪の色（1つ目がおもな色。2つ目以降は、ふち・木目・しまなどに使う） */
  colors: ReadonlyArray<string>;
  /** 輪の太さ（キャラの丸と同じ座標。半径20〜28の中におさめる） */
  width: number;
  /** 輪そのものの動き */
  ringMotion?: FrameMotion;
  ornaments?: ReadonlyArray<FrameOrnament>;
}

export interface Frame {
  id: string;
  name: string;
  rarity: Rarity;
  style: FrameStyle;
}

/** 虹の色（外側から。オーラの「虹」と同じ） */
const RAINBOW = ['#ff6b6b', '#ffa94d', '#ffd43b', '#69db7c', '#4dabf7', '#748ffc', '#da77f2'];

export const FRAMES: ReadonlyArray<Frame> = [
  // ---------- N（8種） ----------
  { id: 'frame-gold-thin', name: '金の細輪', rarity: 'N', style: { ring: 'line', colors: ['#e3b341'], width: 2.5 } },
  { id: 'frame-silver-thin', name: '銀の細輪', rarity: 'N', style: { ring: 'line', colors: ['#c4cbd3'], width: 2.5 } },
  { id: 'frame-double-line', name: '二重線', rarity: 'N', style: { ring: 'double', colors: ['#ffffff'], width: 5 } },
  { id: 'frame-dotted', name: '点線', rarity: 'N', style: { ring: 'dotted', colors: ['#ffffff'], width: 3 } },
  { id: 'frame-wood', name: '木の輪', rarity: 'N', style: { ring: 'wood', colors: ['#a8743f', '#7d5329'], width: 6 } },
  { id: 'frame-twine', name: '麻ひも', rarity: 'N', style: { ring: 'twist', colors: ['#c9ab79', '#a88a5a'], width: 4.5 } },
  {
    id: 'frame-leather',
    name: '革のふち',
    rarity: 'N',
    style: { ring: 'band', colors: ['#8a5a36', '#6b4428'], width: 7, ornaments: [{ kind: 'stitch', colors: ['#f1dcb8'] }] },
  },
  { id: 'frame-paper', name: '紙のふち', rarity: 'N', style: { ring: 'band', colors: ['#f4ecd8', '#d9cdb0'], width: 7 } },

  // ---------- R（8種） ----------
  { id: 'frame-stamp', name: '切手', rarity: 'R', style: { ring: 'perforated', colors: ['#ffffff', '#d9d2c3'], width: 7 } },
  {
    id: 'frame-postmark',
    name: '消印',
    rarity: 'R',
    style: { ring: 'double', colors: ['#d0453a'], width: 6, ornaments: [{ kind: 'cancelLines', colors: ['#d0453a'] }] },
  },
  { id: 'frame-airmail', name: '航空便', rarity: 'R', style: { ring: 'stripes', colors: ['#d0453a', '#ffffff', '#2b4c8c', '#ffffff'], width: 6 } },
  { id: 'frame-cloud', name: '雲の輪', rarity: 'R', style: { ring: 'cloud', colors: ['#ffffff', '#dfe9f2'], width: 7 } },
  {
    id: 'frame-sakura',
    name: '桜の輪',
    rarity: 'R',
    style: { ring: 'line', colors: ['#f6b6c8'], width: 3, ornaments: [{ kind: 'sakura', count: 3, colors: ['#ffc0d3', '#ff8fb1'] }] },
  },
  {
    id: 'frame-morning-glory',
    name: '朝顔の輪',
    rarity: 'R',
    style: { ring: 'line', colors: ['#6fb35f'], width: 2.5, ornaments: [{ kind: 'morningGlory', count: 3, colors: ['#5b6ee1', '#7d5fd6', '#6fb35f'] }] },
  },
  {
    id: 'frame-maple',
    name: '紅葉の輪',
    rarity: 'R',
    style: { ring: 'line', colors: ['#e07a3a'], width: 3, ornaments: [{ kind: 'maple', count: 3, colors: ['#e8572e', '#f08a24', '#d9381e'] }] },
  },
  {
    id: 'frame-snow',
    name: '雪の輪',
    rarity: 'R',
    style: { ring: 'line', colors: ['#dff1ff'], width: 3, ornaments: [{ kind: 'snowflake', count: 3, colors: ['#ffffff', '#9fcfee'] }] },
  },

  // ---------- SR（5種） ----------
  { id: 'frame-plane-window', name: '機窓', rarity: 'SR', style: { ring: 'window', colors: ['#eef1f5', '#aab5c2'], width: 7 } },
  {
    id: 'frame-compass',
    name: '方位磁石',
    rarity: 'SR',
    style: { ring: 'line', colors: ['#e3b341'], width: 3, ornaments: [{ kind: 'compass', colors: ['#ffffff', '#d0453a', '#33415c'] }] },
  },
  {
    id: 'frame-clock',
    name: '時計の文字盤',
    rarity: 'SR',
    style: {
      ring: 'band',
      colors: ['#fbf8f1', '#c9bfa8'],
      width: 7,
      ornaments: [
        { kind: 'clockTicks', colors: ['#3b3b3b'] },
        { kind: 'clockHand', colors: ['#3b3b3b', '#d0453a'], motion: { kind: 'rotate', periodSec: 60 } },
      ],
    },
  },
  { id: 'frame-graticule', name: '経緯線', rarity: 'SR', style: { ring: 'graticule', colors: ['#3f8fd8', '#cfe6ff'], width: 7 } },
  {
    id: 'frame-orbit-stars',
    name: 'めぐる星',
    rarity: 'SR',
    style: {
      ring: 'line',
      colors: ['#ffe27a'],
      width: 2,
      ornaments: [{ kind: 'stars', count: 3, colors: ['#fff3a0', '#ffd43b'], motion: { kind: 'rotate', periodSec: 14 } }],
    },
  },

  // ---------- SSR（3種） ----------
  {
    id: 'frame-golden-wings',
    name: '黄金の翼',
    rarity: 'SSR',
    style: { ring: 'line', colors: ['#e3b341'], width: 3.5, ornaments: [{ kind: 'wings', colors: ['#f5c84b', '#d99a1e', '#fff1b8'] }] },
  },
  { id: 'frame-rainbow-halo', name: '虹の光輪', rarity: 'SSR', style: { ring: 'rainbow', colors: RAINBOW, width: 6, ringMotion: { kind: 'rotate', periodSec: 16 } } },
  {
    id: 'frame-corona',
    name: '太陽のコロナ',
    rarity: 'SSR',
    style: {
      ring: 'line',
      colors: ['#ffb92e'],
      width: 3.5,
      ornaments: [{ kind: 'rays', count: 16, colors: ['#ffd24a', '#ff9e2c'], motion: { kind: 'pulse', periodSec: 10 } }],
    },
  },

  // ---------- シークレット「幻想郷シリーズ」（4種） ----------
  {
    id: 'frame-shimenawa',
    name: '注連縄',
    rarity: 'SECRET',
    style: { ring: 'twist', colors: ['#d8c38e', '#b39a5e'], width: 6.5, ornaments: [{ kind: 'shide', count: 4, colors: ['#ffffff', '#d8d8d8'] }] },
  },
  {
    id: 'frame-yin-yang',
    name: '陰陽玉の輪',
    rarity: 'SECRET',
    style: {
      ring: 'line',
      colors: ['#e23a3a'],
      width: 2.5,
      ornaments: [{ kind: 'yinYang', count: 2, colors: ['#e23a3a', '#ffffff'], motion: { kind: 'rotate', periodSec: 12 } }],
    },
  },
  {
    id: 'frame-barrier-ofuda',
    name: '結界の札',
    rarity: 'SECRET',
    style: { ring: 'double', colors: ['#c9a0ff'], width: 4, ornaments: [{ kind: 'ofuda', count: 4, colors: ['#ffffff', '#d0453a'] }] },
  },
  {
    id: 'frame-danmaku',
    name: '弾幕の輪',
    rarity: 'SECRET',
    style: {
      ring: 'line',
      colors: ['#ff9ad5'],
      width: 2.5,
      ornaments: [{ kind: 'bullets', count: 12, colors: RAINBOW, motion: { kind: 'rotate', periodSec: 10 } }],
    },
  },
];

/** ID から枠を探す */
export function frameById(id: string): Frame | undefined {
  return FRAMES.find((frame) => frame.id === id);
}
