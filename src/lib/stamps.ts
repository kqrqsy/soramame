/**
 * スタンプ帳（SPEC §11）：首都ごとの初到着日と訪問回数。
 * 【提案】スタンプは保存せず、記録（sessions）の「着いた首都」から毎回計算する。
 * そのため、フェーズ2（旅を始めたとき）からの到着も、スタンプ帳に入る。
 */
import type { SessionRecord } from './session';

/** 首都1つ分のスタンプ */
export interface StampEntry {
  capitalId: string;
  /** 初めて着いた時刻 */
  firstAt: number;
  /** 最後に着いた時刻 */
  lastAt: number;
  /** 着いた回数 */
  visits: number;
}

/** 記録から、首都ごとのスタンプをまとめる */
export function stampsFromSessions(sessions: ReadonlyArray<Pick<SessionRecord, 'arrivals'>>): Map<string, StampEntry> {
  const stamps = new Map<string, StampEntry>();
  for (const session of sessions) {
    for (const { capitalId, at } of session.arrivals ?? []) {
      const before = stamps.get(capitalId);
      stamps.set(
        capitalId,
        before
          ? {
              capitalId,
              firstAt: Math.min(before.firstAt, at),
              lastAt: Math.max(before.lastAt, at),
              visits: before.visits + 1,
            }
          : { capitalId, firstAt: at, lastAt: at, visits: 1 },
      );
    }
  }
  return stamps;
}

/**
 * 作業中に着いた首都が、何回目の訪問か。
 * earlierInSession には、いまの作業で、それより先に同じ首都に着いた回数を渡す（まだ記録に入っていないため）。
 */
export function visitNumber(stamps: ReadonlyMap<string, StampEntry>, capitalId: string, earlierInSession: number): number {
  return (stamps.get(capitalId)?.visits ?? 0) + earlierInSession + 1;
}

/** スタンプの中の1行に入れる文字数の目安 */
const STAMP_LINE_CHARS = 7;

/**
 * スタンプの中に書く首都名を、行に分ける（長い名前は「・」のところで分ける。行の終わりの「・」は書かない）。
 * 「・」がない長い名前は、1行のまま（文字を小さくして入れる）。
 */
export function stampLines(name: string): string[] {
  const parts = name.split(/(?<=・)/);
  const lines: string[] = [];
  let current = '';
  for (const part of parts) {
    if (current !== '' && current.length + part.length > STAMP_LINE_CHARS) {
      lines.push(current);
      current = '';
    }
    current += part;
  }
  if (current !== '') lines.push(current);
  return lines.map((line) => line.replace(/・$/, ''));
}
