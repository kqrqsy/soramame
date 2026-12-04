/**
 * 登録したキャラの読み書き（フェーズ8。SPEC §9・§19 characters）
 * - 登録（最初の1人は、登録した時点で無料で解放する）
 * - 豆で解放（費用は「これまでに解放した人数」で決める。キャラを削除しても減らない）
 * - 使うキャラの切り替え（settings の currentCharacterId。null は仮キャラ）
 * - 名前・画像の変更、削除（解放に使った豆は戻らない）
 */
import {
  characterNameError,
  normalizeCharacterName,
  unlockCost,
  type CharacterImages,
  type CharacterNameError,
} from '../lib/character';
import { db, WALLET_KEY, type CharacterRow } from './db';

/** 使っているキャラのIDを保存する、settings のキー（null は仮キャラ） */
export const CURRENT_CHARACTER_KEY = 'currentCharacterId';
/** これまでに解放した人数を保存する、settings のキー（キャラを削除しても減らない） */
export const UNLOCK_COUNT_KEY = 'characterUnlockCount';

/** 登録・変更の画面から渡す内容。飛行中の画像がまだ選ばれていなければ null */
export interface CharacterInput {
  name: string;
  images: CharacterImages<Blob | null>;
}

export type CharacterSaveError = CharacterNameError | 'noFlyingImage';

export const CHARACTER_SAVE_ERROR_MESSAGES: Record<'noFlyingImage', string> = {
  noFlyingImage: '飛行中の画像を選んでください',
};

export type RegisterResult = { ok: true; id: number; unlocked: boolean } | { ok: false; reason: CharacterSaveError };
export type UpdateResult = { ok: true } | { ok: false; reason: CharacterSaveError | 'notFound' };
export type UnlockResult = { ok: true; cost: number } | { ok: false; reason: 'notFound' | 'alreadyUnlocked' | 'notEnoughBeans' };

/** 入力を確かめ、保存する形にする。決まりに合わなければ、その理由 */
function checkInput(input: CharacterInput): { name: string; images: CharacterImages<Blob> } | CharacterSaveError {
  const nameError = characterNameError(input.name);
  if (nameError) return nameError;
  const { flying } = input.images;
  if (!flying) return 'noFlyingImage';
  return { name: normalizeCharacterName(input.name), images: { ...input.images, flying } };
}

/** これまでに解放した人数 */
export async function loadUnlockCount(): Promise<number> {
  const row = await db.settings.get(UNLOCK_COUNT_KEY);
  return typeof row?.value === 'number' ? row.value : 0;
}

/** 使っているキャラのID。仮キャラなら null（保存してあるキャラが見つからない・まだ解放していないときも null） */
export async function getCurrentCharacterId(): Promise<number | null> {
  return db.transaction('r', db.settings, db.characters, async () => {
    const row = await db.settings.get(CURRENT_CHARACTER_KEY);
    if (typeof row?.value !== 'number') return null;
    const character = await db.characters.get(row.value);
    return character && character.unlockedAt !== null ? row.value : null;
  });
}

/** キャラを登録する。これまでに1人も解放していなければ（最初の1人は無料なので）解放して、そのキャラを使う */
export async function registerCharacter(input: CharacterInput, now = Date.now()): Promise<RegisterResult> {
  const checked = checkInput(input);
  if (typeof checked === 'string') return { ok: false, reason: checked };

  return db.transaction('rw', db.characters, db.settings, async () => {
    const count = await loadUnlockCount();
    const free = unlockCost(count) === 0;
    const row: CharacterRow = {
      ...checked,
      registeredAt: now,
      unlockedAt: free ? now : null,
      unlockCost: free ? 0 : null,
    };
    // 自動で番号を付ける表なので、追加すると必ず番号が返ってくる
    const id = (await db.characters.add(row)) as number;
    if (free) {
      await db.settings.put({ key: UNLOCK_COUNT_KEY, value: count + 1 });
      await db.settings.put({ key: CURRENT_CHARACTER_KEY, value: id });
    }
    return { ok: true as const, id, unlocked: free };
  });
}

/** 豆を払ってキャラを解放し、そのキャラを使う */
export async function unlockCharacter(id: number, now = Date.now()): Promise<UnlockResult> {
  return db.transaction('rw', db.characters, db.settings, db.wallet, async () => {
    const character = await db.characters.get(id);
    if (!character) return { ok: false as const, reason: 'notFound' as const };
    if (character.unlockedAt !== null) return { ok: false as const, reason: 'alreadyUnlocked' as const };

    const count = await loadUnlockCount();
    const cost = unlockCost(count);
    const wallet = await db.wallet.get(WALLET_KEY);
    const beans = wallet?.beans ?? 0;
    if (beans < cost) return { ok: false as const, reason: 'notEnoughBeans' as const };

    await db.wallet.put({ key: WALLET_KEY, beans: beans - cost, fragments: wallet?.fragments ?? 0 });
    await db.characters.update(id, { unlockedAt: now, unlockCost: cost });
    await db.settings.put({ key: UNLOCK_COUNT_KEY, value: count + 1 });
    await db.settings.put({ key: CURRENT_CHARACTER_KEY, value: id });
    return { ok: true as const, cost };
  });
}

/** 使うキャラを切り替える。null で仮キャラ。まだ解放していないキャラにはできない（false を返す） */
export async function setCurrentCharacterId(id: number | null): Promise<boolean> {
  return db.transaction('rw', db.characters, db.settings, async () => {
    if (id !== null) {
      const character = await db.characters.get(id);
      if (!character || character.unlockedAt === null) return false;
    }
    await db.settings.put({ key: CURRENT_CHARACTER_KEY, value: id });
    return true;
  });
}

/** 名前と画像を変える（解放の状態は変わらない） */
export async function updateCharacter(id: number, input: CharacterInput): Promise<UpdateResult> {
  const checked = checkInput(input);
  if (typeof checked === 'string') return { ok: false, reason: checked };
  const changed = await db.characters.update(id, { name: checked.name, images: checked.images });
  return changed > 0 ? { ok: true } : { ok: false, reason: 'notFound' };
}

/** キャラを削除する。使っていたら仮キャラに戻す（解放に使った豆は戻らない。ハガキの絵は仮キャラになる） */
export async function deleteCharacter(id: number): Promise<void> {
  await db.transaction('rw', db.characters, db.settings, async () => {
    await db.characters.delete(id);
    const current = await db.settings.get(CURRENT_CHARACTER_KEY);
    if (current?.value === id) await db.settings.put({ key: CURRENT_CHARACTER_KEY, value: null });
  });
}
