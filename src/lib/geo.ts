/**
 * 地球上の位置と距離の計算（大圏航路＝地球上の最短経路。SPEC §5.3）
 * このファイルは、開発用スクリプト（scripts/）からも使うため、ほかのファイルを読み込まない。
 */

/** 地球の平均半径（km）。地球を球とみなして計算する */
export const EARTH_RADIUS_KM = 6371;

/** 緯度・経度（度）。北緯・東経がプラス */
export interface LatLon {
  lat: number;
  lon: number;
}

const toRad = (deg: number) => (deg * Math.PI) / 180;
const toDeg = (rad: number) => (rad * 180) / Math.PI;

/** 2地点の中心角（ラジアン）。ハバーサインの公式で求める */
function centralAngle(a: LatLon, b: LatLon): number {
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** 2地点間の大圏距離（km） */
export function greatCircleKm(a: LatLon, b: LatLon): number {
  return centralAngle(a, b) * EARTH_RADIUS_KM;
}

/** 緯度・経度を、地球の中心から見た向き（長さ1のベクトル）にする */
function toVector({ lat, lon }: LatLon): [number, number, number] {
  const φ = toRad(lat);
  const λ = toRad(lon);
  return [Math.cos(φ) * Math.cos(λ), Math.cos(φ) * Math.sin(λ), Math.sin(φ)];
}

/**
 * 大圏航路の途中の地点。fraction は 0（出発地）〜 1（到着地）
 * 地図にキャラを描く位置や、飛行中の天気を取る位置に使う。
 */
export function interpolateGreatCircle(a: LatLon, b: LatLon, fraction: number): LatLon {
  const d = centralAngle(a, b);
  if (d === 0) return { lat: a.lat, lon: a.lon };

  const wa = Math.sin((1 - fraction) * d) / Math.sin(d);
  const wb = Math.sin(fraction * d) / Math.sin(d);
  const va = toVector(a);
  const vb = toVector(b);
  const x = wa * va[0] + wb * vb[0];
  const y = wa * va[1] + wb * vb[1];
  const z = wa * va[2] + wb * vb[2];
  return { lat: toDeg(Math.atan2(z, Math.hypot(x, y))), lon: toDeg(Math.atan2(y, x)) };
}

/**
 * 区間が赤道を通るか。
 * 大圏航路（半周より短い）は赤道を高々1回しか通らないので、
 * 出発地と到着地が北半球と南半球に分かれていれば通る。
 */
export function crossesEquator(a: LatLon, b: LatLon): boolean {
  return (a.lat > 0 && b.lat < 0) || (a.lat < 0 && b.lat > 0);
}

/**
 * 区間が180度経線を通るか（実績「日付変更線越え」の判定に使う。SPEC §17）
 * 大圏航路は経度の差が小さい側を進むので、経度の差が180度をこえるときは、180度経線の側を通る。
 */
export function crossesAntimeridian(a: LatLon, b: LatLon): boolean {
  return Math.abs(b.lon - a.lon) > 180;
}
