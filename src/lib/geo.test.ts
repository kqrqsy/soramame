import { describe, expect, it } from 'vitest';
import { crossesAntimeridian, crossesEquator, EARTH_RADIUS_KM, greatCircleKm, interpolateGreatCircle } from './geo';

const QUARTER = (Math.PI / 2) * EARTH_RADIUS_KM;

describe('greatCircleKm（2地点間の大圏距離）', () => {
  it('同じ地点なら0', () => {
    expect(greatCircleKm({ lat: 35, lon: 139 }, { lat: 35, lon: 139 })).toBe(0);
  });

  it('赤道上で経度90度はなれると、地球一周の4分の1', () => {
    expect(greatCircleKm({ lat: 0, lon: 0 }, { lat: 0, lon: 90 })).toBeCloseTo(QUARTER, 6);
  });

  it('赤道から北極までも、地球一周の4分の1', () => {
    expect(greatCircleKm({ lat: 0, lon: 0 }, { lat: 90, lon: 0 })).toBeCloseTo(QUARTER, 6);
  });

  it('180度経線をまたいでも、近い側の距離になる', () => {
    expect(greatCircleKm({ lat: 0, lon: 179 }, { lat: 0, lon: -179 })).toBeCloseTo((QUARTER * 2) / 90, 6);
  });

  it('行きと帰りで同じ距離', () => {
    const a = { lat: 35.6895, lon: 139.69171 };
    const b = { lat: -8.55861, lon: 125.57361 };
    expect(greatCircleKm(a, b)).toBeCloseTo(greatCircleKm(b, a), 9);
  });
});

describe('interpolateGreatCircle（大圏航路の途中の地点）', () => {
  it('割合0は出発地、1は到着地', () => {
    const a = { lat: 10, lon: 20 };
    const b = { lat: -30, lon: 100 };
    const start = interpolateGreatCircle(a, b, 0);
    const end = interpolateGreatCircle(a, b, 1);
    expect(start.lat).toBeCloseTo(10, 9);
    expect(start.lon).toBeCloseTo(20, 9);
    expect(end.lat).toBeCloseTo(-30, 9);
    expect(end.lon).toBeCloseTo(100, 9);
  });

  it('赤道上のちょうど真ん中', () => {
    const mid = interpolateGreatCircle({ lat: 0, lon: 0 }, { lat: 0, lon: 90 }, 0.5);
    expect(mid.lat).toBeCloseTo(0, 9);
    expect(mid.lon).toBeCloseTo(45, 9);
  });

  it('180度経線をまたぐ航路の真ん中は、経度180度', () => {
    const mid = interpolateGreatCircle({ lat: 0, lon: 170 }, { lat: 0, lon: -170 }, 0.5);
    expect(Math.abs(mid.lon)).toBeCloseTo(180, 9);
  });

  it('途中の地点は、出発地からの距離が「全体×割合」になる', () => {
    const a = { lat: 35.6895, lon: 139.69171 };
    const b = { lat: 37.566, lon: 126.9784 };
    const p = interpolateGreatCircle(a, b, 0.3);
    expect(greatCircleKm(a, p)).toBeCloseTo(greatCircleKm(a, b) * 0.3, 6);
  });
});

describe('crossesEquator（赤道を通るか）', () => {
  it('北半球から南半球へ行くと通る', () => {
    expect(crossesEquator({ lat: 1.3, lon: 103.8 }, { lat: -6.2, lon: 106.8 })).toBe(true);
  });

  it('南半球から北半球へ行っても通る', () => {
    expect(crossesEquator({ lat: -8.5, lon: 125.6 }, { lat: 14.6, lon: 121 })).toBe(true);
  });

  it('北半球の中だけなら通らない', () => {
    expect(crossesEquator({ lat: 35.7, lon: 139.7 }, { lat: 1.3, lon: 103.8 })).toBe(false);
  });

  it('南半球の中だけなら通らない', () => {
    expect(crossesEquator({ lat: -6.2, lon: 106.8 }, { lat: -8.5, lon: 125.6 })).toBe(false);
  });
});

describe('crossesAntimeridian（180度経線を通るか）', () => {
  it('東経170度から西経170度へ行くと通る', () => {
    expect(crossesAntimeridian({ lat: 0, lon: 170 }, { lat: 0, lon: -170 })).toBe(true);
  });

  it('西経から東経へ、太平洋側を通るときも通る', () => {
    expect(crossesAntimeridian({ lat: -20, lon: -100 }, { lat: -30, lon: 100 })).toBe(true);
  });

  it('経度0度の側（大西洋・アフリカ側）を通るときは通らない', () => {
    expect(crossesAntimeridian({ lat: 0, lon: -80 }, { lat: 0, lon: 80 })).toBe(false);
  });

  it('アジアの中の移動では通らない', () => {
    expect(crossesAntimeridian({ lat: 35.7, lon: 139.7 }, { lat: 47.9, lon: 106.9 })).toBe(false);
  });
});
