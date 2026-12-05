import { describe, expect, it } from 'vitest';
import { GAME_CONFIG } from '../config/gameConfig';
import { EARTH_RADIUS_KM } from './geo';
import {
  applyTransform,
  baseProjection,
  centerTransform,
  constrainTransform,
  fitScale,
  graticuleStepFor,
  invertTransform,
  mapViewReducer,
  nearestCapital,
  panBy,
  parseMapView,
  scaleExtent,
  worldSize,
  zoomAround,
  type MapViewModel,
} from './mapGesture';

const W = 360;
const VIEW = { width: W, height: 540 };
const WORLD = worldSize(W);
const tokyo = { lat: 35.6895, lon: 139.69171 };

describe('基準の地図（メルカトル図法。DESIGN.md §11.2）', () => {
  it('拡大率1で、地球全体の横幅が画面の横幅に入る。縦は南北85度まで', () => {
    const projection = baseProjection(0, W);
    const west = projection([-179.999, 0])!;
    const east = projection([179.999, 0])!;
    expect(west[0]).toBeCloseTo(0, 1);
    expect(east[0]).toBeCloseTo(W, 1);
    const north = projection([0, GAME_CONFIG.map.gesture.maxLatitude])!;
    const south = projection([0, -GAME_CONFIG.map.gesture.maxLatitude])!;
    expect(north[1]).toBeCloseTo(0, 6);
    expect(south[1]).toBeCloseTo(WORLD.height, 6);
  });

  it('区間の真ん中の経度を、地図の横の真ん中にする（180度経線をまたぐ区間もつながる）', () => {
    const projection = baseProjection(178, W);
    expect(projection([178, 0])![0]).toBeCloseTo(W / 2, 6);
    // 180度経線の両側（フィジーとトンガのあたり）が、地図の真ん中の近くに並ぶ
    expect(Math.abs(projection([-175, -18])![0] - projection([178, -18])![0])).toBeLessThan(W / 20);
  });
});

describe('拡大率の範囲（DESIGN.md §11.2）', () => {
  it('いちばん縮小は1（地球全体の横幅が画面の横幅）。いちばん拡大は、画面の横幅が約40km', () => {
    const [min, max] = scaleExtent();
    expect(min).toBe(1);
    expect((2 * Math.PI * EARTH_RADIUS_KM) / max).toBeCloseTo(GAME_CONFIG.map.gesture.maxZoomWidthKm, 6);
  });

  it('ピンチで広げても狭めても、範囲の外に出ない', () => {
    const [min, max] = scaleExtent();
    const start = centerTransform({ x: 100, y: 100 }, 10, VIEW, WORLD);
    expect(zoomAround(start, 1e6, { x: 180, y: 270 }, VIEW, WORLD).k).toBe(max);
    expect(zoomAround(start, 1e-6, { x: 180, y: 270 }, VIEW, WORLD).k).toBe(min);
  });
});

describe('変換（transform）の計算', () => {
  it('applyTransform と invertTransform は逆の計算', () => {
    const t = { k: 4, x: -100, y: 30 };
    const p = { x: 12.5, y: 80 };
    const back = invertTransform(t, applyTransform(t, p));
    expect(back.x).toBeCloseTo(p.x, 9);
    expect(back.y).toBeCloseTo(p.y, 9);
  });

  it('追いかけるときは、キャラが画面の真ん中に来る', () => {
    const point = { x: 250, y: 140 };
    const t = centerTransform(point, 50, VIEW, WORLD);
    const screen = applyTransform(t, point);
    expect(screen.x).toBeCloseTo(VIEW.width / 2, 9);
    expect(screen.y).toBeCloseTo(VIEW.height / 2, 9);
  });

  it('地図の外の何もないところまでは行かない（はしに寄せる）', () => {
    // 拡大率8で、左上のはしをさらに右下へ引っぱっても、地図の左上が画面の左上より内側に入らない
    const t = constrainTransform({ k: 8, x: 500, y: 500 }, VIEW, WORLD);
    expect(t.x).toBe(0);
    expect(t.y).toBe(0);
    const far = constrainTransform({ k: 8, x: -1e6, y: -1e6 }, VIEW, WORLD);
    expect(far.x).toBeCloseTo(VIEW.width - WORLD.width * 8, 9);
    expect(far.y).toBeCloseTo(VIEW.height - WORLD.height * 8, 9);
  });

  it('地図が画面より小さい向きは、真ん中に置く', () => {
    // 拡大率1では、世界の高さ（約360）が画面の高さ（540）より小さいので、上下の真ん中
    const t = constrainTransform({ k: 1, x: 0, y: 0 }, VIEW, WORLD);
    expect(t.y).toBeCloseTo((VIEW.height - WORLD.height) / 2, 9);
  });

  it('ピンチで拡大すると、指の真ん中の場所は動かない', () => {
    const t = { k: 20, x: -3000, y: -1500 };
    const focus = { x: 120, y: 300 };
    const before = invertTransform(t, focus);
    const next = zoomAround(t, 1.5, focus, VIEW, WORLD);
    const after = applyTransform(next, before);
    expect(next.k).toBeCloseTo(30, 9);
    expect(after.x).toBeCloseTo(focus.x, 6);
    expect(after.y).toBeCloseTo(focus.y, 6);
  });

  it('なぞった分だけ動く', () => {
    const t = { k: 20, x: -3000, y: -1500 };
    expect(panBy(t, 15, -8, VIEW, WORLD)).toEqual({ k: 20, x: -2985, y: -1508 });
  });
});

