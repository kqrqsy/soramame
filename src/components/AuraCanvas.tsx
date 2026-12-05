import { useEffect, useRef } from 'react';
import { GAME_CONFIG } from '../config/gameConfig';
import type { Aura, AuraEffect, ShapeKind } from '../data/auras';
import { createParticleSystem, particleAlpha, remapParticles, stepParticles, type Emitter, type ParticleView } from '../lib/particles';
import { drawParticle } from './auraShapes';
import { beginFrame, fitCanvas, prefersReducedMotion } from './canvasUtils';

/** 動きを減らす設定（OSの「視差効果を減らす」など）のとき、止まった絵を描くまでに進める回数 */
const STILL_FRAME_STEPS = 15;

interface Props {
  /** 描くオーラ。null なら何も描かない */
  effect: AuraEffect | null;
  /** 座標の範囲（地図なら 360×240）。キャンバスは、表示される大きさいっぱいに広げる */
  width: number;
  height: number;
  /** 粒が出る場所（キャラの位置と進む向き）。null なら新しい粒を出さない */
  emitter: Emitter | null;
  /**
   * 地図の変換（作業中の地図だけ。DESIGN.md §11.2）。変わったら、出ている粒も地図といっしょに動かす。
   * 粒の大きさは変えない
   */
  view?: ParticleView;
  className?: string;
}

/**
 * オーラの粒を動かして描く（SPEC §8.3）。
 * 画面の描き直しには requestAnimationFrame を使う（見た目の動きのためだけ。時間の計算には使わない）。
 * アプリが裏にあるあいだは止まり、戻ったときも粒が一気に出ないよう、1回に進める時間に上限がある。
 */
export function AuraCanvas({ effect, width, height, emitter, view, className }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  // キャラの位置は描き直しのたびに変わるので、アニメーションを止めずに最新の値を読めるよう ref に入れる
  const emitterRef = useRef(emitter);
  const viewRef = useRef(view);
  useEffect(() => {
    emitterRef.current = emitter;
    viewRef.current = view;
  });
  // 動きを減らす設定のときは、キャラが動いたり地図を動かしたりしたら、止まった絵を描き直す
  const still = prefersReducedMotion();
  const stillKey = still && emitter ? `${Math.round(emitter.x)},${Math.round(emitter.y)}` : '';

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    if (!effect) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      return;
    }

    const system = createParticleSystem();
    const maxAlpha = effect.alpha ?? 1;

    const draw = () => {
      beginFrame(ctx, canvas, width, height);
      for (const p of system.particles) drawParticle(ctx, effect, p, p.x, p.y, particleAlpha(p, maxAlpha));
    };

    if (prefersReducedMotion()) {
      // 動きを減らす設定のときは、少し進めたところを1枚だけ描く
      const at = emitterRef.current;
      if (at) {
        for (let i = 0; i < STILL_FRAME_STEPS; i++) {
          stepParticles(system, effect, at, GAME_CONFIG.aura.maxStepSec, Math.random);
        }
      }
      draw();
      return;
    }

    let frame = 0;
    let last: number | null = null;
    // 粒の位置の元にした地図の変換。地図が動いたら、粒もいっしょに動かす
    let applied = viewRef.current;
    const tick = (time: number) => {
      const dt = last === null ? 0 : (time - last) / 1000;
      last = time;
      const nextView = viewRef.current;
      if (applied && nextView && (applied.k !== nextView.k || applied.x !== nextView.x || applied.y !== nextView.y)) {
        remapParticles(system, applied, nextView);
      }
      applied = nextView;
      const at = emitterRef.current;
      if (at) stepParticles(system, effect, at, dt, Math.random);
      draw();
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [effect, width, height, stillKey]);

  return <canvas ref={canvasRef} className={className} aria-hidden="true" />;
}

/** 見本の大きさ（座標の範囲） */
const PREVIEW_WIDTH = 210;
const PREVIEW_HEIGHT = 140;
/** 見本で、キャラのかわりに粒を出す場所（右へ進んでいることにする） */
const PREVIEW_EMITTER: Emitter = { x: PREVIEW_WIDTH * 0.62, y: PREVIEW_HEIGHT * 0.45, dirX: 1, dirY: 0 };

