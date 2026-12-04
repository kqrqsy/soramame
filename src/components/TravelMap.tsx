import { geoGraticule, geoPath, type GeoPermissibleObjects, type GeoProjection } from 'd3-geo';
import { memo, useId, useLayoutEffect, useMemo, useRef, useState, type MouseEvent, type RefObject } from 'react';
import { GAME_CONFIG } from '../config/gameConfig';
import type { Aura } from '../data/auras';
import type { CapitalData } from '../data/types';
import { capitalById, capitalLabel, capitalName, ROUTE, segmentLabel } from '../data/world';
import { characterArtUrl, useCurrentCharacter } from '../hooks/useCharacters';
import { useMapZoom } from '../hooks/useMapZoom';
import { useWorldShapes } from '../hooks/useWorldShapes';
import { interpolateGreatCircle, type LatLon } from '../lib/geo';
import { DEFAULT_MAP_SIZE, MAP_WIDTH, toLonLat, type MapSize } from '../lib/mapView';
import {
  auraScale,
  canZoomIn,
  canZoomOut,
  characterScale,
  graticuleStep,
  MAP_ZOOM_LABELS,
  nearestCapital,
  needsRecenter,
  zoomIn,
  zoomOut,
  zoomProjection,
  type MapZoomLevel,
} from '../lib/mapZoom';
import type { Emitter } from '../lib/particles';
import type { TravelPosition } from '../lib/travel';
import type { SkyPhase, WeatherCategory } from '../lib/weather';
import type { WorldShapes } from '../lib/worldShapes';
import { AuraCanvas } from './AuraCanvas';
import { WeatherCanvas } from './WeatherCanvas';

/** キャラの進む向きを調べるときに、前後に見る幅（区間の割合） */
const HEADING_PROBE = 0.005;
/** 仮キャラの絵を、丸の中で何割の大きさにするか（羽の先が丸で切れないように） */
const ORIGINAL_ART_RATIO = 0.86;
/** 「近く」で、細かい経緯線を描く範囲（キャラのまわり、緯度・経度で±この度数） */
const CLOSE_GRATICULE_SPAN_DEG = 6;
/** 地図の縦の長さ（SVG の座標）の範囲。横はいつも MAP_WIDTH */
const MIN_MAP_HEIGHT = 180;
const MAX_MAP_HEIGHT = 760;

interface Point {
  x: number;
  y: number;
}

function projectPoint(projection: GeoProjection, p: LatLon): Point | null {
  const xy = projection(toLonLat(p));
  return xy ? { x: xy[0], y: xy[1] } : null;
}

function isInside({ x, y }: Point, size: MapSize): boolean {
  return x >= 0 && x <= size.width && y >= 0 && y <= size.height;
}

/**
 * 地図の大きさ（SVG の座標）。横は MAP_WIDTH のまま、縦は画面の地図の場所の縦横の比に合わせる
 * （作業中の地図は画面いっぱいに広げる。DESIGN.md §4.3）。測れるまでは、ふつうの 3:2
 */
function useMapSize(ref: RefObject<HTMLDivElement | null>): MapSize {
  const [size, setSize] = useState<MapSize>(DEFAULT_MAP_SIZE);
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const update = () => {
      const rect = element.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const height = Math.min(MAX_MAP_HEIGHT, Math.max(MIN_MAP_HEIGHT, Math.round((MAP_WIDTH * rect.height) / rect.width)));
      setSize((previous) => (previous.height === height ? previous : { width: MAP_WIDTH, height }));
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref]);
  return size;
}

interface Props {
  position: TravelPosition;
  /** 装備中のオーラ。キャラの通った跡に描く（SPEC §13） */
  aura?: Aura | null;
  /** 空の色。地図の海と陸の色を変える（SPEC §12.3） */
  sky?: SkyPhase;
  /** 天気。雨・雪・霧・雷・雲を地図に重ねる（SPEC §12.2）。わからなければ null */
  weather?: WeatherCategory | null;
}

/** 作業中の2D地図：いまの区間と、飛んでいるキャラ。＋／－で拡大・縮小できる（SPEC §13・§13.2） */
export function TravelMap({ position, ...rest }: Props) {
  const from = capitalById(position.fromId);
  const to = capitalById(position.toId);
  if (!from || !to) return <div className="travel-map is-empty">地図を表示できません</div>;
  return <TravelMapView position={position} from={from} to={to} {...rest} />;
}

