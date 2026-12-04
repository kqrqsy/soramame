/**
 * 図鑑で使うデータ（保存したものが変わると、自動で読み直す）
 */
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db';
import type { PostcardRecord } from '../lib/postcard';
import type { OwnedSouvenirRow } from '../lib/souvenir';
import { stampsFromSessions, type StampEntry } from '../lib/stamps';

/** 持っているおみやげ。読み込み中は undefined */
export function useOwnedSouvenirs(): OwnedSouvenirRow[] | undefined {
  return useLiveQuery(() => db.souvenirs.toArray(), []);
}

/** 首都ごとのスタンプ（記録から計算する。SPEC §11）。読み込み中は undefined */
export function useStamps(): Map<string, StampEntry> | undefined {
  return useLiveQuery(async () => stampsFromSessions(await db.sessions.toArray()), []);
}

/** 保存したハガキ（新しい順）。読み込み中は undefined */
export function usePostcards(): PostcardRecord[] | undefined {
  return useLiveQuery(() => db.postcards.orderBy('at').reverse().toArray(), []);
}
