/**
 * キャンバス（粒の絵を描く板）で共通に使う処理（オーラ・天気の演出）
 */

/** キャンバスの細かさの上限（画面の画素の何倍まで描くか。上げすぎるとスマホが重くなる） */
const MAX_PIXEL_RATIO = 2;

/** 動きを減らす設定（OSの「視差効果を減らす」など）になっているか */
export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
}

/** キャンバスの画素数を、表示されている大きさに合わせる */
export function fitCanvas(canvas: HTMLCanvasElement) {
  const ratio = Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO);
  const w = Math.max(1, Math.round(canvas.clientWidth * ratio));
  const h = Math.max(1, Math.round(canvas.clientHeight * ratio));
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
}

/** 描く前に、画面を消して、座標の範囲（width×height）がキャンバスいっぱいになるように合わせる */
export function beginFrame(ctx: CanvasRenderingContext2D, canvas: HTMLCanvasElement, width: number, height: number) {
  fitCanvas(canvas);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
}
