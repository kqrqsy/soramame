/**
 * キャラクター（SPEC §9）の計算
 * - 解放に必要な豆（§9.4）
 * - 1キャラに登録する画像と、足りない画像の代わり（§9.3）
 * - キャラ名の決まり、読み込んだ画像を縮める大きさ
 * キャラの画像は本人が端末から読み込むもので、アプリには入れない（コードでキャラの絵を描かない）。
 */
import { GAME_CONFIG } from '../config/gameConfig';

/** 1キャラに登録する画像の種類 */
export type CharacterImageKind = 'flying' | 'resting' | 'arrival' | 'icon';

/** 1キャラ分の画像。飛行中だけは必ずある */
export interface CharacterImages<T> {
  flying: T;
  resting: T | null;
  arrival: T | null;
  icon: T | null;
}

/** 登録する画像の一覧（登録の画面に、この順に出す） */
export const CHARACTER_IMAGE_SLOTS: ReadonlyArray<{ kind: CharacterImageKind; label: string; required: boolean; usage: string }> = [
  { kind: 'flying', label: '飛行中', required: true, usage: '作業中の地図に出ます。到着ポーズがないときは、到着のハガキにも小さく出ます' },
  {
    kind: 'resting',
    label: '休憩中',
    required: false,
    usage:
      '休憩中の画面に、ハガキの形で出ます（後ろにもぼかして広げます）。横長（3:2）の画像がおすすめです。正方形の画像は、上と下が切れます。ないときはカフェの絵です。',
  },
  {
    kind: 'arrival',
    label: '到着ポーズ',
    required: false,
    usage: '到着のハガキいっぱいに出ます。横長（3:2）の画像がおすすめです。正方形の画像は、上と下が切れます。',
  },
  { kind: 'icon', label: 'アイコン', required: false, usage: 'ホームと、キャラの一覧に出ます' },
];

/** その場面で使う画像。登録していなければ、飛行中の画像を代わりに使う */
export function characterImage<T>(images: CharacterImages<T>, kind: CharacterImageKind): T {
  return images[kind] ?? images.flying;
}

/**
 * ハガキの絵にする到着ポーズ（SPEC §14.4）。登録したキャラ（id がある）で、到着ポーズを登録しているときだけ、その画像。
 * それ以外（仮キャラ・到着ポーズのないキャラ）は null で、いままでの風景のハガキにする（飛行中の画像では代えない）
 */
export function postcardPose<T>(id: number | null, images: CharacterImages<T>): T | null {
  if (id === null) return null;
  return images.arrival ?? null;
}

/**
 * 休憩のハガキに出す画像（DESIGN.md §11.4）。登録したキャラ（id がある）で、休憩中の画像を登録しているときだけ、その画像。
 * それ以外（仮キャラ・休憩中の画像のないキャラ）は null で、カフェの絵（cafe-resting.svg）にする（飛行中の画像では代えない）
 */
export function restPhoto<T>(id: number | null, images: CharacterImages<T>): T | null {
  if (id === null) return null;
  return images.resting ?? null;
}

/**
 * 次に解放するキャラの豆。unlocksSoFar は、これまでに解放した人数（削除しても減らない）。
 * 最初の1人は無料（登録した時点で解放する）。2人目は baseCost、そこから1人ごとに step ずつ上がる。
 */
export function unlockCost(unlocksSoFar: number): number {
  const { firstFree, baseCost, step } = GAME_CONFIG.characterUnlock;
  if (firstFree) return unlocksSoFar <= 0 ? 0 : baseCost + step * (unlocksSoFar - 1);
  return baseCost + step * Math.max(0, unlocksSoFar);
}

/** キャラ名の前後の空白を取る */
export function normalizeCharacterName(name: string): string {
  return name.trim();
}

export type CharacterNameError = 'empty' | 'tooLong';

export const CHARACTER_NAME_ERROR_MESSAGES: Record<CharacterNameError, string> = {
  empty: '名前を入れてください',
  tooLong: `名前は${GAME_CONFIG.character.nameMaxLength}文字までです`,
};

/** キャラ名の決まりに合わないとき、その理由。合っていれば null */
export function characterNameError(name: string): CharacterNameError | null {
  const normalized = normalizeCharacterName(name);
  if (normalized.length === 0) return 'empty';
  if ([...normalized].length > GAME_CONFIG.character.nameMaxLength) return 'tooLong';
  return null;
}

/** 画像を縮めるときの大きさ。長いほうの辺を maxPx 以下にし、縦横の比は変えない（大きくはしない） */
export function fitWithin(width: number, height: number, maxPx: number): { width: number; height: number } {
  const scale = Math.min(1, maxPx / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

/** 画像を保存するときの、長いほうの辺の上限（px）。「休憩中」と「到着ポーズ」は横長でいっぱいに出すので大きめ（SPEC §13.4・§14.4） */
export function imageMaxPxFor(kind: CharacterImageKind): number {
  const { imageMaxPx, restImageMaxPx, arrivalImageMaxPx } = GAME_CONFIG.character;
  if (kind === 'resting') return restImageMaxPx;
  if (kind === 'arrival') return arrivalImageMaxPx;
  return imageMaxPx;
}
