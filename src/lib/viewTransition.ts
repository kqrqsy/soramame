/**
 * 画面の切り替えの動き（DESIGN.md §3.2）。
 * View Transitions が使える端末では、切り替えを 250ms でふわっと行う。使えない端末・「視差効果を減らす」がオンのときは、動きなしで切り替える。
 */
import { flushSync } from 'react-dom';

function prefersReducedMotion(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** update（画面を変える処理）を、切り替えの動きを付けて行う */
export function withViewTransition(update: () => void): void {
  if (typeof document.startViewTransition !== 'function' || prefersReducedMotion()) {
    update();
    return;
  }
  document.startViewTransition(() => {
    // 切り替えの前後の画面を写すため、画面の書きかえをこの中で終わらせる
    flushSync(update);
  });
}