function TravelMapView({
  position,
  from,
  to,
  aura = null,
  sky = 'day',
  weather = null,
}: Props & { from: CapitalData; to: CapitalData }) {
  // 地図の上を飛ぶのは、使っているキャラの「飛行中」の画像（SPEC §9.3）
  const character = useCurrentCharacter();
  const shapes = useWorldShapes();
  const [level, setLevel] = useMapZoom();
  const current = interpolateGreatCircle(from, to, position.fraction);
  const containerRef = useRef<HTMLDivElement>(null);
  const size = useMapSize(containerRef);

  // 地図の真ん中にする地点。段階・区間が変わったら、いまキャラがいるところにする
  const key = `${level}|${from.id}|${to.id}|${size.height}`;
  const [anchor, setAnchor] = useState(() => ({ key, center: current }));
  const center = anchor.key === key ? anchor.center : current;
  if (anchor.key !== key) setAnchor({ key, center: current });

  // 地図の向き・大きさと、動かない部分（航路・首都の印）は、段階・区間・真ん中が変わったときだけ計算する
  const view = useMemo(() => buildView(level, from, to, center, size), [level, from, to, center, size]);
  const currentXY = projectPoint(view.projection, current);

  // 「近く」「広く」：キャラが地図の端に近づいたら、キャラを真ん中にして描き直す（SPEC §13.2）
  if (anchor.key === key && (level === 'close' || level === 'wide') && needsRecenter(currentXY, GAME_CONFIG.map.zoom.recenterMargin, size)) {
    setAnchor({ key, center: current });
  }

  // 押した首都の名前。段階・区間が変わったら消す
  const [selected, setSelected] = useState<{ key: string; id: string } | null>(null);
  const selectedPoint = selected?.key === key ? view.tapTargets.find((p) => p.id === selected.id) : undefined;

  function handleTap(event: MouseEvent<HTMLDivElement>) {
    // ＋／－のボタンを押したときは、首都を探さない
    if ((event.target as Element).closest('button')) return;
    const rect = event.currentTarget.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    const tap = {
      x: ((event.clientX - rect.left) / rect.width) * size.width,
      y: ((event.clientY - rect.top) / rect.height) * size.height,
    };
    const id = nearestCapital(view.tapTargets, tap, GAME_CONFIG.map.zoom.capitalHitRadius);
    setSelected(id ? { key, id } : null);
  }

  const traveled = view.path({ type: 'LineString', coordinates: [toLonLat(from), toLonLat(current)] }) ?? '';
  // 西へ向かうときは、キャラの向きを左右反対にする
  const headingWest = view.fromXY && view.toXY ? view.toXY.x < view.fromXY.x : false;
  // オーラは「近く」では大きく描く。小さな画面に描いて広げることで、粒の大きさも動きも大きくなる
  const scale = auraScale(level);
  const emitter: Emitter | null = currentXY
    ? { x: currentXY.x / scale, y: currentXY.y / scale, ...headingAt(view.projection, from, to, position.fraction) }
    : null;

  // 地図・天気・オーラ・キャラの4枚を重ねる（雲の上をキャラが飛び、オーラがキャラの後ろに見えるように）
  return (
    <div ref={containerRef} className={`travel-map sky-${sky}`} onClick={handleTap}>
      <svg
        className="travel-map-layer"
        viewBox={`0 0 ${size.width} ${size.height}`}
        role="img"
        aria-label={`地図（${MAP_ZOOM_LABELS[level]}）：${segmentLabel(position)}`}
      >
        <MapLayer view={view} shapes={shapes} from={from} to={to} traveled={traveled} showNames={level !== 'world'} />
      </svg>
      <WeatherCanvas
        className="travel-map-layer weather-canvas"
        category={weather}
        sky={sky}
        width={size.width}
        height={size.height}
      />
      <AuraCanvas
        className="travel-map-layer aura-canvas"
        effect={aura?.effect ?? null}
        width={size.width / scale}
        height={size.height / scale}
        emitter={emitter}
      />
      <svg className="travel-map-layer" viewBox={`0 0 ${size.width} ${size.height}`} aria-hidden="true">
        {currentXY && (
          <MapCharacter
            point={currentXY}
            url={characterArtUrl(character, 'flying')}
            original={character.id === null}
            diameter={GAME_CONFIG.map.characterDiameter * characterScale(level)}
            flip={headingWest}
          />
        )}
        {selectedPoint && <CapitalTag point={selectedPoint} label={capitalLabel(selectedPoint.id)} size={size} />}
      </svg>

      <div className="map-zoom-buttons">
        <button
          type="button"
          className="map-zoom-btn"
          aria-label="地図を拡大"
          disabled={!canZoomIn(level)}
          onClick={() => setLevel(zoomIn(level))}
        >
          ＋
        </button>
        <span className="map-zoom-label">{MAP_ZOOM_LABELS[level]}</span>
        <button
          type="button"
          className="map-zoom-btn"
          aria-label="地図を縮小"
          disabled={!canZoomOut(level)}
          onClick={() => setLevel(zoomOut(level))}
        >
          －
        </button>
      </div>
    </div>
  );
}

