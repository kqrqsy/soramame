import { describe, expect, it } from 'vitest';
import type { RouteFile } from '../data/types';
import {
  achievementDefs,
  evaluateAchievements,
  newlyAchieved,
  type AchievementContext,
  type AchievementPostcard,
  type AchievementRecord,
} from './achievements';
import type { SessionArrival } from './session';
import type { SkyPhase, WeatherCategory } from './weather';

const MIN = 60 * 1000;
const HOUR = 60 * MIN;

function at(year: number, month: number, day: number, hour = 0, minute = 0, second = 0): number {
  return new Date(year, month - 1, day, hour, minute, second).getTime();
}

/** テスト用のルート：a →(100km)→ b →(100km)→ c →(100km)→ a。a→b の 50km のところで赤道を通る */
const route: RouteFile = {
  id: 'test-1',
  description: '',
  stops: ['a', 'b', 'c'],
  segments: [
    { from: 'a', to: 'b', km: 100, crossesEquator: true, crossesAntimeridian: false },
    { from: 'b', to: 'c', km: 100, crossesEquator: false, crossesAntimeridian: false },
    { from: 'c', to: 'a', km: 100, crossesEquator: false, crossesAntimeridian: false },
  ],
  totalKm: 300,
};

const ctx: AchievementContext = {
  route,
  crossingPoints: [{ kind: 'equator', segmentIndex: 0, kmIntoSegment: 50 }],
  regionCapitals: new Map([['テスト地域', new Set(['b', 'c'])]]),
  worldTourReady: false,
};

/** 一時停止なしの記録。travel: true なら、実働時間の分だけ旅が進んだ（分速20km） */
function record(startAt: number, minutes: number, options: { travel?: boolean; arrivals?: SessionArrival[] } = {}): AchievementRecord {
  return {
    startAt,
    endAt: startAt + minutes * MIN,
    pauses: [],
    activeSec: minutes * 60,
    distanceKm: options.travel ? minutes * 20 : undefined,
    arrivals: options.arrivals,
  };
}

function postcard(when: number, weatherCat: WeatherCategory | null, skyPhase: SkyPhase = 'day', ok = true): AchievementPostcard {
  return {
    at: when,
    weatherStatus: ok ? 'ok' : 'failed',
    weather: ok ? { weatherCode: 0, weatherCat, tempC: 0, utcOffsetSec: 0, skyPhase, fetchedAt: when } : null,
  };
}

describe('achievementDefs（実績の一覧。SPEC §17）', () => {
  const defs = achievementDefs(ctx);

  it('IDと称号は重ならず、名前・説明・称号がある', () => {
    expect(new Set(defs.map((d) => d.id)).size).toBe(defs.length);
    expect(new Set(defs.map((d) => d.title)).size).toBe(defs.length);
    for (const d of defs) {
      expect(d.name, d.id).not.toBe('');
      expect(d.description, d.id).not.toBe('');
      expect(d.title, d.id).not.toBe('');
      expect(d.goal, d.id).toBeGreaterThan(0);
    }
  });

  it('SPEC の実績がそろっている（地域制覇は地域ごと）', () => {
    expect(defs.map((d) => d.id)).toEqual([
      'equator-1',
      'equator-10',
      'antimeridian-1',
      'region-テスト地域',
      'world-1',
      'world-3',
      'streak-7',
      'streak-30',
      'streak-100',
      'day-3h',
      'day-5h',
      'day-8h',
      'total-100h',
      'total-500h',
      'total-1000h',
      'weather-snow',
      'weather-night',
      'weather-rain-10',
      'rank-diamond',
      'rank-gold-4',
    ]);
  });

  it('いまのルートで通れない180度経線と、フェーズ9までの世界一周は「準備中」', () => {
    const available = new Map(defs.map((d) => [d.id, d.available]));
    expect(available.get('antimeridian-1')).toBe(false);
    expect(available.get('world-1')).toBe(false);
    expect(available.get('world-3')).toBe(false);
    expect(available.get('equator-1')).toBe(true);

    const ready = achievementDefs({
      ...ctx,
      worldTourReady: true,
      crossingPoints: [...ctx.crossingPoints, { kind: 'antimeridian', segmentIndex: 1, kmIntoSegment: 10 }],
    });
    expect(ready.filter((d) => !d.available)).toEqual([]);
  });
});

