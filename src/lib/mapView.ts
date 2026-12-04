/**
 * 作業中の2D地図の計算（SPEC §13）。
 * いまの区間（出発地と次の首都）が画面に収まるように、地図の向きと大きさを決める。
 * 地図はメルカトル図法（北が上）。大圏航路は、地図の上では曲線になる（SPEC §5.3）。
 */
import { geoCircle, geoMercator, geoNaturalEarth1, type GeoProjection } from 'd3-geo';
import { GAME_CONFIG } from '../config/gameConfig';
import { EARTH_RADIUS_KM, interpolateGreatCircle, type LatLon } from './geo';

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

/** 地図の外にはみ出す部分を、描く前に切り取る範囲 */
function extentOf(size: MapSize): [[number, number], [number, number]] {
  return [
    [0, 0],
    [size.width, size.height],
  ];
}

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
 * - rightInset：右に余分に空ける幅（地図の右はしのボタンに、首都が隠れないように）
 */
export function segmentProjection(from: LatLon, to: LatLon, rightInset = 0, size: MapSize = DEFAULT_MAP_SIZE): GeoProjection {
  const { paddingPx, minRadiusDeg } = GAME_CONFIG.map;
  const mid = interpolateGreatCircle(from, to, 0.5);
  const minArea = geoCircle().center(toLonLat(mid)).radius(minRadiusDeg)();

  return geoMercator()
    .rotate([-mid.lon, 0])
    .fitExtent(
      [
        [paddingPx, paddingPx],
        [size.width - paddingPx - rightInset, size.height - paddingPx],
      ],
      {
        type: 'GeometryCollection',
        geometries: [{ type: 'LineString', coordinates: [toLonLat(from), toLonLat(to)] }, minArea],
      },
    )
    .clipExtent(extentOf(size));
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

/**
 * 「近く」「広く」の地図の投影（SPEC §13.2）。center を地図の真ん中にし、地図の横幅が widthKm になるように拡大する。
 * メルカトル図法（北が上）。横幅は、center の緯度で、緯線に沿って測った距離
 */
export function centeredProjection(center: LatLon, widthKm: number, size: MapSize = DEFAULT_MAP_SIZE): GeoProjection {
  // メルカトル図法では、経度1ラジアンが scale になる。center の緯度での、経度1ラジアンの距離は「地球の半径 × cos(緯度)」
  const kmPerRadian = EARTH_RADIUS_KM * Math.cos((center.lat * Math.PI) / 180);
  return geoMercator()
    .rotate([-center.lon, 0])
    .center([0, center.lat])
    .scale((size.width * kmPerRadian) / widthKm)
    .translate([size.width / 2, size.height / 2])
    .clipExtent(extentOf(size));
}

/** 「世界」の地図の投影（SPEC §13.2）。地球全体が入るように縮め、centerLon の経度を真ん中にする（ナチュラルアース図法） */
export function worldViewProjection(centerLon: number, size: MapSize = DEFAULT_MAP_SIZE): GeoProjection {
  return geoNaturalEarth1()
    .rotate([-centerLon, 0])
    .fitExtent(extentOf(size), { type: 'Sphere' })
    .clipExtent(extentOf(size));
}
