/**
 * 作業中の地図に重ねる天気の演出の動き（雨・雪の粒、流れる雲、雷の光。SPEC §12.2）
 * 描くのは src/components/WeatherCanvas.tsx。ここでは位置と光の強さだけを計算する。
 * 時間は、前の計算からの経過時間（秒）で進める。経過時間が長すぎるときは上限で切る。
 */
import { GAME_CONFIG } from '../config/gameConfig';
import type { Rng } from './gacha';
import type { WeatherCategory } from './weather';

const CONFIG = GAME_CONFIG.weatherEffect;
const TAU = Math.PI * 2;

/** 雨・雪の粒 */
export interface WeatherDrop {
  x: number;
  y: number;
  /** 雪の粒の大きさ（雨では使わない） */
  size: number;
  /** ゆれのずれ（粒ごとにばらばらにゆれるように） */
  phase: number;
}

/** 流れる雲 */
export interface WeatherCloud {
  x: number;
  y: number;
  /** 大きさの倍率 */
  scale: number;
}

export interface WeatherScene {
  category: WeatherCategory;
  width: number;
  height: number;
  drops: WeatherDrop[];
  clouds: WeatherCloud[];
  /** 雷の光の強さ（0〜1） */
  flash: number;
  /** 次に雷が光るまでの秒数 */
  nextFlashIn: number;
  /** 始めてからの秒数（雪のゆれに使う） */
  time: number;
}

/** 雲の大きさ（地図の座標。倍率1のときの半径） */
export const CLOUD_RADIUS = 40;

const between = (rng: Rng, min: number, max: number) => min + (max - min) * rng();

/** 粒の落ち方（雨・雷雨・雪）。粒がない天気は null */
function fallOf(category: WeatherCategory) {
  if (category === 'rain') return CONFIG.rain;
  if (category === 'thunder') return CONFIG.thunder;
  if (category === 'snow') return CONFIG.snow;
  return null;
}

function nextFlashDelay(rng: Rng): number {
  const [min, max] = CONFIG.flashIntervalSec;
  return between(rng, min, max);
}

/** 天気の演出を始める（粒と雲を地図の中に散らばらせる） */
export function createWeatherScene(category: WeatherCategory, width: number, height: number, rng: Rng): WeatherScene {
  const fall = fallOf(category);
  const drops: WeatherDrop[] = [];
  for (let i = 0; i < (fall?.count ?? 0); i++) {
    drops.push({
      x: rng() * width,
      y: rng() * height,
      size: between(rng, CONFIG.snow.sizeMin, CONFIG.snow.sizeMax),
      phase: rng() * TAU,
    });
  }
  const clouds: WeatherCloud[] = [];
  for (let i = 0; i < CONFIG.cloudCount[category]; i++) {
    clouds.push({ x: rng() * width, y: rng() * height, scale: between(rng, 0.7, 1.3) });
  }
  return {
    category,
    width,
    height,
    drops,
    clouds,
    flash: 0,
    nextFlashIn: category === 'thunder' ? nextFlashDelay(rng) : Infinity,
    time: 0,
  };
}

/** 地図の外へ出た位置を、反対側へ戻す */
function wrap(value: number, size: number, margin: number): number {
  const span = size + margin * 2;
  let v = value;
  while (v > size + margin) v -= span;
  while (v < -margin) v += span;
  return v;
}

/** 天気の演出を dt 秒だけ進める（scene の中身を書き換える） */
export function stepWeatherScene(scene: WeatherScene, dt: number, rng: Rng): void {
  const step = Math.min(dt, CONFIG.maxStepSec);
  if (!(step > 0)) return;
  scene.time += step;

  const fall = fallOf(scene.category);
  if (fall) {
    const isSnow = scene.category === 'snow';
    const margin = isSnow ? CONFIG.snow.sizeMax * 2 : 'length' in fall ? fall.length : 0;
    for (const d of scene.drops) {
      // 雪は、大きい粒ほど速く落ち、左右にゆれる
      const speed = isSnow ? fall.speed * (d.size / CONFIG.snow.sizeMax) : fall.speed;
      const sway = isSnow ? Math.sin(d.phase + scene.time * TAU * 0.5) * CONFIG.snow.wobble : 0;
      d.y += speed * step;
      d.x += (fall.wind + sway) * step;
      if (d.y > scene.height + margin) {
        // 下へ出たら、上の好きな場所から入り直す
        d.y -= scene.height + margin * 2;
        d.x = rng() * scene.width;
      }
      d.x = wrap(d.x, scene.width, margin);
    }
  }

  const cloudMargin = CLOUD_RADIUS * 1.5;
  for (const c of scene.clouds) {
    c.x = wrap(c.x + CONFIG.cloudSpeed * step, scene.width, cloudMargin * c.scale);
  }

  scene.flash = Math.max(0, scene.flash - step / CONFIG.flashSec);
  if (scene.category === 'thunder') {
    scene.nextFlashIn -= step;
    if (scene.nextFlashIn <= 0) {
      scene.flash = 1;
      scene.nextFlashIn = nextFlashDelay(rng);
    }
  }
}