/** キャラがいまいる地点での、地図の上の進む向き（長さ1）。わからなければ東向き */
function headingAt(projection: GeoProjection, from: LatLon, to: LatLon, fraction: number): Pick<Emitter, 'dirX' | 'dirY'> {
  const behind = projectPoint(projection, interpolateGreatCircle(from, to, Math.max(0, fraction - HEADING_PROBE)));
  const ahead = projectPoint(projection, interpolateGreatCircle(from, to, Math.min(1, fraction + HEADING_PROBE)));
  if (!behind || !ahead) return { dirX: 1, dirY: 0 };
  const dx = ahead.x - behind.x;
  const dy = ahead.y - behind.y;
  const length = Math.hypot(dx, dy);
  return length > 0 ? { dirX: dx / length, dirY: dy / length } : { dirX: 1, dirY: 0 };
}

interface MapView {
  projection: GeoProjection;
  path: ReturnType<typeof geoPath>;
  fromXY: Point | null;
  toXY: Point | null;
  /** 出発地と次の首都のほかの、地図に入るルートの首都 */
  others: Array<{ id: string } & Point>;
  /** 押すと名前を出す首都。「世界」では、出発地と次の首都も入れる（名前をいつもは出さないため） */
  tapTargets: Array<{ id: string } & Point>;
  route: string;
  graticule: GeoPermissibleObjects;
  size: MapSize;
}

/** 段階に合わせた地図の投影と、動かない部分（航路・首都の位置・経緯線） */
function buildView(level: MapZoomLevel, from: CapitalData, to: CapitalData, center: LatLon, size: MapSize): MapView {
  const projection = zoomProjection(level, from, to, center, size);
  const path = geoPath(projection);
  const others = ROUTE.stops
    .filter((id) => id !== from.id && id !== to.id)
    .flatMap((id) => {
      const capital = capitalById(id);
      const xy = capital ? projectPoint(projection, capital) : null;
      return xy && isInside(xy, size) ? [{ id, ...xy }] : [];
    });
  const fromXY = projectPoint(projection, from);
  const toXY = projectPoint(projection, to);
  const ends = [
    ...(fromXY ? [{ id: from.id, ...fromXY }] : []),
    ...(toXY ? [{ id: to.id, ...toXY }] : []),
  ];
  const step = graticuleStep(level);
  // 「近く」の細かい経緯線は、地球全体に引くと重いので、キャラのまわりだけに引く
  const graticule =
    level === 'close'
      ? geoGraticule()
          .extent([
            [center.lon - CLOSE_GRATICULE_SPAN_DEG, Math.max(-89, center.lat - CLOSE_GRATICULE_SPAN_DEG)],
            [center.lon + CLOSE_GRATICULE_SPAN_DEG, Math.min(89, center.lat + CLOSE_GRATICULE_SPAN_DEG)],
          ])
          .step([step, step])()
      : geoGraticule().step([step, step])();
  return {
    projection,
    path,
    fromXY,
    toXY,
    others,
    tapTargets: level === 'world' ? [...others, ...ends] : others,
    route: path({ type: 'LineString', coordinates: [toLonLat(from), toLonLat(to)] }) ?? '',
    graticule,
    size,
  };
}

/** 地図・航路・首都の印 */
function MapLayer({
  view,
  shapes,
  from,
  to,
  traveled,
  showNames,
}: {
  view: MapView;
  shapes: WorldShapes | null;
  from: { id: string };
  to: { id: string };
  traveled: string;
  /** 出発地と次の首都の名前を出すか（「世界」では、キャラの丸と重なるので出さない） */
  showNames: boolean;
}) {
  return (
    <>
      <rect className="map-ocean" width={view.size.width} height={view.size.height} />
      <MapBackground shapes={shapes} projection={view.projection} graticule={view.graticule} />

      <path className="map-route-rest" d={view.route} />
      <path className="map-route-done" d={traveled} />

      {view.others.map((p) => (
        <circle key={p.id} className="map-capital-other" cx={p.x} cy={p.y} r={2.5} />
      ))}
      {view.fromXY && isInside(view.fromXY, view.size) && (
        <CapitalMark point={view.fromXY} name={showNames ? capitalName(from.id) : null} kind="from" size={view.size} />
      )}
      {view.toXY && isInside(view.toXY, view.size) && (
        <CapitalMark point={view.toXY} name={showNames ? capitalName(to.id) : null} kind="to" size={view.size} />
      )}
    </>
  );
}

