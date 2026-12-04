import { describe, expect, it } from 'vitest';
import { achievementDefs } from '../lib/achievements';
import { ACHIEVEMENT_CONTEXT } from './achievementContext';
import { COUNTRIES, ROUTE } from './world';

describe('ACHIEVEMENT_CONTEXT（アプリのデータから作った、実績の計算に使う情報）', () => {
  it('地域は外務省の7地域。東京以外のルートの首都が、どれか1つの地域に入る（日本は地域が決まっていない）', () => {
    const regions = ACHIEVEMENT_CONTEXT.regionCapitals;
    expect([...regions.keys()].sort()).toEqual(['アジア', 'アフリカ', '中南米', '中東', '北米', '大洋州', '欧州'].sort());
    const all = [...regions.values()].flatMap((set) => [...set]);
    expect(new Set(all).size).toBe(all.length);
    expect(all.length).toBe(ROUTE.stops.length - 1);
    expect(all).not.toContain('jp-tokyo');
  });

  it('地域ごとの首都の数は、元データの国の地域と同じ（アジアは日本を除く21か所）', () => {
    expect(ACHIEVEMENT_CONTEXT.regionCapitals.get('アジア')?.size).toBe(21);
    for (const [region, capitals] of ACHIEVEMENT_CONTEXT.regionCapitals) {
      const expected = COUNTRIES.filter((c) => c.region === region).flatMap((c) => c.capitals).length;
      expect(capitals.size, region).toBe(expected);
    }
  });

  it('全世界のルートは、赤道と180度経線を通る（SPEC §5.4）', () => {
    const kinds = ACHIEVEMENT_CONTEXT.crossingPoints.map((p) => p.kind);
    expect(kinds).toContain('equator');
    expect(kinds).toContain('antimeridian');
    expect(ACHIEVEMENT_CONTEXT.worldTourReady).toBe(true);
  });

  it('全世界のルートでは、「準備中」の実績はない', () => {
    const unavailable = achievementDefs(ACHIEVEMENT_CONTEXT)
      .filter((d) => !d.available)
      .map((d) => d.id);
    expect(unavailable).toEqual([]);
  });

  it('フェーズ8までの記録（ルートのIDなし）は、アジアのルート（asia-1）でたどり直す。アジアのルートは赤道を2回通る', () => {
    expect(ACHIEVEMENT_CONTEXT.legacyRouteId).toBe('asia-1');
    const asia = ACHIEVEMENT_CONTEXT.pastRoutes?.get('asia-1');
    expect(asia?.route.stops).toHaveLength(22);
    expect(asia?.crossingPoints.map((p) => p.kind)).toEqual(['equator', 'equator']);
  });
});
