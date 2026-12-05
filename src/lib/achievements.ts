/**
 * 実績・称号（SPEC §17）。
 * 実績は保存せず、記録（sessions）とハガキ（postcards）と持ち物（auras・frames）から毎回計算する（スタンプと同じ考え方）。
 * 記録を終えた順にたどり直し、条件に届いた時刻を「達成した時刻」とする。
 * 達成に必要な数は gameConfig.ts の achievements。コレクションの実績の数は、ガチャのアイテムのデータから数える。
 */
import { GAME_CONFIG } from '../config/gameConfig';
import { GACHA_ITEMS, itemsOf, type GachaItem } from '../data/gachaItems';
import { ITEM_SETS } from '../data/sets';
import type { RouteFile } from '../data/types';
import { crossingsDuring, type CrossingPoint } from './crossings';
import { ownsSecret } from './gacha';
import { isLoginDay, type DayActivity } from './login';
import type { PostcardRecord } from './postcard';
import { activeMsByDay, timeAtActiveMs, type SessionRecord } from './session';
import { activeSet, isSecretSet, NORMAL_SETS } from './sets';
import { addDays, dayKeyOf, weekKeyOfDay } from './time';
import { activeMsForDistanceKm, advanceTravel, initialTravelState } from './travel';

const HOUR_MS = 60 * 60 * 1000;
const CONFIG = GAME_CONFIG.achievements;

export type AchievementCategory = 'travel' | 'streak' | 'work' | 'weather' | 'rank' | 'set' | 'collection';

/** 分類の表示名（実績の画面の見出し） */
export const ACHIEVEMENT_CATEGORIES: ReadonlyArray<{ id: AchievementCategory; label: string }> = [
  { id: 'travel', label: '旅' },
  { id: 'streak', label: '継続' },
  { id: 'work', label: '作業量' },
  { id: 'weather', label: '天気' },
  { id: 'rank', label: '段位' },
  { id: 'set', label: 'おそろい' },
  { id: 'collection', label: 'コレクション' },
];

/** 実績1つ分の決まり */
export interface AchievementDef {
  id: string;
  category: AchievementCategory;
  /** 実績の名前 */
  name: string;
  /** 達成の条件の説明 */
  description: string;
  /** 達成すると選べる称号 */
  title: string;
  /** 達成に必要な数（進み具合の表示に使う） */
  goal: number;
  /** goal の単位（回・日・時間など） */
  unit: string;
  /** false なら「準備中」（いまのルートでは達成できない） */
  available: boolean;
  /** シークレットに関わる実績。シークレットを1つ持つまで「？？？」と出す（DESIGN-UPDATE-3 §3.2） */
  secret?: boolean;
}

/** 以前のルート（記録をたどり直すときに使う） */
export interface PastRoute {
  route: RouteFile;
  /** ルートの中の、赤道・180度経線を通る地点 */
  crossingPoints: ReadonlyArray<CrossingPoint>;
}

/** 実績の計算に使う、データの情報 */
export interface AchievementContext {
  /** いまのルート */
  route: RouteFile;
  /** いまのルートの中の、赤道・180度経線を通る地点（crossings.ts の routeCrossingPoints） */
  crossingPoints: ReadonlyArray<CrossingPoint>;
  /**
   * 以前のルート（ルートのID → ルート）。ルートを作り直したあとも、前の記録を前のルートでたどり直すため（フェーズ9）。
   * 記録のルートが変わったところで、旅は新しいルートの出発地（東京）・0km からやり直す（SPEC §5.2）
   */
  pastRoutes?: ReadonlyMap<string, PastRoute>;
  /** ルートのIDを持たない記録（フェーズ8まで）のルート。なければ、いまのルート */
  legacyRouteId?: string;
  /** 地域（外務省の地域区分）ごとの首都ID */
  regionCapitals: ReadonlyMap<string, ReadonlySet<string>>;
  /** 世界一周を数えるか（全世界のルートになるフェーズ9から） */
  worldTourReady: boolean;
}

/** 実績の計算に使う、記録の項目 */
export type AchievementRecord = Pick<
  SessionRecord,
  'startAt' | 'endAt' | 'pauses' | 'activeSec' | 'distanceKm' | 'arrivals' | 'routeId' | 'equipSnapshot'
