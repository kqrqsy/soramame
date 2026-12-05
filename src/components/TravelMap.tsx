import { geoGraticule, geoPath, type GeoPermissibleObjects, type GeoProjection } from 'd3-geo';
import {
  memo,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
} from 'react';
import { GAME_CONFIG } from '../config/gameConfig';
import type { Aura } from '../data/auras';
import type { Frame } from '../data/frames';
import type { CapitalData } from '../data/types';
import { capitalById, capitalLabel, capitalName, ROUTE, segmentLabel } from '../data/world';
import { getMapView, setMapView } from '../db/settings';
import { characterArtUrl, useCurrentCharacter } from '../hooks/useCharacters';
import { useWorldShapes } from '../hooks/useWorldShapes';
import { visibleFrame } from '../lib/equip';
import { interpolateGreatCircle, type LatLon } from '../lib/geo';
import {
  applyTransform,
  baseProjection,
  centerTransform,
  clampScale,
  fitScale,
  graticuleStepFor,
  interpolateView,
  invertTransform,
  mapViewReducer,
  nearestCapital,
  panBy,
  worldSize,
  zoomAround,
  type MapViewAction,
  type MapViewModel,
  type Pt,
  type SavedMapView,
  type Size,
  type ViewTransform,
} from '../lib/mapGesture';
import { DEFAULT_MAP_SIZE, MAP_WIDTH, toLonLat, type MapSize } from '../lib/mapView';
import type { Emitter } from '../lib/particles';
import type { TravelPosition } from '../lib/travel';
import type { SkyPhase, WeatherCategory } from '../lib/weather';
import type { WorldShapes } from '../lib/worldShapes';
import { AuraCanvas } from './AuraCanvas';
import { prefersReducedMotion } from './canvasUtils';
import { FrameShape } from './FrameArt';
import { Icon } from './Icon';
import { WeatherCanvas } from './WeatherCanvas';

/** キャラの進む向きを調べるときに、前後に見る幅（区間の割合） */
const HEADING_PROBE = 0.005;
/** 仮キャラの絵を、丸の中で何割の大きさにするか（羽の先が丸で切れないように） */
const ORIGINAL_ART_RATIO = 0.86;
/** いちばん細かい経緯線を描く範囲（キャラのまわり、緯度・経度で±この度数。地球全体に引くと重いため） */
const NEAR_GRATICULE_SPAN_DEG = 6;
/** 地図の縦の長さ（SVG の座標）の範囲。横はいつも MAP_WIDTH */
const MIN_MAP_HEIGHT = 180;
const MAX_MAP_HEIGHT = 760;
/** 画面の外の首都も、これだけ（地図の座標）外までは印を描く（はしで急に消えないように） */
const MARK_MARGIN = 12;
/**
 * 航路の線を細かく分ける目安（基準の地図の座標）。いちばん拡大しても、線がキャラの位置からずれないように、
 * 陸地や国境よりずっと細かくする
 */
const ROUTE_PRECISION = 0.002;

/** 経度・緯度を、基準の地図の位置にする */
function projectPt(projection: GeoProjection, p: LatLon): Pt | null {
  const xy = projection(toLonLat(p));
  return xy ? { x: xy[0], y: xy[1] } : null;
}

function isInside({ x, y }: Pt, size: Size, margin = 0): boolean {
  return x >= -margin && x <= size.width + margin && y >= -margin && y <= size.height + margin;
}

/**
 * 地図の大きさ（SVG の座標）。横は MAP_WIDTH のまま、縦は画面の地図の場所の縦横の比に合わせる
 * （作業中の地図は画面いっぱいに広げる。DESIGN.md §4.3）。測れるまでは、ふつうの 3:2（measured は false）
 */
function useMapSize(ref: RefObject<HTMLDivElement | null>): { size: MapSize; measured: boolean } {
  const [state, setState] = useState({ size: DEFAULT_MAP_SIZE, measured: false });
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const update = () => {
      const rect = element.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const height = Math.min(MAX_MAP_HEIGHT, Math.max(MIN_MAP_HEIGHT, Math.round((MAP_WIDTH * rect.height) / rect.width)));
      setState((previous) =>
        previous.measured && previous.size.height === height ? previous : { size: { width: MAP_WIDTH, height }, measured: true },
      );
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref]);
  return state;
}

