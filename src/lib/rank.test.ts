import { describe, expect, it } from 'vitest';
import { nextRankInfo, rankOf, RANKS, weekRankStatus, weekResultOf, weekResultToShow } from './rank';

const HOUR = 60 * 60 * 1000;

function at(year: number, month: number, day: number, hour = 0, minute = 0): number {
  return new Date(year, month - 1, day, hour, minute).getTime();
}

describe('週間段位の判定（SPEC §16.1）', () => {
  it('段位は5つ、下から順に並ぶ', () => {
    expect(RANKS.map((r) => r.label)).toEqual(['ブロンズ', 'シルバー', 'ゴールド', 'プラチナ', 'ダイヤ']);
  });

  it('境目ちょうどは上の段位', () => {
    expect(rankOf(0)).toBe('bronze');
    expect(rankOf(14 * HOUR - 1)).toBe('bronze');
    expect(rankOf(14 * HOUR)).toBe('silver');
    expect(rankOf(21 * HOUR)).toBe('gold');
    expect(rankOf(28 * HOUR)).toBe('platinum');
    expect(rankOf(35 * HOUR - 1)).toBe('platinum');
    expect(rankOf(35 * HOUR)).toBe('diamond');
    expect(rankOf(60 * HOUR)).toBe('diamond');
  });

  it('次の段位まであと何時間か（ダイヤなら次はない）', () => {
    expect(nextRankInfo(10 * HOUR)).toEqual({ next: 'silver', remainingMs: 4 * HOUR });
    expect(nextRankInfo(21 * HOUR)).toEqual({ next: 'platinum', remainingMs: 7 * HOUR });
    expect(nextRankInfo(35 * HOUR)).toBeNull();
  });
});

describe('月曜朝のリザルト（SPEC §16.2）', () => {
  const weekly = new Map([
    ['2026-11-16', 30 * HOUR], // それまでの最高
    ['2026-11-23', 18 * HOUR],
    ['2026-11-30', 22 * HOUR],
  ]);

  it('先週の段位と、その前の週・それまでの自己ベストとの比べ', () => {
    expect(weekResultOf('2026-11-30', weekly)).toEqual({
      weekKey: '2026-11-30',
      ms: 22 * HOUR,
      rank: 'gold',
      previous: { ms: 18 * HOUR, rank: 'silver' },
      bestBefore: { key: '2026-11-16', ms: 30 * HOUR },
      isNewBest: false,
    });
  });

  it('それまでの最高をこえたら自己ベスト', () => {
    const result = weekResultOf('2026-11-30', new Map([...weekly, ['2026-11-30', 31 * HOUR]]));
    expect(result.isNewBest).toBe(true);
  });

  it('作業しなかった週は0時間・ブロンズ', () => {
    const result = weekResultOf('2026-12-07', weekly);
    expect(result.ms).toBe(0);
    expect(result.rank).toBe('bronze');
    expect(result.previous).toEqual({ ms: 22 * HOUR, rank: 'gold' });
  });

  describe('weekResultToShow（出すかどうか）', () => {
    const now = at(2026, 12, 7, 8); // 月曜の朝

    it('月曜4:00をすぎて、まだ出していなければ先週の分を出す', () => {
      expect(weekResultToShow(now, at(2026, 11, 1, 9), new Set())).toBe('2026-11-30');
    });

    it('出したことがある週は、もう出さない', () => {
      expect(weekResultToShow(now, at(2026, 11, 1, 9), new Set(['2026-11-30']))).toBeNull();
    });

    it('月曜の3:59は、まだ前の週の途中なので、その前の週の分になる', () => {
      expect(weekResultToShow(at(2026, 12, 7, 3, 59), at(2026, 11, 1, 9), new Set())).toBe('2026-11-23');
    });

    it('何週も開かなかったときは、いちばん新しい週の分だけ出す', () => {
      expect(weekResultToShow(at(2026, 12, 23, 12), at(2026, 11, 1, 9), new Set(['2026-11-23']))).toBe('2026-12-14');
    });

    it('今週より前の記録がない（使い始めたばかり）ときは出さない', () => {
      expect(weekResultToShow(now, at(2026, 12, 7, 5), new Set())).toBeNull();
      expect(weekResultToShow(now, null, new Set())).toBeNull();
    });
  });
});

describe('weekRankStatus（ホームと旅だよりに出す、今週の段位。DESIGN.md §4.1・§6.3）', () => {
  const hour = 60 * 60 * 1000;
  it('段位の名前と、次の段位まであと何時間か（切り上げ）', () => {
    expect(weekRankStatus(0)).toEqual({ rank: 'bronze', label: 'ブロンズ', next: { label: 'シルバー', hours: 14 } });
    expect(weekRankStatus(13.2 * hour)).toEqual({ rank: 'bronze', label: 'ブロンズ', next: { label: 'シルバー', hours: 1 } });
    expect(weekRankStatus(15 * hour)).toEqual({ rank: 'silver', label: 'シルバー', next: { label: 'ゴールド', hours: 6 } });
  });

  it('ダイヤなら次の段位はない', () => {
    expect(weekRankStatus(40 * hour)).toEqual({ rank: 'diamond', label: 'ダイヤ', next: null });
  });
});
