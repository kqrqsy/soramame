import { describe, expect, it } from 'vitest';
import {
  auraScale,
  canZoomIn,
  canZoomOut,
  characterScale,
  DEFAULT_MAP_ZOOM,
  graticuleStep,
  isMapZoomLevel,
  MAP_ZOOM_LABELS,
  MAP_ZOOM_LEVELS,
  nearestCapital,
  needsRecenter,
  zoomIn,
  zoomOut,
  zoomProjection,
} from './mapZoom';
import { GAME_CONFIG } from '../config/gameConfig';
import { MAP_HEIGHT, MAP_WIDTH, segmentProjection } from './mapView';

describe('地図の段階（SPEC §13.2）', () => {
  it('段階は近い順に「近く・区間・広く・世界」の4つ。最初は「区間」', () => {
    expect(MAP_ZOOM_LEVELS.map((level) => MAP_ZOOM_LABELS[level])).toEqual(['近く', '区間', '広く', '世界']);
    expect(DEFAULT_MAP_ZOOM).toBe('segment');
  });

  it('＋で1つ近く、－で1つ広くする', () => {
    expect(zoomIn('segment')).toBe('close');
    expect(zoomIn('world')).toBe('wide');
    expect(zoomOut('segment')).toBe('wide');
    expect(zoomOut('close')).toBe('segment');
  });

  it('いちばん近い段階では＋、いちばん広い段階では－を押せない（押しても変わらない）', () => {
    expect(canZoomIn('close')).toBe(false);
    expect(zoomIn('close')).toBe('close');
    expect(canZoomOut('world')).toBe(false);
    expect(zoomOut('world')).toBe('world');
    expect(canZoomIn('segment')).toBe(true);
    expect(canZoomOut('segment')).toBe(true);
  });

  it('保存した値が段階でなければ、段階とみなさない（区間に戻すため）', () => {
    expect(isMapZoomLevel('wide')).toBe(true);
    expect(isMapZoomLevel('zoom-3')).toBe(false);
    expect(isMapZoomLevel(2)).toBe(false);
    expect(isMapZoomLevel(undefined)).toBe(false);
  });
});

describe('段階ごとの大きさ・経緯線', () => {
  it('キャラの丸は「近く」で1.5倍、「世界」で0.7倍、ほかは1倍', () => {
    expect(characterScale('close')).toBe(1.5);
    expect(characterScale('segment')).toBe(1);
    expect(characterScale('wide')).toBe(1);
    expect(characterScale('world')).toBe(0.7);
  });

  it('オーラは「近く」だけ1.5倍', () => {
    expect(auraScale('close')).toBe(1.5);
    expect(auraScale('segment')).toBe(1);
    expect(auraScale('world')).toBe(1);
  });

  it('経緯線は、近く0.5度・区間10度・広く10度・世界30度ごと', () => {
    expect(graticuleStep('close')).toBe(0.5);
    expect(graticuleStep('segment')).toBe(10);
    expect(graticuleStep('wide')).toBe(10);
    expect(graticuleStep('world')).toBe(30);
  });
});

