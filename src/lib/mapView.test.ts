import { describe, expect, it } from 'vitest';
import { GAME_CONFIG } from '../config/gameConfig';
import { greatCircleKm } from './geo';
import { MAP_HEIGHT, MAP_WIDTH, segmentProjection } from './mapView';

const tokyo = { lat: 35.6895, lon: 139.69171 };
const seoul = { lat: 37.566, lon: 126.9784 };
const kualaLumpur = { lat: 3.1412, lon: 101.68653 };
const singapore = { lat: 1.28967, lon: 103.85007 };

const pad = GAME_CONFIG.map.paddingPx;

/** 地図の上の位置（ピクセル）にする */
function project(projection: ReturnType<typeof segmentProjection>, p: { lat: number; lon: number }) {
  const xy = projection([p.lon, p.lat]);
  if (!xy) throw new Error('地図に描けない位置');
  return { x: xy[0], y: xy[1] };
}

function insidePadding({ x, y }: { x: number; y: number }) {
  return x >= pad - 1 && x <= MAP_WIDTH - pad + 1 && y >= pad - 1 && y <= MAP_HEIGHT - pad + 1;
}

describe('segmentProjection（今の区間に合わせた地図）', () => {
  it('出発地と次の首都が、余白の内側に収まる', () => {
    const projection = segmentProjection(tokyo, seoul);
    expect(insidePadding(project(projection, tokyo))).toBe(true);
    expect(insidePadding(project(projection, seoul))).toBe(true);
  });

  it('区間が地図いっぱいに広がる（どちらかの向きで、余白の内側の半分以上）', () => {
    const projection = segmentProjection(tokyo, seoul);
    const a = project(projection, tokyo);
    const b = project(projection, seoul);
    const spanX = Math.abs(a.x - b.x) / (MAP_WIDTH - 2 * pad);
    const spanY = Math.abs(a.y - b.y) / (MAP_HEIGHT - 2 * pad);
    expect(Math.max(spanX, spanY)).toBeGreaterThan(0.5);
  });

  it('短い区間では拡大しすぎない（決めた半径の範囲は映す）', () => {
    expect(greatCircleKm(kualaLumpur, singapore)).toBeLessThan(400);
    const projection = segmentProjection(kualaLumpur, singapore);
    const a = project(projection, kualaLumpur);
    const b = project(projection, singapore);
    expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeLessThan((MAP_HEIGHT - 2 * pad) * 0.6);
  });

  it('180度経線をまたぐ区間でも、両方の首都が地図に収まる', () => {
    const fiji = { lat: -18.14, lon: 178.44 };
    const samoa = { lat: -13.83, lon: -171.76 };
    const projection = segmentProjection(fiji, samoa);
    expect(insidePadding(project(projection, fiji))).toBe(true);
    expect(insidePadding(project(projection, samoa))).toBe(true);
  });

  it('北が上になる（北にある首都ほど上に描かれる）', () => {
    const projection = segmentProjection(kualaLumpur, seoul);
    expect(project(projection, seoul).y).toBeLessThan(project(projection, kualaLumpur).y);
  });
});
