import { describe, expect, it } from 'vitest';
import { GAME_CONFIG } from '../config/gameConfig';
import { drawSouvenir, pickStar, settleSouvenirs, souvenirKinds, type SouvenirLookup } from './souvenir';

/** テスト用のおみやげの一覧（KR は3種類とも確認済み、TL は★2だけ確認済み、ほかの国はなし） */
const lookup: SouvenirLookup = (country, star) => {
  if (country === 'KR') return { id: `kr-${star}` };
  if (country === 'TL' && star === 2) return { id: 'tl-2' };
  return undefined;
};

/** 決めた数を順番に返す「乱数」 */
function fixed(...values: number[]) {
  let i = 0;
  return () => values[i++ % values.length]!;
}

describe('pickStar（★1 50%／★2 30%／★3 20%。SPEC §10）', () => {
  const rates = GAME_CONFIG.souvenirRates;

  it('乱数の値の範囲で★が決まる', () => {
    expect(pickStar(0)).toBe(1);
    expect(pickStar(rates[1] - 0.0001)).toBe(1);
    expect(pickStar(rates[1])).toBe(2);
    expect(pickStar(rates[1] + rates[2] - 0.0001)).toBe(2);
    expect(pickStar(rates[1] + rates[2])).toBe(3);
    expect(pickStar(0.9999999)).toBe(3);
  });

  it('たくさん引くと、だいたい決めた割合になる', () => {
    const counts = { 1: 0, 2: 0, 3: 0 };
    const n = 10000;
    for (let i = 0; i < n; i++) counts[pickStar((i + 0.5) / n)]++;
    expect(counts[1] / n).toBeCloseTo(rates[1], 2);
    expect(counts[2] / n).toBeCloseTo(rates[2], 2);
    expect(counts[3] / n).toBeCloseTo(rates[3], 2);
  });
});

describe('drawSouvenir（着いた国のおみやげを1つ引く）', () => {
  it('★を決めて、その国のその★のおみやげを返す', () => {
    expect(drawSouvenir('KR', fixed(0.1), lookup)).toEqual({ star: 1, souvenirId: 'kr-1' });
    expect(drawSouvenir('KR', fixed(0.6), lookup)).toEqual({ star: 2, souvenirId: 'kr-2' });
    expect(drawSouvenir('KR', fixed(0.95), lookup)).toEqual({ star: 3, souvenirId: 'kr-3' });
  });

  it('引いた★のおみやげがまだない（確認できていない）ときは「準備中」（souvenirId が null）', () => {
    expect(drawSouvenir('TL', fixed(0.1), lookup)).toEqual({ star: 1, souvenirId: null });
    expect(drawSouvenir('TL', fixed(0.6), lookup)).toEqual({ star: 2, souvenirId: 'tl-2' });
  });

  it('おみやげが1つもない国や、国がわからないときも「準備中」', () => {
    expect(drawSouvenir('JP', fixed(0.1), lookup).souvenirId).toBeNull();
    expect(drawSouvenir(undefined, fixed(0.1), lookup).souvenirId).toBeNull();
  });
});

describe('souvenirKinds（新しく手に入れたか・かぶったか・準備中か）', () => {
  it('持っていなければ「新しい」、持っていれば「かぶり」', () => {
    const kinds = souvenirKinds(
      [
        { star: 1, souvenirId: 'kr-1' },
        { star: 2, souvenirId: 'kr-2' },
      ],
      new Set(['kr-2']),
    );
    expect(kinds).toEqual(['new', 'duplicate']);
  });

  it('同じ作業の中で2回目に引いたものは「かぶり」', () => {
    const kinds = souvenirKinds(
      [
        { star: 1, souvenirId: 'kr-1' },
        { star: 1, souvenirId: 'kr-1' },
      ],
      new Set(),
    );
    expect(kinds).toEqual(['new', 'duplicate']);
  });

  it('準備中は「準備中」', () => {
    expect(souvenirKinds([{ star: 3, souvenirId: null }], new Set())).toEqual(['notReady']);
  });
});

describe('settleSouvenirs（作業を終えたときに、おみやげを持ち物に入れ、豆を数える）', () => {
  const arrivals = [
    { capitalId: 'kr-seoul', at: 1000, draw: { star: 1 as const, souvenirId: 'kr-1' } },
    { capitalId: 'tl-dili', at: 2000, draw: { star: 3 as const, souvenirId: null } },
    { capitalId: 'kr-seoul', at: 3000, draw: { star: 1 as const, souvenirId: 'kr-1' } },
    { capitalId: 'kr-seoul', at: 4000, draw: { star: 2 as const, souvenirId: 'kr-2' } },
  ];

  it('新しいおみやげは、初めて手に入れた時刻と首都を覚え、回数を1にする', () => {
    const { rows } = settleSouvenirs(arrivals, []);
    expect(rows.find((r) => r.id === 'kr-2')).toEqual({ id: 'kr-2', count: 1, firstAt: 4000, firstCapitalId: 'kr-seoul' });
  });

  it('同じ作業で2回手に入れたら、回数は2。初めての時刻は1回目のまま', () => {
    const { rows } = settleSouvenirs(arrivals, []);
    expect(rows.find((r) => r.id === 'kr-1')).toEqual({ id: 'kr-1', count: 2, firstAt: 1000, firstCapitalId: 'kr-seoul' });
  });

  it('もう持っていたおみやげは、回数だけ増やす', () => {
    const owned = [{ id: 'kr-2', count: 3, firstAt: 10, firstCapitalId: 'kr-seoul' }];
    const { rows, kinds } = settleSouvenirs(arrivals, owned);
    expect(rows.find((r) => r.id === 'kr-2')).toEqual({ id: 'kr-2', count: 4, firstAt: 10, firstCapitalId: 'kr-seoul' });
    expect(kinds[3]).toBe('duplicate');
  });

  it('準備中のおみやげは持ち物に入れない', () => {
    const { rows } = settleSouvenirs(arrivals, []);
    expect(rows.map((r) => r.id).sort()).toEqual(['kr-1', 'kr-2']);
  });

  it('かぶったら豆10粒、準備中も豆10粒（SPEC §7.1・§18.3）。新しいものは0粒', () => {
    const { beans, kinds } = settleSouvenirs(arrivals, []);
    expect(kinds).toEqual(['new', 'notReady', 'duplicate', 'new']);
    expect(beans).toBe(GAME_CONFIG.beans.onDuplicateSouvenir + GAME_CONFIG.beans.onSouvenirNotReady);
  });

  it('着いた首都がなければ、何も変えない', () => {
    expect(settleSouvenirs([], [])).toEqual({ rows: [], kinds: [], beans: 0 });
  });
});
