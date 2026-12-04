/**
 * 作業中の地図の拡大・縮小（SPEC §13.2）。
 * 段階は近い順に「近く・区間・広く・世界」。地図の上の「＋」「－」で1つずつ切り替える。
 * 数字（横幅・倍率など）は gameConfig.ts の map.zoom
 */
import { GAME_CONFIG } from '../config/gameConfig';
import { MAP_HEIGHT, MAP_WIDTH } from './mapView';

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
export function needsRecenter(point: { x: number; y: number } | null, margin: number): boolean {
  if (!point) return true;
  const mx = MAP_WIDTH * margin;
  const my = MAP_HEIGHT * margin;
  return point.x < mx || point.x > MAP_WIDTH - mx || point.y < my || point.y > MAP_HEIGHT - my;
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
