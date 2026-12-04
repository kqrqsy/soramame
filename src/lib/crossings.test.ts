import { describe, expect, it } from 'vitest';
import { capitalById, ROUTE } from '../data/world';
import type { RouteFile } from '../data/types';
import { crossingsDuring, routeCrossingPoints, type CrossingPoint } from './crossings';
import { crossesAntimeridian, crossesEquator, greatCircleKm, interpolateGreatCircle, type LatLon } from './geo';
import { initialTravelState } from './travel';

/** テスト用のルート：太平洋をぐるっと回る（a →赤道→ b →180度経線→ c →180度経線・赤道→ a） */
const coords: Record<string, LatLon> = {
  a: { lat: 10, lon: 160 },
  b: { lat: -10, lon: 170 },
  c: { lat: -10, lon: -170 },
};
const ids = ['a', 'b', 'c'];
const route: RouteFile = {
  id: 'pacific-test',
  description: '',
  stops: ids,
  segments: ids.map((from, i) => {
    const to = ids[(i + 1) % ids.length]!;
    const [p, q] = [coords[from]!, coords[to]!];
    return { from, to, km: greatCircleKm(p, q), crossesEquator: crossesEquator(p, q), crossesAntimeridian: crossesAntimeridian(p, q) };
  }),
  totalKm: 0,
};
route.totalKm = route.segments.reduce((sum, s) => sum + s.km, 0);

const points = routeCrossingPoints(route, (id) => coords[id]);

describe('routeCrossingPoints（ルートの中で、赤道・180度経線を通る地点）', () => {
  it('区間の印（crossesEquator・crossesAntimeridian）と同じ数だけ見つける', () => {
    expect(points.map((p) => [p.kind, p.segmentIndex])).toEqual([
      ['equator', 0],
      ['antimeridian', 1],
      ['antimeridian', 2],
      ['equator', 2],
    ]);
  });

  it('見つけた地点は、ちょうど赤道・180度経線の上にある', () => {
    for (const p of points) {
      const seg = route.segments[p.segmentIndex]!;
      expect(p.kmIntoSegment).toBeGreaterThan(0);
      expect(p.kmIntoSegment).toBeLessThan(seg.km);
      const here = interpolateGreatCircle(coords[seg.from]!, coords[seg.to]!, p.kmIntoSegment / seg.km);
      if (p.kind === 'equator') expect(Math.abs(here.lat)).toBeLessThan(1e-6);
      else expect(180 - Math.abs(here.lon)).toBeLessThan(1e-6);
    }
  });

  it('同じ区間の中では、出発地に近い順に並ぶ', () => {
    const inLast = points.filter((p) => p.segmentIndex === 2);
    expect(inLast[0]!.kmIntoSegment).toBeLessThan(inLast[1]!.kmIntoSegment);
  });

  it('アプリのルート（world-1）では、赤道・180度経線を通る区間の印と一致する（SPEC §5.4：赤道14回・180度経線2回）', () => {
    const real = routeCrossingPoints(ROUTE, (id) => capitalById(id));
    const equator = ROUTE.segments.flatMap((s, i) => (s.crossesEquator ? [i] : []));
    const antimeridian = ROUTE.segments.flatMap((s, i) => (s.crossesAntimeridian ? [i] : []));
    expect(real.filter((p) => p.kind === 'equator').map((p) => p.segmentIndex)).toEqual(equator);
    expect(real.filter((p) => p.kind === 'antimeridian').map((p) => p.segmentIndex)).toEqual(antimeridian);
    expect(equator).toHaveLength(14);
    expect(antimeridian).toHaveLength(2);
  });
});

describe('crossingsDuring（作業で進んだあいだに通った地点）', () => {
  const start = initialTravelState(route);
  const first = points[0]!;

  it('まだ手前なら、通っていない', () => {
    expect(crossingsDuring(start, route, first.kmIntoSegment - 1, points)).toEqual([]);
  });

  it('地点をこえたら通った。何km進んだところで通ったかも返す', () => {
    const result = crossingsDuring(start, route, first.kmIntoSegment + 1, points);
    expect(result).toHaveLength(1);
    expect(result[0]!.kind).toBe('equator');
    expect(result[0]!.kmIntoAdvance).toBeCloseTo(first.kmIntoSegment, 6);
  });

  it('ちょうど地点まで進んだら通ったとし、次に進んだときにもう一度は数えない', () => {
    expect(crossingsDuring(start, route, first.kmIntoSegment, points)).toHaveLength(1);
    const there = { ...start, progressKm: first.kmIntoSegment, totalKm: first.kmIntoSegment };
    expect(crossingsDuring(there, route, 10, points)).toEqual([]);
  });

  it('閉じている間に何区間も進んでいても、通った順にすべて返す（1周をこえても数える）', () => {
    const result = crossingsDuring(start, route, route.totalKm + first.kmIntoSegment + 1, points);
    expect(result.map((c) => c.kind)).toEqual(['equator', 'antimeridian', 'antimeridian', 'equator', 'equator']);
    const kms = result.map((c) => c.kmIntoAdvance);
    expect([...kms].sort((x, y) => x - y)).toEqual(kms);
    expect(kms[4]).toBeCloseTo(route.totalKm + first.kmIntoSegment, 6);
  });

  it('区間の途中から始めても、その先の地点だけを数える', () => {
    const seg2Points: CrossingPoint[] = points.filter((p) => p.segmentIndex === 2);
    const mid = { ...start, fromIndex: 2, progressKm: (seg2Points[0]!.kmIntoSegment + seg2Points[1]!.kmIntoSegment) / 2 };
    const result = crossingsDuring(mid, route, route.segments[2]!.km - mid.progressKm, points);
    expect(result.map((c) => c.kind)).toEqual(['equator']);
  });

  it('進まないときは何もしない', () => {
    expect(crossingsDuring(start, route, 0, points)).toEqual([]);
  });
});
