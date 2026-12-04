import { describe, expect, it } from 'vitest';
import {
  BACKUP_APP,
  BACKUP_FORMAT,
  backupFileName,
  backupSummary,
  decodeValue,
  encodeValue,
  parseBackup,
  type BackupFile,
} from './backup';

function backup(overrides: Partial<BackupFile> = {}): BackupFile {
  return {
    app: BACKUP_APP,
    format: BACKUP_FORMAT,
    dbVersion: 7,
    exportedAt: Date.UTC(2026, 11, 4, 3, 0),
    tables: { sessions: [], characters: [] },
    ...overrides,
  };
}

describe('Blob（キャラの画像）を文字にして書き出す', () => {
  it('Blob は種類と中身を文字にし、読み込むと同じ Blob に戻る', async () => {
    const bytes = new Uint8Array([0, 1, 2, 250, 255, 128]);
    const encoded = await encodeValue({ name: 'ひとり目', images: { flying: new Blob([bytes], { type: 'image/png' }), icon: null } });
    // JSON にしても壊れない
    const decoded = decodeValue(JSON.parse(JSON.stringify(encoded))) as { name: string; images: { flying: Blob; icon: null } };
    expect(decoded.name).toBe('ひとり目');
    expect(decoded.images.icon).toBeNull();
    expect(decoded.images.flying).toBeInstanceOf(Blob);
    expect(decoded.images.flying.type).toBe('image/png');
    expect(new Uint8Array(await decoded.images.flying.arrayBuffer())).toEqual(bytes);
  });

  it('大きな画像（数百KB）でも、そのまま戻る', async () => {
    const bytes = new Uint8Array(300_000).map((_, i) => (i * 7) % 256);
    const decoded = decodeValue(JSON.parse(JSON.stringify(await encodeValue(new Blob([bytes]))))) as Blob;
    expect(new Uint8Array(await decoded.arrayBuffer())).toEqual(bytes);
  });

  it('Blob でないもの（数・文字・配列・null）は、そのまま', async () => {
    const value = { a: 1, b: 'メモ', c: [1, { d: null }], e: false };
    expect(await encodeValue(value)).toEqual(value);
    expect(decodeValue(value)).toEqual(value);
  });
});

describe('バックアップのファイルを読む（parseBackup）', () => {
  it('このアプリで書き出したファイルなら読める', () => {
    const file = backup();
    expect(parseBackup(JSON.stringify(file), 7)).toEqual({ ok: true, backup: file });
  });

  it('前の版のデータベースで書き出したファイルも読める', () => {
    expect(parseBackup(JSON.stringify(backup({ dbVersion: 5 })), 7).ok).toBe(true);
  });

  it('JSON でないファイルは読めない', () => {
    expect(parseBackup('こんにちは', 7)).toEqual({ ok: false, error: 'notJson' });
  });

  it('ほかのアプリのファイルは読めない', () => {
    expect(parseBackup(JSON.stringify({ ...backup(), app: 'other' }), 7)).toEqual({ ok: false, error: 'notBackup' });
    expect(parseBackup(JSON.stringify([1, 2]), 7)).toEqual({ ok: false, error: 'notBackup' });
    expect(parseBackup('null', 7)).toEqual({ ok: false, error: 'notBackup' });
  });

  it('新しい版のアプリで書き出したファイルは読めない（データを壊さないため）', () => {
    expect(parseBackup(JSON.stringify(backup({ dbVersion: 8 })), 7)).toEqual({ ok: false, error: 'newerVersion' });
    expect(parseBackup(JSON.stringify({ ...backup(), format: BACKUP_FORMAT + 1 }), 7)).toEqual({
      ok: false,
      error: 'newerVersion',
    });
  });

  it('中身の形がおかしいファイルは読めない', () => {
    expect(parseBackup(JSON.stringify({ ...backup(), tables: [] }), 7)).toEqual({ ok: false, error: 'broken' });
    expect(parseBackup(JSON.stringify({ ...backup(), tables: { sessions: 'x' } }), 7)).toEqual({ ok: false, error: 'broken' });
    expect(parseBackup(JSON.stringify({ ...backup(), exportedAt: 'きのう' }), 7)).toEqual({ ok: false, error: 'broken' });
  });
});

describe('読み込む前の確認に出す内容', () => {
  it('書き出した時刻と、記録・キャラの数', () => {
    const file = backup({ tables: { sessions: [{}, {}, {}], characters: [{}] } });
    expect(backupSummary(file)).toEqual({ exportedAt: file.exportedAt, sessions: 3, characters: 1 });
  });

  it('表がないときは0', () => {
    expect(backupSummary(backup({ tables: {} }))).toMatchObject({ sessions: 0, characters: 0 });
  });
});

describe('ファイル名', () => {
  it('書き出した日付（端末の時刻）が入る', () => {
    // 日本時間 2026/12/4 12:00
    expect(backupFileName(Date.UTC(2026, 11, 4, 3, 0))).toBe('soramame-backup-2026-12-04.json');
  });
});
