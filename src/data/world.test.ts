import { describe, expect, it } from 'vitest';
import { greatCircleKm } from '../lib/geo';
import {
  capitalById,
  capitalLabel,
  COUNTRIES,
  countryOfCapital,
  positionLatLon,
  ROUTE,
  ROUTE_COUNTRIES,
  seasonAtTravel,
  segmentLabel,
} from './world';
import { initialTravelState, type TravelState } from '../lib/travel';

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

describe('ROUTE_COUNTRIES（図鑑で国を並べる順）', () => {
  it('ルートで回る国を、初めて通る順に1回ずつ並べる（日本から）', () => {
    const codes = ROUTE_COUNTRIES.map((c) => c.code);
    expect(codes[0]).toBe('JP');
    expect(new Set(codes).size).toBe(codes.length);
    const expected = [...new Set(ROUTE.stops.map((id) => countryOfCapital(id)!.code))];
    expect(codes).toEqual(expected);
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

describe('segmentLabel（作業中の現在地の表示）', () => {
  const position = {
    segmentIndex: 0,
    fromId: 'jp-tokyo',
    toId: 'kr-seoul',
    segmentKm: 1153,
    progressKm: 722.8,
    remainingKm: 430.2,
    fraction: 0.6269,
  };

  it('「出発地 → 次の首都（進んだ割合・残りの距離）」の形', () => {
    expect(segmentLabel(position)).toBe('東京 → ソウル（62%・残り431km）');
  });

  it('割合は切り捨てて、着く前に100%と出さない', () => {
    expect(segmentLabel({ ...position, fraction: 0.9999, remainingKm: 0.1 })).toBe('東京 → ソウル（99%・残り1km）');
  });
});

describe('positionLatLon（いまいる地点の緯度・経度）', () => {
  const tokyo = capitalById('jp-tokyo')!;
  const seoul = capitalById('kr-seoul')!;
  const base = { segmentIndex: 0, fromId: 'jp-tokyo', toId: 'kr-seoul', segmentKm: 1153, progressKm: 0, remainingKm: 1153 };

  it('出発したばかりなら出発地、着く直前なら次の首都', () => {
    expect(positionLatLon({ ...base, fraction: 0 })).toEqual({ lat: tokyo.lat, lon: tokyo.lon });
    const end = positionLatLon({ ...base, fraction: 1 })!;
    expect(end.lat).toBeCloseTo(seoul.lat, 6);
    expect(end.lon).toBeCloseTo(seoul.lon, 6);
  });

  it('途中なら、2つの首都の間', () => {
    const mid = positionLatLon({ ...base, fraction: 0.5 })!;
    expect(mid.lon).toBeGreaterThan(seoul.lon);
    expect(mid.lon).toBeLessThan(tokyo.lon);
  });

  it('首都が見つからなければ undefined', () => {
    expect(positionLatLon({ ...base, fromId: 'xx-unknown', fraction: 0.5 })).toBeUndefined();
  });
});

describe('seasonAtTravel（いまいる場所の季節。季節ピックアップに使う。SPEC §7.4）', () => {
  /** その首都を出発したばかりの旅の進み具合 */
  const at = (capitalId: string): TravelState => ({ ...initialTravelState(ROUTE), fromIndex: ROUTE.stops.indexOf(capitalId) });

  it('北半球（東京）：4月は春、8月は夏、10月は秋、1月は冬', () => {
    const tokyo = at('jp-tokyo');
    expect(seasonAtTravel(tokyo, 0, new Date(2026, 3, 1))).toBe('spring');
    expect(seasonAtTravel(tokyo, 0, new Date(2026, 7, 1))).toBe('summer');
    expect(seasonAtTravel(tokyo, 0, new Date(2026, 9, 1))).toBe('autumn');
    expect(seasonAtTravel(tokyo, 0, new Date(2027, 0, 1))).toBe('winter');
  });

  it('南半球（キャンベラ）は季節が逆：12月は夏', () => {
    expect(seasonAtTravel(at('au-canberra'), 0, new Date(2026, 11, 4))).toBe('summer');
  });

  it('熱帯（シンガポール）では季節がない', () => {
    expect(seasonAtTravel(at('sg-singapore'), 0, new Date(2026, 11, 4))).toBeNull();
  });

  it('作業中なら、この作業で進んだ分も足した場所で決める', () => {
    // 熱帯の首都から、熱帯でない首都へ向かう区間を探し、着く直前まで進んだときの季節を見る
    const tropical = (id: string) => Math.abs(capitalById(id)!.lat) <= 23.4;
    const index = ROUTE.segments.findIndex((s) => tropical(s.from) && !tropical(s.to));
    expect(index).toBeGreaterThanOrEqual(0);
    const segment = ROUTE.segments[index]!;
    const start = at(segment.from);
    const date = new Date(2026, 11, 4);
    expect(seasonAtTravel(start, 0, date)).toBeNull();
    const activeMs = ((segment.km - 1) / 20) * 60 * 1000;
    expect(seasonAtTravel(start, activeMs, date)).toBe(seasonAtTravel(at(segment.to), 0, date));
    expect(seasonAtTravel(start, activeMs, date)).not.toBeNull();
  });
});