/** 保存してある地図の見え方（settings の mapView）。読み込み中は undefined、まだなければ null */
function useSavedMapView(): SavedMapView | null | undefined {
  const [saved, setSaved] = useState<SavedMapView | null | undefined>(undefined);
  useEffect(() => {
    let alive = true;
    getMapView()
      .then((view) => alive && setSaved(view))
      .catch((error: unknown) => {
        // 読めなくても地図は使える（「区間」の大きさで追いかけて始める）
        console.error(error);
        if (alive) setSaved(null);
      });
    return () => {
      alive = false;
    };
  }, []);
  return saved;
}

/** 地図の見え方を保存する（保存に失敗しても、地図はそのまま使える） */
function saveMapView(view: MapViewModel) {
  setMapView({ k: view.k, follow: view.follow }).catch((error: unknown) => console.error(error));
}

interface Props {
  position: TravelPosition;
  /** 装備中のオーラ。キャラの通った跡に描く（SPEC §13） */
  aura?: Aura | null;
  /** 装備中のアイコン枠。キャラの丸のまわりに描く（そらまめのときは描かない。DESIGN-UPDATE-2 §4） */
  frame?: Frame | null;
  /** 空の色。地図の海と陸の色を変える（SPEC §12.3） */
  sky?: SkyPhase;
  /** 天気。雨・雪・霧・雷・雲を地図に重ねる（SPEC §12.2）。わからなければ null */
  weather?: WeatherCategory | null;
}

/** 作業中の2D地図：いまの区間と、飛んでいるキャラ。指で拡大・縮小・移動できる（SPEC §13・DESIGN.md §11.2） */
export function TravelMap({ position, ...rest }: Props) {
  const from = capitalById(position.fromId);
  const to = capitalById(position.toId);
  if (!from || !to) return <div className="travel-map is-empty">地図を表示できません</div>;
  return <TravelMapView position={position} from={from} to={to} {...rest} />;
}

/** 「現在地」「区間」で戻る途中の動き */
interface Recenter {
  /** 動き始めたときの見え方（基準の地図の位置と拡大率） */
  from: { center: Pt; k: number };
  /** 着いたら地図の見え方に入れる操作（locate か fit） */
  action: MapViewAction;
  /** 着いたときの拡大率 */
  toK: number;
  /** 進み具合（0〜1） */
  progress: number;
}

/** 指の動きを覚えておくところ（描き直しには使わない） */
interface GestureState {
  /** 画面に触れている指（ポインター）の、いまの位置（画面のピクセル） */
  pointers: Map<number, { x: number; y: number }>;
  /** 1本目の指を置いた位置 */
  start: { x: number; y: number } | null;
  /** 1本の指で、押したとみなさない距離より動いたか（なぞっている） */
  panning: boolean;
  /** この操作の途中で、2本以上の指が触れたか（指を全部離すまで、なぞる動きにしない） */
  multi: boolean;
  /** 前回の2本の指の間の距離と、真ん中（地図の座標） */
  pinch: { distance: number; mid: Pt } | null;
}

