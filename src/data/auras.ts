/**
 * オーラの一覧（SPEC §8.2・§8.4）。名前は SPEC の初期案。
 * 見た目は「形・色・動き・出る量・寿命・大きさ」の設定で決める（SPEC §8.3）。
 * オーラを増やすときは、この一覧に足すだけでよい。ID は保存に使うので、一度決めたら変えない。
 *
 * シークレット「幻想郷シリーズ」は、東方Projectの共通のモチーフ（弾幕・お札など）を、
 * このアプリのコードで描く。特定のキャラクターは描かない（SPEC §8.4・§9.2）。
 */

/** レア度。SECRET はシークレット（幻想郷シリーズ） */
export type Rarity = 'N' | 'R' | 'SR' | 'SSR' | 'SECRET';

/** レア度の並び（低い順） */
export const RARITIES: ReadonlyArray<Rarity> = ['N', 'R', 'SR', 'SSR', 'SECRET'];

/** レア度の表示名 */
export const RARITY_LABELS: Record<Rarity, string> = {
  N: 'N',
  R: 'R',
  SR: 'SR',
  SSR: 'SSR',
  SECRET: 'シークレット',
};

/** 季節（季節ピックアップに使う。SPEC §7.4） */
export type Season = 'spring' | 'summer' | 'autumn' | 'winter';

/** 季節の表示名 */
export const SEASON_LABELS: Record<Season, string> = {
  spring: '春',
  summer: '夏',
  autumn: '秋',
  winter: '冬',
};

/** 粒の形 */
export type ShapeKind =
  | 'dot'
  | 'fluff'
  | 'bubble'
  | 'cloud'
  | 'steam'
  | 'confetti'
  | 'leaf'
  | 'drop'
  | 'feather'
  | 'star'
  | 'breeze'
  | 'ring'
  | 'petal'
  | 'maple'
  | 'snowflake'
  | 'bean'
  | 'flower'
  | 'note'
  | 'ginkgo'
  | 'butterfly'
  | 'clover'
  | 'goldfish'
  | 'shootingStar'
  | 'rainbow'
  | 'aurora'
  | 'sparkle'
  | 'bolt'
  | 'lantern'
  | 'magicCircle'
  | 'rice'
  | 'ofuda'
  | 'yinYang'
  | 'wisp'
  | 'starBullet'
  | 'mist'
  | 'barrier'
  // ---- DESIGN-UPDATE-2 で足した形 ----
  | 'paperPlane'
  | 'cube'
  | 'swirl'
  | 'acorn'
  | 'stamp'
  | 'ticket'
  | 'arrow'
  | 'leafBoat'
  | 'ladybug'
  | 'morningGlory'
  | 'wisteria'
  | 'hydrangea'
  | 'camellia'
  | 'dandelion'
  | 'windChime'
  | 'pinwheel'
  | 'heart'
  | 'hotAirBalloon'
  | 'balloon'
  | 'bird'
  | 'globe'
  | 'comet'
  | 'constellation'
  | 'kaleidoscope'
  | 'glassShard'
  | 'lightBird'
  | 'plume'
  | 'ribbon'
  | 'eclipse'
  | 'wings'
  | 'flame'
  | 'moonRabbit'
  | 'flowerBullet';

/**
 * 粒の動き
 * - trail：進む向きの反対へ流れる（通った跡に残る）
 * - fall：ゆれながら落ちる
 * - rise：ゆれながら上る
 * - float：ふわふわ漂う
 * - burst：まとめて出て、外へ広がる
 * - radial：キャラから、まわりへ放射状に飛ぶ（弾幕）
 * - orbit：キャラのまわりを回る
 * - stay：出た場所にとどまって、大きくなりながら消える
 * - follow：キャラについていき、その場で回る
 */
export type MotionKind = 'trail' | 'fall' | 'rise' | 'float' | 'burst' | 'radial' | 'orbit' | 'stay' | 'follow';