describe('needsRecenter（キャラが地図の端に近づいたら描き直す）', () => {
  // 地図は 360×240。端から20%（横72・縦48）の内側に入ったら描き直す
  it('真ん中あたりなら描き直さない', () => {
    expect(needsRecenter({ x: 180, y: 120 }, 0.2)).toBe(false);
    expect(needsRecenter({ x: 72, y: 48 }, 0.2)).toBe(false);
  });

  it('端から20%の内側（端に近いところ）に入ったら描き直す', () => {
    expect(needsRecenter({ x: 71, y: 120 }, 0.2)).toBe(true);
    expect(needsRecenter({ x: 289, y: 120 }, 0.2)).toBe(true);
    expect(needsRecenter({ x: 180, y: 47 }, 0.2)).toBe(true);
    expect(needsRecenter({ x: 180, y: 193 }, 0.2)).toBe(true);
  });

  it('地図に描けない位置（null）なら描き直す', () => {
    expect(needsRecenter(null, 0.2)).toBe(true);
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

describe('zoomProjection（段階ごとの地図の投影）', () => {
  const tokyo = { lat: 35.6895, lon: 139.69171 };
  const seoul = { lat: 37.566, lon: 126.9784 };
  // キャラがいるところ（東京とソウルの間）
  const here = { lat: 36.8, lon: 133 };

  function xy(level: Parameters<typeof zoomProjection>[0], p: { lat: number; lon: number }) {
    const point = zoomProjection(level, tokyo, seoul, here)([p.lon, p.lat]);
    if (!point) throw new Error('地図に描けない位置');
    return { x: point[0], y: point[1] };
  }

  it('「区間」は出発地と次の首都が収まる地図。右はしのボタンの分だけ右を空ける', () => {
    const expected = segmentProjection(tokyo, seoul, GAME_CONFIG.map.zoom.controlsInsetPx)([tokyo.lon, tokyo.lat]);
    expect([xy('segment', tokyo).x, xy('segment', tokyo).y]).toEqual(expected);
    const pad = GAME_CONFIG.map.paddingPx;
    for (const p of [tokyo, seoul]) {
      expect(xy('segment', p).x).toBeLessThanOrEqual(MAP_WIDTH - pad - GAME_CONFIG.map.zoom.controlsInsetPx + 1);
    }
  });

  it('「近く」「広く」はキャラのいるところが真ん中', () => {
    for (const level of ['close', 'wide'] as const) {
      expect(xy(level, here).x).toBeCloseTo(MAP_WIDTH / 2, 6);
      expect(xy(level, here).y).toBeCloseTo(MAP_HEIGHT / 2, 6);
    }
  });

  it('「近く」のほうが「広く」より大きく映す（東京が真ん中から遠い）', () => {
    expect(Math.abs(xy('close', tokyo).x - MAP_WIDTH / 2)).toBeGreaterThan(Math.abs(xy('wide', tokyo).x - MAP_WIDTH / 2));
  });

  it('「世界」はキャラのいる経度が横の真ん中', () => {
    expect(xy('world', { lat: 0, lon: here.lon }).x).toBeCloseTo(MAP_WIDTH / 2, 6);
  });
});

describe('地図の縦の長さを変えられる（作業中の地図を画面いっぱいに広げる。DESIGN.md §4.3）', () => {
  const tokyo = { lat: 35.6895, lon: 139.69171 };
  const seoul = { lat: 37.566, lon: 126.9784 };
  const here = { lat: 36.8, lon: 133 };
  const tall = { width: MAP_WIDTH, height: 480 };

  function xy(level: Parameters<typeof zoomProjection>[0], p: { lat: number; lon: number }) {
    const point = zoomProjection(level, tokyo, seoul, here, tall)([p.lon, p.lat]);
    if (!point) throw new Error('地図に描けない位置');
    return { x: point[0], y: point[1] };
  }

  it('「近く」「広く」は、縦長の地図でもキャラのいるところが真ん中', () => {
    for (const level of ['close', 'wide'] as const) {
      expect(xy(level, here).x).toBeCloseTo(tall.width / 2, 6);
      expect(xy(level, here).y).toBeCloseTo(tall.height / 2, 6);
    }
  });

  it('「区間」は、出発地と次の首都が縦長の地図の余白の内側に収まる', () => {
    const pad = GAME_CONFIG.map.paddingPx;
    for (const p of [tokyo, seoul]) {
      expect(xy('segment', p).y).toBeGreaterThanOrEqual(pad - 1);
      expect(xy('segment', p).y).toBeLessThanOrEqual(tall.height - pad + 1);
    }
  });

  it('「世界」は、縦長の地図の真ん中の高さに赤道が来る', () => {
    expect(xy('world', { lat: 0, lon: here.lon }).y).toBeCloseTo(tall.height / 2, 6);
  });

  it('端に近づいたかは、縦長の地図の高さで決める', () => {
    expect(needsRecenter({ x: 180, y: 200 }, 0.2, tall)).toBe(false);
    expect(needsRecenter({ x: 180, y: 200 }, 0.2)).toBe(true);
    expect(needsRecenter({ x: 180, y: 390 }, 0.2, tall)).toBe(true);
  });
});