/** 首都の印と名前（name が null なら印だけ） */
function CapitalMark({ point, name, kind, size }: { point: Point; name: string | null; kind: 'from' | 'to'; size: MapSize }) {
  // 出発地の名前は印の下に出す（出発したばかりのキャラで隠れないように）。
  // 次の首都の名前は印の上。ただし地図の端に近いときは反対側に出す
  const nearTop = point.y < 28;
  const nearBottom = point.y > size.height - 28;
  const below = kind === 'from' ? !nearBottom : nearTop;
  return (
    <g className={`map-capital map-capital-${kind}`}>
      <circle cx={point.x} cy={point.y} r={4.5} />
      {name && (
        <text x={point.x} y={below ? point.y + 16 : point.y - 9} textAnchor="middle">
          {name}
        </text>
      )}
    </g>
  );
}

/** 押した首都の名前（例：ソウル（韓国））。地図からはみ出さないよう、端の近くでは寄せて出す */
function CapitalTag({ point, label, size }: { point: Point; label: string; size: MapSize }) {
  const below = point.y < 26;
  const anchor = point.x < 70 ? 'start' : point.x > size.width - 70 ? 'end' : 'middle';
  const x = anchor === 'start' ? Math.max(4, point.x - 6) : anchor === 'end' ? Math.min(size.width - 4, point.x + 6) : point.x;
  return (
    <g className="map-capital-tag">
      <circle cx={point.x} cy={point.y} r={5} />
      <text x={x} y={below ? point.y + 18 : point.y - 10} textAnchor={anchor}>
        {label}
      </text>
    </g>
  );
}

/**
 * 地図の上のキャラ：丸いアイコンの形（SPEC §13.3）。画像を丸の中いっぱいに広げ、はみ出したところは切る。
 * 仮キャラは、羽が切れないよう少し小さくして、白い丸の中に出す。西へ向かうときは左右を反対にする
 */
function MapCharacter({
  point,
  url,
  original,
  diameter,
  flip,
}: {
  point: Point;
  url: string;
  original: boolean;
  diameter: number;
  flip: boolean;
}) {
  // 丸で切り抜くための名前（ページの中で重ならないように）。記号は url(#…) で使えないので取る
  const clipId = `map-character-clip-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const r = diameter / 2;
  const size = original ? diameter * ORIGINAL_ART_RATIO : diameter;
  return (
    <g className="map-character" transform={`translate(${point.x} ${point.y})`}>
      <defs>
        <clipPath id={clipId}>
          <circle r={r} />
        </clipPath>
      </defs>
      <circle className="map-character-ring" r={r + 2} />
      <g transform={flip ? 'scale(-1 1)' : undefined} clipPath={`url(#${clipId})`}>
        <image
          href={url}
          x={-size / 2}
          y={-size / 2}
          width={size}
          height={size}
          preserveAspectRatio={original ? 'xMidYMid meet' : 'xMidYMid slice'}
        />
      </g>
    </g>
  );
}

/**
 * 海の経緯線・陸地・国境。データが大きいので、地図の向き・大きさが変わったときだけ描き直す。
 * 地図のデータを読み込めなかったときは、経緯線だけ描く。
 */
const MapBackground = memo(function MapBackground({
  shapes,
  projection,
  graticule,
}: {
  shapes: WorldShapes | null;
  projection: GeoProjection;
  graticule: GeoPermissibleObjects;
}) {
  const paths = useMemo(() => {
    const path = geoPath(projection);
    return {
      graticule: path(graticule) ?? '',
      land: shapes ? (path(shapes.countries) ?? '') : '',
      borders: shapes ? (path(shapes.borders) ?? '') : '',
    };
  }, [shapes, projection, graticule]);

  return (
    <g>
      <path className="map-graticule" d={paths.graticule} />
      <path className="map-land" d={paths.land} />
      <path className="map-borders" d={paths.borders} />
    </g>
  );
});
