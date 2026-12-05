/**
 * 作業中の地図を指で動かす計算（DESIGN.md §11.2）。
 * 地図は「基準の地図」（メルカトル図法。拡大率1で、地球全体の横幅が画面の横幅）を、
 * 変換（transform）で拡大・移動して見せる。画面の上の位置 = 基準の地図の位置 × k + (x, y)。
 * 指で動かしている間は、地図を描き直さず、この変換だけを変える（スマホが重くならないように）。
 * 数字は gameConfig.ts の map.gesture
 */
import { geoMercator, type GeoProjection } from 'd3-geo';
import { GAME_CONFIG } from '../config/gameConfig';
import { EARTH_RADIUS_KM, type LatLon } from './geo';

/** 画面（または基準の地図）の上の位置 */
export interface Pt {
  x: number;
  y: number;
}

/** 大きさ（地図の座標） */
export interface Size {
  width: number;
  height: number;
}

/** 変換：画面の上の位置 = 基準の地図の位置 × k + (x, y) */
export interface ViewTransform {
  k: number;
  x: number;
  y: number;
}

/**
 * 南北 maxLatitude 度までの、メルカトル図法の「高さ ÷ 横幅」の半分。
 * 横幅は経度360度 = 2π × scale、赤道から緯度までの高さは ln(tan(45° + 緯度/2)) × scale
 */
function halfHeightRatio(): number {
  const lat = (GAME_CONFIG.map.gesture.maxLatitude * Math.PI) / 180;
  return Math.log(Math.tan(Math.PI / 4 + lat / 2)) / (2 * Math.PI);
}

/** 基準の地図の大きさ。横は画面の横幅、縦は南北 maxLatitude 度まで */
export function worldSize(width: number): Size {
  return { width, height: width * 2 * halfHeightRatio() };
}

/**
 * 基準の地図の投影（緯度・経度 → 基準の地図の位置）。centerLon の経度を横の真ん中にする
 * （区間の真ん中の経度にすると、180度経線をまたぐ区間もつながって見える）。南北 maxLatitude 度の外は描かない
 */
export function baseProjection(centerLon: number, width: number): GeoProjection {
  const world = worldSize(width);
  return geoMercator()
    .rotate([-centerLon, 0])
    .scale(width / (2 * Math.PI))
    .translate([width / 2, world.height / 2])
    .clipExtent([
      [0, 0],
      [world.width, world.height],
    ]);
}

/** 拡大率の範囲：いちばん縮小は1（地球全体の横幅が画面の横幅）、いちばん拡大は画面の横幅が maxZoomWidthKm */
export function scaleExtent(): [number, number] {
  return [1, (2 * Math.PI * EARTH_RADIUS_KM) / GAME_CONFIG.map.gesture.maxZoomWidthKm];
}

export function clampScale(k: number): number {
  const [min, max] = scaleExtent();
  return Math.min(max, Math.max(min, k));
}

export function applyTransform(t: ViewTransform, p: Pt): Pt {
  return { x: p.x * t.k + t.x, y: p.y * t.k + t.y };
}

export function invertTransform(t: ViewTransform, p: Pt): Pt {
  return { x: (p.x - t.x) / t.k, y: (p.y - t.y) / t.k };
}

/** 1つの向き（横か縦）で、地図の外の何もないところが見えないように寄せる。地図が画面より小さければ真ん中に置く */
function constrainAxis(offset: number, k: number, view: number, world: number): number {
  const scaled = world * k;
  if (scaled <= view) return (view - scaled) / 2;
  return Math.min(0, Math.max(view - scaled, offset));
}

/** 移動の範囲：地図の外の何もないところまで行きすぎないようにする */
export function constrainTransform(t: ViewTransform, view: Size, world: Size): ViewTransform {
  return {
    k: t.k,
    x: constrainAxis(t.x, t.k, view.width, world.width),
    y: constrainAxis(t.y, t.k, view.height, world.height),
  };
}

/** point（基準の地図の位置）を画面の真ん中にする変換（いちばん縮小に近いときは、地図の外が見えないよう少し寄せる） */
export function centerTransform(point: Pt, k: number, view: Size, world: Size): ViewTransform {
  const scale = clampScale(k);
  return constrainTransform({ k: scale, x: view.width / 2 - point.x * scale, y: view.height / 2 - point.y * scale }, view, world);
}

/** ピンチ・ホイール：focus（画面の位置）を動かさずに、factor 倍に拡大・縮小する */
export function zoomAround(t: ViewTransform, factor: number, focus: Pt, view: Size, world: Size): ViewTransform {
  const k = clampScale(t.k * factor);
  const ratio = k / t.k;
  return constrainTransform({ k, x: focus.x - (focus.x - t.x) * ratio, y: focus.y - (focus.y - t.y) * ratio }, view, world);
}