describe('「区間」：出発地と次の首都が入る大きさ（DESIGN.md §11.2）', () => {
  const pad = GAME_CONFIG.map.paddingPx;
  const inset = GAME_CONFIG.map.gesture.controlsInsetPx;

  it('キャラを真ん中にしたまま、出発地と次の首都が余白の内側に入る', () => {
    const center = { x: 200, y: 150 };
    const from = { x: 195, y: 149 };
    const to = { x: 206, y: 153 };
    const k = fitScale(center, [from, to], VIEW);
    const t = centerTransform(center, k, VIEW, WORLD);
    for (const p of [from, to]) {
      const s = applyTransform(t, p);
      expect(s.x).toBeGreaterThanOrEqual(pad - 1e-6);
      expect(s.x).toBeLessThanOrEqual(VIEW.width - pad - inset + 1e-6);
      expect(s.y).toBeGreaterThanOrEqual(pad - 1e-6);
      expect(s.y).toBeLessThanOrEqual(VIEW.height - pad + 1e-6);
    }
    // 右の首都が、右の余白（ボタンの分を含む）にちょうど届く
    expect(applyTransform(t, to).x).toBeCloseTo(VIEW.width - pad - inset, 6);
  });

  it('範囲の外の大きさにはしない', () => {
    const [min, max] = scaleExtent();
    expect(fitScale({ x: 100, y: 100 }, [{ x: 100, y: 100 }], VIEW)).toBe(max);
    expect(fitScale({ x: 0, y: 0 }, [{ x: 360, y: 300 }], VIEW)).toBe(min);
  });
});

describe('経緯線の間隔', () => {
  it('縮小しているほど広く、拡大するほど細かい', () => {
    expect(graticuleStepFor(1)).toBe(15);
    expect(graticuleStepFor(10)).toBe(5);
    expect(graticuleStepFor(100)).toBe(1);
  });
});

describe('追いかける・なぞる・「現在地」（DESIGN.md §11.2）', () => {
  const start: MapViewModel = { k: 30, follow: true, center: tokyo };

  it('なぞったら「追いかける」をやめ、その場所にとどまる', () => {
    const next = mapViewReducer(start, { type: 'pan', center: { lat: 36, lon: 140 } });
    expect(next.follow).toBe(false);
    expect(next.center).toEqual({ lat: 36, lon: 140 });
  });

  it('「現在地」を押すと、「追いかける」に戻る', () => {
    const panned = mapViewReducer(start, { type: 'pan', center: { lat: 36, lon: 140 } });
    expect(mapViewReducer(panned, { type: 'locate' }).follow).toBe(true);
  });

  it('ピンチでは「追いかける」をやめない。拡大率は範囲の中にする', () => {
    const [, max] = scaleExtent();
    const zoomed = mapViewReducer(start, { type: 'zoom', k: 1e9 });
    expect(zoomed.follow).toBe(true);
    expect(zoomed.k).toBe(max);
  });

  it('「区間」を押すと、その大きさにして追いかける', () => {
    const panned = mapViewReducer(start, { type: 'pan', center: { lat: 36, lon: 140 } });
    const fitted = mapViewReducer(panned, { type: 'fit', k: 12 });
    expect(fitted).toMatchObject({ k: 12, follow: true });
  });
});

describe('保存した地図の見え方（settings の mapView）', () => {
  it('拡大率と「追いかける」かどうかを読み直せる', () => {
    expect(parseMapView({ k: 12.5, follow: false })).toEqual({ k: 12.5, follow: false });
  });

  it('おかしな値は読まない（null）。拡大率は範囲の中にする', () => {
    expect(parseMapView('segment')).toBeNull();
    expect(parseMapView({ k: 'a', follow: true })).toBeNull();
    expect(parseMapView({ k: 0, follow: true })).toBeNull();
    expect(parseMapView({ k: 3 })).toBeNull();
    expect(parseMapView({ k: 1e9, follow: true })).toEqual({ k: scaleExtent()[1], follow: true });
  });
});

describe('nearestCapital（押したところにいちばん近い首都）', () => {
  const points = [
    { id: 'a', x: 100, y: 100 },
    { id: 'b', x: 110, y: 100 },
    { id: 'c', x: 300, y: 200 },
  ];

  it('半径の中でいちばん近い首都を選ぶ', () => {
    expect(nearestCapital(points, { x: 103, y: 101 }, 14)).toBe('a');
    expect(nearestCapital(points, { x: 107, y: 99 }, 14)).toBe('b');
    expect(nearestCapital(points, { x: 290, y: 195 }, 14)).toBe('c');
  });

  it('半径の中に首都がなければ null（名前を消す）', () => {
    expect(nearestCapital(points, { x: 200, y: 50 }, 14)).toBeNull();
    expect(nearestCapital([], { x: 100, y: 100 }, 14)).toBeNull();
  });
});
