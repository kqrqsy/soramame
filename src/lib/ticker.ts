/**
 * 旅だより（作業中・休憩中の画面の下の帯。DESIGN.md §6）。
 * 画面から切り離した純粋な関数だけを置く。
 * - 入力：いまの状態（TickerState）と、できごとの一覧（TickerEvent）
 * - 出力：出す文の一覧（tickerLines）と、次に出す文（advanceTicker）
 * 数字は、切り替えのたびに、いまの値から作り直す（呼ぶ側が毎回いまの状態を渡す）。
 */
import { GAME_CONFIG } from '../config/gameConfig';

const DAY_MS = 24 * 60 * 60 * 1000;

/** 文の種類（文の頭のアイコンを決める） */
export type TickerKind =
  | 'arrival'
  | 'souvenir'
  | 'crossing'
  | 'weather'
  | 'achievement'
  | 'next'
  | 'local'
  | 'today'
  | 'week'
  | 'gacha'
  | 'login'
  | 'season'
  | 'set'
  | 'progress';

/** 帯に出す1つの文 */
export interface TickerLine {
  /** 文の見分け（同じ種類の文は同じ key。数字が変わっても同じ文として回す） */
  key: string;
  kind: TickerKind;
  text: string;
  /** 新しいできごと（文の頭に「NEW」を付ける） */
  isNew: boolean;
}

/** できごと（作業中に起きたこと）。id は、同じできごとを2回出さないための見分け */
export type TickerEvent =
  | { id: string; at: number; kind: 'arrival'; place: string }
  | {
      id: string;
      at: number;
      kind: 'souvenir';
      /** おみやげの名前。準備中なら null */
      name: string | null;
      star: number;
      result: 'new' | 'duplicate' | 'notReady';
      /** かぶり・準備中でもらえる豆 */
      beans: number;
    }
  | { id: string; at: number; kind: 'crossing'; line: 'equator' | 'antimeridian' }
  | { id: string; at: number; kind: 'weather'; from: string; to: string }
  | ({ id: string; at: number; kind: 'set' } & TickerSet);

/** おそろい中の組（DESIGN-UPDATE-3 §2.3）：組の見分け・組の名前・オーラと枠の名前 */
export interface TickerSet {
  setId: string;
  name: string;
  aura: string;
  frame: string;
}

/** いまの状態（わからないものは null。null の文は出さない） */
export interface TickerState {
  /** 休憩中か */
  paused: boolean;
  /** 次の首都：名前・作業あと何分・到着予想時刻（例：18:21） */
  next: { name: string; minutes: number; eta: string } | null;
  /** いる場所の様子：近い首都の名前・天気・気温・現地の時刻・空（例：夜） */
  local: { place: string; weather: string; temperatureC: number; time: string; sky: string } | null;
  /** 今日の作業：時間（例：37分）と移動距離（例：752km） */
  today: { duration: string; km: string } | null;
  /** 今週の段位と、次の段位まであと何時間か */
  week: { label: string; next: { label: string; hours: number } | null } | null;
  /** 持っている豆と、ガチャ1回の豆 */
  gacha: { beans: number; cost: number } | null;
  /** 連続ログイン：今日はログイン済みか・何日連続か・ログインまで作業あと何分か */
  login: { todayDone: boolean; streak: number; remainingMin: number } | null;
  /** 季節ピックアップ（季節の名前と、出やすいオーラ・枠の名前）。熱帯なら null */
  season: { label: string; names: ReadonlyArray<string> } | null;
  /** おそろい中の組。おそろいでなければ null（DESIGN-UPDATE-3 §2.3） */
  set: TickerSet | null;
  /** 進み具合：この周の何か所目に向かっているか */
  progress: { index: number; total: number } | null;
  /** 達成した実績（名前と、達成した時刻） */
  achievements: ReadonlyArray<{ id: string; name: string; at: number }>;
}

