/**
 * アプリで使うおみやげデータ（SPEC §10・§18）。
 * 出典を本人が確認できていない（verified: false の）おみやげは、ここで取り除き、アプリには出さない（SPEC §18.1）。
 * 取り除かれた★を引いたときは「準備中」になる（SPEC §18.3）。
 */
import souvenirsJson from './souvenirs.json';
import type { SouvenirStar } from '../lib/souvenir';

/** おみやげ1つ分 */
export interface SouvenirData {
  /** ID（「国コード（小文字）-★」。例：kr-1）。持ち物の記録で使うので、一度決めたら変えない */
  id: string;
  /** 国コード（ISO 3166-1 の2文字） */
  country: string;
  star: SouvenirStar;
  name: string;
  /** 図鑑に出す短い説明（出典のページの内容を、自分の言葉で短く書いたもの） */
  description: string;
  source: { url: string; title: string; checkedAt: string };
  /** 本人が出典を確かめたか。false のものはアプリに出さない */
  verified: boolean;
  note?: string;
}

interface SouvenirsFile {
  description: string;
  souvenirs: SouvenirData[];
}

/** データにあるおみやげすべて（確認できていないものも含む。テスト用） */
export const ALL_SOUVENIRS: ReadonlyArray<SouvenirData> = (souvenirsJson as SouvenirsFile).souvenirs;

/** アプリに出してよい（確認済みの）おみやげ */
export const SOUVENIRS: ReadonlyArray<SouvenirData> = ALL_SOUVENIRS.filter((s) => s.verified);

const byId = new Map(SOUVENIRS.map((s) => [s.id, s]));
const byCountryStar = new Map(SOUVENIRS.map((s) => [`${s.country}:${s.star}`, s]));

/** ID から、確認済みのおみやげを探す */
export function souvenirById(id: string): SouvenirData | undefined {
  return byId.get(id);
}

/** 国と★から、確認済みのおみやげを探す（なければ「準備中」） */
export function souvenirFor(countryCode: string, star: SouvenirStar): SouvenirData | undefined {
  return byCountryStar.get(`${countryCode}:${star}`);
}

/** その国のおみやげを★1〜★3の順に。確認できていない★は undefined */
export function souvenirsOfCountry(countryCode: string): Array<SouvenirData | undefined> {
  return ([1, 2, 3] as const).map((star) => souvenirFor(countryCode, star));
}
