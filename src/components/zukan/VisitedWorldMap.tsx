import { geoGraticule, geoPath } from 'd3-geo';
import { useMemo, useState } from 'react';
import { capitalById, MAP_SHAPE_OVERRIDES, ROUTE, ROUTE_COUNTRIES } from '../../data/world';
import { useStamps } from '../../hooks/useCollection';
import { useWorldShapes } from '../../hooks/useWorldShapes';
import type { LatLon } from '../../lib/geo';
import { overviewProjection, toLonLat, worldProjection } from '../../lib/mapView';
import { visitedFeatureIndexes } from '../../lib/visitedMap';

type Scope = 'route' | 'world';

/** 地図の大きさ（SVG の座標）と余白 */
const SIZE: Record<Scope, { width: number; height: number }> = {
  route: { width: 360, height: 260 },
  world: { width: 360, height: 190 },
};
const PADDING = 16;

const routePoints: LatLon[] = ROUTE.stops.flatMap((id) => capitalById(id) ?? []);

/**
 * 図鑑の世界地図（SPEC §11）：訪れた国を塗りつぶす。
 * 「ルートのまわり」と「世界全体」を切り替えられる。小さな島国も見えるよう、着いた首都には点を打つ。
 */
export function VisitedWorldMap() {
  const shapes = useWorldShapes();
  const stamps = useStamps();
  const [scope, setScope] = useState<Scope>('route');
  const { width, height } = SIZE[scope];

  const visitedCapitals = useMemo(
    () => (stamps ? [...stamps.keys()].flatMap((id) => capitalById(id) ?? []) : []),
    [stamps],
  );
  const visitedCountries = ROUTE_COUNTRIES.filter((country) => country.capitals.some((c) => stamps?.has(c.id)));

  // 訪れた国の形は、地図のデータ・訪れた首都が変わったときだけ探し直す（表示の範囲を切り替えても探し直さない）
  const visited = useMemo(
    () => (shapes ? visitedFeatureIndexes(shapes.countries.features, visitedCapitals, MAP_SHAPE_OVERRIDES) : new Set<number>()),
    [shapes, visitedCapitals],
  );

  // 国の形の線は、表示の範囲・地図のデータ・訪れた国が変わったときだけ計算し直す
  const drawing = useMemo(() => {
    const projection = scope === 'route' ? overviewProjection(routePoints, width, height, PADDING) : worldProjection(width, height);
    const path = geoPath(projection);
    return {
      sphere: path({ type: 'Sphere' }) ?? '',
      graticule: path(geoGraticule().step([30, 30])()) ?? '',
      lands: shapes
        ? shapes.countries.features.map((f, i) => ({ d: path(f) ?? '', visited: visited.has(i) }))
        : [],
      borders: shapes ? (path(shapes.borders) ?? '') : '',
      dots: visitedCapitals.flatMap((c) => {
        const xy = projection(toLonLat(c));
        return xy ? [{ id: c.id, x: xy[0], y: xy[1] }] : [];
      }),
    };
  }, [scope, width, height, shapes, visitedCapitals, visited]);

  return (
    <div className="card zukan-card">
      <p className="zukan-progress">
        訪れた国 <strong>{visitedCountries.length}</strong> / {ROUTE_COUNTRIES.length}か国
      </p>

      <div className="segmented zukan-map-scope" role="group" aria-label="地図の範囲">
        {(['route', 'world'] as const).map((s) => (
          <button
            key={s}
            type="button"
            className={s === scope ? 'segment is-selected' : 'segment'}
            aria-pressed={s === scope}
            onClick={() => setScope(s)}
          >
            {s === 'route' ? 'ルートのまわり' : '世界全体'}
          </button>
        ))}
      </div>

      <svg className="zukan-map" viewBox={`0 0 ${width} ${height}`} role="img" aria-label="訪れた国を塗りつぶした地図">
        <rect className="zukan-map-ocean" x="0" y="0" width={width} height={height} />
        {scope === 'world' && <path className="zukan-map-sphere" d={drawing.sphere} />}
        <path className="zukan-map-graticule" d={drawing.graticule} />
        {drawing.lands.map((land, i) => (
          <path key={i} className={land.visited ? 'zukan-map-land is-visited' : 'zukan-map-land'} d={land.d} />
        ))}
        <path className="zukan-map-border" d={drawing.borders} />
        {drawing.dots.map((dot) => (
          <circle key={dot.id} className="zukan-map-dot" cx={dot.x} cy={dot.y} r={scope === 'route' ? 2.6 : 1.8} />
        ))}
      </svg>
      {!shapes && <p className="card-note">地図を読み込んでいます…</p>}

      {visitedCountries.length > 0 ? (
        <ul className="visited-chips">
          {visitedCountries.map((country) => (
            <li key={country.code} className="visited-chip">
              {country.nameJa}
            </li>
          ))}
        </ul>
      ) : (
        <p className="card-note">首都に着くと、その国が塗られます。</p>
      )}
    </div>
  );
}
