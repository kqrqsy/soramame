import { describe, expect, it } from 'vitest';
import { buildClosedTour, nearestNeighborTour, tourLength, twoOpt } from './tsp.ts';

/** 平面上の点どうしの距離表（テスト用） */
function matrixOf(points: Array<[number, number]>): number[][] {
  return points.map(([x1, y1]) => points.map(([x2, y2]) => Math.hypot(x2 - x1, y2 - y1)));
}

// 1辺が1の正方形の4つの角
const square = matrixOf([
  [0, 0],
  [1, 0],
  [1, 1],
  [0, 1],
]);

describe('tourLength（周回ルートの長さ）', () => {
  it('最後の地点から最初の地点へ戻る分も含める', () => {
    expect(tourLength([0, 1, 2, 3], square)).toBeCloseTo(4, 9);
  });
});

describe('nearestNeighborTour（最近傍法）', () => {
  it('出発地から、いちばん近い未訪問の地点へ順に進む', () => {
    const line = matrixOf([
      [0, 0],
      [5, 0],
      [1, 0],
      [3, 0],
    ]);
    expect(nearestNeighborTour(line, 0)).toEqual([0, 2, 3, 1]);
  });

  it('すべての地点を1回ずつ回る', () => {
    const tour = nearestNeighborTour(square, 2);
    expect(tour[0]).toBe(2);
    expect([...tour].sort()).toEqual([0, 1, 2, 3]);
  });
});

describe('twoOpt（2-opt法でルートを短くする）', () => {
  it('交差しているルートを、交差しないルートに直す', () => {
    const crossed = [0, 2, 1, 3]; // 対角線が交差する順番
    const improved = twoOpt(crossed, square);
    expect(tourLength(improved, square)).toBeCloseTo(4, 9);
  });

  it('出発地は先頭のまま変えない', () => {
    expect(twoOpt([2, 0, 1, 3], square)[0]).toBe(2);
  });

  it('元より長くはならない', () => {
    const points = matrixOf([
      [0, 0],
      [4, 1],
      [2, 3],
      [5, 5],
      [1, 4],
      [3, 0],
    ]);
    const start = nearestNeighborTour(points, 0);
    expect(tourLength(twoOpt(start, points), points)).toBeLessThanOrEqual(tourLength(start, points) + 1e-9);
  });
});

describe('buildClosedTour（出発地から始まる周回ルートを作る）', () => {
  it('出発地から始まり、すべての地点を1回ずつ含む', () => {
    const tour = buildClosedTour(square, 3);
    expect(tour[0]).toBe(3);
    expect([...tour].sort()).toEqual([0, 1, 2, 3]);
    expect(tourLength(tour, square)).toBeCloseTo(4, 9);
  });

  it('地点が1つだけなら、その地点だけ', () => {
    expect(buildClosedTour([[0]], 0)).toEqual([0]);
  });
});