>;
/** 実績の計算に使う、持ち物（auras・frames の行）の項目 */
export interface AchievementOwnedItem {
  id: string;
  /** 初めて手に入れた時刻 */
  obtainedAt: number;
}
/** 実績の計算に使う、ハガキの項目 */
export type AchievementPostcard = Pick<PostcardRecord, 'at' | 'weatherStatus' | 'weather'>;

/** 実績1つ分の状態 */
export interface AchievementStatus {
  /** 達成した時刻。まだなら null */
  achievedAt: number | null;
  /** 進み具合（goal と同じ単位） */
  progress: number;
}

/**
 * 称号（実績のIDごと）。称号の名前は【提案】（SPEC §17 に一覧を書く）。
 * ここにないもの（数を変えて増えた実績など）は、実績の名前を称号にする。
 */
const TITLES: Readonly<Record<string, string>> = {
  'equator-1': '赤道デビュー',
  'equator-10': '赤道の常連',
  'antimeridian-1': '日付を越えた旅人',
  'world-1': '世界一周の旅人',
  'world-3': '世界をめぐる風',
  'streak-7': '1週間の習慣',
  'streak-30': 'ひと月の継続',
  'streak-100': '百日の積み重ね',
  'day-3h': '集中の芽',
  'day-5h': '集中の花',
  'day-8h': '集中の大樹',
  'total-100h': '100時間の旅人',
  'total-500h': '500時間の旅人',
  'total-1000h': '1000時間の旅人',
  'weather-snow': '雪の便り',
  'weather-night': '夜間飛行',
  'weather-rain-10': '雨の日の常連',
  'rank-diamond': 'ダイヤの翼',
  'rank-gold-4': '黄金の4週間',
  // おそろいの数（DESIGN-UPDATE-3 §2.4。組ごとの称号は組の名前）
  'sets-5': 'おそろい上手',
  'sets-all': 'おそろい名人',
};

/** コレクションの実績1つ分：条件のアイテム（DESIGN-UPDATE-3 §3.1） */
interface CollectionGoal {
  id: string;
  name: string;
  /** 条件の説明（{n} は種類の数） */
  description: string;
  title: string;
  items: ReadonlyArray<GachaItem>;
  secret?: boolean;
}

const isSecret = (item: GachaItem) => item.rarity === 'SECRET';

/** コレクションの実績（画面に出す順）。数は書かずにデータから数える */
const COLLECTION_GOALS: ReadonlyArray<CollectionGoal> = [
  { id: 'collect-n', name: 'N全種', description: '通常オーラのNを{n}種すべて持つ', title: 'Nの収集家', items: itemsOf('aura', 'N') },
  { id: 'collect-r', name: 'R全種', description: '通常オーラのRを{n}種すべて持つ', title: 'Rの収集家', items: itemsOf('aura', 'R') },
  { id: 'collect-sr', name: 'SR全種', description: '通常オーラのSRを{n}種すべて持つ', title: 'SRの収集家', items: itemsOf('aura', 'SR') },
  { id: 'collect-ssr', name: 'SSR全種', description: '通常オーラのSSRを{n}種すべて持つ', title: 'SSRの収集家', items: itemsOf('aura', 'SSR') },
  {
    id: 'collect-aura',
    name: 'オーラ全種',
    description: '通常オーラを{n}種すべて持つ',
    title: 'オーラ博士',
    items: itemsOf('aura').filter((item) => !isSecret(item)),
  },
  {
    id: 'collect-frame',
    name: '枠全種',
    description: '通常の枠を{n}種すべて持つ',
    title: '額縁職人',
    items: itemsOf('frame').filter((item) => !isSecret(item)),
  },
  {
    id: 'collect-secret-aura',
    name: 'シークレットのオーラ全種',
    description: 'シークレットのオーラを{n}種すべて持つ',
    title: '幻想の旅人',
    items: itemsOf('aura', 'SECRET'),
    secret: true,
  },
  {
    id: 'collect-secret-frame',
    name: 'シークレットの枠全種',
    description: 'シークレットの枠を{n}種すべて持つ',
    title: '結界の番人',
    items: itemsOf('frame', 'SECRET'),
    secret: true,
  },
  {
    id: 'collect-secret',
    name: 'シークレット全種',
    description: 'シークレットを{n}種すべて持つ',
    title: '幻想の住人',
    items: GACHA_ITEMS.filter(isSecret),
    secret: true,
  },
  { id: 'collect-all', name: 'すべて', description: 'ガチャのアイテム{n}種すべて持つ', title: 'そらまめ大図鑑', items: GACHA_ITEMS },
];

