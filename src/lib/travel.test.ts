import { describe, expect, it } from 'vitest';
import { GAME_CONFIG } from '../config/gameConfig';
import type { RouteFile } from '../data/types';
import {
  activeMsForDistanceKm,
  advanceTravel,
  arrivalEtaAt,
  distanceKmForActiveSec,
  initialTravelState,
  liveTravel,
  minutesToArrival,
  travelPosition,
  type TravelState,
} from './travel';

/** テスト用のルート：a →(100km)→ b →(50km)→ c →(200km)→ a（1周350km） */
const route: RouteFile = {
  id: 'test-1',
  description: '',
  stops: ['a', 'b', 'c'],
  segments: [
    { from: 'a', to: 'b', km: 100, crossesEquator: false, crossesAntimeridian: false },
    { from: 'b', to: 'c', km: 50, crossesEquator: false, crossesAntimeridian: false },
    { from: 'c', to: 'a', km: 200, crossesEquator: false, crossesAntimeridian: false },
  ],
  totalKm: 350,
};

const start = initialTravelState(route);

describe('distanceKmForActiveSec（実働時間から進む距離）', () => {
  it('実働1分で分速の分だけ進む', () => {
    expect(distanceKmForActiveSec(60)).toBe(GAME_CONFIG.speedKmPerMin);
  });

  it('実働30秒なら半分', () => {
    expect(distanceKmForActiveSec(30)).toBe(GAME_CONFIG.speedKmPerMin / 2);
  });
});

describe('activeMsForDistanceKm（その距離を進むのにかかる実働時間）', () => {
  it('分速の分だけ進むのに、実働1分', () => {
    expect(activeMsForDistanceKm(GAME_CONFIG.speedKmPerMin)).toBe(60 * 1000);
  });

  it('distanceKmForActiveSec の逆になる', () => {
    expect(activeMsForDistanceKm(distanceKmForActiveSec(90))).toBe(90 * 1000);
  });
});

describe('initialTravelState（旅の始まり）', () => {
  it('1周目、出発地（ルートの先頭）にいて、まだ0km', () => {
    expect(start).toEqual({ routeId: 'test-1', lap: 1, fromIndex: 0, progressKm: 0, totalKm: 0, lapStartIndex: 0 });
  });
});

describe('advanceTravel（移動と到着判定）', () => {
  it('区間の途中までなら、到着しない', () => {
    const result = advanceTravel(start, route, 30);
    expect(result.arrivals).toEqual([]);
    expect(result.state).toEqual({ ...start, progressKm: 30, totalKm: 30 });
  });

  it('区間の距離をちょうど進んだら、次の首都に到着する', () => {
    const result = advanceTravel(start, route, 100);
    expect(result.arrivals).toEqual([{ stopIndex: 1, capitalId: 'b', lap: 1, kmIntoAdvance: 100 }]);
    expect(result.state).toEqual({ ...start, fromIndex: 1, progressKm: 0, totalKm: 100 });
  });

  it('一度にいくつもの首都を通過したら、通った順にすべて到着する', () => {
    const halfway = advanceTravel(start, route, 30).state;
    const result = advanceTravel(halfway, route, 150);
    expect(result.arrivals).toEqual([
      { stopIndex: 1, capitalId: 'b', lap: 1, kmIntoAdvance: 70 },
      { stopIndex: 2, capitalId: 'c', lap: 1, kmIntoAdvance: 120 },
    ]);
    expect(result.state).toEqual({ ...start, fromIndex: 2, progressKm: 30, totalKm: 180 });
  });

  it('出発地に戻ったら1周。次の周へ進む', () => {
    const result = advanceTravel(start, route, 360);
    expect(result.arrivals.map((a) => [a.capitalId, a.lap])).toEqual([
      ['b', 1],
      ['c', 1],
      ['a', 1],
    ]);
    expect(result.completedLaps).toEqual([1]);
    expect(result.state).toEqual({ ...start, lap: 2, fromIndex: 0, progressKm: 10, totalKm: 360 });
  });

  it('何周分もまとめて進んでも、すべて数える', () => {
    const result = advanceTravel(start, route, 350 * 3);
    expect(result.arrivals).toHaveLength(9);
    expect(result.completedLaps).toEqual([1, 2, 3]);
    expect(result.state.lap).toBe(4);
    expect(result.state.totalKm).toBe(1050);
  });

  it('周の出発地がルートの先頭でなくても、そこに戻ったら1周', () => {
    const fromB: TravelState = { ...start, lap: 2, fromIndex: 1, lapStartIndex: 1 };
    const result = advanceTravel(fromB, route, 350);
    expect(result.arrivals.map((a) => a.capitalId)).toEqual(['c', 'a', 'b']);
    expect(result.completedLaps).toEqual([2]);
    expect(result.state).toMatchObject({ lap: 3, fromIndex: 1, progressKm: 0, lapStartIndex: 1 });
  });

  it('小数の計算誤差で、到着を取りこぼさない', () => {
    const tiny: RouteFile = {
      ...route,
      segments: [
        { ...route.segments[0]!, km: 0.3 },
        { ...route.segments[1]!, km: 0.3 },
        { ...route.segments[2]!, km: 0.3 },
      ],
    };
    const first = advanceTravel(initialTravelState(tiny), tiny, 0.1);
    const second = advanceTravel(first.state, tiny, 0.2); // 0.1 + 0.2 は 0.30000000000000004
    expect(second.arrivals.map((a) => a.capitalId)).toEqual(['b']);
    expect(second.state.progressKm).toBe(0);
  });

  it('0km（またはマイナス）なら何も変えない', () => {
    expect(advanceTravel(start, route, 0)).toEqual({ state: start, arrivals: [], completedLaps: [] });
    expect(advanceTravel(start, route, -5)).toEqual({ state: start, arrivals: [], completedLaps: [] });
  });

  it('元の状態は書きかえない', () => {
    const before = { ...start };
    advanceTravel(start, route, 200);
    expect(start).toEqual(before);
  });
});

