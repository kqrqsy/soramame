/**
 * アプリで使う国・首都データとルート。
 * 出典を確認できていない（verified: false の）国・首都は、ここで取り除き、アプリには出さない（SPEC §18.1）。
 * データそのものは scripts/build-countries.ts・scripts/build-route.ts で作る。
 */
import countriesJson from './countries.json';
import routeJson from './route.json';
import { formatKm } from '../lib/format';
import { interpolateGreatCircle, type LatLon } from '../lib/geo';
import type { TravelPosition } from '../lib/travel';
import type { CapitalData, CountriesFile, CountryData, RouteFile } from './types';

const countriesFile = countriesJson as CountriesFile;

/** 確認済みの国（首都も確認済みのものだけ） */
export const COUNTRIES: ReadonlyArray<CountryData> = countriesFile.countries
  .filter((country) => country.verified)
  .map((country) => ({ ...country, capitals: country.capitals.filter((capital) => capital.verified) }));

/** 周回ルート */
export const ROUTE: RouteFile = routeJson as RouteFile;

/**
 * いまのルートが全世界をめぐるルートか。フェーズ9で全世界のルートにしたら true にする。
 * 実績「世界一周」は、これが true のときだけ数える（アジアだけのルートの周は数えない。SPEC §17）
 */
export const ROUTE_COVERS_WORLD = false;

/** データの出典（設定画面のクレジットに出す） */
export const WORLD_SOURCES = countriesFile.sources;

const capitals = new Map<string, { capital: CapitalData; country: CountryData }>();
for (const country of COUNTRIES) {
  for (const capital of country.capitals) capitals.set(capital.id, { capital, country });
}

/** 首都のIDから首都を探す */
export function capitalById(id: string): CapitalData | undefined {
  return capitals.get(id)?.capital;
}

/** 首都のIDから、その国を探す */
export function countryOfCapital(id: string): CountryData | undefined {
  return capitals.get(id)?.country;
}

/** 首都の表示名（例：「ソウル（韓国）」）。首都名と国名が同じなら1つだけ（例：「シンガポール」） */
export function capitalLabel(id: string): string {
  const found = capitals.get(id);
  if (!found) return '不明な地点';
  const { capital, country } = found;
  return capital.nameJa === country.nameJa ? capital.nameJa : `${capital.nameJa}（${country.nameJa}）`;
}

/** 首都名だけ（見つからなければ「不明な地点」） */
export function capitalName(id: string): string {
  return capitals.get(id)?.capital.nameJa ?? '不明な地点';
}

/** 作業中の現在地の表示（例：「東京 → ソウル（62%・残り431km）」）。割合は切り捨て、残りは切り上げ */
export function segmentLabel(position: TravelPosition): string {
  const percent = Math.floor(position.fraction * 100);
  return `${capitalName(position.fromId)} → ${capitalName(position.toId)}（${percent}%・残り${formatKm(position.remainingKm, 'ceil')}）`;
}

/** いまいる地点の緯度・経度（区間の出発地と次の首都の間を、大圏航路で進んだところ）。首都が見つからなければ undefined */
export function positionLatLon(position: TravelPosition): LatLon | undefined {
  const from = capitalById(position.fromId);
  const to = capitalById(position.toId);
  if (!from || !to) return undefined;
  return interpolateGreatCircle(from, to, position.fraction);
}

/** ルートで回る国（初めて通る順。図鑑で国を並べるのに使う） */
export const ROUTE_COUNTRIES: ReadonlyArray<CountryData> = [
  ...new Set(ROUTE.stops.flatMap((id) => countryOfCapital(id) ?? [])),
];
