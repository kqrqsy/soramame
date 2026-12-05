import { describe, expect, it } from 'vitest';
import { OWN_GESTURES_ATTR, installPageGuards, shouldBlockTouchMove } from './pageGuards';

/** 指の本数と、指を置いた場所（地図の中か）を持たせた touchmove を作る */
function touchMove(touchCount: number, insideMap: boolean): Event {
  const event = new Event('touchmove', { cancelable: true });
  Object.defineProperty(event, 'touches', { value: { length: touchCount } });
  const target = { closest: (selector: string) => (insideMap && selector === `[${OWN_GESTURES_ATTR}]` ? {} : null) };
  Object.defineProperty(event, 'target', { value: target });
  return event;
}

describe('ページの拡大を止める（DESIGN.md §11.3）', () => {
  it('2本以上の指で動かしたら止める。地図の中と、1本の指（スクロール）は止めない', () => {
    expect(shouldBlockTouchMove(2, false)).toBe(true);
    expect(shouldBlockTouchMove(3, false)).toBe(true);
    expect(shouldBlockTouchMove(1, false)).toBe(false);
    expect(shouldBlockTouchMove(2, true)).toBe(false);
  });

  it('Safari のピンチ（gesturestart・gesturechange・gestureend）を止める', () => {
    const doc = new EventTarget();
    const uninstall = installPageGuards(doc);
    for (const type of ['gesturestart', 'gesturechange', 'gestureend']) {
      const event = new Event(type, { cancelable: true });
      doc.dispatchEvent(event);
      expect(event.defaultPrevented).toBe(true);
    }
    uninstall();
  });

  it('地図の外の2本指の touchmove だけを止める', () => {
    const doc = new EventTarget();
    const uninstall = installPageGuards(doc);
    const outside = touchMove(2, false);
    const inside = touchMove(2, true);
    const scroll = touchMove(1, false);
    doc.dispatchEvent(outside);
    doc.dispatchEvent(inside);
    doc.dispatchEvent(scroll);
    expect(outside.defaultPrevented).toBe(true);
    expect(inside.defaultPrevented).toBe(false);
    expect(scroll.defaultPrevented).toBe(false);
    uninstall();
  });

  it('外したら、もう止めない', () => {
    const doc = new EventTarget();
    installPageGuards(doc)();
    const event = new Event('gesturestart', { cancelable: true });
    doc.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(false);
  });
});
