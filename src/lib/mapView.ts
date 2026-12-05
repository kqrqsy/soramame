/**
 * 地図の大きさと、図鑑の世界地図の投影（SPEC §11・§13）。
 * 作業中の地図を指で動かす計算は lib/mapGesture.ts。
 * 地図はメルカトル図法（北が上）。大圏航路は、地図の上では曲線になる（SPEC §5.3）。
 */
import { geoMercator, geoNaturalEarth1, type GeoProjection } from 'd3-geo';
import type { LatLon } from './geo';

/** 地図の大きさ（SVG の座標。画面の幅に合わせて拡大・縮小して表示する） */
export const MAP_WIDTH = 360;
export const MAP_HEIGHT = 240;

/**
 * 地図の大きさ（SVG の座標）。横はいつも MAP_WIDTH で、縦は画面に合わせて変える
 * （作業中の地図は、画面いっぱいに広げる。DESIGN.md §4.3）
 */
export interface MapSize {
  width: number;
  height: number;
}

/** ふつうの地図の大きさ（横長 3:2） */
export const DEFAULT_MAP_SIZE: MapSize = { width: MAP_WIDTH, height: MAP_HEIGHT };

/** d3-geo に渡す形（[経度, 緯度]） */
export function toLonLat(p: LatLon): [number, number] {
  return [p.lon, p.lat];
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
