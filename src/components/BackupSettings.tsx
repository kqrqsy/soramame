import { useRef, useState, type ChangeEvent } from 'react';
import { db } from '../db/db';
import { exportBackup, importBackup } from '../db/backupRepo';
import { BACKUP_ERROR_MESSAGES, backupFileName, backupSummary, parseBackup } from '../lib/backup';
import { formatBytes, formatDateTime } from '../lib/format';
import { useTimerStore } from '../store/timerStore';
import { HelpTip } from './HelpTip';

/** 共有の画面のタイトル */
const SHARE_TITLE = 'そらまめのバックアップ';

/** ダウンロード用の一時的なURLを、ダウンロードが始まってから消すまでの時間（ミリ秒） */
const REVOKE_DELAY_MS = 60_000;

/** 失敗したのが「共有の画面を閉じた（やめた）」だけか */
function isAbort(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError';
}

/** ファイルをダウンロードする（共有の画面が使えないブラウザ用） */
function download(file: File) {
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = file.name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), REVOKE_DELAY_MS);
}

/**
 * データについて：保存先の説明と、バックアップの書き出し・読み込み（フェーズ9）。
 * 書き出しは2段階（ファイルを作る → 保存・共有する）。
 * スマホでは、ボタンを押してすぐでないと共有の画面を開けないため、ファイルを作ってから、もう一度押してもらう。
 */
export function BackupSettings() {
  const working = useTimerStore((s) => s.active !== null);
  const [busy, setBusy] = useState(false);
  const [prepared, setPrepared] = useState<File | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  async function handlePrepare() {
    setBusy(true);
    try {
      const now = Date.now();
      const backup = await exportBackup(now);
      setPrepared(new File([JSON.stringify(backup)], backupFileName(now), { type: 'application/json' }));
    } catch (error) {
      console.error(error);
      window.alert('バックアップを作れませんでした。もう一度お試しください。');
    }
    setBusy(false);
  }

  async function handleSave(file: File) {
    if (navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: SHARE_TITLE });
      } catch (error) {
        if (isAbort(error)) return;
        console.error(error);
        // 共有の画面が開けなかったときは、ダウンロードにする
        download(file);
      }
      return;
    }
    download(file);
  }

  async function handleFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    // 同じファイルをもう一度選べるように、選んだファイルを空にしておく
    event.target.value = '';
    if (!file) return;

    setBusy(true);
    try {
      const parsed = parseBackup(await file.text(), db.verno);
      if (!parsed.ok) {
        window.alert(BACKUP_ERROR_MESSAGES[parsed.error]);
        return;
      }
      const summary = backupSummary(parsed.backup);
      const ok = window.confirm(
        `${formatDateTime(summary.exportedAt)} に書き出したバックアップ（作業の記録${summary.sessions}件・キャラ${summary.characters}人）を読み込みます。\n\n` +
          'いまのデータはすべて消えて、このファイルの中身に置きかわります。元には戻せません。よろしいですか？',
      );
      if (!ok) return;
      const result = await importBackup(parsed.backup);
      if (!result.ok) {
        window.alert('作業中は読み込めません。作業を終えてから、もう一度お試しください。');
        return;
      }
      window.alert('読み込みました。アプリを開き直します。');
      // 画面が覚えている内容（キャラの画像など）も読み直すため、アプリを開き直す
      window.location.reload();
    } catch (error) {
      console.error(error);
      window.alert('読み込みに失敗しました。いまのデータは、そのまま残っています。');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card settings-section">
      <h2 className="section-title">データについて</h2>
      <p className="card-note">
        記録はこのスマホの中だけに保存されます。ブラウザのデータを消すと、記録も消えるので注意してください。
      </p>

      <h3 className="backup-title">
        バックアップ
        <HelpTip
          label="バックアップ"
          text="作業の記録・豆・オーラ・おみやげ・ハガキ・キャラの画像など、すべてのデータを1つのファイルにします。機種変更のときなどに。"
        />
      </h3>
      {working && <p className="backup-working">作業中は、バックアップの書き出し・読み込みはできません。作業を終えてからにしてください。</p>}

      {prepared ? (
        <div className="backup-prepared">
          <p className="backup-file">
            {prepared.name}（{formatBytes(prepared.size)}）ができました
          </p>
          <button type="button" className="btn btn-primary btn-block" onClick={() => handleSave(prepared)}>
            保存・共有する
          </button>
          <button type="button" className="btn btn-text" onClick={() => setPrepared(null)}>
            閉じる
          </button>
        </div>
      ) : (
        <button type="button" className="btn btn-secondary btn-block" disabled={busy || working} onClick={handlePrepare}>
          バックアップを書き出す
        </button>
      )}

      <button
        type="button"
        className="btn btn-secondary btn-block"
        disabled={busy || working}
        onClick={() => inputRef.current?.click()}
      >
        バックアップから読み込む
      </button>
      <input ref={inputRef} type="file" accept=".json,application/json" hidden onChange={handleFile} />
      <p className="card-note">読み込むと、いまのデータはすべて消えて、ファイルの中身に置きかわります。</p>
    </section>
  );
}
