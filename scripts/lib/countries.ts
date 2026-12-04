/**
 * 国・首都の元データ（手で確認したもの）と GeoNames の座標から、countries.json の中身を作る。
 * アプリの中では使わない（開発用スクリプト専用）。
 */
import type { CapitalData, CountryData } from '../../src/data/types.ts';

/** 元データ（scripts/data/*.source.json）の形 */
export interface SourceFile {
  checkedAt: string;
  /** 外務省の地域ページ（国の一覧と地域の出典） */
  regionLists: Array<{ region: string; url: string; updated: string }>;
  regionNote?: string;
  coordinates: { name: string; license: string; licenseUrl: string; file?: string; downloadedAt?: string };
  countries: Array<{
    code: string;
    nameJa: string;
    officialNameJa: string | null;
    region: string | null;
    source: { url: string | null; updated: string | null; note?: string };
    capitals: Array<{
      id: string;
      nameJa: string;
      mofaText: string | null;
      geonameid: number;
      /** GeoNames での地名（取り違え防止の照合用） */
      geonamesName: string;
      note?: string;
    }>;
  }>;
}

/** GeoNames のファイル（cities15000.txt など）の1行から使う部分 */
export interface GeonamesRow {
  geonameid: number;
  name: string;
  lat: number;
  lon: number;
  featureCode: string;
  countryCode: string;
}

/** GeoNames のファイルの1行（タブ区切り）を読む。列の並びは readme.txt の説明による */
export function parseGeonamesLine(line: string): GeonamesRow {
  const cols = line.split('\t');
  return {
    geonameid: Number(cols[0]),
    name: cols[1] ?? '',
    lat: Number(cols[4]),
    lon: Number(cols[5]),
    featureCode: cols[7] ?? '',
    countryCode: cols[8] ?? '',
  };
}

export interface BuildCountriesResult {
  countries: CountryData[];
  /** 確認できなかったことの一覧。空でなければ、その国・首都は verified: false になっている */
  problems: string[];
}

/**
 * countries.json の国の一覧を作る。
 * - 国の verified：出典URL、または出典メモ（本人の決定など）があるとき true
 * - 首都の verified：国が verified で、GeoNames の番号・地名・国コードがすべて一致したとき true
 */
export function buildCountries(source: SourceFile, geonames: ReadonlyMap<number, GeonamesRow>): BuildCountriesResult {
  const problems: string[] = [];
  const seenIds = new Set<string>();

  const countries = source.countries.map((country): CountryData => {
    const countryVerified = country.source.url !== null || Boolean(country.source.note);
    if (!countryVerified) problems.push(`${country.code}: 出典がない`);

    const capitals = country.capitals.map((capital): CapitalData => {
      if (seenIds.has(capital.id)) problems.push(`${capital.id}: id が重複している`);
      seenIds.add(capital.id);

      const row = geonames.get(capital.geonameid);
      let coordOk = true;
      if (!row) {
        problems.push(`${capital.id}: GeoNames に ${capital.geonameid} が見つからない`);
        coordOk = false;
      } else {
        if (row.name !== capital.geonamesName) {
          problems.push(`${capital.id}: GeoNames の地名が ${row.name}（元データは ${capital.geonamesName}）`);
          coordOk = false;
        }
        if (row.countryCode !== country.code) {
          problems.push(`${capital.id}: GeoNames の国コードが ${row.countryCode}（国は ${country.code}）`);
          coordOk = false;
        }
      }

      return {
        id: capital.id,
        nameJa: capital.nameJa,
        mofaText: capital.mofaText,
        lat: row?.lat ?? 0,
        lon: row?.lon ?? 0,
        coordSource: {
          name: source.coordinates.name,
          url: `https://www.geonames.org/${capital.geonameid}`,
          placeName: row?.name ?? capital.geonamesName,
        },
        verified: countryVerified && coordOk,
        ...(capital.note ? { note: capital.note } : {}),
      };
    });

    return {
      code: country.code,
      nameJa: country.nameJa,
      officialNameJa: country.officialNameJa,
      region: country.region,
      source: {
        url: country.source.url,
        updated: country.source.updated,
        checkedAt: source.checkedAt,
        ...(country.source.note ? { note: country.source.note } : {}),
      },
      verified: countryVerified,
      capitals,
    };
  });

  return { countries, problems };
}
