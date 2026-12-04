/**
 * 国・首都データ（src/data/countries.json）を作る開発用スクリプト。
 *
 * 使い方：
 *   1. GeoNames の cities15000.zip をダウンロードして展開する
 *      https://download.geonames.org/export/dump/cities15000.zip
 *      （リポジトリには入れない。ライセンスは CC BY 4.0）
 *   2. npm run data:countries -- <展開した cities15000.txt のパス>
 *
 * 元データ（国名・首都名など、外務省で確認した内容）は scripts/data/world.source.json に手で書く。
 * 座標は GeoNames から取り、番号・地名・国コードが元データと一致するか照合する。
 */
import { readFileSync, writeFileSync } from 'node:fs';
import type { CountriesFile } from '../src/data/types.ts';
import { buildCountries, parseGeonamesLine, type GeonamesRow, type SourceFile } from './lib/countries.ts';

const SOURCE_PATH = new URL('./data/world.source.json', import.meta.url);
const OUTPUT_PATH = new URL('../src/data/countries.json', import.meta.url);
/** 外務省「国・地域」の入り口のページ（設定画面のクレジットに出す） */
const REGION_INDEX_URL = 'https://www.mofa.go.jp/mofaj/area/index.html';

const geonamesPath = process.argv[2];
if (!geonamesPath) {
  console.error('GeoNames のファイル（cities15000.txt）のパスを指定してください');
  console.error('例：npm run data:countries -- C:/Users/me/Downloads/cities15000.txt');
  process.exit(1);
}

const source = JSON.parse(readFileSync(SOURCE_PATH, 'utf-8')) as SourceFile;

const wanted = new Set(source.countries.flatMap((c) => c.capitals.map((cap) => cap.geonameid)));
const geonames = new Map<number, GeonamesRow>();
for (const line of readFileSync(geonamesPath, 'utf-8').split('\n')) {
  if (!line.trim()) continue;
  const row = parseGeonamesLine(line);
  if (wanted.has(row.geonameid)) geonames.set(row.geonameid, row);
}

const { countries, problems } = buildCountries(source, geonames);

const output: CountriesFile = {
  description: '国・首都データ。scripts/build-countries.ts で作ったもの。手で書きかえず、元データ（scripts/data/）を直して作り直す',
  sources: {
    regionIndexUrl: REGION_INDEX_URL,
    regionLists: source.regionLists,
    coordinates: { name: source.coordinates.name, license: source.coordinates.license, licenseUrl: source.coordinates.licenseUrl },
  },
  countries,
};
writeFileSync(OUTPUT_PATH, JSON.stringify(output, null, 2) + '\n', 'utf-8');

const capitalCount = countries.reduce((n, c) => n + c.capitals.length, 0);
const verifiedCount = countries.reduce((n, c) => n + c.capitals.filter((cap) => cap.verified).length, 0);
console.log(`countries.json を書き出しました：${countries.length}か国、首都${capitalCount}か所（確認済み ${verifiedCount}か所）`);
if (problems.length > 0) {
  console.warn('\n次のものは確認できなかったため verified: false にしました（アプリには出ません）：');
  for (const problem of problems) console.warn(`  - ${problem}`);
}
