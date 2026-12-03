/**
 * 周回ルートを作る計算（SPEC §5.2）
 * 最近傍法で最初のルートを作り、2-opt法で短くする。
 * 地点は番号（0, 1, 2…）で表し、dist[i][j] は地点iから地点jまでの距離。
 * アプリの中では使わない（開発用スクリプト専用）。
 */

/** 2-opt法で「短くなった」とみなす最小の差（計算誤差で同じ入れ替えをくり返さないため） */
const IMPROVEMENT_EPSILON = 1e-9;

/** 周回ルートの長さ（最後の地点から最初の地点へ戻る分も含む） */
export function tourLength(tour: ReadonlyArray<number>, dist: ReadonlyArray<ReadonlyArray<number>>): number {
  let total = 0;
  for (let i = 0; i < tour.length; i++) {
    total += dist[tour[i]!]![tour[(i + 1) % tour.length]!]!;
  }
  return total;
}

/** 最近傍法：出発地から、いちばん近い未訪問の地点へ順に進む */
export function nearestNeighborTour(dist: ReadonlyArray<ReadonlyArray<number>>, start: number): number[] {
  const n = dist.length;
  const visited = new Set<number>([start]);
  const tour = [start];
  let current = start;
  while (tour.length < n) {
    let best = -1;
    for (let j = 0; j < n; j++) {
      if (visited.has(j)) continue;
      if (best < 0 || dist[current]![j]! < dist[current]![best]!) best = j;
    }
    visited.add(best);
    tour.push(best);
    current = best;
  }
  return tour;
}

/**
 * 2-opt法：ルートの一部を逆順にして短くなるなら入れ替える。短くならなくなるまでくり返す。
 * 先頭（出発地）は動かさない。
 */
export function twoOpt(tour: ReadonlyArray<number>, dist: ReadonlyArray<ReadonlyArray<number>>): number[] {
  const t = [...tour];
  const n = t.length;
  const d = (a: number, b: number) => dist[t[a]!]![t[b]!]!;

  let improved = true;
  while (improved) {
    improved = false;
    for (let i = 1; i < n - 1; i++) {
      for (let k = i + 1; k < n; k++) {
        const next = (k + 1) % n;
        const before = d(i - 1, i) + d(k, next);
        const after = d(i - 1, k) + d(i, next);
        if (after < before - IMPROVEMENT_EPSILON) {
          // i〜k の間を逆順にする
          const reversed = t.slice(i, k + 1).reverse();
          t.splice(i, reversed.length, ...reversed);
          improved = true;
        }
      }
    }
  }
  return t;
}

/** 出発地から始まる周回ルートを作る（最近傍法 → 2-opt法） */
export function buildClosedTour(dist: ReadonlyArray<ReadonlyArray<number>>, start: number): number[] {
  return twoOpt(nearestNeighborTour(dist, start), dist);
}
