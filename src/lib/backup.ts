/**
 * バックアップ（書き出し・読み込み。SPEC §19・§21 フェーズ9）のファイルの形。
 * データベースの表ごとの中身を、そのまま1つの JSON ファイルにする。
 * キャラの画像（Blob）は、種類と中身（Base64 の文字）にして入れる。
 * ここには保存の処理を入れない（保存は src/db/backupRepo.ts）。
 */

/** このアプリのバックアップであることの印 */
export const BACKUP_APP = 'soramame';
/** ファイルの形の版。形を変えたら上げる */
export const BACKUP_FORMAT = 1;

export interface BackupFile {
  app: typeof BACKUP_APP;
  format: number;
  /** 書き出したときのデータベースの版（src/db/db.ts の version の番号） */
  dbVersion: number;
  /** 書き出した時刻 */
  exportedAt: number;
  /** 表の名前 → その表の行 */
  tables: Record<string, unknown[]>;
}

/** Blob を文字にしたもの */
interface EncodedBlob {
  $blob: { type: string; base64: string };
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== 'object' || value === null) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

function isEncodedBlob(value: unknown): value is EncodedBlob {
  if (!isPlainObject(value) || Object.keys(value).length !== 1) return false;
  const blob = value.$blob;
  return isPlainObject(blob) && typeof blob.type === 'string' && typeof blob.base64 === 'string';
}

function bytesToBase64(bytes: Uint8Array): string {
  // 一度に変換すると大きな画像で失敗するので、少しずつ文字にする
  const CHUNK = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += CHUNK) {
    binary += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  }
  return btoa(binary);
}

function base64ToBytes(base64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/** 書き出す前に、中の Blob を文字にする（ほかの値はそのまま） */
export async function encodeValue(value: unknown): Promise<unknown> {
  if (value instanceof Blob) {
    const bytes = new Uint8Array(await value.arrayBuffer());
    return { $blob: { type: value.type, base64: bytesToBase64(bytes) } } satisfies EncodedBlob;
  }
  if (Array.isArray(value)) return Promise.all(value.map(encodeValue));
  if (isPlainObject(value)) {
    const entries = await Promise.all(Object.entries(value).map(async ([k, v]) => [k, await encodeValue(v)] as const));
    return Object.fromEntries(entries);
  }
  return value;
}

/** 読み込んだあと、文字にした Blob を元に戻す（ほかの値はそのまま） */
export function decodeValue(value: unknown): unknown {
  if (isEncodedBlob(value)) return new Blob([base64ToBytes(value.$blob.base64)], { type: value.$blob.type });
  if (Array.isArray(value)) return value.map(decodeValue);
  if (isPlainObject(value)) return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, decodeValue(v)]));
  return value;
}

/** 読めなかった理由 */
export type BackupError = 'notJson' | 'notBackup' | 'newerVersion' | 'broken';

export const BACKUP_ERROR_MESSAGES: Record<BackupError, string> = {
  notJson: 'このファイルは読めませんでした。そらまめで書き出したファイル（.json）を選んでください。',
  notBackup: 'そらまめのバックアップのファイルではありません。',
  newerVersion: '新しい版のアプリで書き出したファイルです。アプリを新しくしてから読み込んでください。',
  broken: 'ファイルの中身がこわれているため、読み込めません。',
};

export type ParseResult = { ok: true; backup: BackupFile } | { ok: false; error: BackupError };

/**
 * ファイルの文字を読んで、バックアップとして使えるか確かめる。
 * いまのアプリより新しい版のデータベースで書き出したファイルは、データを壊さないように読まない
 */
export function parseBackup(text: string, currentDbVersion: number): ParseResult {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, error: 'notJson' };
  }
  if (!isPlainObject(data) || data.app !== BACKUP_APP) return { ok: false, error: 'notBackup' };
  const { format, dbVersion, exportedAt, tables } = data;
  if (typeof format !== 'number' || typeof dbVersion !== 'number') return { ok: false, error: 'broken' };
  if (format > BACKUP_FORMAT || dbVersion > currentDbVersion) return { ok: false, error: 'newerVersion' };
  if (typeof exportedAt !== 'number' || !isPlainObject(tables)) return { ok: false, error: 'broken' };
  if (!Object.values(tables).every(Array.isArray)) return { ok: false, error: 'broken' };
  return { ok: true, backup: data as unknown as BackupFile };
}

/** 読み込む前の確認に出す内容 */
export interface BackupSummary {
  exportedAt: number;
  /** 作業の記録の数 */
  sessions: number;
  /** 登録したキャラの数 */
  characters: number;
}

export function backupSummary(backup: BackupFile): BackupSummary {
  return {
    exportedAt: backup.exportedAt,
    sessions: backup.tables.sessions?.length ?? 0,
    characters: backup.tables.characters?.length ?? 0,
  };
}

/** 書き出すファイルの名前（例：soramame-backup-2026-12-04.json）。日付は端末の時計の日付 */
export function backupFileName(at: number): string {
  const d = new Date(at);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${BACKUP_APP}-backup-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}.json`;
}
