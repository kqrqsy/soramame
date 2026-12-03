/**
 * 画面に出す時間・日付の書き方
 */
import { dayStartOfKey } from './time';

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

/**
 * 距離の表示（例：1,158km）
 * rounding：「あと○km」では 'ceil'（切り上げ）にすると、着くまで 0km と出ない
 */
export function formatKm(km: number, rounding: 'round' | 'ceil' = 'round'): string {
  const value = Math.max(0, rounding === 'ceil' ? Math.ceil(km) : Math.round(km));
  return `${String(value).replace(/\B(?=(\d{3})+(?!\d))/g, ',')}km`;
}
