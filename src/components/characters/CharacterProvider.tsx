import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { CURRENT_CHARACTER_KEY, UNLOCK_COUNT_KEY } from '../../db/characterRepo';
import { db } from '../../db/db';
import { CharactersContext, ORIGINAL_CHARACTER, type CharacterArt, type CharactersValue } from '../../hooks/useCharacters';

/**
 * 登録したキャラの画像を読み込み、画面に出せるURLにして、アプリ全体に配る（SPEC §9.3）。
 * キャラが変わったら（登録・変更・削除）作り直し、古いURLは片づける。
 */
export function CharacterProvider({ children }: { children: ReactNode }) {
  const rows = useLiveQuery(() => db.characters.orderBy('registeredAt').toArray(), []);
  const settings = useLiveQuery(() => db.settings.bulkGet([CURRENT_CHARACTER_KEY, UNLOCK_COUNT_KEY]), []);
  const [registered, setRegistered] = useState<CharacterArt[] | undefined>(undefined);

  useEffect(() => {
    if (!rows) return;
    const created: string[] = [];
    const urlOf = (blob: Blob | null): string | null => {
      if (!blob) return null;
      const url = URL.createObjectURL(blob);
      created.push(url);
      return url;
    };
    setRegistered(
      rows.map((row) => ({
        id: row.id!,
        name: row.name,
        urls: {
          flying: urlOf(row.images.flying)!,
          resting: urlOf(row.images.resting),
          arrival: urlOf(row.images.arrival),
          icon: urlOf(row.images.icon),
        },
        registeredAt: row.registeredAt,
        unlocked: row.unlockedAt !== null,
      })),
    );
    return () => created.forEach((url) => URL.revokeObjectURL(url));
  }, [rows]);

  const value = useMemo<CharactersValue>(() => {
    const currentId = settings?.[0]?.value;
    const unlockCount = settings?.[1]?.value;
    // 保存してあるキャラが見つからない・まだ解放していないときは、仮キャラにする
    const current =
      typeof currentId === 'number' ? registered?.find((art) => art.id === currentId && art.unlocked) : undefined;
    return {
      registered,
      current: current ?? ORIGINAL_CHARACTER,
      unlockCount: settings ? (typeof unlockCount === 'number' ? unlockCount : 0) : undefined,
      loaded: registered !== undefined && settings !== undefined,
    };
  }, [registered, settings]);

  return <CharactersContext.Provider value={value}>{children}</CharactersContext.Provider>;
}
