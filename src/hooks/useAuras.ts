import { useLiveQuery } from 'dexie-react-hooks';
import { auraById, type Aura } from '../data/auras';
import { getEquippedAuraId, loadOwnedAuras } from '../db/auraRepo';
import type { OwnedAuraRow } from '../db/db';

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