describe('evaluateAchievements（記録から、達成した実績と達成した時刻を求める）', () => {
  it('何もしていなければ、どれも未達成', () => {
    const result = evaluateAchievements([], [], ctx);
    expect([...result.values()].every((s) => s.achievedAt === null && s.progress === 0)).toBe(true);
  });

  describe('旅', () => {
    it('赤道を通った時刻に「初めて赤道を通過」', () => {
      const start = at(2026, 12, 4, 9);
      const result = evaluateAchievements([record(start, 10, { travel: true })], [], ctx);
      expect(result.get('equator-1')).toEqual({ achievedAt: start + 2.5 * MIN, progress: 1 });
      expect(result.get('equator-10')).toEqual({ achievedAt: null, progress: 1 });
    });

    it('閉じている間に何周もしても、通った回数を数える（10回目を通った時刻に達成）', () => {
      const first = record(at(2026, 12, 4, 9), 10, { travel: true }); // 200km 進む（1回）
      const second = record(at(2026, 12, 4, 12), 135, { travel: true }); // 2700km 進む（9回）
      const result = evaluateAchievements([second, first], [], ctx);
      expect(result.get('equator-10')).toEqual({ achievedAt: at(2026, 12, 4, 12) + 127.5 * MIN, progress: 10 });
    });

    it('旅を始める前（距離のない）記録では進まない', () => {
      const result = evaluateAchievements([record(at(2026, 12, 4, 9), 60)], [], ctx);
      expect(result.get('equator-1')?.achievedAt).toBeNull();
    });

    it('180度経線を通る地点があれば、日付変更線越えも数える', () => {
      const withLine = { ...ctx, crossingPoints: [{ kind: 'antimeridian' as const, segmentIndex: 0, kmIntoSegment: 20 }] };
      const start = at(2026, 12, 4, 9);
      const result = evaluateAchievements([record(start, 10, { travel: true })], [], withLine);
      expect(result.get('antimeridian-1')).toEqual({ achievedAt: start + 1 * MIN, progress: 1 });
    });

    it('地域の首都をすべて訪れた時刻に「○○制覇」', () => {
      const r1 = record(at(2026, 12, 4, 9), 10, { arrivals: [{ capitalId: 'b', at: at(2026, 12, 4, 9, 5), lap: 1 }] });
      const r2 = record(at(2026, 12, 5, 9), 10, { arrivals: [{ capitalId: 'c', at: at(2026, 12, 5, 9, 5), lap: 1 }] });
      expect(evaluateAchievements([r1], [], ctx).get('region-テスト地域')).toEqual({ achievedAt: null, progress: 1 });
      expect(evaluateAchievements([r1, r2], [], ctx).get('region-テスト地域')).toEqual({
        achievedAt: at(2026, 12, 5, 9, 5),
        progress: 2,
      });
    });

    describe('ルートが変わったとき（フェーズ9：アジアのルート → 全世界のルート。SPEC §5.2）', () => {
      /** 前のルート：x →(100km)→ y →(100km)→ x。x→y の 30km のところで赤道を通る */
      const oldRoute: RouteFile = {
        id: 'old-1',
        description: '',
        stops: ['x', 'y'],
        segments: [
          { from: 'x', to: 'y', km: 100, crossesEquator: true, crossesAntimeridian: false },
          { from: 'y', to: 'x', km: 100, crossesEquator: false, crossesAntimeridian: false },
        ],
        totalKm: 200,
      };
      const switched: AchievementContext = {
        ...ctx,
        worldTourReady: true,
        pastRoutes: new Map([['old-1', { route: oldRoute, crossingPoints: [{ kind: 'equator', segmentIndex: 0, kmIntoSegment: 30 }] }]]),
        legacyRouteId: 'old-1',
      };
      const onRoute = (r: AchievementRecord, routeId: string): AchievementRecord => ({ ...r, routeId });

      it('ルートIDのない記録は前のルートで、ルートIDのある記録はそのルートでたどる', () => {
        const d1 = at(2026, 12, 4, 9);
        const d2 = at(2026, 12, 5, 9);
        // 1日目：前のルートを40km（30kmで赤道）。2日目：新しいルートを60km
        const result = evaluateAchievements(
          [record(d1, 2, { travel: true }), onRoute(record(d2, 3, { travel: true }), 'test-1')],
          [],
          switched,
        );
        expect(result.get('equator-1')).toEqual({ achievedAt: d1 + 1.5 * MIN, progress: 2 });
        // 新しいルートは出発地（a）・0km から始めるので、a→b の 50km のところで2回目の赤道
        expect(result.get('equator-10')).toEqual({ achievedAt: null, progress: 2 });
      });

      it('新しいルートでは、出発地から1周したら世界一周（前のルートで進んだ距離は数えない）', () => {
        const d1 = at(2026, 12, 4, 9);
        const d2 = at(2026, 12, 5, 9);
        const records = [record(d1, 2, { travel: true }), onRoute(record(d2, 15, { travel: true }), 'test-1')];
        expect(evaluateAchievements(records, [], switched).get('world-1')).toEqual({ achievedAt: d2 + 15 * MIN, progress: 1 });
      });

      it('前のルートの周は、世界一周に数えない', () => {
        const d1 = at(2026, 12, 4, 9);
        const result = evaluateAchievements([record(d1, 10, { travel: true })], [], switched); // 前のルートを1周（200km）
        expect(result.get('world-1')).toEqual({ achievedAt: null, progress: 0 });
      });

      it('知らないルートの記録は、旅の実績をたどらない', () => {
        const d1 = at(2026, 12, 4, 9);
        const result = evaluateAchievements([onRoute(record(d1, 3, { travel: true }), 'unknown-1')], [], switched);
        expect(result.get('equator-1')).toEqual({ achievedAt: null, progress: 0 });
      });
    });

    it('世界一周は、全世界のルートになるまで数えない', () => {
      const start = at(2026, 12, 4, 9);
      const lap = [record(start, 15, { travel: true })]; // 300km＝1周
      expect(evaluateAchievements(lap, [], ctx).get('world-1')).toEqual({ achievedAt: null, progress: 0 });
      expect(evaluateAchievements(lap, [], { ...ctx, worldTourReady: true }).get('world-1')).toEqual({
        achievedAt: start + 15 * MIN,
        progress: 1,
      });
    });
  });

  describe('継続（連続ログイン。30分以上作業した日、または首都に着いた日）', () => {
    const daily = (days: number[]) => days.map((d) => record(at(2026, 12, d, 10), 30));

    it('7日続いた日の作業を終えた時刻に達成', () => {
      const result = evaluateAchievements(daily([1, 2, 3, 4, 5, 6, 7]), [], ctx);
      expect(result.get('streak-7')).toEqual({ achievedAt: at(2026, 12, 7, 10, 30), progress: 7 });
    });

    it('途中で1日あくと、続いた日数は数え直し（最長を進み具合にする）', () => {
      const result = evaluateAchievements(daily([1, 2, 3, 5, 6, 7, 8]), [], ctx);
      expect(result.get('streak-7')).toEqual({ achievedAt: null, progress: 4 });
    });

    it('30分未満でも、首都に着いた日はログイン', () => {
      const records = daily([1, 2, 3, 4, 5, 6]);
      records.push(record(at(2026, 12, 7, 10), 5, { arrivals: [{ capitalId: 'b', at: at(2026, 12, 7, 10, 3), lap: 1 }] }));
      expect(evaluateAchievements(records, [], ctx).get('streak-7')?.achievedAt).toBe(at(2026, 12, 7, 10, 5));
    });
  });

  describe('作業量', () => {
    it('1日の合計が3時間に届いた作業を終えた時刻に達成（4:00で日を分ける）', () => {
      const records = [record(at(2026, 12, 4, 9), 120), record(at(2026, 12, 4, 13), 60)];
      expect(evaluateAchievements(records, [], ctx).get('day-3h')).toEqual({ achievedAt: at(2026, 12, 4, 14), progress: 3 });

      // 2:00〜5:00 の3時間は、前の日に2時間・その日に1時間なので届かない
      const split = [record(at(2026, 12, 5, 2), 180)];
      expect(evaluateAchievements(split, [], ctx).get('day-3h')).toEqual({ achievedAt: null, progress: 2 });
    });

    it('累計100時間', () => {
      const start = at(2026, 12, 1, 5);
      const result = evaluateAchievements([record(start, 100 * 60)], [], ctx);
      expect(result.get('total-100h')).toEqual({ achievedAt: start + 100 * HOUR, progress: 100 });
      expect(result.get('total-500h')?.achievedAt).toBeNull();
    });
  });

  describe('天気（ハガキの天気で判定）', () => {
    it('雪の首都・夜の到着・雨（雷雨を含む）の到着10回', () => {
      const cards = [
        postcard(at(2026, 12, 4, 9), 'snow'),
        postcard(at(2026, 12, 4, 10), 'clear', 'night'),
        ...Array.from({ length: 9 }, (_, i) => postcard(at(2026, 12, 5, 9 + i), 'rain')),
        postcard(at(2026, 12, 6, 9), 'thunder'),
      ];
      const result = evaluateAchievements([], cards, ctx);
      expect(result.get('weather-snow')).toEqual({ achievedAt: at(2026, 12, 4, 9), progress: 1 });
      expect(result.get('weather-night')).toEqual({ achievedAt: at(2026, 12, 4, 10), progress: 1 });
      expect(result.get('weather-rain-10')).toEqual({ achievedAt: at(2026, 12, 6, 9), progress: 10 });
    });

    it('天気がわからないハガキは数えない', () => {
      const result = evaluateAchievements([], [postcard(at(2026, 12, 4, 9), 'snow', 'night', false)], ctx);
      expect(result.get('weather-snow')?.achievedAt).toBeNull();
    });
  });

  describe('段位（週は月曜4:00から）', () => {
    it('1週間で35時間に届いたら「初めてダイヤ」', () => {
      const start = at(2026, 11, 30, 5); // 月曜
      const result = evaluateAchievements([record(start, 35 * 60)], [], ctx);
      expect(result.get('rank-diamond')).toEqual({ achievedAt: start + 35 * HOUR, progress: 35 });
    });

    it('ゴールド（21時間）以上の週が4週続いたら達成。1週あくと数え直し', () => {
      const weeks = (mondays: Array<[number, number]>) =>
        mondays.map(([month, day]) => record(at(2026, month, day, 5), 21 * 60));
      const four = evaluateAchievements(weeks([[11, 9], [11, 16], [11, 23], [11, 30]]), [], ctx);
      expect(four.get('rank-gold-4')).toEqual({ achievedAt: at(2026, 11, 30, 5) + 21 * HOUR, progress: 4 });

      const gap = evaluateAchievements(weeks([[11, 9], [11, 16], [11, 30], [12, 7]]), [], ctx);
      expect(gap.get('rank-gold-4')).toEqual({ achievedAt: null, progress: 2 });
    });
  });
});

describe('newlyAchieved（作業を終えたときに、新しく達成した実績）', () => {
  it('前は未達成で、あとで達成したものだけ', () => {
    const before = evaluateAchievements([record(at(2026, 12, 4, 9), 120)], [], ctx);
    const after = evaluateAchievements([record(at(2026, 12, 4, 9), 120), record(at(2026, 12, 4, 13), 60)], [], ctx);
    expect(newlyAchieved(before, after)).toEqual(['day-3h']);
    expect(newlyAchieved(after, after)).toEqual([]);
  });
});