function TravelMapView({
  position,
  from,
  to,
  aura = null,
  frame = null,
  sky = 'day',
  weather = null,
}: Props & { from: CapitalData; to: CapitalData }) {
  // 地図の上を飛ぶのは、使っているキャラの「飛行中」の画像（SPEC §9.3）
  const character = useCurrentCharacter();
  // 枠は、そらまめには付けない（DESIGN-UPDATE-2 §4.1）
  const shownFrame = visibleFrame(frame?.id ?? null, character.id);
  const shapes = useWorldShapes();
  const containerRef = useRef<HTMLDivElement>(null);
  const { size, measured } = useMapSize(containerRef);
  const world = useMemo(() => worldSize(MAP_WIDTH), []);
  const current = interpolateGreatCircle(from, to, position.fraction);

  // 基準の地図：区間の真ん中の経度を横の真ん中にする（180度経線をまたぐ区間も、つながって見える）
  const midLon = interpolateGreatCircle(from, to, 0.5).lon;
  const base = useMemo(() => baseProjection(midLon, MAP_WIDTH), [midLon]);
  const fromBase = useMemo(() => projectPt(base, from), [base, from]);
  const toBase = useMemo(() => projectPt(base, to), [base, to]);
  const charBase = projectPt(base, current) ?? fromBase ?? { x: world.width / 2, y: world.height / 2 };
  const fitK = fitScale(charBase, [fromBase, toBase].filter((p): p is Pt => p !== null), size);

  // 地図の見え方。保存してあった拡大率と「追いかける」で始め、なければ「区間」の大きさで追いかける
  const saved = useSavedMapView();
  const [model, setModel] = useState<MapViewModel | null>(null);
  if (model === null && saved !== undefined && measured) {
    setModel({ k: saved?.k ?? fitK, follow: saved?.follow ?? true, center: current });
  }
  const view: MapViewModel = model ?? { k: fitK, follow: true, center: current };

  // 「現在地」「区間」で戻る途中なら、その途中の見え方
  const [recenter, setRecenter] = useState<Recenter | null>(null);
  let transform: ViewTransform;
  if (recenter) {
    const t = recenter.progress;
    const eased = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
    const between = interpolateView(recenter.from, { center: charBase, k: recenter.toK }, eased);
    transform = centerTransform(between.center, between.k, size, world);
  } else {
    const target = view.follow ? charBase : (projectPt(base, view.center) ?? charBase);
    transform = centerTransform(target, view.k, size, world);
  }

  // 戻る動き：requestAnimationFrame で進め、着いたら地図の見え方に入れる（見た目の動きのためだけ。時間の計算には使わない）
  useEffect(() => {
    if (!recenter || recenter.progress >= 1) return;
    let frame = 0;
    const startedAt = performance.now() - recenter.progress * GAME_CONFIG.map.gesture.recenterMs;
    const step = (time: number) => {
      const progress = Math.min(1, (time - startedAt) / GAME_CONFIG.map.gesture.recenterMs);
      setRecenter((r) => (r ? { ...r, progress } : r));
      if (progress < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
    // 動き始めたときだけ始める（progress が変わるたびには始め直さない）
  }, [recenter?.action, recenter?.toK]);

  useEffect(() => {
    if (recenter && recenter.progress >= 1) finishRecenter(recenter);
  });

  function dispatch(action: MapViewAction, save: boolean) {
    setModel((m) => {
      const next = mapViewReducer(m ?? view, action);
      if (save) saveMapView(next);
      return next;
    });
  }

  /** 戻る動きを終わりにする（途中で触れたときは、着いたところから指の操作を続ける） */
  function finishRecenter(r: Recenter) {
    const { charBase: c, size: s, view: v } = latest.current;
    latest.current = {
      ...latest.current,
      recenter: null,
      view: mapViewReducer(v, r.action),
      transform: centerTransform(c, r.toK, s, world),
    };
    setRecenter(null);
    dispatch(r.action, true);
  }

  /** 「現在地」「区間」：キャラのところへ recenterMs かけて戻り、追いかける（動きを減らす設定のときは、すぐ） */
  function startRecenter(action: MapViewAction, toK: number) {
    const r: Recenter = {
      from: { center: invertTransform(transform, { x: size.width / 2, y: size.height / 2 }), k: transform.k },
      action,
      toK,
      progress: 0,
    };
    if (prefersReducedMotion() || GAME_CONFIG.map.gesture.recenterMs <= 0) {
      dispatch(action, true);
      return;
    }
    setRecenter(r);
  }

  // 押した首都の名前。区間が変わったら消す
  const segmentKey = `${from.id}|${to.id}`;
  const [selected, setSelected] = useState<{ key: string; id: string } | null>(null);

  // 出発地と次の首都のほかの、ルートの首都（基準の地図の位置）
  const others = useMemo(
    () =>
      ROUTE.stops
        .filter((id) => id !== from.id && id !== to.id)
        .flatMap((id) => {
          const capital = capitalById(id);
          const p = capital ? projectPt(base, capital) : null;
          return p ? [{ id, ...p }] : [];
        }),
    [base, from.id, to.id],
  );
  const othersOnScreen = others
    .map((p) => ({ id: p.id, ...applyTransform(transform, p) }))
    .filter((p) => isInside(p, size, MARK_MARGIN));
  const fromXY = fromBase ? applyTransform(transform, fromBase) : null;
  const toXY = toBase ? applyTransform(transform, toBase) : null;
  // 出発地と次の首都が近すぎると名前が重なるので、そのときは名前を出さない（押すと出る）
  const showNames = fromXY !== null && toXY !== null && Math.hypot(fromXY.x - toXY.x, fromXY.y - toXY.y) >= GAME_CONFIG.map.gesture.nameMinGapPx;
  const ends = [
    ...(fromXY ? [{ id: from.id, ...fromXY }] : []),
    ...(toXY ? [{ id: to.id, ...toXY }] : []),
  ];
  const tapTargets = showNames ? othersOnScreen : [...othersOnScreen, ...ends];
  const selectedPoint = selected?.key === segmentKey ? [...othersOnScreen, ...ends].find((p) => p.id === selected.id) : undefined;

  // 指の操作（ピンチ・なぞる・押す）。描き直しのたびに、いまの値を ref に入れておく
  const gesture = useRef<GestureState>({ pointers: new Map(), start: null, panning: false, multi: false, pinch: null });
  const latest = useRef({ transform, view, size, base, charBase, tapTargets, segmentKey, recenter });
  useEffect(() => {
    latest.current = { transform, view, size, base, charBase, tapTargets, segmentKey, recenter };
  });

  /** 画面のピクセルを、地図の座標にする */
  function toMapUnits(clientX: number, clientY: number): Pt | null {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return null;
    const { size: s } = latest.current;
    return { x: ((clientX - rect.left) / rect.width) * s.width, y: ((clientY - rect.top) / rect.height) * s.height };
  }

  /**
   * 指の操作を地図の見え方に入れる。次に描き直すまでに指の動きが続いても、ずれずに積み重なるよう、
   * ref の値もすぐに新しくしておく
   */
  function applyGesture(action: MapViewAction, next: ViewTransform) {
    latest.current = { ...latest.current, view: mapViewReducer(latest.current.view, action), transform: next };
    dispatch(action, false);
  }

  /** 変換から、画面の真ん中の緯度・経度を出す（追いかけていないときに、その場所にとどまるため） */
  function centerOf(t: ViewTransform): LatLon | null {
    const { size: s, base: b } = latest.current;
    const p = invertTransform(t, { x: s.width / 2, y: s.height / 2 });
    const lonLat = b.invert?.([p.x, p.y]);
    return lonLat ? { lon: lonLat[0], lat: lonLat[1] } : null;
  }

  function handlePointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    // 右はしの丸いボタンは、ふつうのボタンとして押す
    if ((event.target as Element).closest('button')) return;
    // 戻る途中なら、そこで着いたことにする
    if (latest.current.recenter) finishRecenter(latest.current.recenter);
    try {
      // 指が地図の外へ出ても、離すまで地図が受け取る
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // つかめなくても、地図の上にいるあいだは動かせる
    }
    const g = gesture.current;
    g.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (g.pointers.size === 1) {
      g.start = { x: event.clientX, y: event.clientY };
      g.panning = false;
      g.multi = false;
      g.pinch = null;
    } else {
      g.multi = true;
      g.pinch = pinchOf(g.pointers);
    }
  }

  /** 2本の指の間の距離と、真ん中（地図の座標） */
  function pinchOf(pointers: Map<number, { x: number; y: number }>): GestureState['pinch'] {
    const [a, b] = [...pointers.values()];
    if (!a || !b) return null;
    const pa = toMapUnits(a.x, a.y);
    const pb = toMapUnits(b.x, b.y);
    if (!pa || !pb) return null;
    return { distance: Math.hypot(pa.x - pb.x, pa.y - pb.y), mid: { x: (pa.x + pb.x) / 2, y: (pa.y + pb.y) / 2 } };
  }

  function handlePointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    const g = gesture.current;
    const previous = g.pointers.get(event.pointerId);
    if (!previous) return;
    g.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const { transform: t, view: v, size: s } = latest.current;

    if (g.pointers.size >= 2) {
      // ピンチ：拡大・縮小。追いかけているときはキャラを真ん中にしたまま、そうでなければ指の真ん中を中心に
      const next = pinchOf(g.pointers);
      if (!next || !g.pinch || g.pinch.distance <= 0) {
        g.pinch = next;
        return;
      }
      const factor = next.distance / g.pinch.distance;
      if (v.follow) {
        const k = clampScale(t.k * factor);
        applyGesture({ type: 'zoom', k }, centerTransform(latest.current.charBase, k, s, world));
      } else {
        const zoomed = zoomAround(t, factor, next.mid, s, world);
        const moved = panBy(zoomed, next.mid.x - g.pinch.mid.x, next.mid.y - g.pinch.mid.y, s, world);
        applyGesture({ type: 'zoom', k: moved.k, center: centerOf(moved) ?? v.center }, moved);
      }
      g.pinch = next;
      return;
    }

    // 1本の指：押したとみなさない距離（ui.tapMoveTolerancePx）より動いたら、なぞって地図を動かす
    if (g.multi || !g.start) return;
    if (!g.panning) {
      const moved = Math.hypot(event.clientX - g.start.x, event.clientY - g.start.y);
      if (moved < GAME_CONFIG.ui.tapMoveTolerancePx) return;
      g.panning = true;
    }
    const a = toMapUnits(previous.x, previous.y);
    const b = toMapUnits(event.clientX, event.clientY);
    if (!a || !b) return;
    const moved = panBy(t, b.x - a.x, b.y - a.y, s, world);
    const center = centerOf(moved);
    if (center) applyGesture({ type: 'pan', center }, moved);
  }

  function handlePointerEnd(event: ReactPointerEvent<HTMLDivElement>) {
    const g = gesture.current;
    if (!g.pointers.has(event.pointerId)) return;
    g.pointers.delete(event.pointerId);
    if (g.pointers.size === 1) {
      // 2本から1本になった：残った指では、なぞる動きにしない（ピンチのついでに地図がずれないように）
      g.pinch = null;
      return;
    }
    if (g.pointers.size > 0) return;

    if (event.type === 'pointerup' && !g.panning && !g.multi) {
      // 押した：近くの首都の名前を出す。何もないところなら消す
      const tap = toMapUnits(event.clientX, event.clientY);
      const { tapTargets: targets, segmentKey: key } = latest.current;
      const id = tap ? nearestCapital(targets, tap, GAME_CONFIG.map.gesture.capitalHitRadius) : null;
      setSelected(id ? { key, id } : null);
    } else {
      saveMapView(latest.current.view);
    }
    g.start = null;
    g.panning = false;
    g.multi = false;
    g.pinch = null;
  }

  // パソコンのマウスのホイール（トラックパッドの2本指を含む）でも、拡大・縮小できるようにする
  useEffect(() => {
    const element = containerRef.current;
    if (!element) return;
    let saveTimer: number | undefined;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const { transform: t, view: v, size: s } = latest.current;
      const factor = Math.exp(-event.deltaY * GAME_CONFIG.map.gesture.wheelZoomRate);
      const rect = element.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      if (v.follow) {
        const k = clampScale(t.k * factor);
        applyGesture({ type: 'zoom', k }, centerTransform(latest.current.charBase, k, s, world));
      } else {
        const focus = { x: ((event.clientX - rect.left) / rect.width) * s.width, y: ((event.clientY - rect.top) / rect.height) * s.height };
        const zoomed = zoomAround(t, factor, focus, s, world);
        applyGesture({ type: 'zoom', k: zoomed.k, center: centerOf(zoomed) ?? v.center }, zoomed);
      }
      // 回し終わってから保存する
      window.clearTimeout(saveTimer);
      saveTimer = window.setTimeout(() => saveMapView(latest.current.view), 300);
    };
    element.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      element.removeEventListener('wheel', onWheel);
      window.clearTimeout(saveTimer);
    };
    // applyGesture・centerOf は ref の値だけを読むので、最初に1回付ければよい
  }, [world]);

  // 航路（基準の地図の上の線）。拡大しても線の太さは変わらない（CSS の vector-effect）。
  // 陸地と同じ地図を別に作り、線だけ細かく分ける（陸地・国境の線は細かくしない。重くなるため）
  const path = useMemo(() => geoPath(baseProjection(midLon, MAP_WIDTH).precision(ROUTE_PRECISION)), [midLon]);
  const route = useMemo(() => path({ type: 'LineString', coordinates: [toLonLat(from), toLonLat(to)] }) ?? '', [path, from, to]);
  const traveled = path({ type: 'LineString', coordinates: [toLonLat(from), toLonLat(current)] }) ?? '';

  // 経緯線：縮小しているほど広く、拡大するほど細かい。いちばん細かいときは、キャラのまわりだけに引く
  const step = graticuleStepFor(transform.k);
  const near = step === GAME_CONFIG.map.gesture.graticuleNearDeg;
  const nearKey = near ? `${Math.round(current.lat / 2) * 2},${Math.round(current.lon / 2) * 2}` : '';
  const graticule = useMemo(() => {
    if (!near) return geoGraticule().step([step, step])();
    const [lat, lon] = nearKey.split(',').map(Number) as [number, number];
    return geoGraticule()
      .extent([
        [lon - NEAR_GRATICULE_SPAN_DEG, Math.max(-89, lat - NEAR_GRATICULE_SPAN_DEG)],
        [lon + NEAR_GRATICULE_SPAN_DEG, Math.min(89, lat + NEAR_GRATICULE_SPAN_DEG)],
      ])
      .step([step, step])();
  }, [near, step, nearKey]);

  const charXY = applyTransform(transform, charBase);
  // 西へ向かうときは、キャラの向きを左右反対にする
  const headingWest = fromBase && toBase ? toBase.x < fromBase.x : false;
  const emitter: Emitter = { x: charXY.x, y: charXY.y, ...headingAt(base, from, to, position.fraction) };
  const following = view.follow && !recenter;

  // 地図・天気・オーラ・キャラの4枚を重ねる（雲の上をキャラが飛び、オーラがキャラの後ろに見えるように）
  return (
    <div
      ref={containerRef}
      className={`travel-map sky-${sky}`}
      data-own-gestures=""
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerEnd}
      onPointerCancel={handlePointerEnd}
    >
      <svg
        className="travel-map-layer"
        viewBox={`0 0 ${size.width} ${size.height}`}
        role="img"
        aria-label={`地図：${segmentLabel(position)}`}
      >
        <rect className="map-ocean" width={size.width} height={size.height} />
        {/* 指で動かしている間は、この入れ物の transform だけを変える（地図は描き直さない） */}
        <g transform={`translate(${transform.x} ${transform.y}) scale(${transform.k})`}>
          <MapBackground shapes={shapes} projection={base} graticule={graticule} />
          <path className="map-route-rest" d={route} />
          <path className="map-route-done" d={traveled} />
        </g>
        {/* 首都の印と名前は、拡大しても大きさが変わらないよう、画面の位置に描く */}
        {othersOnScreen.map((p) => (
          <circle key={p.id} className="map-capital-other" cx={p.x} cy={p.y} r={2.5} />
        ))}
        {fromXY && isInside(fromXY, size, MARK_MARGIN) && (
          <CapitalMark point={fromXY} name={showNames ? capitalName(from.id) : null} kind="from" size={size} />
        )}
        {toXY && isInside(toXY, size, MARK_MARGIN) && (
          <CapitalMark point={toXY} name={showNames ? capitalName(to.id) : null} kind="to" size={size} />
        )}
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
        width={size.width}
        height={size.height}
        emitter={emitter}
        view={transform}
      />
      <svg className="travel-map-layer" viewBox={`0 0 ${size.width} ${size.height}`} aria-hidden="true">
        <MapCharacter
          point={charXY}
          url={characterArtUrl(character, 'flying')}
          original={character.id === null}
          diameter={GAME_CONFIG.map.characterDiameter}
          flip={headingWest}
          frame={shownFrame}
        />
        {selectedPoint && <CapitalTag point={selectedPoint} label={capitalLabel(selectedPoint.id)} size={size} />}
      </svg>

      {/* 右はしの丸いボタン：「現在地」（キャラのところへ戻って追いかける）と「区間」（出発地と次の首都が入る大きさ） */}
      <div className="map-view-buttons">
        <button
          type="button"
          className={following ? 'map-view-btn is-following' : 'map-view-btn'}
          aria-label="現在地：キャラのところへ戻って、追いかける"
          aria-pressed={following}
          onClick={() => startRecenter({ type: 'locate' }, view.k)}
        >
          <Icon name="locate" />
        </button>
        <button
          type="button"
          className="map-view-btn"
          aria-label="区間：出発した首都と次の首都が入る大きさにする"
          onClick={() => startRecenter({ type: 'fit', k: fitK }, fitK)}
        >
          <Icon name="route" />
        </button>
      </div>
    </div>
  );
}

