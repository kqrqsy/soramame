/**
 * ガチャから出るもの（オーラとアイコン枠）を合わせた一覧（DESIGN-UPDATE-2 §1・§7）。
 * オーラとアイコン枠は同じガチャから出る。ID は全体で重ならない（枠は frame- で始まる）。
 */
import { AURAS, type Aura, type Rarity } from './auras';
import { FRAMES, type Frame } from './frames';

/** 種類：オーラかアイコン枠か */
export type ItemKind = 'aura' | 'frame';

/** 種類の表示名（ガチャの結果の札などに使う） */
export const ITEM_KIND_LABELS: Record<ItemKind, string> = {
  aura: 'オーラ',
  frame: 'アイコン枠',
};

interface ItemBase {
  id: string;
  name: string;
  rarity: Rarity;
}

export type AuraItem = ItemBase & { kind: 'aura'; aura: Aura };
export type FrameItem = ItemBase & { kind: 'frame'; frame: Frame };
export type GachaItem = AuraItem | FrameItem;

export function auraItem(aura: Aura): AuraItem {
  return { kind: 'aura', id: aura.id, name: aura.name, rarity: aura.rarity, aura };
}

export function frameItem(frame: Frame): FrameItem {
  return { kind: 'frame', id: frame.id, name: frame.name, rarity: frame.rarity, frame };
}

/** ガチャから出るもの全部（オーラ → 枠の順） */
export const GACHA_ITEMS: ReadonlyArray<GachaItem> = [...AURAS.map(auraItem), ...FRAMES.map(frameItem)];

const BY_ID = new Map(GACHA_ITEMS.map((item) => [item.id, item]));

/** ID から探す（オーラも枠も） */
export function gachaItemById(id: string): GachaItem | undefined {
  return BY_ID.get(id);
}

/** 種類（とレア度）でしぼった一覧。並びはデータの順 */
export function itemsOf(kind: ItemKind, rarity?: Rarity): GachaItem[] {
  return GACHA_ITEMS.filter((item) => item.kind === kind && (rarity === undefined || item.rarity === rarity));
}
