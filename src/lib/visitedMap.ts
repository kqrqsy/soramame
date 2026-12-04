/**
 * 図鑑の世界地図（SPEC §11）：訪れた国を塗りつぶす。
 * 【提案】国の形は、地図のデータ（Natural Earth）のうち「着いた首都の座標を含む形」を塗る。
 * 国コードと地図の国の番号の対応表を別に持たなくてよいので、推測でデータを作らずに済む。
 */
import type { Feature } from 'geojson';
import { geoContains } from 'd3-geo';
import type { LatLon } from './geo';
import { toLonLat } from './mapView';

/** その地点を含む国の形の番号（features の何番目か）。海の上などで見つからなければ null */
export function featureIndexContaining(features: ReadonlyArray<Feature>, point: LatLon): number | null {
  const lonLat = toLonLat(point);
  const index = features.findIndex((f) => geoContains(f, lonLat));
  return index >= 0 ? index : null;
}

/** 着いた首都を含む国の形の番号（同じ国は1つにまとめる） */
export function visitedFeatureIndexes(features: ReadonlyArray<Feature>, points: ReadonlyArray<LatLon>): Set<number> {
  const visited = new Set<number>();
  for (const point of points) {
    const index = featureIndexContaining(features, point);
    if (index !== null) visited.add(index);
  }
  return visited;
}