/** おそろいの実績（組ごと・組の数） */
function setDefs(): Array<Omit<AchievementDef, 'title'> & { title?: string }> {
  const nameOf = (id: string) => GACHA_ITEMS.find((item) => item.id === id)?.name ?? '';
  return [
    ...ITEM_SETS.map((set) => ({
      id: `set-${set.id}`,
      category: 'set' as const,
      name: set.name,
      description: `「${nameOf(set.auraId)}」と「${nameOf(set.frameId)}」を両方とも装備して、作業を終える（そらまめでは数えない）`,
      title: set.name,
      goal: 1,
      unit: '回',
      available: true,
      secret: isSecretSet(set),
    })),
    ...CONFIG.normalSets.map((n) => ({
      id: `sets-${n}`,
      category: 'set' as const,
      name: `おそろい${n}組`,
      description: `通常のおそろいのうち${n}組で、称号をもらう`,
      goal: n,
      unit: '組',
      available: true,
    })),
    {
      id: 'sets-all',
      category: 'set' as const,
      name: `おそろい${NORMAL_SETS.length}組すべて`,
      description: `通常のおそろい${NORMAL_SETS.length}組すべてで、称号をもらう`,
      goal: NORMAL_SETS.length,
      unit: '組',
      available: true,
    },
  ];
}

/** コレクションの実績の決まり */
function collectionDefs(): AchievementDef[] {
  return COLLECTION_GOALS.map((goal) => ({
    id: goal.id,
    category: 'collection',
    name: goal.name,
    description: goal.description.replace('{n}', String(goal.items.length)),
    title: goal.title,
    goal: goal.items.length,
    unit: '種',
    available: goal.items.length > 0,
    ...(goal.secret ? { secret: true } : {}),
  }));
}

/**
 * シークレットに関わる実績を、まだ隠すか（DESIGN-UPDATE-3 §3.2）。
 * シークレット（オーラか枠）を1つ持つまでは、名前・条件・進み具合を出さず「？？？」にする
 */
export function isHiddenAchievement(def: AchievementDef, ownedIds: ReadonlySet<string>): boolean {
  return def.secret === true && !ownsSecret(ownedIds);
}

/**
 * コレクションの実績の状態（持ち物から求める）。
 * 達成した時刻は、条件のアイテムのうち、いちばん最後に手に入れたものの時刻
 */
function evaluateCollection(owned: ReadonlyArray<AchievementOwnedItem>): Map<string, AchievementStatus> {
  const obtainedAt = new Map(owned.map((row) => [row.id, row.obtainedAt]));
  return new Map(
    COLLECTION_GOALS.map((goal) => {
      const times = goal.items.flatMap((item) => {
        const at = obtainedAt.get(item.id);
        return at === undefined ? [] : [at];
      });
      const done = goal.items.length > 0 && times.length === goal.items.length;
      return [goal.id, { achievedAt: done ? Math.max(...times) : null, progress: times.length }];
    }),
  );
}

/** before では未達成で、after の持ち物で達成したコレクションの実績（ガチャ・交換の結果に出す。DESIGN-UPDATE-3 §3.2） */
export function collectionsCompletedBy(before: ReadonlySet<string>, after: ReadonlySet<string>): AchievementDef[] {
  const rows = (ids: ReadonlySet<string>) => [...ids].map((id) => ({ id, obtainedAt: 0 }));
  const ids = new Set(newlyAchieved(evaluateCollection(rows(before)), evaluateCollection(rows(after))));
  return collectionDefs().filter((def) => ids.has(def.id));
}

