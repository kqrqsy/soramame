import { describe, expect, it } from 'vitest';
import { greatCircleKm } from '../lib/geo';
import { capitalById, capitalLabel, COUNTRIES, countryOfCapital, ROUTE } from './world';

describe('国・首都データ（countries.json）', () => {
  it('アプリに出す国は、出典URLか出典メモがあり、確認日が入っている', () => {
    for (const country of COUNTRIES) {
      expect(country.verified).toBe(true);
      expect(country.source.url !== null || Boolean(country.source.note)).toBe(true);
      expect(country.source.checkedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });

  it('アプリに出す首都は、確認済みで、座標の出典URLがある', () => {
    for (const capital of COUNTRIES.flatMap((c) => c.capitals)) {
      expect(capital.verified).toBe(true);
      expect(capital.coordSource.url).toMatch(/^https:\/\/www\.geonames\.org\/\d+$/);
      expect(Math.abs(capital.lat)).toBeLessThanOrEqual(90);
      expect(Math.abs(capital.lon)).toBeLessThanOrEqual(180);
    }
  });
});

describe('ルート（route.json）', () => {
  it('東京から出発する', () => {
    expect(ROUTE.stops[0]).toBe('jp-tokyo');
  });

  it('確認済みの首都を、すべて1回ずつ回る', () => {
    const capitalIds = COUNTRIES.flatMap((c) => c.capitals.map((cap) => cap.id)).sort();
    expect([...ROUTE.stops].sort()).toEqual(capitalIds);
  });

  it('区間は首都の順番どおりにつながり、最後は東京へ戻る', () => {
    expect(ROUTE.segments).toHaveLength(ROUTE.stops.length);
    ROUTE.segments.forEach((segment, i) => {
      expect(segment.from).toBe(ROUTE.stops[i]);
      expect(segment.to).toBe(ROUTE.stops[(i + 1) % ROUTE.stops.length]);
    });
  });

  it('区間の距離は、いまの首都データの座標から計算した距離と同じ（データを直したらルートも作り直す）', () => {
    for (const segment of ROUTE.segments) {
      const from = capitalById(segment.from)!;
      const to = capitalById(segment.to)!;
      expect(segment.km).toBeCloseTo(greatCircleKm(from, to), 6);
    }
    const sum = ROUTE.segments.reduce((total, s) => total + s.km, 0);
    expect(ROUTE.totalKm).toBeCloseTo(sum, 6);
  });
});

describe('首都の表示名', () => {
  it('首都名（国名）の形で出す', () => {
    expect(capitalLabel('kr-seoul')).toBe('ソウル（韓国）');
    expect(countryOfCapital('kr-seoul')?.nameJa).toBe('韓国');
  });

  it('首都名と国名が同じなら、1つだけ出す', () => {
    expect(capitalLabel('sg-singapore')).toBe('シンガポール');
  });

  it('見つからない首都は「不明な地点」', () => {
    expect(capitalById('xx-unknown')).toBeUndefined();
    expect(capitalLabel('xx-unknown')).toBe('不明な地点');
  });
});
