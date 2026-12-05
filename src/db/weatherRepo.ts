/**
 * 天気の保存と、到着ポストカードの天気（SPEC §12・§14.2）
 * - 最後に取った天気（settings の lastWeather）：通信できないときは、これを使う
 * - 作業中に着いた首都（pendingArrivals）：着いた瞬間にハガキを出し、その首都の天気と、引いたおみやげを覚えておく
 * - 作業を終えたあとに、天気のないハガキの天気を取る（閉じている間に着いた首都など）
 * 天気を取る関数（fetcher）は、テストのときに差し替えられるよう、引数で受け取る。
 */
import { capitalById } from '../data/world';
import type { Rng } from '../lib/gacha';
import type { LatLon } from '../lib/geo';
import { postcardWeatherAt } from '../lib/postcard';
import { fetchWeather, type WeatherFetcher } from '../lib/weatherApi';
import type { WeatherSnapshot } from '../lib/weather';
import { getEquippedFrameId } from './auraRepo';
import { getCurrentCharacterId } from './characterRepo';
import { db, type PendingArrivalRow } from './db';
import { drawArrivalSouvenir } from './souvenirRepo';

const LAST_WEATHER = 'lastWeather';

function isSnapshot(value: unknown): value is WeatherSnapshot {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Record<string, unknown>;
  return typeof v.fetchedAt === 'number' && typeof v.weatherCode === 'number' && typeof v.utcOffsetSec === 'number';
}

/** 最後に取った天気。まだなければ null */
export async function loadLastWeather(): Promise<WeatherSnapshot | null> {
  const row = await db.settings.get(LAST_WEATHER);
  return isSnapshot(row?.value) ? row.value : null;
}

async function saveLastWeather(snapshot: WeatherSnapshot): Promise<void> {
  await db.settings.put({ key: LAST_WEATHER, value: snapshot });
}

/** いまいる場所の天気を取る（作業開始時・15分ごと）。取れたら保存して true。取れなければ前の天気を残して false */
export async function refreshWeatherAt(point: LatLon, fetcher: WeatherFetcher = fetchWeather): Promise<boolean> {
  const [snapshot] = await fetcher([point]);
  if (!snapshot) return false;
  await saveLastWeather(snapshot);
  return true;
}

/** 作業中に着いた首都の、保存するときのキー */
export function arrivalKey(sessionStartAt: number, index: number): string {
  return `${sessionStartAt}:${index}`;
}

/** 作業中に着いた首都 */
export interface NewArrival {
  /** この作業で何番目に着いたか（0から） */
  index: number;
  capitalId: string;
  lap: number;
  /** 着いた時刻 */
  at: number;
}

function capitalPoint(capitalId: string): LatLon | null {
  const capital = capitalById(capitalId);
  return capital ? { lat: capital.lat, lon: capital.lon } : null;
}

/**
 * 作業中に着いた首都を覚え、その首都の天気を取る（首都到着時。SPEC §12.1）。
 * 覚えるときに、その国のおみやげも引いておく（着いた瞬間に出すため。持ち物に入れるのは作業を終えたとき）。
 * そのとき使っているキャラも覚える（ハガキに、着いたときに飛んでいたキャラを描くため。SPEC §9.3）。
 * そのとき装備している枠も覚える（ハガキの差出人の印に描くため。DESIGN-UPDATE-3 §4.2）。
 * すでに覚えている到着は飛ばす（天気は1回しか取らず、おみやげも引き直さない）。何か所かあるときは、まとめて1回で取る。
 * 最後に着いた首都の天気は、いまの天気にもする。
 */
export async function recordArrivals(
  sessionStartAt: number,
  arrivals: ReadonlyArray<NewArrival>,
  fetcher: WeatherFetcher = fetchWeather,
  rng: Rng = Math.random,
): Promise<void> {
  // まだ覚えていない到着だけを、「天気を取っている途中」として覚える
  const added = await db.transaction('rw', db.pendingArrivals, db.settings, db.characters, async () => {
    const characterId = await getCurrentCharacterId();
    const frameId = await getEquippedFrameId();
    const fresh: PendingArrivalRow[] = [];
    for (const arrival of arrivals) {
      const key = arrivalKey(sessionStartAt, arrival.index);
      if (await db.pendingArrivals.get(key)) continue;
      const row: PendingArrivalRow = {
        ...arrival,
        key,
        sessionStartAt,
        status: 'loading',
        weather: null,
        shown: false,
        souvenir: drawArrivalSouvenir(arrival.capitalId, rng),
        characterId,
        frameId,
      };
      await db.pendingArrivals.add(row);
      fresh.push(row);
    }
    return fresh;
  });
  if (added.length === 0) return;

  const targets = added.flatMap((row) => {
    const point = capitalPoint(row.capitalId);
    return point ? [{ row, point }] : [];
  });
  const results = targets.length > 0 ? await fetcher(targets.map((t) => t.point)) : [];

  await db.transaction('rw', db.pendingArrivals, db.settings, async () => {
    let newest: { index: number; weather: WeatherSnapshot } | null = null;
    for (const row of added) {
      const i = targets.findIndex((t) => t.row === row);
      const weather = i >= 0 ? (results[i] ?? null) : null;
      // 作業を終えたあとなら、この行はもう消えているので、何も起きない
      await db.pendingArrivals.update(row.key, { status: weather ? 'ok' : 'failed', weather });
      if (weather && (!newest || row.index > newest.index)) newest = { index: row.index, weather };
    }
    if (newest) await saveLastWeather(newest.weather);
  });
}

/** ハガキを出し終えた印を付ける */
export async function markArrivalsShown(keys: ReadonlyArray<string>): Promise<void> {
  await db.transaction('rw', db.pendingArrivals, async () => {
    for (const key of keys) await db.pendingArrivals.update(key, { shown: true });
  });
}

/** 天気のないハガキの天気を取っている途中か（同時に2回取らないため） */
let filling: Promise<void> | null = null;

/**
 * 天気をまだ取っていないハガキの天気を取る（作業を終えたあと。処理した時点の天気を使う。SPEC §14.2）。
 * 取れなかったハガキは「天気不明」にして、取り直さない。
 */
export function fillPendingPostcards(fetcher: WeatherFetcher = fetchWeather): Promise<void> {
  if (filling) return filling;
  filling = (async () => {
    const cards = await db.postcards.where('weatherStatus').equals('pending').toArray();
    if (cards.length === 0) return;

    const targets = cards.flatMap((card) => {
      const point = capitalPoint(card.capitalId);
      return point ? [{ card, point }] : [];
    });
    const results = targets.length > 0 ? await fetcher(targets.map((t) => t.point)) : [];

    await db.transaction('rw', db.postcards, async () => {
      for (const card of cards) {
        const i = targets.findIndex((t) => t.card === card);
        const snapshot = i >= 0 ? (results[i] ?? null) : null;
        await db.postcards.update(
          card.id!,
          snapshot ? { weatherStatus: 'ok', weather: postcardWeatherAt(card.at, snapshot) } : { weatherStatus: 'failed' },
        );
      }
    });
  })().finally(() => {
    filling = null;
  });
  return filling;
}
