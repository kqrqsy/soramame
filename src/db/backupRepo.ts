/**
 * バックアップの書き出し・読み込み（SPEC §19・§21 フェーズ9）。
 * - 書き出し：データベースのすべての表（キャラの画像も含む）を、1つのファイルの中身にする
 * - 読み込み：いまのデータをすべて消して、ファイルの中身に置きかえる（途中で失敗したら何も変えない）
 * 作業中の状態（activeSession）は、書き出さず、読み込みでも変えない。作業中は読み込まない。
 */
import type { Table } from 'dexie';
import { BACKUP_APP, BACKUP_FORMAT, decodeValue, encodeValue, type BackupFile } from '../lib/backup';
import { db } from './db';

/** バックアップに入れない表（作業中の状態） */
const SKIPPED_TABLES: ReadonlySet<string> = new Set(['activeSession']);

/** バックアップに入れる表 */
function backupTables(): Table[] {
  return db.tables.filter((table) => !SKIPPED_TABLES.has(table.name));
}

/** すべての表の中身を、バックアップのファイルの中身にする */
export async function exportBackup(now: number): Promise<BackupFile> {
  const tables: Record<string, unknown[]> = {};
  // 書き出しているあいだにデータが変わっても、どれかの時点のそろった中身になるよう、まとめて読む
  const rows = await db.transaction('r', backupTables(), () =>
    Promise.all(backupTables().map(async (table) => [table.name, await table.toArray()] as const)),
  );
  // Blob を文字にするのは、読み終わってから（データベースの外の待ち時間を、読む処理の中に入れないため）
  for (const [name, list] of rows) {
    tables[name] = (await encodeValue(list)) as unknown[];
  }
  return { app: BACKUP_APP, format: BACKUP_FORMAT, dbVersion: db.verno, exportedAt: now, tables };
}

export type ImportResult = { ok: true } | { ok: false; error: 'working' };

/**
 * いまのデータを、バックアップの中身に置きかえる。
 * ファイルにない表は空にする。番号（id）はそのまま戻す（記録とタグなどのつながりを保つため）。
 * 作業中は何もしない（error: 'working'）。保存に失敗したら例外を投げ、いまのデータはそのまま残る
 */
export async function importBackup(backup: BackupFile): Promise<ImportResult> {
  // 文字にした画像を Blob に戻すのは、保存を始める前にすませる
  const decoded = new Map(Object.entries(backup.tables).map(([name, list]) => [name, decodeValue(list) as unknown[]]));
  const tables = backupTables();
  return db.transaction('rw', [...tables, db.activeSession], async () => {
    if ((await db.activeSession.count()) > 0) return { ok: false, error: 'working' } as const;
    for (const table of tables) {
      await table.clear();
      const list = decoded.get(table.name);
      if (list && list.length > 0) await table.bulkPut(list);
    }
    return { ok: true } as const;
  });
}
