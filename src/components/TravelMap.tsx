import { geoGraticule, geoPath, type GeoProjection } from 'd3-geo';
import { memo, useMemo } from 'react';
import beanFlyingUrl from '../assets/bean-flying.svg';
import { capitalById, capitalName, ROUTE, segmentLabel } from '../data/world';
import { useWorldShapes } from '../hooks/useWorldShapes';
import { interpolateGreatCircle, type LatLon } from '../lib/geo';
import { MAP_HEIGHT, MAP_WIDTH, segmentProjection, toLonLat } from '../lib/mapView';
import type { TravelPosition } from '../lib/travel';
import type { WorldShapes } from '../lib/worldShapes';

/** 地図の上のキャラの大きさ（地図の座標で） */
const CHARACTER_SIZE = 44;

interface Point {
  x: number;
  y: number;
}

function projectPoint(projection: GeoProjection, p: LatLon): Point | null {
  const xy = projection(toLonLat(p));
  return xy ? { x: xy[0], y: xy[1] } : null;
}

function isInside({ x, y }: Point): boolean {
  return x >= 0 && x <= MAP_WIDTH && y >= 0 && y <= MAP_HEIGHT;
}

interface Props {
  position: TravelPosition;
}

/** 作業中の2D地図：いまの区間と、飛んでいるキャラ（SPEC §13） */
export function TravelMap({ position }: Props) {
  const shapes = useWorldShapes();
  const from = capitalById(position.fromId);
  const to = capitalById(position.toId);

  // 地図の向き・大きさと、動かない部分（航路・首都の印）は、区間が変わったときだけ計算する
  const view = useMemo(() => {
    if (!from || !to) return null;
    const projection = segmentProjection(from, to);
    const path = geoPath(projection);
    const fromXY = projectPoint(projection, from);
    const toXY = projectPoint(projection, to);
    const others = ROUTE.stops
      .filter((id) => id !== from.id && id !== to.id)
      .map((id) => capitalById(id))
      .flatMap((capital) => {
        const xy = capital ? projectPoint(projection, capital) : null;
        return xy && isInside(xy) ? [{ id: capital!.id, ...xy }] : [];
      });
    return {
      projection,
      path,
      fromXY,
      toXY,
      others,
      route: path({ type: 'LineString', coordinates: [toLonLat(from), toLonLat(to)] }) ?? '',
    };
  }, [from, to]);

  if (!from || !to || !view) return <div className="travel-map is-empty">地図を表示できません</div>;

  const current = interpolateGreatCircle(from, to, position.fraction);
  const currentXY = projectPoint(view.projection, current);
  const traveled = view.path({ type: 'LineString', coordinates: [toLonLat(from), toLonLat(current)] }) ?? '';
  // 西へ向かうときは、キャラの向きを左右反対にする
  const headingWest = view.fromXY && view.toXY ? view.toXY.x < view.fromXY.x : false;

  return (
    <svg
      className="travel-map"
      viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`}
      role="img"
      aria-label={`地図：${segmentLabel(position)}`}
    >
      <rect className="map-ocean" width={MAP_WIDTH} height={MAP_HEIGHT} />
      <MapBackground shapes={shapes} projection={view.projection} />

      <path className="map-route-rest" d={view.route} />
      <path className="map-route-done" d={traveled} />

      {view.others.map((p) => (
        <circle key={p.id} className="map-capital-other" cx={p.x} cy={p.y} r={2.5} />
      ))}
      {view.fromXY && <CapitalMark point={view.fromXY} name={capitalName(from.id)} kind="from" />}
      {view.toXY && <CapitalMark point={view.toXY} name={capitalName(to.id)} kind="to" />}

      {currentXY && (
        <image
          className="map-character"
          href={beanFlyingUrl}
          width={CHARACTER_SIZE}
          height={CHARACTER_SIZE}
          x={-CHARACTER_SIZE / 2}
          y={-CHARACTER_SIZE / 2}
          transform={`translate(${currentXY.x} ${currentXY.y}) scale(${headingWest ? -1 : 1} 1)`}
        />
      )}
    </svg>
  );
}

/** 首都の印と名前 */
function CapitalMark({ point, name, kind }: { point: Point; name: string; kind: 'from' | 'to' }) {
  // 出発地の名前は印の下に出す（出発したばかりのキャラで隠れないように）。
  // 次の首都の名前は印の上。ただし地図の端に近いときは反対側に出す
  const nearTop = point.y < 28;
  const nearBottom = point.y > MAP_HEIGHT - 28;
  const below = kind === 'from' ? !nearBottom : nearTop;
  return (
    <g className={`map-capital map-capital-${kind}`}>
      <circle cx={point.x} cy={point.y} r={4.5} />
      <text x={point.x} y={below ? point.y + 16 : point.y - 9} textAnchor="middle">
        {name}
      </text>
    </g>
  );
}

const graticule = geoGraticule().step([10, 10])();

/**
 * 海の経緯線・陸地・国境。データが大きいので、区間が変わったときだけ描き直す。
 * 地図のデータを読み込めなかったときは、経緯線だけ描く。
 */
const MapBackground = memo(function MapBackground({
  shapes,
  projection,
}: {
  shapes: WorldShapes | null;
  projection: GeoProjection;
}) {
  const paths = useMemo(() => {
    const path = geoPath(projection);
    return {
      graticule: path(graticule) ?? '',
      land: shapes ? (path(shapes.countries) ?? '') : '',
      borders: shapes ? (path(shapes.borders) ?? '') : '',
    };
  }, [shapes, projection]);

  return (
    <g>
      <path className="map-graticule" d={paths.graticule} />
      <path className="map-land" d={paths.land} />
      <path className="map-borders" d={paths.borders} />
    </g>
  );
});