/** できごとの文 */
export function eventText(event: TickerEvent): string {
  switch (event.kind) {
    case 'arrival':
      return `${event.place}に着きました`;
    case 'souvenir':
      if (event.result === 'new') return `おみやげ『${event.name ?? ''}』を手に入れました（★${event.star}・NEW）`;
      if (event.result === 'duplicate') return `『${event.name ?? ''}』はかぶり。豆＋${event.beans}`;
      return `おみやげは準備中。豆＋${event.beans}`;
    case 'crossing':
      return event.line === 'equator' ? '赤道を越えました' : '日付変更線を越えました';
    case 'weather':
      return `天気が ${event.from} → ${event.to} に変わりました`;
    case 'set':
      return `${event.name}！ ${event.aura}と${event.frame}がおそろいになりました`;
  }
}

/**
 * おそろいになったできごと（DESIGN-UPDATE-3 §2.3）。作業中に装備やキャラを変えて、おそろいになったときだけ作る。
 * @param previousSetId 前に見たときのおそろいの組（おそろいでなければ null。この作業でまだ見ていなければ undefined）
 * @param current いまのおそろいの組
 */
export function setEvent(previousSetId: string | null | undefined, current: TickerSet | null, at: number): TickerEvent | null {
  if (previousSetId === undefined || current === null || current.setId === previousSetId) return null;
  return { id: `set:${current.setId}:${at}`, at, kind: 'set', ...current };
}

function eventLine(event: TickerEvent, isNew: boolean): TickerLine {
  return { key: `event:${event.id}`, kind: event.kind, text: eventText(event), isNew };
}

/** いつもの文（表の順番：次の首都まで → 現地の様子 → 今日 → 今週 → ガチャ → ログイン → 季節 → おそろい → 進み具合） */
export function routineLines(state: TickerState): TickerLine[] {
  const lines: TickerLine[] = [];
  const add = (kind: TickerKind, text: string) => lines.push({ key: kind, kind, text, isNew: false });

  if (state.next) {
    const { name, minutes, eta } = state.next;
    add('next', state.paused ? `休憩中は進みません。${name}まで あと${minutes}分` : `${name}まで あと${minutes}分（到着 ${eta}）`);
  }
  if (state.local) {
    const { place, weather, temperatureC, time, sky } = state.local;
    add('local', `${place}付近は ${weather} ${Math.round(temperatureC)}℃・現地 ${time}（${sky}）`);
  }
  if (state.today) add('today', `今日はここまで ${state.today.duration}・${state.today.km}`);
  if (state.week) {
    const { label, next } = state.week;
    add('week', next ? `今週は ${label}。${next.label}まで あと${next.hours}時間` : `今週は ${label}。いちばん上の段位です`);
  }
  if (state.gacha) {
    const { beans, cost } = state.gacha;
    add('gacha', beans >= cost ? `豆が${cost}粒たまりました。ガチャが引けます` : `ガチャまで あと${cost - beans}粒`);
  }
  if (state.login) {
    const { todayDone, streak, remainingMin } = state.login;
    add(
      'login',
      todayDone ? `連続ログイン ${streak}日目` : `今日はまだログインしていません。あと${remainingMin}分の作業でログイン`,
    );
  }
  if (state.season) {
    const names = state.season.names.map((name) => `『${name}』`).join('');
    add('season', `いまは${state.season.label}。${names}が出やすくなっています`);
  }
  if (state.set) add('set', `${state.set.name}中：${state.set.aura} × ${state.set.frame}`);
  if (state.progress) add('progress', `この周は ${state.progress.index}か所目 ／ ${state.progress.total}か所`);
  return lines;
}

/**
 * 出す文の一覧。
 * - routine：いつもの文（順番に回す）
 * - recent：ときどきはさむ文（直近の実績と、出し終えたできごと。NEW は付けない）
 */
export function tickerLines(
  state: TickerState,
  shownEvents: ReadonlyArray<TickerEvent>,
  now: number,
): { routine: TickerLine[]; recent: TickerLine[] } {
  const since = now - GAME_CONFIG.ticker.recentAchievementDays * DAY_MS;
  const achievements: TickerLine[] = state.achievements
    .filter((a) => a.at >= since && a.at <= now)
    .sort((a, b) => b.at - a.at)
    .map((a) => ({ key: `achievement:${a.id}`, kind: 'achievement', text: `実績『${a.name}』を達成しました`, isNew: false }));
  const events = [...shownEvents].sort((a, b) => b.at - a.at).map((e) => eventLine(e, false));
  return { routine: routineLines(state), recent: [...events, ...achievements] };
}

