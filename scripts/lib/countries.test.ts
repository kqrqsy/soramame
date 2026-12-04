import { describe, expect, it } from 'vitest';
import { buildCountries, parseGeonamesLine, type GeonamesRow, type SourceFile } from './countries.ts';

/** GeoNames の1行（タブ区切り・19列）をテスト用に作る */
function geonamesLine(id: number, name: string, lat: number, lon: number, feature: string, country: string): string {
  const cols = new Array<string>(19).fill('');
  cols[0] = String(id);
  cols[1] = name;
  cols[2] = name;
  cols[4] = String(lat);
  cols[5] = String(lon);
  cols[6] = 'P';
  cols[7] = feature;
  cols[8] = country;
  return cols.join('\t');
}

function sourceWith(countries: SourceFile['countries']): SourceFile {
  return {
    checkedAt: '2026-12-04',
    regionLists: [{ region: 'アジア', url: 'https://example.com/asia', updated: '令和7年2月3日' }],
    coordinates: { name: 'GeoNames', license: 'CC BY 4.0', licenseUrl: 'https://example.com/license' },
    countries,
  };
}

const korea: SourceFile['countries'][number] = {
  code: 'KR',
  nameJa: '韓国',
  officialNameJa: '大韓民国',
  region: 'アジア',
  source: { url: 'https://www.mofa.go.jp/mofaj/area/korea/data.html', updated: '令和8年8月13日' },
  capitals: [{ id: 'kr-seoul', nameJa: 'ソウル', mofaText: 'ソウル', geonameid: 1835848, geonamesName: 'Seoul' }],
};

const seoulRow: GeonamesRow = {
  geonameid: 1835848,
  name: 'Seoul',
  lat: 37.566,
  lon: 126.9784,
  featureCode: 'PPLC',
  countryCode: 'KR',
};

describe('parseGeonamesLine（GeoNames の1行を読む）', () => {
  it('番号・名前・緯度・経度・種類・国コードを取り出す', () => {
    expect(parseGeonamesLine(geonamesLine(1835848, 'Seoul', 37.566, 126.9784, 'PPLC', 'KR'))).toEqual(seoulRow);
  });
});

describe('buildCountries（countries.json の中身を作る）', () => {
  it('座標は GeoNames から入れ、出典と verified を付ける', () => {
    const result = buildCountries(sourceWith([korea]), new Map([[seoulRow.geonameid, seoulRow]]));
    expect(result.countries).toEqual([
      {
        code: 'KR',
        nameJa: '韓国',
        officialNameJa: '大韓民国',
        region: 'アジア',
        source: {
          url: 'https://www.mofa.go.jp/mofaj/area/korea/data.html',
          updated: '令和8年8月13日',
          checkedAt: '2026-12-04',
        },
        verified: true,
        capitals: [
          {
            id: 'kr-seoul',
            nameJa: 'ソウル',
            mofaText: 'ソウル',
            lat: 37.566,
            lon: 126.9784,
            coordSource: { name: 'GeoNames', url: 'https://www.geonames.org/1835848', placeName: 'Seoul' },
            verified: true,
          },
        ],
      },
    ]);
  });

  it('GeoNames に番号が見つからない首都は verified: false にする', () => {
    const result = buildCountries(sourceWith([korea]), new Map());
    const seoul = result.countries[0]!.capitals[0]!;
    expect(seoul.verified).toBe(false);
    expect(result.problems).toContain('kr-seoul: GeoNames に 1835848 が見つからない');
  });

  it('GeoNames の地名が元データの地名とちがう首都は verified: false にする', () => {
    const wrong = { ...seoulRow, name: 'Busan' };
    const result = buildCountries(sourceWith([korea]), new Map([[wrong.geonameid, wrong]]));
    expect(result.countries[0]!.capitals[0]!.verified).toBe(false);
    expect(result.problems).toContain('kr-seoul: GeoNames の地名が Busan（元データは Seoul）');
  });

  it('GeoNames の国コードが国とちがう首都は verified: false にする', () => {
    const wrong = { ...seoulRow, countryCode: 'KP' };
    const result = buildCountries(sourceWith([korea]), new Map([[wrong.geonameid, wrong]]));
    expect(result.countries[0]!.capitals[0]!.verified).toBe(false);
    expect(result.problems).toContain('kr-seoul: GeoNames の国コードが KP（国は KR）');
  });

  it('出典URLも出典メモもない国は、国も首都も verified: false にする', () => {
    const noSource = { ...korea, source: { url: null, updated: null } };
    const result = buildCountries(sourceWith([noSource]), new Map([[seoulRow.geonameid, seoulRow]]));
    expect(result.countries[0]!.verified).toBe(false);
    expect(result.countries[0]!.capitals[0]!.verified).toBe(false);
    expect(result.problems).toContain('KR: 出典がない');
  });

  it('出典URLがなくても、出典メモ（本人の決定など）があれば verified: true', () => {
    const japan = {
      code: 'JP',
      nameJa: '日本',
      officialNameJa: null,
      region: null,
      source: { url: null, updated: null, note: 'SPEC.md §5.2 による' },
      capitals: [{ id: 'jp-tokyo', nameJa: '東京', mofaText: null, geonameid: 1850147, geonamesName: 'Tokyo' }],
    };
    const tokyo: GeonamesRow = { geonameid: 1850147, name: 'Tokyo', lat: 35.6895, lon: 139.69171, featureCode: 'PPLC', countryCode: 'JP' };
    const result = buildCountries(sourceWith([japan]), new Map([[tokyo.geonameid, tokyo]]));
    expect(result.countries[0]!.verified).toBe(true);
    expect(result.countries[0]!.source.note).toBe('SPEC.md §5.2 による');
    expect(result.countries[0]!.capitals[0]!.verified).toBe(true);
    expect(result.problems).toEqual([]);
  });

  it('首都の id が重複していたら問題として報告する', () => {
    const twin = { ...korea, code: 'XX', source: korea.source };
    const xxSeoul = { ...seoulRow };
    const result = buildCountries(sourceWith([korea, twin]), new Map([[xxSeoul.geonameid, xxSeoul]]));
    expect(result.problems).toContain('kr-seoul: id が重複している');
  });
});
