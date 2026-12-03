/**
 * 国・首都データから、周回ルート（route.json の中身）を作る（SPEC §5.2）。
 * アプリの中では使わない（開発用スクリプト専用）。
 */
import type { CapitalData, CountryData, RouteFile } from '../../src/data/types.ts';
import { crossesAntimeridian, crossesEquator, greatCircleKm } from '../../src/lib/geo.ts';
import { buildClosedTour } from './tsp.ts';

/**
 * 周回ルートを作る。
 * verified の国・首都だけを使い、出発地から最近傍法＋2-opt法で順番を決める。
 */
export function buildRoute(countries: ReadonlyArray<CountryData>, startCapitalId: string, routeId: string): RouteFile {
  const capitals: CapitalData[] = countries.filter((c) => c.verified).flatMap((c) => c.capitals.filter((cap) => cap.verified));

  const start = capitals.findIndex((cap) => cap.id === startCapitalId);
  if (start < 0) throw new Error(`出発地 ${startCapitalId} が、確認済みの首都の中に見つからない`);

  const dist = capitals.map((a) => capitals.map((b) => greatCircleKm(a, b)));
  const tour = buildClosedTour(dist, start);

  const segments = tour.map((from, i) => {
    const to = tour[(i + 1) % tour.length]!;
    const a = capitals[from]!;
    const b = capitals[to]!;
    return {
      from: a.id,
      to: b.id,
      km: dist[from]![to]!,
      crossesEquator: crossesEquator(a, b),
      crossesAntimeridian: crossesAntimeridian(a, b),
    };
  });

  return {
    id: routeId,
    description: '東京から出発する周回ルート。scripts/build-route.ts で作ったもの。手で書きかえない',
    stops: tour.map((i) => capitals[i]!.id),
    segments,
    totalKm: segments.reduce((total, s) => total + s.km, 0),
  };
}
