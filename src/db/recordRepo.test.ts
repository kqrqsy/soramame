import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from './db';
import { getEquippedTitleId, loadShownWeekKeys, markWeekResultShown, setEquippedTitleId } from './recordRepo';

beforeEach(async () => {
  await db.delete();
  await db.open();
});

describe('月曜朝のリザルト（出し終えた週を覚える）', () => {
  it('出し終えた週のキーが増えていく', async () => {
    expect(await loadShownWeekKeys()).toEqual(new Set());
    const result = {
      weekKey: '2026-11-30',
      ms: 22 * 3600 * 1000,
      rank: 'gold' as const,
      previous: { ms: 0, rank: 'bronze' as const },
      bestBefore: null,
      isNewBest: false,
    };
    await markWeekResultShown(result, 123);
    expect(await loadShownWeekKeys()).toEqual(new Set(['2026-11-30']));
    expect(await db.weekResults.get('2026-11-30')).toEqual({ weekKey: '2026-11-30', ms: result.ms, rank: 'gold', shownAt: 123 });
  });
});

describe('称号', () => {
  it('選ぶ・外す', async () => {
    expect(await getEquippedTitleId()).toBeNull();
    await setEquippedTitleId('equator-1');
    expect(await getEquippedTitleId()).toBe('equator-1');
    await setEquippedTitleId(null);
    expect(await getEquippedTitleId()).toBeNull();
  });
});
