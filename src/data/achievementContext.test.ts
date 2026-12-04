import { describe, expect, it } from 'vitest';
import { achievementDefs } from '../lib/achievements';
import { ACHIEVEMENT_CONTEXT } from './achievementContext';
import { ROUTE } from './world';

describe('ACHIEVEMENT_CONTEXT（アプリのデータから作った、実績の計算に使う情報）', () => {
  it('アジアの地域には、東京以外のルートの首都がすべて入る（日本は地域が決まっていない）', () => {
    const asia = ACHIEVEMENT_CONTEXT.regionCapitals.get('アジア');
    expect(asia?.size).toBe(ROUTE.stops.length - 1);
    expect(asia?.has('jp-tokyo')).toBe(false);
  });

  it('いまのルートは、赤道を2回通り、180度経線は通らない（SPEC §5.2）', () => {
    const kinds = ACHIEVEMENT_CONTEXT.crossingPoints.map((p) => p.kind);
    expect(kinds).toEqual(['equator', 'equator']);
  });

  it('いまのルートでは、日付変更線越えと世界一周は「準備中」', () => {
    const unavailable = achievementDefs(ACHIEVEMENT_CONTEXT)
      .filter((d) => !d.available)
      .map((d) => d.id);
    expect(unavailable).toEqual(['antimeridian-1', 'world-1', 'world-3']);
  });
});
