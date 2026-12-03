import { describe, expect, it } from 'vitest';
import type { CapitalData, CountryData } from '../../src/data/types.ts';
import { greatCircleKm } from '../../src/lib/geo.ts';
import { buildRoute } from './route.ts';

function capital(id: string, lat: number, lon: number, verified = true): CapitalData {
  return {
    id,
    nameJa: id,
    mofaText: null,
    lat,
    lon,
    coordSource: { name: 'test', url: 'https://example.com', placeName: id },
    verified,
  };
}

function country(code: string, capitals: CapitalData[], verified = true): CountryData {
  return {
    code,
    nameJa: code,
    officialNameJa: null,
    region: 'アジア',
    source: { url: 'https://example.com', updated: null, checkedAt: '2026-12-04' },
    verified,
    capitals,
  };
}

// 北半球の2か所と、南半球の1か所
const countries = [
  country('AA', [capital('a', 10, 100)]),
  country('BB', [capital('b', 12, 104)]),
  country('CC', [capital('c', -5, 102)]),
];

describe('buildRoute（周回ルートのデータを作る）', () => {
  it('出発地から始まり、すべての首都を1回ずつ回る', () => {
    const route = buildRoute(countries, 'b', 'test-1');
    expect(route.id).toBe('test-1');
    expect(route.stops[0]).toBe('b');
    expect([...route.stops].sort()).toEqual(['a', 'b', 'c']);
  });

  it('区間は首都の数と同じだけあり、最後の区間は出発地へ戻る', () => {
    const route = buildRoute(countries, 'b', 'test-1');
    expect(route.segments).toHaveLength(3);
    route.segments.forEach((segment, i) => {
      expect(segment.from).toBe(route.stops[i]);
      expect(segment.to).toBe(route.stops[(i + 1) % route.stops.length]);
    });
  });

  it('区間の距離は大圏距離（km）、1周の距離はその合計', () => {
    const route = buildRoute(countries, 'b', 'test-1');
    const segment = route.segments.find((s) => s.from === 'a' && s.to === 'b') ?? route.segments.find((s) => s.from === 'b' && s.to === 'a')!;
    expect(segment.km).toBeCloseTo(greatCircleKm({ lat: 10, lon: 100 }, { lat: 12, lon: 104 }), 6);
    const sum = route.segments.reduce((total, s) => total + s.km, 0);
    expect(route.totalKm).toBeCloseTo(sum, 6);
  });

  it('赤道を通る区間に印を付ける', () => {
    const route = buildRoute(countries, 'b', 'test-1');
    for (const segment of route.segments) {
      const touchesSouth = segment.from === 'c' || segment.to === 'c';
      expect(segment.crossesEquator).toBe(touchesSouth);
      expect(segment.crossesAntimeridian).toBe(false);
    }
  });

  it('verified: false の国・首都はルートに入れない', () => {
    const withUnverified = [
      ...countries,
      country('DD', [capital('d', 0, 0, false)]),
      country('EE', [capital('e', 1, 1)], false),
    ];
    const route = buildRoute(withUnverified, 'b', 'test-1');
    expect([...route.stops].sort()).toEqual(['a', 'b', 'c']);
  });

  it('出発地が見つからなければエラー', () => {
    expect(() => buildRoute(countries, 'tokyo', 'test-1')).toThrow('出発地 tokyo');
  });
});
