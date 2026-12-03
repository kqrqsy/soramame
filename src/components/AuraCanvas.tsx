import { useEffect, useRef } from 'react';
import { GAME_CONFIG } from '../config/gameConfig';
import type { Aura, AuraEffect } from '../data/auras';
import { createParticleSystem, particleAlpha, stepParticles, type Emitter } from '../lib/particles';
import { drawParticle } from './auraShapes';

/** キャンバスの細かさの上限（画面の画素の何倍まで描くか。上げすぎるとスマホが重くなる） */
const MAX_PIXEL_RATIO = 2;

/** 動きを減らす設定（OSの「視差効果を減らす」など）のとき、止まった絵を描くまでに進める回数 */
const STILL_FRAME_STEPS = 15;

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
}

/** キャンバスの画素数を、表示されている大きさに合わせる */
function fitCanvas(canvas: HTMLCanvasElement) {
  const ratio = Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO);
  const w = Math.max(1, Math.round(canvas.clientWidth * ratio));
  const h = Math.max(1, Math.round(canvas.clientHeight * ratio));
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
}

interface Props {
  /** 描くオーラ。null なら何も描かない */
  effect: AuraEffect | null;
  /** 座標の範囲（地図なら 360×240）。キャンバスは、表示される大きさいっぱいに広げる */
  width: number;
  height: number;
  /** 粒が出る場所（キャラの位置と進む向き）。null なら新しい粒を出さない */
  emitter: Emitter | null;
  className?: string;
}

/**
 * オーラの粒を動かして描く（SPEC §8.3）。
 * 画面の描き直しには requestAnimationFrame を使う（見た目の動きのためだけ。時間の計算には使わない）。
 * アプリが裏にあるあいだは止まり、戻ったときも粒が一気に出ないよう、1回に進める時間に上限がある。
 */
export function AuraCanvas({ effect, width, height, emitter, className }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  // キャラの位置は描き直しのたびに変わるので、アニメーションを止めずに最新の値を読めるよう ref に入れる
  const emitterRef = useRef(emitter);
  useEffect(() => {
    emitterRef.current = emitter;
  });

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
      fitCanvas(canvas);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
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
    const tick = (time: number) => {
      const dt = last === null ? 0 : (time - last) / 1000;
      last = time;
      const at = emitterRef.current;
      if (at) stepParticles(system, effect, at, dt, Math.random);
      draw();
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [effect, width, height]);

  return <canvas ref={canvasRef} className={className} aria-hidden="true" />;
}

/** 見本の大きさ（座標の範囲） */
const PREVIEW_WIDTH = 120;
const PREVIEW_HEIGHT = 80;
/** 見本で、キャラのかわりに粒を出す場所（右へ進んでいることにする） */
const PREVIEW_EMITTER: Emitter = { x: PREVIEW_WIDTH * 0.62, y: PREVIEW_HEIGHT * 0.45, dirX: 1, dirY: 0 };

/** オーラの見本（動く）。ガチャの結果やオーラの画面で使う */
export function AuraPreview({ aura, className }: { aura: Aura; className?: string }) {
  return (
    <AuraCanvas
      className={className ? `aura-canvas ${className}` : 'aura-canvas'}
      effect={aura.effect}
      width={PREVIEW_WIDTH}
      height={PREVIEW_HEIGHT}
      emitter={PREVIEW_EMITTER}
    />
  );
}

/** 一覧に出す小さな絵の大きさ（座標の範囲） */
const ICON_VIEW = 40;
/** 一覧の絵の、いちばん薄いときの濃さ */
const ICON_MIN_ALPHA = 0.75;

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
    const particle = {
      size: ICON_VIEW * 0.55,
      color: effect.colors[0] ?? '#ffffff',
      rotation: 0.35,
      // 右上へ飛んでいることにする（流れ星の尾や、米粒弾の向き）
      vx: 1,
      vy: -1,
      age: 0,
      phase: 0,
    };
    // 薄いオーラ（霧など）も、一覧では見分けられるよう濃いめに描く
    drawParticle(ctx, effect, particle, ICON_VIEW / 2, ICON_VIEW / 2, Math.max(effect.alpha ?? 1, ICON_MIN_ALPHA));
  }, [aura]);

  return (
    <canvas ref={canvasRef} className={className ? `aura-icon ${className}` : 'aura-icon'} aria-hidden="true" />
  );
}
