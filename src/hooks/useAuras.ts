import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo } from 'react';
import { auraById, type Aura } from '../data/auras';
import { frameById, type Frame } from '../data/frames';
import type { ItemSet } from '../data/sets';
import { getEquippedAuraId, getEquippedFrameId, loadOwnedAuras, loadOwnedFrames } from '../db/auraRepo';
import type { OwnedAuraRow, OwnedFrameRow } from '../db/db';
import { activeSet } from '../lib/sets';
import { useCharacters } from './useCharacters';

/** 持っているオーラ（手に入れた順）。読み込み中は undefined */
export function useOwnedAuras(): OwnedAuraRow[] | undefined {
  return useLiveQuery(() => loadOwnedAuras(), []);
}

/** 装備中のオーラ。何も装備していなければ null、読み込み中は undefined */
export function useEquippedAura(): Aura | null | undefined {
  const id = useLiveQuery(() => getEquippedAuraId(), []);
  if (id === undefined) return undefined;
  return id === null ? null : (auraById(id) ?? null);
}

/** 持っているアイコン枠（手に入れた順）。読み込み中は undefined */
export function useOwnedFrames(): OwnedFrameRow[] | undefined {
  return useLiveQuery(() => loadOwnedFrames(), []);
}

/** 装備中のアイコン枠。何も装備していなければ null、読み込み中は undefined（DESIGN-UPDATE-2 §4.1） */
export function useEquippedFrame(): Frame | null | undefined {
  const id = useLiveQuery(() => getEquippedFrameId(), []);
  if (id === undefined) return undefined;
  return id === null ? null : (frameById(id) ?? null);
}

/** 持っているもの（オーラと枠）の ID。読み込み中は undefined */
export function useOwnedItemIds(): ReadonlySet<string> | undefined {
  const auras = useOwnedAuras();
  const frames = useOwnedFrames();
  return useMemo(() => (auras && frames ? new Set([...auras, ...frames].map((row) => row.id)) : undefined), [auras, frames]);
}

/**
 * いま「おそろい中」の組（DESIGN-UPDATE-3 §2.2）。おそろいでなければ null、装備・キャラの読み込み中は undefined。
 * 装備・キャラを変えるたびに計算し直す（保存はしない）
 */
export function useActiveSet(): ItemSet | null | undefined {
  const aura = useEquippedAura();
  const frame = useEquippedFrame();
  const { current, loaded } = useCharacters();
  if (aura === undefined || frame === undefined || !loaded) return undefined;
  return activeSet(aura?.id, frame?.id, current.id);
}
