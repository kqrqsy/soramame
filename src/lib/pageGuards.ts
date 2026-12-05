/**
 * ページ全体の拡大を止める（DESIGN.md §11.3）。
 * ダブルタップの拡大は CSS（styles/base.css の touch-action）で止め、ここではピンチ（2本指）の拡大を止める。
 * 地図のように、指の操作を自分で受けるところ（この属性を付けた要素）の中では止めない
 */
export const OWN_GESTURES_ATTR = 'data-own-gestures';

/** 2本以上の指で動かしていて、地図などの外なら止める（1本の指はスクロールなので止めない） */
export function shouldBlockTouchMove(touchCount: number, insideOwnGestures: boolean): boolean {
  return touchCount >= 2 && !insideOwnGestures;
}

function insideOwnGestures(target: EventTarget | null): boolean {
  const element = target as { closest?: (selector: string) => unknown } | null;
  return typeof element?.closest === 'function' && element.closest(`[${OWN_GESTURES_ATTR}]`) != null;
}

/** 止める仕組みを document に付ける。返した関数を呼ぶと外れる */
export function installPageGuards(doc: EventTarget): () => void {
  // Safari だけの「gesture〜」（ピンチ）を止める
  const stopGesture = (event: Event) => event.preventDefault();
  const stopPinch = (event: Event) => {
    const touches = (event as TouchEvent).touches;
    if (shouldBlockTouchMove(touches?.length ?? 0, insideOwnGestures(event.target))) event.preventDefault();
  };
  const gestureTypes = ['gesturestart', 'gesturechange', 'gestureend'];
  for (const type of gestureTypes) doc.addEventListener(type, stopGesture);
  // passive: false にしないと、止めることができない
  doc.addEventListener('touchmove', stopPinch, { passive: false });
  return () => {
    for (const type of gestureTypes) doc.removeEventListener(type, stopGesture);
    doc.removeEventListener('touchmove', stopPinch);
  };
}
