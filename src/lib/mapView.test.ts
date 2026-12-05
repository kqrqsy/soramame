import { geoPath, type GeoProjection } from 'd3-geo';
import { describe, expect, it } from 'vitest';
import { overviewProjection, worldProjection } from './mapView';

const tokyo = { lat: 35.6895, lon: 139.69171 };
const seoul = { lat: 37.566, lon: 126.9784 };
const kualaLumpur = { lat: 3.1412, lon: 101.68653 };
const singapore = { lat: 1.28967, lon: 103.85007 };

/** 地図の上の位置（ピクセル）にする */
function project(projection: GeoProjection, p: { lat: number; lon: number }) {
  const xy = projection([p.lon, p.lat]);
  if (!xy) throw new Error('地図に描けない位置');
  return { x: xy[0], y: xy[1] };
}

describe('overviewProjection（図鑑の地図：ルートの首都がすべて入る範囲）', () => {
  const points = [tokyo, seoul, kualaLumpur, singapore, { lat: 47.90771, lon: 106.88324 }, { lat: 28.63576, lon: 77.22445 }];

  it('どの首都も、余白の内側に入る', () => {
    const projection = overviewProjection(points, 360, 260, 16);
    for (const p of points) {
      const { x, y } = project(projection, p);
      expect(x).toBeGreaterThanOrEqual(16 - 0.5);
      expect(x).toBeLessThanOrEqual(360 - 16 + 0.5);
      expect(y).toBeGreaterThanOrEqual(16 - 0.5);
      expect(y).toBeLessThanOrEqual(260 - 16 + 0.5);
    }
  });

  it('北が上（緯度が高いほど上に描く）', () => {
    const projection = overviewProjection(points, 360, 260, 16);
    expect(project(projection, seoul).y).toBeLessThan(project(projection, singapore).y);
  });
});

describe('worldProjection（図鑑の地図：世界全体）', () => {
  it('地球全体が、地図の中に収まる', () => {
    const projection = worldProjection(360, 190);
    const [[x0, y0], [x1, y1]] = geoPath(projection).bounds({ type: 'Sphere' });
    expect(x0).toBeGreaterThanOrEqual(-0.5);
    expect(y0).toBeGreaterThanOrEqual(-0.5);
    expect(x1).toBeLessThanOrEqual(360.5);
    expect(y1).toBeLessThanOrEqual(190.5);
  });
});