/** なぞった分（画面の上で dx, dy）だけ動かす */
export function panBy(t: ViewTransform, dx: number, dy: number, view: Size, world: Size): ViewTransform {
  return constrainTransform({ k: t.k, x: t.x + dx, y: t.y + dy }, view, world);
}

/**
 * 「区間」の大きさ：center（キャラ）を画面の真ん中にしたまま、points（出発地と次の首都）が余白の内側に入る拡大率。
 * 右はしは、丸いボタンの分も空ける。範囲の外にはしない
 */
export function fitScale(center: Pt, points: ReadonlyArray<Pt>, view: Size): number {
  const pad = GAME_CONFIG.map.paddingPx;
  const inset = GAME_CONFIG.map.gesture.controlsInsetPx;
  const limits: number[] = [];
  for (const p of points) {
    const dx = p.x - center.x;
    const dy = p.y - center.y;
    if (dx > 0) limits.push((view.width / 2 - pad - inset) / dx);
    if (dx < 0) limits.push((view.width / 2 - pad) / -dx);
    if (dy !== 0) limits.push((view.height / 2 - pad) / Math.abs(dy));
  }
  return clampScale(limits.length > 0 ? Math.min(...limits) : Infinity);
}

/** 経緯線の間隔（度）。縮小しているほど広く、拡大するほど細かい */
export function graticuleStepFor(k: number): number {
  const { graticule, graticuleNearDeg } = GAME_CONFIG.map.gesture;
  return graticule.find((g) => k < g.maxK)?.deg ?? graticuleNearDeg;
}

/** 「現在地」「区間」で戻るときの途中の見え方（t は 0〜1）。拡大率は割合でなめらかに変える */
export function interpolateView(a: { center: Pt; k: number }, b: { center: Pt; k: number }, t: number): { center: Pt; k: number } {
  return {
    center: { x: a.center.x + (b.center.x - a.center.x) * t, y: a.center.y + (b.center.y - a.center.y) * t },
    k: Math.exp(Math.log(a.k) + (Math.log(b.k) - Math.log(a.k)) * t),
  };
}

// ---------------- 追いかける・なぞる・「現在地」 ----------------

/**
 * 地図の見え方。follow が true の間は、キャラがいつも画面の真ん中にいる。
 * false のときは center（緯度・経度）を画面の真ん中にする（区間が変わっても、同じ場所にとどまる）
 */
export interface MapViewModel {
  k: number;
  follow: boolean;
  center: LatLon;
}

export type MapViewAction =
  /** 1本の指でなぞった：追いかけるのをやめ、その場所にとどまる */
  | { type: 'pan'; center: LatLon }
  /** ピンチ・ホイール：拡大率を変える（追いかけていなければ、真ん中も変わる） */
  | { type: 'zoom'; k: number; center?: LatLon }
  /** 「現在地」：キャラのところへ戻り、追いかける */
  | { type: 'locate' }
  /** 「区間」：出発地と次の首都が入る大きさにして、追いかける */
  | { type: 'fit'; k: number };

export function mapViewReducer(state: MapViewModel, action: MapViewAction): MapViewModel {
  switch (action.type) {
    case 'pan':
      return { ...state, follow: false, center: action.center };
    case 'zoom':
      return { ...state, k: clampScale(action.k), center: !state.follow && action.center ? action.center : state.center };
    case 'locate':
      return { ...state, follow: true };
    case 'fit':
      return { ...state, k: clampScale(action.k), follow: true };
  }
}

/** settings に保存する地図の見え方（拡大率と、追いかけるかどうか） */
export interface SavedMapView {
  k: number;
  follow: boolean;
}

/** 保存してあった値を読む。おかしな値なら null（「区間」の大きさで追いかけて始める） */
export function parseMapView(value: unknown): SavedMapView | null {
  if (typeof value !== 'object' || value === null) return null;
  const { k, follow } = value as { k?: unknown; follow?: unknown };
  if (typeof k !== 'number' || !Number.isFinite(k) || k <= 0 || typeof follow !== 'boolean') return null;
  return { k: clampScale(k), follow };
}

/** 押したところ（tap）から radius 以内で、いちばん近い首都のID。なければ null */
export function nearestCapital(
  points: ReadonlyArray<{ id: string; x: number; y: number }>,
  tap: Pt,
  radius: number,
): string | null {
  let best: string | null = null;
  let bestDistance = radius;
  for (const p of points) {
    const distance = Math.hypot(p.x - tap.x, p.y - tap.y);
    if (distance <= bestDistance) {
      best = p.id;
      bestDistance = distance;
    }
  }
  return best;
}