/** 切り替えの進み具合 */
export interface TickerCursor {
  /** 次に出す、いつもの文の番号 */
  routineIndex: number;
  /** 次にはさむ文の番号 */
  recentIndex: number;
  /** 前にはさんでから、いつもの文をいくつ出したか */
  sinceRecent: number;
  /** 前に出した文（同じ文を続けて出さないため） */
  lastText: string | null;
  /** これから出す新しいできごと（起きた順）と、あと何回出すか */
  queue: ReadonlyArray<{ line: TickerLine; left: number }>;
  /** もう受け取ったできごとの id */
  seenIds: ReadonlyArray<string>;
}

export function createTickerCursor(): TickerCursor {
  return { routineIndex: 0, recentIndex: 0, sinceRecent: 0, lastText: null, queue: [], seenIds: [] };
}

/** 新しいできごとを、出す順番の先頭に入れる（まだ受け取っていないものだけ。起きた順に、それぞれ eventRepeat 回出す） */
export function enqueueEvents(cursor: TickerCursor, events: ReadonlyArray<TickerEvent>): TickerCursor {
  const seen = new Set(cursor.seenIds);
  const fresh = events.filter((e) => !seen.has(e.id)).sort((a, b) => a.at - b.at);
  if (fresh.length === 0) return cursor;
  return {
    ...cursor,
    queue: [...cursor.queue, ...fresh.map((e) => ({ line: eventLine(e, true), left: GAME_CONFIG.ticker.eventRepeat }))],
    seenIds: [...cursor.seenIds, ...fresh.map((e) => e.id)],
  };
}

/** 出し終えたできごと（もう受け取っていて、出す順番待ちにも残っていないもの）。tickerLines の shownEvents に渡す */
export function shownEventsOf(cursor: TickerCursor, events: ReadonlyArray<TickerEvent>): TickerEvent[] {
  const seen = new Set(cursor.seenIds);
  const waiting = new Set(cursor.queue.map((q) => q.line.key));
  return events.filter((e) => seen.has(e.id) && !waiting.has(eventLine(e, true).key));
}

/** list の start 番目から順に見て、前の文と違う最初の文の番号。どれも同じなら start */
function pickDifferent(list: ReadonlyArray<TickerLine>, start: number, lastText: string | null): number {
  for (let i = 0; i < list.length; i++) {
    const index = (start + i) % list.length;
    if (list[index]!.text !== lastText) return index;
  }
  return start % list.length;
}

/**
 * 次に出す文と、そのあとの進み具合。
 * 1. 新しいできごとがあれば、それを先に出す（同じできごとを eventRepeat 回続けて出す）
 * 2. いつもの文を recentEvery 回出したら、直近の実績・できごとを1つはさむ
 * 3. それ以外は、いつもの文を順番に出す（前と同じ文はとばす）
 */
export function advanceTicker(
  cursor: TickerCursor,
  lists: { routine: ReadonlyArray<TickerLine>; recent: ReadonlyArray<TickerLine> },
): { line: TickerLine | null; cursor: TickerCursor } {
  const [head, ...rest] = cursor.queue;
  if (head) {
    const queue = head.left > 1 ? [{ line: head.line, left: head.left - 1 }, ...rest] : rest;
    return { line: head.line, cursor: { ...cursor, queue, lastText: head.line.text } };
  }

  const { recent, routine } = lists;
  if (recent.length > 0 && (cursor.sinceRecent >= GAME_CONFIG.ticker.recentEvery || routine.length === 0)) {
    const index = pickDifferent(recent, cursor.recentIndex, cursor.lastText);
    const line = recent[index]!;
    if (line.text !== cursor.lastText || routine.length === 0) {
      return { line, cursor: { ...cursor, recentIndex: index + 1, sinceRecent: 0, lastText: line.text } };
    }
  }

  if (routine.length === 0) return { line: null, cursor };
  const index = pickDifferent(routine, cursor.routineIndex, cursor.lastText);
  const line = routine[index]!;
  return {
    line,
    cursor: { ...cursor, routineIndex: index + 1, sinceRecent: cursor.sinceRecent + 1, lastText: line.text },
  };
}