/** 実績の一覧（画面に出す順） */
export function achievementDefs(ctx: AchievementContext): AchievementDef[] {
  const hasAntimeridian = ctx.crossingPoints.some((p) => p.kind === 'antimeridian');
  const defs: Array<Omit<AchievementDef, 'title'>> = [
    ...CONFIG.equatorCrossings.map((n) => ({
      id: `equator-${n}`,
      category: 'travel' as const,
      name: n === 1 ? '初めて赤道を通過' : `赤道を${n}回通過`,
      description: n === 1 ? '飛んでいる途中で、赤道を通る' : `赤道を通った回数が${n}回になる`,
      goal: n,
      unit: '回',
      available: true,
    })),
    {
      id: 'antimeridian-1',
      category: 'travel',
      name: '日付変更線越え',
      description: hasAntimeridian ? '180度経線を通る' : '180度経線を通る（いまのアジアのルートでは通らない。全世界のルートで通れる）',
      goal: 1,
      unit: '回',
      available: hasAntimeridian,
    },
    ...[...ctx.regionCapitals].map(([region, capitals]) => ({
      id: `region-${region}`,
      category: 'travel' as const,
      name: `${region}制覇`,
      description: `${region}の首都をすべて訪れる`,
      goal: capitals.size,
      unit: 'か所',
      available: capitals.size > 0,
    })),
    ...CONFIG.worldLaps.map((n) => ({
      id: `world-${n}`,
      category: 'travel' as const,
      name: `世界一周 ${n}周`,
      description: ctx.worldTourReady ? `全世界のルートを${n}周する` : `全世界のルートを${n}周する（全世界のルートができたら数える）`,
      goal: n,
      unit: '周',
      available: ctx.worldTourReady,
    })),
    ...CONFIG.loginStreakDays.map((n) => ({
      id: `streak-${n}`,
      category: 'streak' as const,
      name: `連続ログイン${n}日`,
      description: `ログインした日（30分以上作業した日、または首都に着いた日）が${n}日続く`,
      goal: n,
      unit: '日',
      available: true,
    })),
    ...CONFIG.dayHours.map((n) => ({
      id: `day-${n}h`,
      category: 'work' as const,
      name: `1日${n}時間`,
      description: `1日（朝4:00〜翌朝4:00）に${n}時間作業する`,
      goal: n,
      unit: '時間',
      available: true,
    })),
    ...CONFIG.totalHours.map((n) => ({
      id: `total-${n}h`,
      category: 'work' as const,
      name: `累計${n.toLocaleString('ja-JP')}時間`,
      description: `作業時間の合計が${n.toLocaleString('ja-JP')}時間になる`,
      goal: n,
      unit: '時間',
      available: true,
    })),
    {
      id: 'weather-snow',
      category: 'weather',
      name: '雪の首都に到着',
      description: '着いたときの天気が雪',
      goal: 1,
      unit: '回',
      available: true,
    },
    {
      id: 'weather-night',
      category: 'weather',
      name: '夜に到着（夜間飛行）',
      description: '首都に夜（現地の時刻）に着く',
      goal: 1,
      unit: '回',
      available: true,
    },
    ...CONFIG.rainArrivals.map((n) => ({
      id: `weather-rain-${n}`,
      category: 'weather' as const,
      name: `雨の日の到着${n}回`,
      description: `着いたときの天気が雨（雷雨を含む）の到着が${n}回になる`,
      goal: n,
      unit: '回',
      available: true,
    })),
    {
      id: 'rank-diamond',
      category: 'rank',
      name: '初めてダイヤ',
      description: `1週間（月曜4:00から）で${GAME_CONFIG.weeklyRankHours.diamond}時間作業する`,
      goal: GAME_CONFIG.weeklyRankHours.diamond,
      unit: '時間',
      available: true,
    },
    ...CONFIG.goldStreakWeeks.map((n) => ({
      id: `rank-gold-${n}`,
      category: 'rank' as const,
      name: `${n}週連続でゴールド以上`,
      description: `1週間に${GAME_CONFIG.weeklyRankHours.gold}時間以上作業した週が${n}週続く`,
      goal: n,
      unit: '週',
      available: true,
    })),
  ];
  const sets = setDefs().map((def) => ({ ...def, title: def.title ?? TITLES[def.id] ?? def.name }));
  return [...defs.map((def) => ({ ...def, title: TITLES[def.id] ?? def.name })), ...sets, ...collectionDefs()];
}

/** day を含む、連続した日（または週）の長さ。step は1つ前・後へ進む日数 */
function runLength(set: ReadonlySet<string>, key: string, step: number): number {
  if (!set.has(key)) return 0;
  let length = 1;
  for (let k = addDays(key, -step); set.has(k); k = addDays(k, -step)) length += 1;
  for (let k = addDays(key, step); set.has(k); k = addDays(k, step)) length += 1;
  return length;
}

