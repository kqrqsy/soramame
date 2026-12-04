/**
 * 周回ルート（src/data/route.json）を作る開発用スクリプト（SPEC §5.2）。
 *
 * 使い方：
 *   1. 先に npm run data:countries で countries.json を作っておく
 *   2. npm run data:route
 *
 * 東京から出発し、確認済み（verified）の首都をすべて回って東京へ戻るルートを、
 * 最近傍法＋2-opt法で作る。
 * ルートの中身が変わったら、ROUTE_ID を変えること（保存してある旅の進み具合と区別するため）。
 */
import { readFileSync, writeFileSync } from 'node:fs';
import type { CountriesFile } from '../src/data/types.ts';
import { buildRoute } from './lib/route.ts';

const ROUTE_ID = 'world-1';
const START_CAPITAL_ID = 'jp-tokyo';

const COUNTRIES_PATH = new URL('../src/data/countries.json', import.meta.url);
const OUTPUT_PATH = new URL('../src/data/route.json', import.meta.url);

const { countries } = JSON.parse(readFileSync(COUNTRIES_PATH, 'utf-8')) as CountriesFile;
const route = buildRoute(countries, START_CAPITAL_ID, ROUTE_ID);
writeFileSync(OUTPUT_PATH, JSON.stringify(route, null, 2) + '\n', 'utf-8');

const names = new Map(countries.flatMap((c) => c.capitals.map((cap) => [cap.id, cap.nameJa] as const)));
const longest = route.segments.reduce((a, b) => (b.km > a.km ? b : a));
console.log(`route.json を書き出しました（${route.id}）`);
console.log(`  首都：${route.stops.length}か所`);
console.log(`  1周の距離：約${Math.round(route.totalKm).toLocaleString('ja-JP')} km`);
console.log(`  最長の区間：${names.get(longest.from)}→${names.get(longest.to)} 約${Math.round(longest.km).toLocaleString('ja-JP')} km`);
console.log(`  赤道を通る区間：${route.segments.filter((s) => s.crossesEquator).length}`);
console.log(`  180度経線を通る区間：${route.segments.filter((s) => s.crossesAntimeridian).length}`);
console.log(`  順番：${route.stops.map((id) => names.get(id)).join('→')}→${names.get(route.stops[0]!)}`);