/** キャラがいまいる地点での、地図の上の進む向き（長さ1）。わからなければ東向き */
function headingAt(projection: GeoProjection, from: LatLon, to: LatLon, fraction: number): Pick<Emitter, 'dirX' | 'dirY'> {
  const behind = projectPt(projection, interpolateGreatCircle(from, to, Math.max(0, fraction - HEADING_PROBE)));
  const ahead = projectPt(projection, interpolateGreatCircle(from, to, Math.min(1, fraction + HEADING_PROBE)));
  if (!behind || !ahead) return { dirX: 1, dirY: 0 };
  const dx = ahead.x - behind.x;
  const dy = ahead.y - behind.y;
  const length = Math.hypot(dx, dy);
  return length > 0 ? { dirX: dx / length, dirY: dy / length } : { dirX: 1, dirY: 0 };
}

/** 首都の印と名前（name が null なら印だけ） */
function CapitalMark({ point, name, kind, size }: { point: Pt; name: string | null; kind: 'from' | 'to'; size: Size }) {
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
function CapitalTag({ point, label, size }: { point: Pt; label: string; size: Size }) {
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
 * 仮キャラは、羽が切れないよう少し小さくして、白い丸の中に出す。西へ向かうときは左右を反対にする。
 * 拡大・縮小しても、丸の大きさは変わらない
 */
function MapCharacter({
  point,
  url,
  original,
  diameter,
  flip,
  frame,
}: {
  point: Pt;
  url: string;
  original: boolean;
  diameter: number;
  flip: boolean;
  /** アイコン枠（なければ null）。地図を拡大・縮小しても、キャラの丸と同じく大きさは変わらない */
  frame: Frame | null;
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
      {/* 枠を付けているときは、いつもの金色の輪のかわりに枠を描く */}
      {!frame && <circle className="map-character-ring" r={r + 2} />}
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
      {/* 枠は左右を反対にしない（西へ飛ぶときも、模様・文字はそのまま） */}
      {frame && (
        <g transform={`scale(${diameter / (GAME_CONFIG.frame.ringInner * 2)})`}>
          <FrameShape frame={frame} />
        </g>
      )}
    </g>
  );
}

/**
 * 海の経緯線・陸地・国境（基準の地図の上の線）。データが大きいので、区間や経緯線の間隔が変わったときだけ描き直す。
 * 指で動かしている間は描き直さない（外側の <g> の transform だけが変わる）。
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
  const land = useMemo(() => {
    const path = geoPath(projection);
    return {
      land: shapes ? (path(shapes.countries) ?? '') : '',
      borders: shapes ? (path(shapes.borders) ?? '') : '',
    };
  }, [shapes, projection]);
  const lines = useMemo(() => geoPath(projection)(graticule) ?? '', [projection, graticule]);

  return (
    <g>
      <path className="map-graticule" d={lines} />
      <path className="map-land" d={land.land} />
      <path className="map-borders" d={land.borders} />
    </g>
  );
});
