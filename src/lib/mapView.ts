/**
 * 作業中の2D地図の計算（SPEC §13）。
 * いまの区間（出発地と次の首都）が画面に収まるように、地図の向きと大きさを決める。
 * 地図はメルカトル図法（北が上）。大圏航路は、地図の上では曲線になる（SPEC §5.3）。
 */
import { geoCircle, geoMercator, geoNaturalEarth1, type GeoProjection } from 'd3-geo';
import { GAME_CONFIG } from '../config/gameConfig';
import { interpolateGreatCircle, type LatLon } from './geo';

/** 地図の大きさ（SVG の座標。画面の幅に合わせて拡大・縮小して表示する） */
export const MAP_WIDTH = 360;
export const MAP_HEIGHT = 240;

/** d3-geo に渡す形（[経度, 緯度]） */
export function toLonLat(p: LatLon): [number, number] {
  return [p.lon, p.lat];
}

/**
 * いまの区間に合わせた地図の投影（緯度・経度 → 地図の上の位置）。
 * - 区間の真ん中の経度を地図の中心にする（180度経線をまたぐ区間でも、つながって見える）
 * - 出発地と次の首都が、余白の内側に収まるように拡大する
 * - 短い区間でも、真ん中から minRadiusDeg の範囲は映す
 * - 地図の外にはみ出す部分は、描く前に切り取る（スマホの負担を減らすため）
 */
export function segmentProjection(from: LatLon, to: LatLon): GeoProjection {
  const { paddingPx, minRadiusDeg } = GAME_CONFIG.map;
  const mid = interpolateGreatCircle(from, to, 0.5);
  const minArea = geoCircle().center(toLonLat(mid)).radius(minRadiusDeg)();

  return geoMercator()
    .rotate([-mid.lon, 0])
    .fitExtent(
      [
        [paddingPx, paddingPx],
        [MAP_WIDTH - paddingPx, MAP_HEIGHT - paddingPx],
      ],
      {
        type: 'GeometryCollection',
        geometries: [{ type: 'LineString', coordinates: [toLonLat(from), toLonLat(to)] }, minArea],
      },
    )
    .clipExtent([
      [0, 0],
      [MAP_WIDTH, MAP_HEIGHT],
    ]);
}

/** 経度の平均（180度経線をまたいでも、正しく真ん中になるように、角度として平均する） */
function meanLongitude(points: ReadonlyArray<LatLon>): number {
  let x = 0;
  let y = 0;
  for (const p of points) {
    const rad = (p.lon * Math.PI) / 180;
    x += Math.cos(rad);
    y += Math.sin(rad);
  }
  return (Math.atan2(y, x) * 180) / Math.PI;
}

/**
 * 図鑑の世界地図の「ルートのまわり」の投影（SPEC §11）。ルートの首都がすべて、余白の内側に入るように拡大する。
 * 作業中の地図と同じく、メルカトル図法（北が上）。
 */
export function overviewProjection(points: ReadonlyArray<LatLon>, width: number, height: number, padding: number): GeoProjection {
  return geoMercator()
    .rotate([-meanLongitude(points), 0])
    .fitExtent(
      [
        [padding, padding],
        [width - padding, height - padding],
      ],
      { type: 'MultiPoint', coordinates: points.map(toLonLat) },
    )
    .clipExtent([
      [0, 0],
      [width, height],
    ]);
}

/** 図鑑の世界地図の「世界全体」の投影。地球全体が入るように縮める（ナチュラルアース図法） */
export function worldProjection(width: number, height: number): GeoProjection {
  return geoNaturalEarth1().fitSize([width, height], { type: 'Sphere' });
}
