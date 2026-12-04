/**
 * 作業中の地図の拡大・縮小（SPEC §13.2）。
 * 段階は近い順に「近く・区間・広く・世界」。地図の上の「＋」「－」で1つずつ切り替える。
 * 数字（横幅・倍率など）は gameConfig.ts の map.zoom
 */
import type { GeoProjection } from 'd3-geo';
import { GAME_CONFIG } from '../config/gameConfig';
import type { LatLon } from './geo';
import { centeredProjection, DEFAULT_MAP_SIZE, segmentProjection, worldViewProjection, type MapSize } from './mapView';

export type MapZoomLevel = 'close' | 'segment' | 'wide' | 'world';

/** 段階（近い順） */
export const MAP_ZOOM_LEVELS: ReadonlyArray<MapZoomLevel> = ['close', 'segment', 'wide', 'world'];

/** 段階の表示名 */
export const MAP_ZOOM_LABELS: Record<MapZoomLevel, string> = {
  close: '近く',
  segment: '区間',
  wide: '広く',
  world: '世界',
};

/** 最初の段階（いままでと同じ地図） */
export const DEFAULT_MAP_ZOOM: MapZoomLevel = 'segment';

/** 保存してあった値が段階か（古い値・壊れた値なら false） */
export function isMapZoomLevel(value: unknown): value is MapZoomLevel {
  return typeof value === 'string' && (MAP_ZOOM_LEVELS as ReadonlyArray<string>).includes(value);
}

function shift(level: MapZoomLevel, step: -1 | 1): MapZoomLevel {
  const index = MAP_ZOOM_LEVELS.indexOf(level);
  return MAP_ZOOM_LEVELS[Math.min(MAP_ZOOM_LEVELS.length - 1, Math.max(0, index + step))] ?? level;
}

/** 「＋」：1つ近くする（いちばん近ければそのまま） */
export function zoomIn(level: MapZoomLevel): MapZoomLevel {
  return shift(level, -1);
}

/** 「－」：1つ広くする（いちばん広ければそのまま） */
export function zoomOut(level: MapZoomLevel): MapZoomLevel {
  return shift(level, 1);
}

export function canZoomIn(level: MapZoomLevel): boolean {
  return zoomIn(level) !== level;
}

export function canZoomOut(level: MapZoomLevel): boolean {
  return zoomOut(level) !== level;
}

/** 地図の上のキャラの丸を何倍で描くか */
export function characterScale(level: MapZoomLevel): number {
  const { closeScale, worldCharacterScale } = GAME_CONFIG.map.zoom;
  if (level === 'close') return closeScale;
  if (level === 'world') return worldCharacterScale;
  return 1;
}

/** オーラの粒を何倍で描くか（「近く」だけ大きく） */
export function auraScale(level: MapZoomLevel): number {
  return level === 'close' ? GAME_CONFIG.map.zoom.closeScale : 1;
}

/** 経緯線の間隔（度） */
export function graticuleStep(level: MapZoomLevel): number {
  return GAME_CONFIG.map.zoom.graticuleDeg[level];
}

/**
 * キャラの地図の上の位置が、地図の端から margin（横幅・高さの割合）の内側に入ったか。
 * 入ったら、キャラを真ん中にして地図を描き直す。地図に描けない位置（null）のときも描き直す
 */
export function needsRecenter(
  point: { x: number; y: number } | null,
  margin: number,
  size: MapSize = DEFAULT_MAP_SIZE,
): boolean {
  if (!point) return true;
  const mx = size.width * margin;
  const my = size.height * margin;
  return point.x < mx || point.x > size.width - mx || point.y < my || point.y > size.height - my;
}

/** 押したところ（tap）から radius 以内で、いちばん近い首都のID。なければ null */
export function nearestCapital(
  points: ReadonlyArray<{ id: string; x: number; y: number }>,
  tap: { x: number; y: number },
  radius: number,
): string | null {
  let best: string | null = null;
  let bestDistance = radius;
  for (const p of points) {
    const distance = Math.hypot(p.x - tap.x, p.y - tap.y);
    if (distance <= bestDistance) {
      best = p.id;
      bestDistance = distance;
    }
  }
  return best;
}

/**
 * 段階ごとの地図の投影。from・to はいまの区間の出発地と次の首都、center は地図の真ん中にする地点（ふつうはキャラのいるところ）、size は地図の大きさ。
 * - 区間：出発地と次の首都が収まる地図（いままでと同じ。ただし右はしのボタンの分だけ右を空ける）
 * - 近く・広く：center のまわりを、決まった横幅（km）で映す
 * - 世界：地球全体。center の経度を真ん中にする
 */
export function zoomProjection(
  level: MapZoomLevel,
  from: LatLon,
  to: LatLon,
  center: LatLon,
  size: MapSize = DEFAULT_MAP_SIZE,
): GeoProjection {
  const { closeKm, wideKm, controlsInsetPx } = GAME_CONFIG.map.zoom;
  switch (level) {
    case 'close':
      return centeredProjection(center, closeKm, size);
    case 'wide':
      return centeredProjection(center, wideKm, size);
    case 'world':
      return worldViewProjection(center.lon, size);
    case 'segment':
      return segmentProjection(from, to, controlsInsetPx, size);
  }
}