/** オーラの見本（動く）。ガチャの結果やオーラの画面で使う。背景は外側の枠に付ける（粒の影が背景に付かないように） */
export function AuraPreview({ aura, className }: { aura: Aura; className?: string }) {
  return (
    <div className={className ? `aura-stage ${className}` : 'aura-stage'}>
      <AuraCanvas
        className="aura-canvas aura-stage-canvas"
        effect={aura.effect}
        width={PREVIEW_WIDTH}
        height={PREVIEW_HEIGHT}
        emitter={PREVIEW_EMITTER}
      />
    </div>
  );
}

/** 一覧に出す小さな絵の大きさ（座標の範囲） */
const ICON_VIEW = 40;
/** 一覧の絵の、いちばん薄いときの濃さ */
const ICON_MIN_ALPHA = 0.75;
/** 広がる・弾幕のオーラを、輪に並べる数 */
const ICON_RING_COUNT = 8;
/** 散らして描く小さな粒の形 */
const ICON_CLUSTER_SHAPES: ReadonlySet<ShapeKind> = new Set(['dot', 'sparkle', 'star', 'confetti']);
/** 散らして描くときの位置（真ん中からのずれ。絵の幅に対する割合）と大きさの倍率 */
const ICON_CLUSTER: ReadonlyArray<readonly [number, number, number]> = [
  [0, 0, 1],
  [-0.27, -0.2, 0.6],
  [0.26, -0.18, 0.7],
  [-0.2, 0.26, 0.55],
  [0.24, 0.24, 0.65],
];

/** オーラの粒を1つだけ描いた、止まった小さな絵（一覧用） */
export function AuraIcon({ aura, className }: { aura: Aura; className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    fitCanvas(canvas);
    ctx.setTransform(canvas.width / ICON_VIEW, 0, 0, canvas.height / ICON_VIEW, 0, 0);
    ctx.clearRect(0, 0, ICON_VIEW, ICON_VIEW);
    const effect = aura.effect;
    // 薄いオーラ（霧など）も、一覧では見分けられるよう濃いめに描く
    const alpha = Math.max(effect.alpha ?? 1, ICON_MIN_ALPHA);
    const base = { rotation: 0.35, age: 0, phase: 0 };
    const color = (i: number) => effect.colors[i % effect.colors.length] ?? '#ffffff';
    const center = ICON_VIEW / 2;

    if (effect.motion === 'burst' || effect.motion === 'radial') {
      // 広がる・弾幕のオーラは、輪のように並べる
      for (let i = 0; i < ICON_RING_COUNT; i++) {
        const a = (i / ICON_RING_COUNT) * Math.PI * 2;
        const p = { ...base, size: ICON_VIEW * 0.2, color: color(i), vx: Math.cos(a), vy: Math.sin(a) };
        drawParticle(ctx, effect, p, center + p.vx * ICON_VIEW * 0.3, center + p.vy * ICON_VIEW * 0.3, alpha);
      }
    } else if (ICON_CLUSTER_SHAPES.has(effect.shape)) {
      // 小さな粒のオーラは、いくつか散らして描く
      ICON_CLUSTER.forEach(([dx, dy, scale], i) => {
        const p = { ...base, size: ICON_VIEW * 0.3 * scale, color: color(i), vx: 1, vy: -1 };
        drawParticle(ctx, effect, p, center + dx * ICON_VIEW, center + dy * ICON_VIEW, alpha);
      });
    } else {
      // 右上へ飛んでいることにする（流れ星の尾の向き）
      const p = { ...base, size: ICON_VIEW * 0.55, color: color(0), vx: 1, vy: -1 };
      drawParticle(ctx, effect, p, center, center, alpha);
    }
  }, [aura]);

  return (
    <span className={className ? `aura-icon ${className}` : 'aura-icon'} aria-hidden="true">
      <canvas ref={canvasRef} className="aura-icon-canvas" />
    </span>
  );
}