/** オーラの見た目の設定 */
export interface AuraEffect {
  shape: ShapeKind;
  /** 色（粒ごとに、この中から選ぶ） */
  colors: ReadonlyArray<string>;
  motion: MotionKind;
  /** 1秒あたりに出る粒の数（burst・radial では1秒あたりの回数） */
  rate: number;
  /** 粒の寿命（秒） */
  life: number;
  /** 粒の大きさ（地図の座標で。最小と最大） */
  size: readonly [number, number];
  /** 粒の速さ（地図の座標/秒）。省略すると動きごとの決まった値 */
  speed?: number;
  /** burst・radial で一度に出す粒の数 */
  burst?: number;
  /** 光らせるか */
  glow?: boolean;
  /** いちばん濃いときの不透明度（0〜1）。省略すると1 */
  alpha?: number;
  /**
   * follow の粒を置く場所の、キャラからのずれ（地図の座標）。ahead＝進む向きへ、up＝上へ。
   * 省略するとキャラの真ん中（キャラの後ろに隠れないよう、小さな粒はずらす）
   */
  offset?: { ahead: number; up: number };
}

/** 季節ピックアップの対象は、オーラ・枠をまとめて gameConfig の seasonalPickup に id で持つ（DESIGN-UPDATE-2 §5） */
export interface Aura {
  id: string;
  name: string;
  rarity: Rarity;
  effect: AuraEffect;
}

/** 虹の色（外側から） */
const RAINBOW = ['#ff6b6b', '#ffa94d', '#ffd43b', '#69db7c', '#4dabf7', '#748ffc', '#da77f2'];