describe('travelPosition（いまどこにいるか）', () => {
  it('出発前は、出発地と次の首都、残りの距離を返す', () => {
    expect(travelPosition(start, route)).toEqual({
      fromId: 'a',
      toId: 'b',
      segmentKm: 100,
      progressKm: 0,
      remainingKm: 100,
      fraction: 0,
      segmentIndex: 0,
    });
  });

  it('区間の途中なら、進んだ割合を返す', () => {
    const state = advanceTravel(start, route, 125).state;
    expect(travelPosition(state, route)).toMatchObject({
      fromId: 'b',
      toId: 'c',
      progressKm: 25,
      remainingKm: 25,
      fraction: 0.5,
      segmentIndex: 1,
    });
  });

  it('最後の区間は、出発地へ戻る区間', () => {
    const state = advanceTravel(start, route, 150).state;
    expect(travelPosition(state, route)).toMatchObject({ fromId: 'c', toId: 'a', remainingKm: 200 });
  });
});

describe('liveTravel（作業中の旅の様子。保存はしない）', () => {
  const MIN = 60 * 1000;
  const speed = GAME_CONFIG.speedKmPerMin;

  it('実働時間の分だけ進んだ位置を返す', () => {
    const live = liveTravel(start, route, MIN);
    expect(live.sessionKm).toBe(speed);
    expect(live.position).toMatchObject({ fromId: 'a', toId: 'b', progressKm: speed, remainingKm: 100 - speed });
    expect(live.arrivals).toEqual([]);
  });

  it('距離は記録と同じく、実働時間を秒で切り捨てて求める', () => {
    expect(liveTravel(start, route, 1999).sessionKm).toBe(distanceKmForActiveSec(1));
  });

  it('作業中に首都を通ったら、次の区間になり、着いた首都も返す', () => {
    const live = liveTravel(start, route, activeMsForDistanceKm(120));
    expect(live.position).toMatchObject({ fromId: 'b', toId: 'c' });
    expect(live.position.progressKm).toBeCloseTo(20, 9);
    expect(live.arrivals.map((a) => a.capitalId)).toEqual(['b']);
  });

  it('保存してある続きから進む', () => {
    const saved = advanceTravel(start, route, 90).state;
    const live = liveTravel(saved, route, activeMsForDistanceKm(20));
    expect(live.position).toMatchObject({ fromId: 'b', toId: 'c' });
    expect(live.position.progressKm).toBeCloseTo(10, 9);
  });
});

describe('minutesToArrival（到着まであと何分）', () => {
  const speed = GAME_CONFIG.speedKmPerMin;

  it('残りの距離を分速で割り、切り上げる', () => {
    expect(minutesToArrival(speed * 21.5)).toBe(22);
  });

  it('ちょうど割り切れるときは、そのまま', () => {
    expect(minutesToArrival(speed * 3)).toBe(3);
  });

  it('残り0なら0', () => {
    expect(minutesToArrival(0)).toBe(0);
  });
});

describe('arrivalEtaAt（到着予想時刻）', () => {
  it('今の時刻に、残りの距離を進むのにかかる実働時間を足す', () => {
    const now = new Date(2026, 11, 4, 14, 0).getTime();
    expect(arrivalEtaAt(now, GAME_CONFIG.speedKmPerMin * 30)).toBe(now + 30 * 60 * 1000);
  });
});