/**
 * 記録とハガキと持ち物から、すべての実績の状態を求める。
 * owned（持っているオーラ・枠）を渡さなければ、コレクションの実績はどれも未達成になる
 */
export function evaluateAchievements(
  records: ReadonlyArray<AchievementRecord>,
  postcards: ReadonlyArray<AchievementPostcard>,
  ctx: AchievementContext,
  owned: ReadonlyArray<AchievementOwnedItem> = [],
): Map<string, AchievementStatus> {
  const defs = achievementDefs(ctx);
  const available = new Map(defs.map((d) => [d.id, d.available]));
  const status = new Map<string, AchievementStatus>(defs.map((d) => [d.id, { achievedAt: null, progress: 0 }]));

  /** 進み具合を記録し、goal に届いていれば（はじめて届いた時刻で）達成にする */
  const update = (id: string, progress: number, goal: number, when: number) => {
    const s = status.get(id);
    if (!s || !available.get(id)) return;
    s.progress = Math.max(s.progress, progress);
    if (s.achievedAt === null && progress >= goal) s.achievedAt = when;
  };

  // ---- 記録を、終えた順にたどる ----
  const sorted = [...records].sort((a, b) => a.endAt - b.endAt || a.startAt - b.startAt);
  const current: PastRoute = { route: ctx.route, crossingPoints: ctx.crossingPoints };
  const routeOf = (record: AchievementRecord): PastRoute | undefined => {
    const id = record.routeId ?? ctx.legacyRouteId ?? ctx.route.id;
    return id === ctx.route.id ? current : ctx.pastRoutes?.get(id);
  };
  let leg: PastRoute | undefined;
  let travel = initialTravelState(ctx.route);
  let equator = 0;
  let antimeridian = 0;
  let laps = 0;
  const visited = new Set<string>();
  const activity = new Map<string, DayActivity>();
  const loginDays = new Set<string>();
  let longestStreak = 0;
  const dayMs = new Map<string, number>();
  const weekMs = new Map<string, number>();
  const goldWeeks = new Set<string>();
  let longestGoldRun = 0;
  let totalMs = 0;
  let bestDayMs = 0;
  let bestWeekMs = 0;
  /** 称号をもらった通常のおそろいの組 */
  const normalSetsDone = new Set<string>();

  const activityOf = (dayKey: string) => {
    let day = activity.get(dayKey);
    if (!day) {
      day = { activeMs: 0, arrivals: 0 };
      activity.set(dayKey, day);
    }
    return day;
  };

  for (const record of sorted) {
    const timeAtKm = (km: number) => timeAtActiveMs(record, activeMsForDistanceKm(km));

    // 旅：赤道・180度経線・世界一周（旅の進み具合を、記録の距離でたどり直す）
    // 記録のルートが変わったら、新しいルートの出発地・0km からたどる。知らないルートの記録はたどらない
    const recordRoute = record.distanceKm && record.distanceKm > 0 ? routeOf(record) : undefined;
    if (recordRoute && recordRoute !== leg) {
      leg = recordRoute;
      travel = initialTravelState(leg.route);
    }
    if (recordRoute && record.distanceKm) {
      for (const crossing of crossingsDuring(travel, recordRoute.route, record.distanceKm, recordRoute.crossingPoints)) {
        const when = timeAtKm(crossing.kmIntoAdvance);
        if (crossing.kind === 'equator') {
          equator += 1;
          for (const n of CONFIG.equatorCrossings) update(`equator-${n}`, equator, n, when);
        } else {
          antimeridian += 1;
          update('antimeridian-1', antimeridian, 1, when);
        }
      }
      const advanced = advanceTravel(travel, recordRoute.route, record.distanceKm);
      if (ctx.worldTourReady && recordRoute === current) {
        for (const arrival of advanced.arrivals) {
          if (arrival.stopIndex !== travel.lapStartIndex) continue;
          laps += 1;
          for (const n of CONFIG.worldLaps) update(`world-${n}`, laps, n, timeAtKm(arrival.kmIntoAdvance));
        }
      }
      travel = advanced.state;
    }

    // 旅：地域制覇（記録に残っている到着でたどる）
    const touchedDays = new Set<string>();
    for (const arrival of record.arrivals ?? []) {
      visited.add(arrival.capitalId);
      for (const [region, capitals] of ctx.regionCapitals) {
        if (!capitals.has(arrival.capitalId)) continue;
        const count = [...capitals].filter((id) => visited.has(id)).length;
        update(`region-${region}`, count, capitals.size, arrival.at);
      }
      const dayKey = dayKeyOf(arrival.at);
      activityOf(dayKey).arrivals += 1;
      touchedDays.add(dayKey);
    }

    // 作業量・段位
    const touchedWeeks = new Set<string>();
    for (const { dayKey, ms } of activeMsByDay(record)) {
      activityOf(dayKey).activeMs += ms;
      touchedDays.add(dayKey);
      const day = (dayMs.get(dayKey) ?? 0) + ms;
      dayMs.set(dayKey, day);
      bestDayMs = Math.max(bestDayMs, day);
      const weekKey = weekKeyOfDay(dayKey);
      weekMs.set(weekKey, (weekMs.get(weekKey) ?? 0) + ms);
      touchedWeeks.add(weekKey);
      totalMs += ms;
    }
    const when = record.endAt;
    for (const n of CONFIG.dayHours) update(`day-${n}h`, bestDayMs / HOUR_MS, n, when);
    for (const n of CONFIG.totalHours) update(`total-${n}h`, totalMs / HOUR_MS, n, when);
    for (const weekKey of touchedWeeks) {
      const ms = weekMs.get(weekKey) ?? 0;
      bestWeekMs = Math.max(bestWeekMs, ms);
      if (ms >= GAME_CONFIG.weeklyRankHours.gold * HOUR_MS) {
        goldWeeks.add(weekKey);
        longestGoldRun = Math.max(longestGoldRun, runLength(goldWeeks, weekKey, 7));
      }
    }
    update('rank-diamond', bestWeekMs / HOUR_MS, GAME_CONFIG.weeklyRankHours.diamond, when);
    for (const n of CONFIG.goldStreakWeeks) update(`rank-gold-${n}`, longestGoldRun, n, when);

    // 継続：ログインした日が続いた長さ
    for (const dayKey of touchedDays) {
      if (loginDays.has(dayKey) || !isLoginDay(activityOf(dayKey))) continue;
      loginDays.add(dayKey);
      longestStreak = Math.max(longestStreak, runLength(loginDays, dayKey, 1));
    }
    for (const n of CONFIG.loginStreakDays) update(`streak-${n}`, longestStreak, n, when);

    // おそろい：おそろい中のまま作業を終えた（装備を残していない古い記録は数えない）
    const snap = record.equipSnapshot;
    const set = snap ? activeSet(snap.auraId, snap.frameId, snap.characterId) : null;
    if (set) {
      update(`set-${set.id}`, 1, 1, when);
      if (!isSecretSet(set)) normalSetsDone.add(set.id);
      for (const n of CONFIG.normalSets) update(`sets-${n}`, normalSetsDone.size, n, when);
      update('sets-all', normalSetsDone.size, NORMAL_SETS.length, when);
    }
  }

  // ---- 天気：ハガキを、着いた順にたどる（天気がわからないハガキは数えない） ----
  let snow = 0;
  let night = 0;
  let rain = 0;
  for (const card of [...postcards].sort((a, b) => a.at - b.at)) {
    if (card.weatherStatus !== 'ok' || !card.weather) continue;
    const { weatherCat, skyPhase } = card.weather;
    if (weatherCat === 'snow') update('weather-snow', ++snow, 1, card.at);
    if (skyPhase === 'night') update('weather-night', ++night, 1, card.at);
    if (weatherCat === 'rain' || weatherCat === 'thunder') {
      rain += 1;
      for (const n of CONFIG.rainArrivals) update(`weather-rain-${n}`, rain, n, card.at);
    }
  }

  // ---- コレクション：持ち物から ----
  for (const [id, s] of evaluateCollection(owned)) {
    if (status.has(id) && available.get(id)) status.set(id, s);
  }

  return status;
}

/** before では未達成で、after で達成した実績のID（一覧の順） */
export function newlyAchieved(
  before: ReadonlyMap<string, AchievementStatus>,
  after: ReadonlyMap<string, AchievementStatus>,
): string[] {
  return [...after].flatMap(([id, s]) => (s.achievedAt !== null && before.get(id)?.achievedAt == null ? [id] : []));
}