export const AURAS: ReadonlyArray<Aura> = [
  // ---------- N（30種。後半の15種は DESIGN-UPDATE-2 §2） ----------
  { id: 'light-grains', name: '光の粒', rarity: 'N', effect: { shape: 'dot', colors: ['#fff6c9', '#ffffff', '#ffe9a3'], motion: 'trail', rate: 10, life: 1.6, size: [2, 4.5], glow: true } },
  { id: 'fluff', name: '綿毛', rarity: 'N', effect: { shape: 'fluff', colors: ['#ffffff'], motion: 'float', rate: 4, life: 3, size: [5.5, 9] } },
  { id: 'soap-bubbles', name: 'シャボン玉', rarity: 'N', effect: { shape: 'bubble', colors: ['#bfe6ff', '#ffd1f0', '#d4ffd9'], motion: 'rise', rate: 3, life: 2.5, size: [6.5, 12.5] } },
  { id: 'little-clouds', name: '小さな雲', rarity: 'N', effect: { shape: 'cloud', colors: ['#ffffff'], motion: 'trail', rate: 2, life: 3, size: [7, 12.5], alpha: 0.9 } },
  { id: 'coffee-steam', name: 'コーヒーの湯気', rarity: 'N', effect: { shape: 'steam', colors: ['#f1e6d8', '#ffffff'], motion: 'rise', rate: 4, life: 2, size: [9, 14.5], alpha: 0.8 } },
  { id: 'confetti', name: '紙吹雪', rarity: 'N', effect: { shape: 'confetti', colors: ['#f0a83c', '#e8735a', '#4a9fd8', '#7cb85c', '#b57edc'], motion: 'fall', rate: 8, life: 2, size: [3.5, 6.5] } },
  { id: 'young-leaves', name: '若葉', rarity: 'N', effect: { shape: 'leaf', colors: ['#9ccc65', '#7cb342'], motion: 'fall', rate: 4, life: 2.5, size: [5.5, 9] } },
  { id: 'raindrops', name: '雨粒', rarity: 'N', effect: { shape: 'drop', colors: ['#7fb8e6', '#a9d4f5'], motion: 'fall', rate: 10, life: 1, size: [3.5, 5.5], speed: 40 } },
  { id: 'feathers', name: '羽根', rarity: 'N', effect: { shape: 'feather', colors: ['#ffffff', '#f3f3f3'], motion: 'fall', rate: 3, life: 3, size: [9, 14.5] } },
  { id: 'splashes', name: '水しぶき', rarity: 'N', effect: { shape: 'drop', colors: ['#8fd0ff', '#ffffff'], motion: 'burst', rate: 2.5, life: 0.9, size: [2.5, 4.5], burst: 6 } },
  { id: 'stardust', name: '星くず', rarity: 'N', effect: { shape: 'star', colors: ['#fff3a0', '#ffffff'], motion: 'trail', rate: 6, life: 1.8, size: [3.5, 6.5], glow: true } },
  { id: 'powder-snow', name: '粉雪', rarity: 'N', effect: { shape: 'dot', colors: ['#ffffff'], motion: 'fall', rate: 10, life: 2.5, size: [1.5, 3], speed: 8 } },
  { id: 'foam', name: '泡', rarity: 'N', effect: { shape: 'bubble', colors: ['#d7f0ff'], motion: 'rise', rate: 6, life: 1.6, size: [2.5, 5.5] } },
  { id: 'breeze', name: 'そよ風', rarity: 'N', effect: { shape: 'breeze', colors: ['#d9f2e6', '#ffffff'], motion: 'trail', rate: 3, life: 1.5, size: [11, 18], alpha: 0.9 } },
  { id: 'ripples', name: '波紋', rarity: 'N', effect: { shape: 'ring', colors: ['#7fc4ea'], motion: 'stay', rate: 1.5, life: 1.8, size: [5.5, 21.5], alpha: 0.8 } },
  { id: 'paper-planes', name: '紙ひこうき', rarity: 'N', effect: { shape: 'paperPlane', colors: ['#ffffff', '#f1f5fa'], motion: 'trail', rate: 2, life: 2.2, size: [7, 10], speed: 20 } },
  { id: 'fallen-leaves', name: '落ち葉', rarity: 'N', effect: { shape: 'leaf', colors: ['#a0612d', '#c9973f', '#8a5a2b'], motion: 'fall', rate: 4, life: 3, size: [6, 9.5] } },
  { id: 'droplets', name: 'しずく', rarity: 'N', effect: { shape: 'drop', colors: ['#8fd3f4', '#bfe9ff'], motion: 'fall', rate: 4, life: 2, size: [4.5, 7], speed: 14 } },
  { id: 'sand-grains', name: '砂つぶ', rarity: 'N', effect: { shape: 'dot', colors: ['#e6cf9c', '#d9b97a', '#f2e2bd'], motion: 'trail', rate: 14, life: 1.4, size: [1, 2.2] } },
  { id: 'pollen', name: '花粉', rarity: 'N', effect: { shape: 'dot', colors: ['#ffe066', '#ffd43b'], motion: 'float', rate: 6, life: 2.5, size: [1.5, 3] } },
  { id: 'sugar-cubes', name: '角砂糖', rarity: 'N', effect: { shape: 'cube', colors: ['#ffffff', '#f6f2ea'], motion: 'fall', rate: 3, life: 2.5, size: [4.5, 6.5] } },
  { id: 'milk-swirls', name: 'ミルクのうず', rarity: 'N', effect: { shape: 'swirl', colors: ['#ffffff', '#f1e3cc'], motion: 'stay', rate: 1.2, life: 2, size: [6, 16], alpha: 0.85 } },
  { id: 'mist-grains', name: '霧のつぶ', rarity: 'N', effect: { shape: 'mist', colors: ['#ffffff'], motion: 'float', rate: 3, life: 3, size: [8, 14], alpha: 0.45 } },
  { id: 'acorns', name: 'どんぐり', rarity: 'N', effect: { shape: 'acorn', colors: ['#9a6233', '#7d4e29'], motion: 'fall', rate: 2.5, life: 2.8, size: [5.5, 8] } },
  { id: 'stamps', name: '切手', rarity: 'N', effect: { shape: 'stamp', colors: ['#d64545', '#2b4c8c'], motion: 'trail', rate: 2, life: 2.2, size: [6.5, 9] } },
  { id: 'ticket-stubs', name: '半券', rarity: 'N', effect: { shape: 'ticket', colors: ['#f3ead2', '#efe2c2'], motion: 'trail', rate: 2, life: 2.2, size: [8, 11] } },
  { id: 'arrows', name: '矢印', rarity: 'N', effect: { shape: 'arrow', colors: ['#e8b931'], motion: 'follow', rate: 0.5, life: 2, size: [9, 9], offset: { ahead: 30, up: 0 } } },
  { id: 'bamboo-boats', name: '笹舟', rarity: 'N', effect: { shape: 'leafBoat', colors: ['#5fa85a', '#7cc36e'], motion: 'float', rate: 1.5, life: 3, size: [8, 11] } },
  { id: 'ladybugs', name: 'てんとう虫', rarity: 'N', effect: { shape: 'ladybug', colors: ['#e23c33', '#f0544a'], motion: 'float', rate: 1.5, life: 3, size: [5, 7] } },
  { id: 'light-rings', name: '光の輪', rarity: 'N', effect: { shape: 'ring', colors: ['#ffffff'], motion: 'stay', rate: 1.2, life: 1.6, size: [6, 20], glow: true, alpha: 0.9 } },

  // ---------- R（24種。後半の12種は DESIGN-UPDATE-2 §2） ----------
  { id: 'cherry-blossoms', name: '桜', rarity: 'R', effect: { shape: 'petal', colors: ['#ffc0d3', '#ffd6e2', '#ffb3c9'], motion: 'fall', rate: 6, life: 2.8, size: [5.5, 9] } },
  { id: 'autumn-leaves', name: '紅葉', rarity: 'R', effect: { shape: 'maple', colors: ['#e8572e', '#f08a24', '#d9381e'], motion: 'fall', rate: 5, life: 3, size: [7, 11] } },
  { id: 'snowflakes', name: '雪の結晶', rarity: 'R', effect: { shape: 'snowflake', colors: ['#ffffff', '#e1f3ff'], motion: 'fall', rate: 5, life: 3, size: [7, 11], speed: 10 } },
  { id: 'fireflies', name: '蛍', rarity: 'R', effect: { shape: 'dot', colors: ['#d8ff7a', '#f4ff9a'], motion: 'float', rate: 4, life: 3, size: [2.5, 4.5], glow: true } },
  { id: 'coffee-beans', name: 'コーヒー豆', rarity: 'R', effect: { shape: 'bean', colors: ['#8b5a3c', '#6f4630'], motion: 'fall', rate: 4, life: 2.5, size: [5.5, 8] } },
  { id: 'sunflowers', name: 'ひまわり', rarity: 'R', effect: { shape: 'flower', colors: ['#ffd23f'], motion: 'fall', rate: 3, life: 3, size: [7, 11] } },
  { id: 'music-notes', name: '音符', rarity: 'R', effect: { shape: 'note', colors: ['#5f6fd6', '#e8735a', '#2f7fb3'], motion: 'rise', rate: 3, life: 2.2, size: [9, 12.5] } },
  { id: 'ginkgo', name: '銀杏', rarity: 'R', effect: { shape: 'ginkgo', colors: ['#f5c518', '#e8b80c'], motion: 'fall', rate: 4, life: 3, size: [7, 11] } },
  { id: 'butterflies', name: '蝶', rarity: 'R', effect: { shape: 'butterfly', colors: ['#ffb3d9', '#a8d8ff', '#fff09a'], motion: 'float', rate: 2, life: 3.5, size: [7, 11] } },
  { id: 'plum-blossoms', name: '梅', rarity: 'R', effect: { shape: 'petal', colors: ['#e75480', '#f48fb1', '#ffffff'], motion: 'fall', rate: 5, life: 2.8, size: [5.5, 8] } },
  { id: 'four-leaf-clovers', name: '四つ葉', rarity: 'R', effect: { shape: 'clover', colors: ['#5cb85c', '#7ccf6a'], motion: 'fall', rate: 3, life: 3, size: [7, 9] } },
  { id: 'goldfish', name: '金魚', rarity: 'R', effect: { shape: 'goldfish', colors: ['#f26b3a', '#ff8a5c'], motion: 'float', rate: 2, life: 3, size: [7, 11] } },
  { id: 'morning-glories', name: '朝顔', rarity: 'R', effect: { shape: 'morningGlory', colors: ['#5b6ee1', '#7d5fd6', '#4f8fe8'], motion: 'fall', rate: 3, life: 3, size: [7, 10] } },
  { id: 'wisteria', name: '藤', rarity: 'R', effect: { shape: 'wisteria', colors: ['#b49be8', '#c9b3f0', '#a184dc'], motion: 'fall', rate: 2.5, life: 3, size: [8, 12] } },
  { id: 'hydrangeas', name: '紫陽花', rarity: 'R', effect: { shape: 'hydrangea', colors: ['#7fa8f0', '#a98be6', '#8fc4f2'], motion: 'float', rate: 2, life: 3, size: [8, 11] } },
  { id: 'camellias', name: '椿', rarity: 'R', effect: { shape: 'camellia', colors: ['#d7263d', '#e63950'], motion: 'fall', rate: 2.5, life: 3, size: [7, 10] } },
  { id: 'dandelions', name: 'たんぽぽ', rarity: 'R', effect: { shape: 'dandelion', colors: ['#ffd43b', '#ffe066'], motion: 'float', rate: 2, life: 3, size: [6.5, 9] } },
  { id: 'wind-chimes', name: '風鈴', rarity: 'R', effect: { shape: 'windChime', colors: ['#8fd3f4', '#b8e6fa'], motion: 'orbit', rate: 0.8, life: 3, size: [7, 9] } },
  { id: 'pinwheels', name: '風車', rarity: 'R', effect: { shape: 'pinwheel', colors: ['#e8483c', '#f5c518'], motion: 'trail', rate: 1.5, life: 2.2, size: [8, 11] } },
  { id: 'latte-art', name: 'ラテアート', rarity: 'R', effect: { shape: 'heart', colors: ['#d9b38c', '#e8cba8'], motion: 'stay', rate: 1, life: 2, size: [6, 14], alpha: 0.9 } },
  { id: 'hot-air-balloons', name: '気球', rarity: 'R', effect: { shape: 'hotAirBalloon', colors: ['#e8483c', '#f5c518'], motion: 'rise', rate: 1, life: 3.5, size: [9, 12], speed: 10 } },
  { id: 'balloons', name: '風船', rarity: 'R', effect: { shape: 'balloon', colors: ['#ff6b6b', '#4dabf7', '#ffd43b', '#69db7c', '#da77f2'], motion: 'rise', rate: 1.5, life: 3, size: [7, 10] } },
  { id: 'migrating-birds', name: '渡り鳥', rarity: 'R', effect: { shape: 'bird', colors: ['#2b3f6b', '#3c5488'], motion: 'trail', rate: 1.5, life: 2.5, size: [7, 10], speed: 18 } },
  { id: 'globes', name: '地球儀', rarity: 'R', effect: { shape: 'globe', colors: ['#3f8fd8', '#4f9ee0'], motion: 'orbit', rate: 0.7, life: 3, size: [8, 10] } },

  // ---------- SR（16種。後半の8種は DESIGN-UPDATE-2 §2） ----------
  { id: 'shooting-stars', name: '流れ星', rarity: 'SR', effect: { shape: 'shootingStar', colors: ['#fff6b0', '#ffffff'], motion: 'trail', rate: 2, life: 1.2, size: [7, 11], speed: 30, glow: true } },
  { id: 'rainbow', name: '虹', rarity: 'SR', effect: { shape: 'rainbow', colors: RAINBOW, motion: 'trail', rate: 1.5, life: 2.5, size: [14.5, 21.5], alpha: 0.85 } },
  { id: 'fireworks', name: '花火', rarity: 'SR', effect: { shape: 'dot', colors: ['#ff6b6b', '#ffd43b', '#69db7c', '#4dabf7', '#da77f2'], motion: 'burst', rate: 1.2, life: 1.4, size: [2, 4], burst: 14, speed: 26, glow: true } },
  { id: 'aurora', name: 'オーロラ', rarity: 'SR', effect: { shape: 'aurora', colors: ['#7cffc4', '#7ab8ff', '#c48bff'], motion: 'trail', rate: 2, life: 3, size: [18, 29], alpha: 0.55 } },
  { id: 'gold-dust', name: '金粉', rarity: 'SR', effect: { shape: 'sparkle', colors: ['#ffd54f', '#ffe082'], motion: 'fall', rate: 10, life: 2, size: [2.5, 5.5], speed: 6, glow: true } },
  { id: 'lightning', name: '稲妻', rarity: 'SR', effect: { shape: 'bolt', colors: ['#fff27a', '#ffffff'], motion: 'stay', rate: 1.2, life: 0.5, size: [14.5, 21.5], glow: true } },
  { id: 'diamond-dust', name: 'ダイヤモンドダスト', rarity: 'SR', effect: { shape: 'sparkle', colors: ['#e6f7ff', '#ffffff', '#bde8ff'], motion: 'float', rate: 8, life: 2, size: [3.5, 6.5], glow: true } },
  { id: 'lanterns', name: '灯籠', rarity: 'SR', effect: { shape: 'lantern', colors: ['#ffb347', '#ffcc80'], motion: 'rise', rate: 1.5, life: 4, size: [7, 11], speed: 6, glow: true } },
  { id: 'comets', name: '彗星', rarity: 'SR', effect: { shape: 'comet', colors: ['#ffffff', '#bfe0ff'], motion: 'trail', rate: 1.2, life: 1.6, size: [7, 10], speed: 26, glow: true } },
  { id: 'constellations', name: '星座', rarity: 'SR', effect: { shape: 'constellation', colors: ['#ffd76a', '#ffe9a8'], motion: 'stay', rate: 0.6, life: 3, size: [18, 26], glow: true, alpha: 0.95 } },
  { id: 'kaleidoscope', name: '万華鏡', rarity: 'SR', effect: { shape: 'kaleidoscope', colors: ['#ff6b9a', '#ffd43b', '#4dabf7', '#69db7c', '#b57edc'], motion: 'stay', rate: 0.8, life: 2.5, size: [8, 20], alpha: 0.9 } },
  { id: 'stained-glass', name: 'ステンドグラス', rarity: 'SR', effect: { shape: 'glassShard', colors: ['#e03e52', '#3c6fd8', '#3fae5c', '#f2b632'], motion: 'burst', rate: 1.5, life: 1.2, size: [4, 7], burst: 8, alpha: 0.9 } },
  { id: 'light-birds', name: '光の鳥', rarity: 'SR', effect: { shape: 'lightBird', colors: ['#ffd76a', '#fff1b8'], motion: 'follow', rate: 0.5, life: 3, size: [14, 16], glow: true, offset: { ahead: 0, up: 30 } } },
  { id: 'noctiluca', name: '夜光虫', rarity: 'SR', effect: { shape: 'dot', colors: ['#5ff2e0', '#3fd4c8', '#9ffff2'], motion: 'float', rate: 7, life: 2.5, size: [1.5, 3], glow: true } },
  { id: 'petal-whirl', name: '花吹雪のうず', rarity: 'SR', effect: { shape: 'petal', colors: ['#ffb3c9', '#ffc8d8', '#ffe0e9'], motion: 'orbit', rate: 5, life: 2.5, size: [4.5, 7] } },
  { id: 'rainbow-drops', name: '虹のしずく', rarity: 'SR', effect: { shape: 'drop', colors: RAINBOW, motion: 'burst', rate: 1.5, life: 1.2, size: [3, 5], burst: 7, glow: true } },

  // ---------- SSR（10種。後半の5種は DESIGN-UPDATE-2 §2） ----------
  { id: 'milky-way', name: '天の川', rarity: 'SSR', effect: { shape: 'sparkle', colors: ['#ffffff', '#c9d8ff', '#ffe9f5'], motion: 'trail', rate: 18, life: 3, size: [2, 4], glow: true } },
  { id: 'rainbow-petals', name: '七色の花びら', rarity: 'SSR', effect: { shape: 'petal', colors: RAINBOW, motion: 'fall', rate: 8, life: 3, size: [5.5, 9], glow: true } },
  { id: 'night-sakura-storm', name: '夜桜吹雪', rarity: 'SSR', effect: { shape: 'petal', colors: ['#ffb7d0', '#ffd9e6', '#ffffff'], motion: 'trail', rate: 12, life: 2.5, size: [5.5, 9], speed: 24, glow: true } },
  { id: 'magic-circle', name: '光の魔法陣', rarity: 'SSR', effect: { shape: 'magicCircle', colors: ['#ffe27a', '#ffffff'], motion: 'follow', rate: 0.6, life: 3.5, size: [32.5, 43], glow: true, alpha: 0.9 } },
  { id: 'meteor-shower', name: '流星群', rarity: 'SSR', effect: { shape: 'shootingStar', colors: ['#fff6b0', '#ffffff', '#cfe3ff'], motion: 'trail', rate: 6, life: 1, size: [5.5, 11], speed: 45, glow: true } },
  { id: 'galaxy-swirl', name: '銀河のうず', rarity: 'SSR', effect: { shape: 'sparkle', colors: ['#c8a2ff', '#ffffff', '#a98bff'], motion: 'orbit', rate: 8, life: 2.5, size: [2, 4.5], glow: true } },
  { id: 'phoenix-plumes', name: '鳳凰の羽', rarity: 'SSR', effect: { shape: 'plume', colors: ['#e8483c', '#f5b731', '#ff7a3c'], motion: 'trail', rate: 2, life: 2.5, size: [12, 17], glow: true } },
  { id: 'rising-dragon', name: '昇り龍', rarity: 'SSR', effect: { shape: 'ribbon', colors: ['#f5c84b', '#5fcf8a'], motion: 'rise', rate: 1.2, life: 3, size: [16, 24], speed: 14, glow: true, alpha: 0.85 } },
  { id: 'annular-eclipse', name: '金環日食', rarity: 'SSR', effect: { shape: 'eclipse', colors: ['#ffd24a', '#ffe58a'], motion: 'stay', rate: 0.5, life: 3, size: [16, 26], glow: true } },
  { id: 'light-wings', name: '光の翼', rarity: 'SSR', effect: { shape: 'wings', colors: ['#ffffff', '#ffe9a8'], motion: 'follow', rate: 0.5, life: 3, size: [62, 66], glow: true, alpha: 0.9 } },

  // ---------- シークレット「幻想郷シリーズ」（12種。後半の4種は DESIGN-UPDATE-2 §3） ----------
  { id: 'rice-bullets', name: '米粒弾', rarity: 'SECRET', effect: { shape: 'rice', colors: ['#ff5a5a', '#5a8bff', '#ffd84a', '#6ee07a'], motion: 'radial', rate: 2, life: 1.6, size: [5.5, 7], burst: 8, speed: 28 } },
  { id: 'ofuda', name: 'お札', rarity: 'SECRET', effect: { shape: 'ofuda', colors: ['#ffffff'], motion: 'trail', rate: 3, life: 2.5, size: [9, 12.5], speed: 18 } },
  { id: 'yin-yang-orbs', name: '陰陽玉', rarity: 'SECRET', effect: { shape: 'yinYang', colors: ['#e23a3a'], motion: 'orbit', rate: 0.8, life: 3, size: [7, 9] } },
  { id: 'hitodama', name: '人魂', rarity: 'SECRET', effect: { shape: 'wisp', colors: ['#bfe9ff', '#e0f7ff'], motion: 'rise', rate: 2.5, life: 2.5, size: [7, 11], glow: true } },
  { id: 'star-danmaku', name: '星弾の弾幕', rarity: 'SECRET', effect: { shape: 'starBullet', colors: ['#ffd84a', '#7ad7ff', '#ff8ad8', '#8aff9c'], motion: 'radial', rate: 1.5, life: 1.6, size: [6.5, 9], burst: 10, speed: 30 } },
  { id: 'scarlet-mist', name: '紅い霧', rarity: 'SECRET', effect: { shape: 'mist', colors: ['#d81b3c', '#ff4d6d'], motion: 'stay', rate: 2, life: 3, size: [18, 39.5], alpha: 0.35 } },
  { id: 'barrier-light', name: '結界の光', rarity: 'SECRET', effect: { shape: 'barrier', colors: ['#c9a0ff', '#ff9ad5', '#ffffff'], motion: 'follow', rate: 1, life: 2.5, size: [25, 36], glow: true, alpha: 0.85 } },
  { id: 'danmaku-storm', name: '弾幕の嵐', rarity: 'SECRET', effect: { shape: 'rice', colors: RAINBOW, motion: 'radial', rate: 2.5, life: 1.8, size: [4.5, 6.5], burst: 16, speed: 34, glow: true } },
  { id: 'kitsunebi', name: '狐火', rarity: 'SECRET', effect: { shape: 'flame', colors: ['#bfe6ff', '#e6f6ff', '#9fd4ff'], motion: 'float', rate: 2.5, life: 2.5, size: [6, 9], glow: true } },
  { id: 'tengu-feathers', name: '天狗の羽根', rarity: 'SECRET', effect: { shape: 'feather', colors: ['#2a2a2e', '#55555c', '#3d3d44'], motion: 'trail', rate: 2, life: 2.5, size: [9, 13] } },
  { id: 'moon-rabbit', name: '月うさぎ', rarity: 'SECRET', effect: { shape: 'moonRabbit', colors: ['#fff6c9', '#ffffff'], motion: 'stay', rate: 0.4, life: 3.5, size: [14, 20], glow: true } },
  { id: 'flower-danmaku', name: '花の弾幕', rarity: 'SECRET', effect: { shape: 'flowerBullet', colors: ['#ff9ac1', '#ffffff', '#ffc2da'], motion: 'radial', rate: 1.8, life: 1.6, size: [6, 8], burst: 10, speed: 30 } },
];

/** ID からオーラを探す */
export function auraById(id: string): Aura | undefined {
  return AURAS.find((aura) => aura.id === id);
}
