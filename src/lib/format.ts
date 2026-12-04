/**
 * 画面に出す時間・日付の書き方
 */
import { addDays, dayKeyOf, dayStartOfKey } from './time';

const WEEKDAYS = ['日', '月', '火', '水', '木', '金', '土'];

/**
 * タイマーの表示（例：05:07、2:03:04）
 * rounding：残り時間の表示では 'ceil'（切り上げ）にすると、0になる瞬間まで 00:01 と出る
 */
export function formatClock(ms: number, rounding: 'floor' | 'ceil' = 'floor'): string {
  const totalSec = rounding === 'ceil' ? Math.ceil(ms / 1000) : Math.floor(ms / 1000);
  const safe = Math.max(0, totalSec);
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  const mm = String(m).padStart(2, '0');
  const ss = String(s).padStart(2, '0');
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

/** 作業時間の表示（例：45分、3時間5分）。分未満は切り捨て */
export function formatDuration(ms: number): string {
  const totalMin = Math.max(0, Math.floor(ms / 60000));
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return h > 0 ? `${h}時間${m}分` : `${m}分`;
}

/** 時刻の表示（例：9:05） */
export function formatTime(ts: number): string {
  const d = new Date(ts);
  return `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** 時刻の表示（例：9時5分） */
export function formatTimeJa(ts: number): string {
  const d = new Date(ts);
  return `${d.getHours()}時${d.getMinutes()}分`;
}

/** 日付の見出し（例：12月4日（金）） */
export function formatDayLabel(dayKey: string): string {
  const d = new Date(dayStartOfKey(dayKey));
  return `${d.getMonth() + 1}月${d.getDate()}日（${WEEKDAYS[d.getDay()]}）`;
}

/** 日のキーから「月日」（例：12月4日）。カレンダーの日付だけで決める */
function monthDay(dayKey: string): string {
  const [, m, d] = dayKey.split('-').map(Number);
  return `${m}月${d}日`;
}

/** 週の範囲（例：11月30日〜12月6日）。weekKey はその週の月曜日の日のキー */
export function formatWeekRange(weekKey: string): string {
  return `${monthDay(weekKey)}〜${monthDay(addDays(weekKey, 6))}`;
}

/** 月の見出し（例：2026年12月） */
export function formatMonthLabel(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  return `${y}年${m}月`;
}

/** 短い日付（例：12/4）。グラフの目盛りなどに使う */
export function formatShortDay(dayKey: string): string {
  const [, m, d] = dayKey.split('-').map(Number);
  return `${m}/${d}`;
}

/** その時刻が入る日の日付（例：2026/12/4）。日付の区切りは朝4:00（SPEC §6）。入手日・初到着日に使う */
export function formatDayDate(ts: number): string {
  const [y, m, d] = dayKeyOf(ts).split('-').map(Number);
  return `${y}/${m}/${d}`;
}

/** 日時の表示（例：2026/12/4 9:05）。端末の時計のまま（日付の区切りの朝4:00は使わない）。バックアップを書き出した日時に使う */
export function formatDateTime(ts: number): string {
  const d = new Date(ts);
  return `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()} ${formatTime(ts)}`;
}

/** ファイルの大きさの表示（例：820KB、2.5MB） */
export function formatBytes(bytes: number): string {
  const KB = 1024;
  const MB = KB * 1024;
  if (bytes < MB) return `${Math.max(1, Math.ceil(bytes / KB))}KB`;
  return `${(bytes / MB).toFixed(1)}MB`;
}

/**
 * 距離の表示（例：1,158km）
 * rounding：「あと○km」では 'ceil'（切り上げ）にすると、着くまで 0km と出ない
 */
export function formatKm(km: number, rounding: 'round' | 'ceil' = 'round'): string {
  const value = Math.max(0, rounding === 'ceil' ? Math.ceil(km) : Math.round(km));
  return `${String(value).replace(/\B(?=(\d{3})+(?!\d))/g, ',')}km`;
}

/** 現地の時刻・日付を作る。時差（秒）を足した時刻を、世界標準時として読む（端末の時刻の設定に左右されないように） */
function localDate(ts: number, utcOffsetSec: number): Date {
  return new Date(ts + utcOffsetSec * 1000);
}

/** 現地の時刻の表示（例：9:05）。utcOffsetSec は天気と一緒に取った時差（SPEC §12.1） */
export function formatLocalTime(ts: number, utcOffsetSec: number): string {
  const d = localDate(ts, utcOffsetSec);
  return `${d.getUTCHours()}:${String(d.getUTCMinutes()).padStart(2, '0')}`;
}

/** 現地の日付の表示（例：2026年12月4日） */
export function formatLocalDate(ts: number, utcOffsetSec: number): string {
  const d = localDate(ts, utcOffsetSec);
  return `${d.getUTCFullYear()}年${d.getUTCMonth() + 1}月${d.getUTCDate()}日`;
}

/** 確率の表示（例：0.59 → 59%、0.025 → 2.5%）。小数第1位まで */
export function formatPercent(rate: number): string {
  return `${Math.round(rate * 1000) / 10}%`;
}
