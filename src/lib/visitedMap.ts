/**
 * 図鑑の世界地図（SPEC §11）：訪れた国を塗りつぶす。
 * 【提案】国の形は、地図のデータ（Natural Earth）のうち「着いた首都の座標を含む形」を塗る。
 * 国コードと地図の国の番号の対応表を別に持たなくてよいので、推測でデータを作らずに済む。
 * 地図の形は細かい海岸線を省いているため、海岸の首都（ストックホルム・リスボンなど）は形の少し外に出ることがある。
 * そのときは、すぐ近く（gameConfig の map.coastSnapKm 以内）にある形のうち、輪郭がいちばん近い形にする（フェーズ9）。
 */
import type { Feature, Position } from 'geojson';
import { geoContains } from 'd3-geo';
import { GAME_CONFIG } from '../config/gameConfig';
import type { LatLon } from './geo';
import { toLonLat } from './mapView';

/** 地球の半径（km） */
const EARTH_RADIUS_KM = 6371.0088;

/** 形の輪郭（経度・緯度の点の並び）と、その緯度の範囲 */
interface Ring {
  points: Position[];
  minLat: number;
  maxLat: number;
}

/** 形ごとの輪郭（一度作ったら覚えておく。遠い輪郭を緯度だけで先に飛ばして、速く探すため） */
const ringCache = new WeakMap<Feature, Ring[]>();

function ringsOf(feature: Feature): Ring[] {
  const cached = ringCache.get(feature);
  if (cached) return cached;
  const geometry = feature.geometry;
  const raw = geometry.type === 'Polygon' ? geometry.coordinates : geometry.type === 'MultiPolygon' ? geometry.coordinates.flat() : [];
  const rings = raw.map((points) => {
    const lats = points.map((p) => p[1]!);
    return { points, minLat: Math.min(...lats), maxLat: Math.max(...lats) };
  });
  ringCache.set(feature, rings);
  return rings;
}

/**
 * 地点から輪郭の線（2点を結ぶ線分）までの距離（km）。
 * 近いところだけを比べるので、地点のまわりを平面とみなして計算する（経度の幅は緯度に合わせて縮める）
 */
function distanceToEdgeKm(point: LatLon, a: Position, b: Position): number {
  const kmPerDeg = (Math.PI / 180) * EARTH_RADIUS_KM;
  const cosLat = Math.cos((point.lat * Math.PI) / 180);
  // 経度の差は -180〜180 にそろえる（180度経線のそばの島国のため）
  const dLon = (lon: number) => ((((lon - point.lon) % 360) + 540) % 360) - 180;
  const aLon = dLon(a[0]!);
  const bLon = dLon(b[0]!);
  // 地球の反対側（経度が180度ずれたところ）をまたぐ線分は、平面では正しく測れない。遠いので比べない
  if (Math.abs(aLon - bLon) > 180) return Infinity;
  const ax = aLon * cosLat * kmPerDeg;
  const ay = (a[1]! - point.lat) * kmPerDeg;
  const bx = bLon * cosLat * kmPerDeg;
  const by = (b[1]! - point.lat) * kmPerDeg;
  const dx = bx - ax;
  const dy = by - ay;
  const lengthSq = dx * dx + dy * dy;
  const t = lengthSq === 0 ? 0 : Math.max(0, Math.min(1, -(ax * dx + ay * dy) / lengthSq));
  return Math.hypot(ax + t * dx, ay + t * dy);
}

/** その地点を含む国の形の番号（features の何番目か）。海の上などで見つからなければ null */
export function featureIndexContaining(features: ReadonlyArray<Feature>, point: LatLon): number | null {
  const lonLat = toLonLat(point);
  const index = features.findIndex((f) => geoContains(f, lonLat));
  if (index >= 0) return index;

  // 形の中に入らなければ、すぐ近くにある形のうち、輪郭がいちばん近い形にする
  let nearest: number | null = null;
  let nearestKm: number = GAME_CONFIG.map.coastSnapKm;
  const marginDeg = (nearestKm / EARTH_RADIUS_KM) * (180 / Math.PI);
  features.forEach((f, i) => {
    for (const ring of ringsOf(f)) {
      if (point.lat < ring.minLat - marginDeg || point.lat > ring.maxLat + marginDeg) continue;
      const pts = ring.points;
      for (let k = 1; k < pts.length; k++) {
        const km = distanceToEdgeKm(point, pts[k - 1]!, pts[k]!);
        if (km <= nearestKm) {
          nearestKm = km;
          nearest = i;
        }
      }
    }
  });
  return nearest;
}

/** 首都（地図の上の地点） */
export interface MapPlace extends LatLon {
  id: string;
}

/**
 * 首都の国の形の番号。
 * overrides（首都のID → 地図のデータの国名）にある首都は、座標ではなく、その名前の形にする
 * （座標で選ぶと、地図のデータの分け方のせいで別の形になってしまう首都のため）
 */
export function featureIndexForPlace(
  features: ReadonlyArray<Feature>,
  place: MapPlace,
  overrides: Readonly<Record<string, string>> = {},
): number | null {
  const name = overrides[place.id];
  if (name !== undefined) {
    const index = features.findIndex((f) => (f.properties as { name?: string } | null)?.name === name);
    return index >= 0 ? index : null;
  }
  return featureIndexContaining(features, place);
}

/** 着いた首都の国の形の番号（同じ国は1つにまとめる） */
export function visitedFeatureIndexes(
  features: ReadonlyArray<Feature>,
  places: ReadonlyArray<MapPlace>,
  overrides: Readonly<Record<string, string>> = {},
): Set<number> {
  const visited = new Set<number>();
  for (const place of places) {
    const index = featureIndexForPlace(features, place, overrides);
    if (index !== null) visited.add(index);
  }
  return visited;
}
