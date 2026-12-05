import { describe, expect, it } from 'vitest';
import { visibleFrame } from './equip';

describe('visibleFrame（地図・ホームに出す枠。DESIGN-UPDATE-2 §4.1）', () => {
  it('登録したキャラを使っているときは、装備中の枠を出す', () => {
    expect(visibleFrame('frame-cloud', 3)?.name).toBe('雲の輪');
  });

  it('そらまめ（キャラの番号が null）を使っているときは、枠を装備していても出さない', () => {
    expect(visibleFrame('frame-cloud', null)).toBeNull();
  });

  it('枠を装備していない・一覧にない ID・オーラの ID なら出さない', () => {
    expect(visibleFrame(null, 3)).toBeNull();
    expect(visibleFrame('frame-no-such', 3)).toBeNull();
    expect(visibleFrame('cherry-blossoms', 3)).toBeNull();
  });
});
