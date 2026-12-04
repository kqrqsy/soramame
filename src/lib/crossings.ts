/**
 * 赤道・180度経線の通過判定（SPEC §17 の実績「赤道を通過」「日付変更線越え」に使う）。
 * ルートのどの区間の、出発地から何kmのところで通るかを先に求めておき、
 * 作業で進んだ距離の中にその地点が入っていれば「通った」とする。
 * アプリを閉じている間に何区間も進んでいても、通った地点をすべて順番に返す。
 */
import type { RouteFile } from '../data/types';
import { crossesAntimeridian, crossesEquator, interpolateGreatCircle, type LatLon } from './geo';
import { ARRIVAL_EPSILON_KM, type TravelState } from './travel';

export type CrossingKind = 'equator' | 'antimeridian';

/** ルートの中で、赤道・180度経線を通る地点 */
export interface CrossingPoint {
  kind: CrossingKind;
  /** どの区間か（route.segments の番号） */
  segmentIndex: number;
  /** 区間の出発地から何kmのところか */
  kmIntoSegment: number;
}

/** 作業で進んだあいだに通った地点 */
export interface Crossing {
  kind: CrossingKind;
  /** 今回進んだ距離のうち、何km進んだところで通ったか（通った時刻を求めるのに使う） */
  kmIntoAdvance: number;
}

/** 二分法をくり返す回数（区間の長さの 2^-50 まで細かくする） */
const BISECTION_STEPS = 50;

/**
 * 区間の中で、出発地からそこまでの間に「通った」となる最初の割合（0〜1）を求める。
 * 大圏航路（半周より短い）は、赤道・180度経線をそれぞれ高々1回しか通らないので、
 * 「出発地から途中の地点までに通ったか」は、途中の地点を先へ動かすと、通っていない → 通った と1回だけ変わる。
 */
function firstFraction(a: LatLon, b: LatLon, crosses: (p: LatLon, q: LatLon) => boolean): number {
  let low = 0;
  let high = 1;
  for (let i = 0; i < BISECTION_STEPS; i++) {
    const mid = (low + high) / 2;
    if (crosses(a, interpolateGreatCircle(a, b, mid))) high = mid;
    else low = mid;
  }
  return (low + high) / 2;
}

/**
 * ルートの中の、赤道・180度経線を通る地点の一覧（区間の順、同じ区間の中は出発地に近い順）。
 * どの区間が通るかは、ルートのデータの印（crossesEquator・crossesAntimeridian）で決める。
 * coordsOf は首都IDから座標を返す関数（見つからない区間は飛ばす）。
 */
export function routeCrossingPoints(route: RouteFile, coordsOf: (id: string) => LatLon | undefined): CrossingPoint[] {
  const points: CrossingPoint[] = [];
  route.segments.forEach((segment, segmentIndex) => {
    const a = coordsOf(segment.from);
    const b = coordsOf(segment.to);
    if (!a || !b) return;
    const found: CrossingPoint[] = [];
    if (segment.crossesEquator) {
      found.push({ kind: 'equator', segmentIndex, kmIntoSegment: firstFraction(a, b, crossesEquator) * segment.km });
    }
    if (segment.crossesAntimeridian) {
      found.push({ kind: 'antimeridian', segmentIndex, kmIntoSegment: firstFraction(a, b, crossesAntimeridian) * segment.km });
    }
    points.push(...found.sort((p, q) => p.kmIntoSegment - q.kmIntoSegment));
  });
  return points;
}

/**
 * state から km 進むあいだに通った地点（通った順）。
 * 地点ちょうどまで進んだときは「通った」とし、その地点から先へ進むときは数えない。
 * 進み方は travel.ts の advanceTravel と同じ（区間を進み切ったら次の区間へ）。
 */
export function crossingsDuring(
  state: Pick<TravelState, 'fromIndex' | 'progressKm'>,
  route: RouteFile,
  km: number,
  points: ReadonlyArray<CrossingPoint>,
): Crossing[] {
  if (!(km > 0) || points.length === 0 || route.stops.length < 2 || !(route.totalKm > ARRIVAL_EPSILON_KM)) return [];

  const bySegment = new Map<number, CrossingPoint[]>();
  for (const p of points) bySegment.set(p.segmentIndex, [...(bySegment.get(p.segmentIndex) ?? []), p]);

  const result: Crossing[] = [];
  let { fromIndex, progressKm } = state;
  let remaining = km;
  let used = 0;
  for (;;) {
    const segmentKm = route.segments[fromIndex]!.km;
    const toGo = segmentKm - progressKm;
    const stopsInside = remaining < toGo - ARRIVAL_EPSILON_KM;
    const endKm = stopsInside ? progressKm + remaining : segmentKm;
    for (const p of bySegment.get(fromIndex) ?? []) {
      if (p.kmIntoSegment > progressKm && p.kmIntoSegment <= endKm) {
        result.push({ kind: p.kind, kmIntoAdvance: used + (p.kmIntoSegment - progressKm) });
      }
    }
    if (stopsInside) break;
    used += toGo;
    remaining -= toGo;
    fromIndex = (fromIndex + 1) % route.stops.length;
    progressKm = 0;
  }
  return result;
}
