import { useEffect, useRef } from 'react';
import type { SkyPhase, WeatherCategory } from '../lib/weather';
import { CLOUD_RADIUS, createWeatherScene, stepWeatherScene, type WeatherScene } from '../lib/weatherScene';
import { GAME_CONFIG } from '../config/gameConfig';
import { beginFrame, fitCanvas, prefersReducedMotion } from './canvasUtils';

const CONFIG = GAME_CONFIG.weatherEffect;

type Rgb = readonly [number, number, number];

/** 雲の色（空の色ごと）。雨・雷の雲は暗くする */
const CLOUD_COLORS: Record<SkyPhase, { light: Rgb; dark: Rgb }> = {
  dawn: { light: [255, 228, 228], dark: [170, 150, 165] },
  day: { light: [255, 255, 255], dark: [150, 160, 176] },
  dusk: { light: [255, 214, 196], dark: [150, 120, 135] },
  night: { light: [128, 142, 172], dark: [70, 80, 104] },
};

/** 天気ごとの雲の濃さと大きさ、地図全体にかける薄い色 */
const LOOK: Record<WeatherCategory, { cloudAlpha: number; cloudScale: number; dark: boolean; veil: string | null }> = {
  clear: { cloudAlpha: 0, cloudScale: 1, dark: false, veil: null },
  cloudy: { cloudAlpha: 0.6, cloudScale: 1, dark: false, veil: null },
  fog: { cloudAlpha: 0.45, cloudScale: 1.7, dark: false, veil: 'rgb(236 240 245 / 0.3)' },
  rain: { cloudAlpha: 0.55, cloudScale: 1, dark: true, veil: 'rgb(40 60 90 / 0.14)' },
  snow: { cloudAlpha: 0.5, cloudScale: 1, dark: false, veil: 'rgb(240 245 255 / 0.14)' },
  thunder: { cloudAlpha: 0.65, cloudScale: 1.1, dark: true, veil: 'rgb(30 40 70 / 0.24)' },
};

/** 夜の霧は、白いと浮いて見えるので灰色にする */
const NIGHT_FOG_VEIL = 'rgb(120 135 160 / 0.35)';

/** 雲を作る丸の位置（雲の半径に対する割合）と大きさ */
const PUFFS: ReadonlyArray<readonly [number, number, number]> = [
  [-0.55, 0.12, 0.55],
  [0, -0.12, 0.72],
  [0.5, 0.06, 0.6],
  [0.12, 0.28, 0.55],
];

function rgba([r, g, b]: Rgb, a: number): string {
  return `rgb(${r} ${g} ${b} / ${a})`;
}

/** 天気の演出を1枚描く */
function drawScene(ctx: CanvasRenderingContext2D, scene: WeatherScene, sky: SkyPhase) {
  const look = LOOK[scene.category];
  const night = sky === 'night';

  if (look.veil) {
    ctx.fillStyle = scene.category === 'fog' && night ? NIGHT_FOG_VEIL : look.veil;
    ctx.fillRect(0, 0, scene.width, scene.height);
  }

  // 雲：ふちがぼやけた丸をいくつか重ねる
  const palette = CLOUD_COLORS[sky];
  const color = look.dark ? palette.dark : palette.light;
  for (const cloud of scene.clouds) {
    const radius = CLOUD_RADIUS * cloud.scale * look.cloudScale;
    for (const [dx, dy, size] of PUFFS) {
      const x = cloud.x + dx * radius;
      const y = cloud.y + dy * radius;
      const r = size * radius;
      const gradient = ctx.createRadialGradient(x, y, 0, x, y, r);
      gradient.addColorStop(0, rgba(color, look.cloudAlpha));
      gradient.addColorStop(0.6, rgba(color, look.cloudAlpha * 0.6));
      gradient.addColorStop(1, rgba(color, 0));
      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 雨：落ちる向きに短い線を引く
  if (scene.category === 'rain' || scene.category === 'thunder') {
    const fall = scene.category === 'rain' ? CONFIG.rain : CONFIG.thunder;
    const dx = (fall.wind / fall.speed) * fall.length;
    ctx.strokeStyle = night ? 'rgb(175 195 230 / 0.6)' : 'rgb(232 242 255 / 0.85)';
    ctx.lineWidth = 1.1;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (const d of scene.drops) {
      ctx.moveTo(d.x, d.y);
      ctx.lineTo(d.x - dx, d.y - fall.length);
    }
    ctx.stroke();
  }

  // 雪：白い丸。明るい地図の上でも見えるよう、うっすらふちを付ける
  if (scene.category === 'snow') {
    ctx.fillStyle = night ? 'rgb(225 232 250 / 0.85)' : 'rgb(255 255 255 / 0.95)';
    ctx.strokeStyle = night ? 'rgb(20 30 60 / 0.25)' : 'rgb(90 110 140 / 0.35)';
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    for (const d of scene.drops) {
      ctx.moveTo(d.x + d.size, d.y);
      ctx.arc(d.x, d.y, d.size, 0, Math.PI * 2);
    }
    ctx.fill();
    ctx.stroke();
  }

  // 雷：地図全体が一瞬白く光る
  if (scene.flash > 0) {
    ctx.fillStyle = `rgb(255 255 255 / ${scene.flash * 0.55})`;
    ctx.fillRect(0, 0, scene.width, scene.height);
  }
}

interface Props {
  /** 天気。null（わからない）や晴れのときは何も描かない */
  category: WeatherCategory | null;
  /** 空の色（雲や雨の色を合わせる） */
  sky: SkyPhase;
  /** 座標の範囲（地図なら 360×240） */
  width: number;
  height: number;
  className?: string;
}

/**
 * 作業中の地図に重ねる天気の演出（雨・雪・霧・雷・流れる雲。SPEC §12.2）。
 * 画面の描き直しには requestAnimationFrame を使う（見た目の動きのためだけ。時間の計算には使わない）。
 * 動きを減らす設定のときは、止まった絵を1枚だけ描く（雷も光らせない）。
 */
export function WeatherCanvas({ category, sky, width, height, className }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  // 空の色は変わっても、雨粒の位置などはそのまま続けたいので、ref で読む
  const skyRef = useRef(sky);
  useEffect(() => {
    skyRef.current = sky;
  });

  const reduced = prefersReducedMotion();

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    if (!category || category === 'clear') {
      fitCanvas(canvas);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      return;
    }

    // 動きを減らす設定のときは、下の useEffect で止まった絵を描く
    if (reduced) return;

    const scene = createWeatherScene(category, width, height, Math.random);
    const draw = () => {
      beginFrame(ctx, canvas, width, height);
      drawScene(ctx, scene, skyRef.current);
    };

    let frame = 0;
    let last: number | null = null;
    const tick = (time: number) => {
      const dt = last === null ? 0 : (time - last) / 1000;
      last = time;
      stepWeatherScene(scene, dt, Math.random);
      draw();
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [category, width, height, reduced]);

  // 動きを減らす設定のとき：止まった絵を1枚描く（空の色が変わったら描き直す）
  useEffect(() => {
    if (!reduced) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx || !category || category === 'clear') return;
    beginFrame(ctx, canvas, width, height);
    drawScene(ctx, createWeatherScene(category, width, height, Math.random), sky);
  }, [reduced, sky, category, width, height]);

  return <canvas ref={canvasRef} className={className} aria-hidden="true" />;
}
