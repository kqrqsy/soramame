import { describe, expect, it } from 'vitest';
import type { SessionRecord } from './session';
import { stampLines, stampsFromSessions, visitNumber } from './stamps';

function session(arrivals: Array<{ capitalId: string; at: number }> | undefined): SessionRecord {
  return {
    startAt: 0,
    endAt: 1,
    mode: 'stopwatch',
    plannedSec: null,
    tagId: null,
    tagNameSnapshot: null,
    memo: '',
    pauses: [],
    activeSec: 60,
    arrivals: arrivals?.map((a) => ({ ...a, lap: 1 })),
  };
}

describe('stampsFromSessions（スタンプ帳：首都ごとの初到着日と訪問回数。SPEC §11）', () => {
  it('首都ごとに、着いた回数と、初めて・最後に着いた時刻をまとめる', () => {
    const stamps = stampsFromSessions([
      session([
        { capitalId: 'kr-seoul', at: 3000 },
        { capitalId: 'cn-beijing', at: 4000 },
      ]),
      session([{ capitalId: 'kr-seoul', at: 1000 }]),
      session([{ capitalId: 'kr-seoul', at: 9000 }]),
    ]);
    expect(stamps.get('kr-seoul')).toEqual({ capitalId: 'kr-seoul', firstAt: 1000, lastAt: 9000, visits: 3 });
    expect(stamps.get('cn-beijing')).toEqual({ capitalId: 'cn-beijing', firstAt: 4000, lastAt: 4000, visits: 1 });
  });

  it('旅を始める前（フェーズ1）の記録には到着がないので、数えない', () => {
    const stamps = stampsFromSessions([session(undefined), session([])]);
    expect(stamps.size).toBe(0);
  });
});

describe('visitNumber（作業中に着いた首都が、何回目の訪問か）', () => {
  const stamps = stampsFromSessions([session([{ capitalId: 'kr-seoul', at: 1000 }])]);

  it('記録にある回数＋この作業で先に着いた回数＋1', () => {
    expect(visitNumber(stamps, 'kr-seoul', 0)).toBe(2);
    expect(visitNumber(stamps, 'kr-seoul', 1)).toBe(3);
  });

  it('初めての首都は1回目', () => {
    expect(visitNumber(stamps, 'cn-beijing', 0)).toBe(1);
  });
});

describe('stampLines（スタンプの中に書く首都名を、行に分ける）', () => {
  it('短い名前は1行', () => {
    expect(stampLines('ソウル')).toEqual(['ソウル']);
    expect(stampLines('クアラルンプール')).toEqual(['クアラルンプール']);
  });

  it('長い名前は「・」のところで分け、行の終わりの「・」は書かない', () => {
    expect(stampLines('バンダル・スリ・ブガワン')).toEqual(['バンダル', 'スリ・ブガワン']);
    expect(stampLines('スリ・ジャヤワルダナプラ・コッテ')).toEqual(['スリ', 'ジャヤワルダナプラ', 'コッテ']);
  });
});
